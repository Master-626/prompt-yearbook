// @vitest-environment jsdom
import { Blob as NodeBlob } from 'node:buffer';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toCanvas } from 'html-to-image';
import { archiveFilename, cardFilename, downloadBlob, exportCard, exportHourlyCsv, exportYearbook } from '../../src/export';
import { rangeContainsCodePoint } from '../../src/export/fonts';

vi.mock('html-to-image', () => ({ toCanvas: vi.fn() }));
vi.mock('../../src/export/fonts', async importOriginal => {
  const original = await importOriginal<typeof import('../../src/export/fonts')>();
  return { ...original, embedUsedFonts: vi.fn().mockResolvedValue('') };
});

function card() {
  const node = document.createElement('div'); document.body.append(node);
  Object.defineProperties(node, { offsetWidth: { value: 360 }, offsetHeight: { value: 640 } });
  return node;
}
const canvases: HTMLCanvasElement[] = [];
beforeEach(() => {
  vi.stubGlobal('Blob', NodeBlob);
  canvases.length = 0;
  vi.mocked(toCanvas).mockImplementation(async () => {
    const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1920;
    canvas.toBlob = callback => callback(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
    canvases.push(canvas); return canvas;
  });
});
afterEach(() => { document.body.replaceChildren(); vi.clearAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('hourly CSV export', () => {
  it('writes numeric hours in order, including zero counts, and labels demo files', async () => {
    const hourCounts = Array<number>(24).fill(0);
    hourCounts[0] = 1234;
    hourCounts[23] = 2;
    const { blob, filename } = exportHourlyCsv({ hourCounts, period: 'all', isDemo: true });
    expect(filename).toBe('prompt-yearbook-all-hourly-demo.csv');
    expect(blob.type).toBe('text/csv;charset=utf-8');
    expect(await blob.text()).toBe(['hour,prompts', '0,1234', ...Array.from({ length: 22 }, (_, i) => `${i + 1},0`), '23,2', ''].join('\r\n'));
    expect(exportHourlyCsv({ hourCounts, period: '2026', isDemo: false }).filename).toBe('prompt-yearbook-2026-hourly.csv');
  });
});

describe('image export contract', () => {
  it('requests exact story dimensions and releases the render canvas', async () => {
    const blob = await exportCard(card());
    expect(blob.type).toBe('image/png');
    expect(toCanvas).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ width: 360, height: 640, pixelRatio: 3, canvasWidth: 360, canvasHeight: 640 }));
    expect(canvases[0]?.width).toBe(0); expect(canvases[0]?.height).toBe(0);
  });
  it('loads requested fallback glyph subsets before checking a CJK font stack', async () => {
    const node = card(); node.textContent = '年鉴 2026';
    let loaded = false;
    const fonts = {
      ready: Promise.resolve(),
      load: vi.fn(async () => { loaded = true; return []; }),
      check: vi.fn(() => loaded),
    };
    const original = Object.getOwnPropertyDescriptor(document, 'fonts');
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
    try {
      const blob = await exportCard(node);
      expect(blob.type).toBe('image/png');
      expect(fonts.load).toHaveBeenCalled();
      expect(fonts.check).toHaveBeenCalled();
      expect(fonts.load.mock.invocationCallOrder[0]).toBeLessThan(fonts.check.mock.invocationCallOrder[0]!);
    } finally {
      if (original) Object.defineProperty(document, 'fonts', original);
      else Reflect.deleteProperty(document, 'fonts');
    }
  });
  it('renders all eight cards sequentially and archives only their PNGs', async () => {
    const order: number[] = []; const progress = vi.fn();
    const result = await exportYearbook({ getCard: index => { order.push(index); return card(); }, period: '2026', locale: 'en', isDemo: true, onProgress: progress });
    expect(order).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(result.filename).toBe('prompt-yearbook-2026-en-demo.zip');
    const zip = await JSZip.loadAsync(new Uint8Array(await result.blob.arrayBuffer()));
    expect(Object.keys(zip.files)).toEqual(order.map(cardFilename));
    expect(canvases.every(canvas => canvas.width === 0 && canvas.height === 0)).toBe(true);
    expect(progress).toHaveBeenLastCalledWith(8, 8);
  });
  it('does not return a partial archive after cancellation', async () => {
    const controller = new AbortController();
    await expect(exportYearbook({
      getCard: index => { if (index === 2) controller.abort(); return card(); },
      period: 'all', locale: 'ja', signal: controller.signal,
    })).rejects.toMatchObject({ code: 'aborted' });
    expect(toCanvas).toHaveBeenCalledTimes(2);
  });
  it('does not announce completed cards after cancellation during PNG byte conversion', async () => {
    const controller = new AbortController(); const progress = vi.fn();
    vi.mocked(toCanvas).mockImplementationOnce(async () => {
      const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1920;
      const blob = new Blob(['png'], { type: 'image/png' });
      const original = blob.arrayBuffer.bind(blob);
      blob.arrayBuffer = async () => { controller.abort(); return original(); };
      canvas.toBlob = callback => callback(blob);
      return canvas;
    });
    await expect(exportYearbook({ getCard: () => card(), period: '2026', locale: 'en', signal: controller.signal, onProgress: progress })).rejects.toMatchObject({ code: 'aborted' });
    expect(progress.mock.calls).toEqual([[0, 8]]);
  });
  it('rejects unsafe file names and bad dimensions', async () => {
    expect(() => archiveFilename('../secret', 'en')).toThrow('render');
    expect(() => cardFilename(8)).toThrow('render');
    const node = document.createElement('div'); document.body.append(node);
    await expect(exportCard(node)).rejects.toMatchObject({ code: 'dimensions' });
  });
  it('cleans up download links and object URLs', () => {
    vi.useFakeTimers();
    const create = vi.fn().mockReturnValue('blob:synthetic'); const revoke = vi.fn();
    Object.defineProperties(URL, { createObjectURL: { configurable: true, value: create }, revokeObjectURL: { configurable: true, value: revoke } });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    downloadBlob(new Blob(['png']), '01-cover.png');
    expect(click).toHaveBeenCalledOnce(); expect(document.querySelector('a')).toBeNull();
    vi.advanceTimersByTime(1000); expect(revoke).toHaveBeenCalledWith('blob:synthetic'); click.mockRestore();
  });
});

describe('CJK subset selection', () => {
  it('matches exact ranges, lists and Unicode wildcard ranges', () => {
    expect(rangeContainsCodePoint('U+4E00-9FFF', '中'.codePointAt(0)!)).toBe(true);
    expect(rangeContainsCodePoint('U+0000-00FF', '中'.codePointAt(0)!)).toBe(false);
    expect(rangeContainsCodePoint('U+30??,U+0041', 'あ'.codePointAt(0)!)).toBe(true);
    expect(rangeContainsCodePoint('U+30??,U+0041', 0x41)).toBe(true);
    expect(rangeContainsCodePoint('U+30??,U+0041', 0x42)).toBe(false);
  });
});
