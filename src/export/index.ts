import JSZip from 'jszip';
import { toCanvas } from 'html-to-image';
import type { Locale, Period, YearSummary } from '../types';
import { embedUsedFonts } from './fonts';

export const CARD_WIDTH = 360;
export const CARD_HEIGHT = 640;
export const PNG_WIDTH = 1080;
export const PNG_HEIGHT = 1920;
export const CARD_NAMES = ['cover', 'volume', 'clock', 'streak', 'themes', 'tools', 'signature', 'colophon'] as const;
export type ExportErrorCode = 'aborted' | 'fonts' | 'dimensions' | 'overflow' | 'render';

export class ExportError extends Error {
  readonly code: ExportErrorCode;
  constructor(code: ExportErrorCode) { super(code); this.name = 'ExportError'; this.code = code; }
}

export function cardFilename(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= CARD_NAMES.length) throw new ExportError('render');
  return `${String(index + 1).padStart(2, '0')}-${CARD_NAMES[index]}.png`;
}

export function archiveFilename(period: Period, locale: Locale, isDemo = false): string {
  if (!/^(?:\d{4}|all)$/u.test(period) || !['en', 'zh-Hans', 'zh-Hant', 'ja', 'es'].includes(locale)) throw new ExportError('render');
  return `prompt-yearbook-${period}-${locale}${isDemo ? '-demo' : ''}.zip`;
}

export function exportHourlyCsv(summary: Pick<YearSummary, 'hourCounts' | 'period' | 'isDemo'>): { blob: Blob; filename: string } {
  const rows = ['hour,prompts', ...summary.hourCounts.map((count, hour) => `${hour},${count}`)];
  return {
    blob: new Blob([rows.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' }),
    filename: `prompt-yearbook-${summary.period}-hourly${summary.isDemo ? '-demo' : ''}.csv`,
  };
}

function assertNotAborted(signal?: AbortSignal): void { if (signal?.aborted) throw new ExportError('aborted'); }

async function waitAbortable<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  assertNotAborted(signal);
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(new ExportError('aborted'));
    signal.addEventListener('abort', abort, { once: true });
    promise.then(value => { signal.removeEventListener('abort', abort); resolve(value); }, error => { signal.removeEventListener('abort', abort); reject(error); });
  });
}

export function assertCardFits(node: HTMLElement): void {
  if (!node.isConnected || node.offsetWidth !== CARD_WIDTH || node.offsetHeight !== CARD_HEIGHT) throw new ExportError('dimensions');
  for (const element of node.querySelectorAll<HTMLElement>('[data-fit]')) {
    if (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1) throw new ExportError('overflow');
  }
}

async function prepareFonts(node: HTMLElement, signal?: AbortSignal): Promise<string> {
  assertNotAborted(signal);
  if (document.fonts) {
    await waitAbortable(document.fonts.ready, signal);
    const requested = new Map<string, Set<string>>();
    for (const element of [node, ...Array.from(node.querySelectorAll<HTMLElement>('[data-fit], h1, h2, h3, p, span'))]) {
      const text = element.textContent?.trim();
      if (!text) continue;
      const style = getComputedStyle(element);
      const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const characters = requested.get(font) ?? new Set<string>();
      Array.from(text).forEach(character => characters.add(character));
      requested.set(font, characters);
    }
    // fonts.ready covers faces used by the page. A stack-wide check may also require an
    // otherwise-unused fallback subset (for example Noto's Latin subset). Load those
    // exact glyphs before checking, rather than rejecting a correctly rendered CJK card.
    try {
      await waitAbortable(Promise.all(Array.from(requested, ([font, characters]) => document.fonts.load(font, Array.from(characters).join('')))), signal);
    } catch (error) { if (error instanceof ExportError) throw error; throw new ExportError('fonts'); }
    for (const [font, characters] of requested) {
      if (!document.fonts.check(font, Array.from(characters).join(''))) throw new ExportError('fonts');
    }
  }
  try { return await waitAbortable(embedUsedFonts(node, signal), signal); }
  catch (error) { if (error instanceof ExportError) throw error; throw new ExportError('fonts'); }
}

