import JSZip, { type JSZipObject } from 'jszip';
import { ImportError, LIMITS } from './limits';
import { containsControls } from './text';

export interface ArchiveMember { name: string; bytes: Uint8Array }
const candidateName = /(?:^|\/)(?:conversations(?:[-_]\d+)?\.json|my ?activity\.(?:json|html))$/i;

export function unsafeArchivePath(path: string): boolean {
  const normalized = path.replace(/\\/g, '/');
  return containsControls(path) || normalized.startsWith('/') || /^[a-z]:/i.test(normalized) || normalized.split('/').includes('..');
}

/** Preflight central-directory bounds before allowing JSZip to allocate entries. */
export function inspectZip(bytes: Uint8Array): void {
  if (bytes.byteLength > LIMITS.archiveBytes) throw new ImportError('FILE_TOO_LARGE');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50 && i + 22 + view.getUint16(i + 20, true) === bytes.length) { end = i; break; }
  }
  if (end < 0) throw new ImportError('CORRUPT_ARCHIVE');
  const entries = view.getUint16(end + 10, true);
  const directoryBytes = view.getUint32(end + 12, true);
  const offset = view.getUint32(end + 16, true);
  if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true) || view.getUint16(end + 8, true) !== entries) throw new ImportError('UNSUPPORTED_ARCHIVE');
  if (entries === 0xffff || offset === 0xffffffff || directoryBytes === 0xffffffff) throw new ImportError('UNSUPPORTED_ARCHIVE');
  if (entries > LIMITS.archiveEntries) throw new ImportError('TOO_MANY_ENTRIES');
  if (offset + directoryBytes > end) throw new ImportError('CORRUPT_ARCHIVE');
  let cursor = offset;
  for (let i = 0; i < entries; i += 1) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) throw new ImportError('CORRUPT_ARCHIVE');
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    if ((flags & 1) || ![0, 8].includes(method) || view.getUint16(cursor + 34, true)) throw new ImportError('UNSUPPORTED_ARCHIVE');
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const next = cursor + 46 + nameLength + extraLength + commentLength;
    if (next > offset + directoryBytes) throw new ImportError('CORRUPT_ARCHIVE');
    let name: string;
    try { name = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength)); }
    catch { throw new ImportError('UNSUPPORTED_ENCODING'); }
    if (unsafeArchivePath(name)) throw new ImportError('UNSAFE_ARCHIVE_PATH');
    if (/\.(?:zip|tgz|tar|gz)$/i.test(name)) throw new ImportError('NESTED_ARCHIVE');
    const expanded = view.getUint32(cursor + 24, true);
    if (candidateName.test(name.replace(/\\/g, '/')) && expanded > LIMITS.memberBytes) throw new ImportError('FILE_TOO_LARGE');
    cursor = next;
  }
  if (cursor !== offset + directoryBytes) throw new ImportError('CORRUPT_ARCHIVE');
}

function boundedInflate(entry: JSZipObject, remaining: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const parts: Uint8Array[] = []; let length = 0; let settled = false;
    // JSZip documents this public API but 3.10.1's bundled object type omits it.
    const stream = (entry as JSZipObject & { internalStream(type: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array> }).internalStream('uint8array');
    stream.on('data', (chunk: Uint8Array) => {
      if (settled) return;
      length += chunk.byteLength;
      if (length > LIMITS.memberBytes || length > remaining) {
        settled = true; stream.pause(); parts.length = 0; reject(new ImportError('EXPANDED_LIMIT')); return;
      }
      parts.push(chunk);
    });
    stream.on('error', () => { if (!settled) { settled = true; reject(new ImportError('CORRUPT_ARCHIVE')); } });
    stream.on('end', () => {
      if (settled) return; settled = true;
      const output = new Uint8Array(length); let offset = 0;
      for (const part of parts) { output.set(part, offset); offset += part.length; }
      resolve(output);
    });
    stream.resume();
  });
}

export async function* readArchive(bytes: Uint8Array): AsyncGenerator<ArchiveMember> {
  inspectZip(bytes);
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(bytes, { createFolders: false, checkCRC32: false }); }
  catch { throw new ImportError('CORRUPT_ARCHIVE'); }
  let total = 0; let matched = 0;
  const entries = Object.values(zip.files).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  for (const entry of entries) {
    const original = entry.unsafeOriginalName ?? entry.name;
    if (unsafeArchivePath(original)) throw new ImportError('UNSAFE_ARCHIVE_PATH');
    if (entry.dir || !candidateName.test(entry.name.replace(/\\/g, '/'))) continue;
    const output = await boundedInflate(entry, LIMITS.expandedBytes - total);
    total += output.length; matched += 1;
    yield { name: entry.name, bytes: output };
  }
  if (matched === 0) {
    const gems = entries.some(entry => /(?:^|\/)gemini\//i.test(entry.name));
    throw new ImportError(gems ? 'GEMS_ONLY' : 'UNKNOWN_FILE');
  }
}

export function decodeText(bytes: Uint8Array): string {
  if (bytes.length > LIMITS.memberBytes) throw new ImportError('FILE_TOO_LARGE');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, ''); }
  catch (error) { if (error instanceof ImportError) throw error; throw new ImportError('UNSUPPORTED_ENCODING'); }
}

export function parseJson(text: string): unknown {
  let depth = 0; let inString = false; let escaped = false;
  for (const char of text) {
    if (inString) { if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') inString = false; }
    else if (char === '"') inString = true;
    else if (char === '{' || char === '[') { depth += 1; if (depth > LIMITS.nesting) throw new ImportError('NESTING_LIMIT'); }
    else if (char === '}' || char === ']') depth -= 1;
  }
  try { return JSON.parse(text) as unknown; } catch { throw new ImportError('CORRUPT_JSON'); }
}
