import { LIMITS } from './limits';

export function canonicalText(value: string): string {
  return value.normalize('NFKC').replace(/\r\n?/g, '\n').trim().replace(/\s+/gu, ' ');
}

export async function digest(value: string | Uint8Array, salt = ''): Promise<string> {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(salt + '\0' + value) : value;
  // Copy to an ordinary ArrayBuffer; SharedArrayBuffer is not a SubtleCrypto input.
  const copy = new Uint8Array(bytes.byteLength); copy.set(bytes);
  const result = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(result), b => b.toString(16).padStart(2, '0')).join('');
}

export function boundedText(value: string): { text: string; truncated: boolean } {
  let end = 0; let count = 0;
  for (const point of value) {
    if (count === LIMITS.textPoints) return { text: value.slice(0, end), truncated: true };
    end += point.length; count += 1;
  }
  return { text: value, truncated: false };
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function validInstant(value: number): number | null {
  return Number.isFinite(value) && Math.abs(value) <= 8_640_000_000_000_000 ? value : null;
}

export function unixSeconds(value: unknown): number | null {
  return typeof value === 'number' ? validInstant(value * 1000) : null;
}

export function isoInstant(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number) as [number, number, number];
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null;
  return validInstant(Date.parse(value));
}

export function safeIdentifier(value: unknown): string | null {
  const text = str(value);
  return text && text.length <= 512 && !containsControls(text) ? text : null;
}

export function containsControls(value: string): boolean {
  for (const point of value) { const code = point.charCodeAt(0); if (code <= 31 || code === 127) return true; }
  return false;
}
