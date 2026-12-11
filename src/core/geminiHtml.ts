import { Parser } from 'htmlparser2';
import { ImportError, LIMITS } from './limits';
import { isoInstant } from './text';

export interface HtmlActivity { header: string; title: string; time: number | null; titleUrl: string | null }
const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];

export function parseHtmlTime(text: string): number | null {
  const iso = text.match(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})\b/i)?.[0];
  if (iso) return isoInstant(iso);
  const match = text.trim().match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\s+((?:UTC|GMT)?\s*[+-]\d{1,2}(?::?\d{2})?|UTC|GMT)$/i);
  if (!match) return null;
  const month = months.indexOf((match[1] ?? '').slice(0, 3).toLowerCase());
  const year = Number(match[3]); const day = Number(match[2]); let hour = Number(match[4]);
  const minute = Number(match[5]); const second = Number(match[6] ?? 0); const meridiem = match[7]?.toUpperCase();
  if (month < 0 || day < 1 || day > new Date(Date.UTC(year, month + 1, 0)).getUTCDate() || minute > 59 || second > 59) return null;
  if (meridiem) { if (hour < 1 || hour > 12) return null; hour = hour % 12 + (meridiem === 'PM' ? 12 : 0); }
  const zone = (match[8] ?? '').replace(/UTC|GMT|\s/gi, '');
  const offsetParts = zone.match(/^([+-])(\d{1,2})(?::?(\d{2}))?$/);
  const offsetHour = Number(offsetParts?.[2] ?? 0); const offsetMinute = Number(offsetParts?.[3] ?? 0);
  if (hour > 23 || offsetHour > 23 || offsetMinute > 59) return null;
  const offset = (offsetHour * 60 + offsetMinute) * (offsetParts?.[1] === '-' ? -1 : 1);
  return Date.UTC(year, month, day, hour, minute, second) - offset * 60_000;
}

/** Token-only HTML reader. No DOM, URL fetching, or imported markup rendering. */
export function parseGeminiHtml(html: string): { activities: HtmlActivity[]; skipped: number } {
  const activities: HtmlActivity[] = []; let skipped = 0; let depth = 0;
  let sawGeminiHeader = false;
  let recordDepth = -1; let headerDepth = -1; let suppressedDepth = -1;
  let header = ''; let lines: { text: string; time: number | null }[] = [];
  let line = ''; let lineTime: number | null = null; let url: string | null = null;
  const flush = (): void => {
    const text = line.trim();
    if (text || lineTime !== null) lines.push({ text, time: lineTime });
    line = ''; lineTime = null;
  };
  const finish = (): void => {
    flush();
    const promptIndex = lines.findIndex(({ text }) => text.startsWith('Prompted '));
    const supportedHeader = /^(?:Gemini(?: Apps)?|Bard)$/i.test(header.trim());
    if (supportedHeader) sawGeminiHeader = true;
    if (!supportedHeader || promptIndex < 0) { skipped += 1; return; }
    const dateIndex = lines.findIndex(({ text, time }, index) => index > promptIndex && (time !== null || parseHtmlTime(text) !== null || /^(?:[A-Za-z]+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2}T)/.test(text)));
    const date = lines[dateIndex];
    const time = date ? date.time ?? parseHtmlTime(date.text) : lines.slice(0, promptIndex).find(line => line.time !== null)?.time ?? null;
    const prompt = dateIndex > promptIndex ? lines.slice(promptIndex, dateIndex).map(line => line.text).join('\n') : lines[promptIndex]?.text ?? '';
    activities.push({ header: header.trim(), title: prompt, time, titleUrl: url });
  };
  const parser = new Parser({
    onopentag(name, attributes) {
      depth += 1; if (depth > LIMITS.nesting) throw new ImportError('NESTING_LIMIT');
      if (name === 'script' || name === 'style') { suppressedDepth = depth; return; }
      const classes = (attributes['class'] ?? '').split(/\s+/);
      if (recordDepth < 0 && classes.includes('outer-cell')) {
        recordDepth = depth; headerDepth = -1; header = ''; lines = []; line = ''; lineTime = null; url = null;
      }
      if (recordDepth < 0 || suppressedDepth >= 0) return;
      if (classes.includes('header-cell')) headerDepth = depth;
      if (name === 'br' || name === 'p' || name === 'div') flush();
      if (name === 'time' && headerDepth < 0 && attributes['datetime']) { flush(); lineTime = isoInstant(attributes['datetime']); }
      if (name === 'a' && !url && attributes['href']?.startsWith('https://gemini.google.com/app/')) url = attributes['href'];
    },
    ontext(text) {
      if (recordDepth < 0 || suppressedDepth >= 0) return;
      if (headerDepth >= 0) header += text;
      else line += text;
    },
    onclosetag(name) {
      if (suppressedDepth === depth) suppressedDepth = -1;
      if (headerDepth === depth) headerDepth = -1;
      if (recordDepth >= 0 && ['p','div','br','time'].includes(name)) flush();
      if (recordDepth === depth) { finish(); recordDepth = -1; }
      depth -= 1;
    },
  }, { decodeEntities: true, lowerCaseTags: true, recognizeSelfClosing: true });
  parser.write(html); parser.end();
  if (!sawGeminiHeader) throw new ImportError('UNKNOWN_FILE');
  return { activities, skipped };
}