async function capture(node: HTMLElement, fontEmbedCSS: string, signal?: AbortSignal): Promise<Blob> {
  assertNotAborted(signal);
  assertCardFits(node);
  let canvas: HTMLCanvasElement | undefined;
  try {
    // The UI renders a final-frame export instance. Export never captures animated reader controls.
    canvas = await toCanvas(node, {
      width: CARD_WIDTH, height: CARD_HEIGHT, canvasWidth: CARD_WIDTH, canvasHeight: CARD_HEIGHT,
      pixelRatio: 3, backgroundColor: '#F5F0E7', fontEmbedCSS, cacheBust: false,
      style: { transform: 'none', animation: 'none', transition: 'none', margin: '0' },
      filter: element => !element.hasAttribute?.('data-export-exclude')
        && !['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SCRIPT', 'IFRAME'].includes(element.tagName),
    });
    assertNotAborted(signal);
    if (canvas.width !== PNG_WIDTH || canvas.height !== PNG_HEIGHT) throw new ExportError('dimensions');
    const blob = await new Promise<Blob>((resolve, reject) => canvas?.toBlob(value => value ? resolve(value) : reject(new ExportError('render')), 'image/png'));
    assertNotAborted(signal);
    if (blob.type !== 'image/png' || blob.size === 0) throw new ExportError('render');
    return blob;
  } catch (error) {
    if (error instanceof ExportError) throw error;
    if (signal?.aborted) throw new ExportError('aborted');
    throw new ExportError('render');
  } finally {
    if (canvas) { canvas.width = 0; canvas.height = 0; canvas.remove(); }
  }
}

export async function exportCard(node: HTMLElement, options: { signal?: AbortSignal } = {}): Promise<Blob> {
  assertCardFits(node);
  const fonts = await prepareFonts(node, options.signal);
  return capture(node, fonts, options.signal);
}

export interface YearbookExportOptions {
  getCard: (index: number) => HTMLElement | Promise<HTMLElement>;
  period: Period;
  locale: Locale;
  isDemo?: boolean;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

export async function exportYearbook(options: YearbookExportOptions): Promise<{ blob: Blob; filename: string }> {
  const filename = archiveFilename(options.period, options.locale, options.isDemo);
  const archive = new JSZip();
  options.onProgress?.(0, CARD_NAMES.length);
  try {
    for (let index = 0; index < CARD_NAMES.length; index += 1) {
      assertNotAborted(options.signal);
      const node = await options.getCard(index);
      assertNotAborted(options.signal);
      assertCardFits(node);
      const fonts = await prepareFonts(node, options.signal);
      const image = await capture(node, fonts, options.signal);
      // Store only encoded PNG bytes; a full-resolution canvas is released after every card.
      const imageBytes = new Uint8Array(await image.arrayBuffer());
      assertNotAborted(options.signal);
      archive.file(cardFilename(index), imageBytes, { compression: 'STORE', date: new Date('2000-01-01T00:00:00Z') });
      options.onProgress?.(index + 1, CARD_NAMES.length);
    }
    assertNotAborted(options.signal);
    const bytes = await archive.generateAsync({ type: 'uint8array', compression: 'STORE', platform: 'DOS', comment: '' }, () => assertNotAborted(options.signal));
    assertNotAborted(options.signal);
    return { blob: new Blob([bytes], { type: 'application/zip' }), filename };
  } catch (error) {
    if (error instanceof ExportError) throw error;
    throw new ExportError(options.signal?.aborted ? 'aborted' : 'render');
  } finally {
    Object.keys(archive.files).forEach(name => archive.remove(name));
  }
}

/** Requires an explicit user action; never posts to a social service. */
export function downloadBlob(blob: Blob, filename: string): void {
  if (!/^[A-Za-z0-9._-]+$/u.test(filename)) throw new ExportError('render');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.rel = 'noopener';
  try { document.body.append(link); link.click(); }
  finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
