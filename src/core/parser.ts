import type { Diagnostic, ImportProgress, NormalizedRecord, ParsedSource, Provider, TitleCandidate } from '../types';
import { readArchive, decodeText, parseJson } from './archive';
import { parseGeminiHtml } from './geminiHtml';
import { ImportError, LIMITS } from './limits';
import { normalizeMessage, normalizeTitle, type MessageInput } from './normalize';
import { digest, isObject, isoInstant, safeIdentifier, str, unixSeconds } from './text';

export interface ParseOptions { salt: string; sourceId: string; progress?: (value: ImportProgress) => void }
interface Accumulator {
  records: NormalizedRecord[];
  titles: TitleCandidate[];
  provider: Provider | null;
  skipped: number;
  warnings: Map<string, number>;
}

function warning(acc: Accumulator, code: string, count = 1): void { acc.warnings.set(code, (acc.warnings.get(code) ?? 0) + count); }
function provider(acc: Accumulator, value: Provider): void {
  if (acc.provider && acc.provider !== value) throw new ImportError('MIXED_ARCHIVE');
  acc.provider = value;
}

async function add(acc: Accumulator, input: MessageInput, salt: string): Promise<void> {
  if (acc.records.length >= LIMITS.records) throw new ImportError('RECORD_LIMIT');
  const record = await normalizeMessage(input, salt); acc.records.push(record);
  if (record.at === null && record.role === 'user') warning(acc, 'UNDATED_PROMPTS');
  if (record.truncated) warning(acc, 'TEXT_TRUNCATED');
  if (!input.messageId) warning(acc, 'FALLBACK_IDENTITIES');
}

async function title(acc: Accumulator, kind: Provider, conversationId: string | null, raw: unknown, salt: string): Promise<void> {
  if (conversationId && typeof raw === 'string') {
    const candidate = await normalizeTitle(kind, conversationId, raw, salt);
    if (candidate) acc.titles.push(candidate);
  }
}

function chatText(content: unknown): string {
  if (!isObject(content) || !['text','multimodal_text','text_audio','audio_transcription'].includes(String(content['content_type']))) return '';
  if (Array.isArray(content['parts'])) return content['parts'].filter((part): part is string => typeof part === 'string').join('\n');
  return content['content_type'] === 'audio_transcription' && typeof content['text'] === 'string' ? content['text'] : '';
}

async function chatgpt(array: unknown[], acc: Accumulator, salt: string): Promise<void> {
  provider(acc, 'chatgpt');
  for (const raw of array) {
    if (!isObject(raw) || !isObject(raw['mapping'])) { acc.skipped += 1; continue; }
    const conversationId = safeIdentifier(raw['id']) ?? safeIdentifier(raw['conversation_id']);
    const revision = unixSeconds(raw['update_time']);
    await title(acc, 'chatgpt', conversationId, raw['title'], salt);
    const mapping = raw['mapping'];
    for (const [nodeId, nodeRaw] of Object.entries(mapping)) {
      if (!isObject(nodeRaw) || !isObject(nodeRaw['message'])) continue;
      const message = nodeRaw['message']; const author = message['author']; const metadata = isObject(message['metadata']) ? message['metadata'] : {};
      const role = isObject(author) ? author['role'] : null;
      if (role !== 'user' && role !== 'assistant') continue;
      const content = message['content'];
      if (metadata['is_visually_hidden_from_conversation'] === true || metadata['is_user_system_message'] === true || metadata['is_contextual_answers_system_message'] === true || (isObject(content) && content['content_type'] === 'user_editable_context') || message['channel'] === 'analysis') { acc.skipped += 1; continue; }
      if (role === 'assistant' && typeof message['recipient'] === 'string' && !['all',''].includes(message['recipient'])) { acc.skipped += 1; continue; }
      const parent = str(nodeRaw['parent']);
      if (parent && !Object.prototype.hasOwnProperty.call(mapping, parent)) warning(acc, 'BROKEN_THREADING');
      const text = chatText(content);
      const attachment = isObject(content) && Array.isArray(content['parts']) && content['parts'].some(part => typeof part !== 'string');
      const model = safeIdentifier(metadata['model_slug']);
      await add(acc, { provider: 'chatgpt', conversationId, messageId: safeIdentifier(message['id']) ?? safeIdentifier(nodeId), role, at: unixSeconds(message['create_time']), messageRevision: unixSeconds(message['update_time']), conversationRevision: revision, text, attachment, model }, salt);
    }
  }
}

async function claude(array: unknown[], acc: Accumulator, salt: string): Promise<void> {
  provider(acc, 'claude');
  for (const raw of array) {
    if (!isObject(raw) || !Array.isArray(raw['chat_messages'])) { acc.skipped += 1; continue; }
    const conversationId = safeIdentifier(raw['uuid']);
    const revision = isoInstant(raw['updated_at']);
    await title(acc, 'claude', conversationId, raw['name'], salt);
    for (const item of raw['chat_messages']) {
      if (!isObject(item) || (item['sender'] !== 'human' && item['sender'] !== 'assistant')) { acc.skipped += 1; continue; }
      const blocks = Array.isArray(item['content']) ? item['content'].filter(isObject).filter(block => block['type'] === 'text' && typeof block['text'] === 'string') : [];
      const text = blocks.length > 0 ? blocks.map(block => String(block['text'])).join('\n') : typeof item['text'] === 'string' ? item['text'] : '';
      const attachment = (Array.isArray(item['attachments']) && item['attachments'].length > 0) || (Array.isArray(item['files']) && item['files'].length > 0);
      await add(acc, { provider: 'claude', conversationId, messageId: safeIdentifier(item['uuid']), role: item['sender'] === 'human' ? 'user' : 'assistant', at: isoInstant(item['created_at']), messageRevision: isoInstant(item['updated_at']), conversationRevision: revision, text, attachment, model: safeIdentifier(item['model']) }, salt);
    }
  }
}

export function geminiConversationId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'gemini.google.com' || url.port || url.username || url.password || url.search || url.hash) return null;
    return url.pathname.match(/^\/app\/([a-zA-Z0-9_-]+)\/?$/)?.[1] ?? null;
  } catch { return null; }
}

function isGeminiActivity(raw: Record<string, unknown>): boolean {
  const names = [raw['header'], ...(Array.isArray(raw['products']) ? raw['products'] : [])];
  return names.some(name => typeof name === 'string' && /^(?:Gemini(?: Apps)?|Bard)$/i.test(name.trim()));
}

async function gemini(array: unknown[], acc: Accumulator, salt: string): Promise<void> {
  provider(acc, 'gemini');
  for (const raw of array) {
    if (!isObject(raw) || !isGeminiActivity(raw)) { acc.skipped += 1; warning(acc, 'UNRELATED_ACTIVITY'); continue; }
    if (typeof raw['title'] !== 'string' || !raw['title'].startsWith('Prompted ')) { acc.skipped += 1; warning(acc, 'UNSUPPORTED_ACTIVITY'); continue; }
    await add(acc, { provider: 'gemini', conversationId: geminiConversationId(raw['titleUrl']), messageId: null, role: 'user', at: isoInstant(raw['time']), text: raw['title'].slice('Prompted '.length), attachment: Array.isArray(raw['attachments']) && raw['attachments'].length > 0 }, salt);
  }
}

async function parseMember(name: string, bytes: Uint8Array, acc: Accumulator, salt: string): Promise<void> {
  const text = decodeText(bytes);
  if (/\.jsonl$/i.test(name)) throw new ImportError('CLAUDE_CODE_UNSUPPORTED');
  if (/\.html?$/i.test(name) || text.trimStart().startsWith('<')) {
    const result = parseGeminiHtml(text); provider(acc, 'gemini'); acc.skipped += result.skipped;
    if (result.skipped) warning(acc, 'UNSUPPORTED_ACTIVITY', result.skipped);
    for (const item of result.activities) await add(acc, { provider: 'gemini', conversationId: geminiConversationId(item.titleUrl), messageId: null, role: 'user', at: item.time, text: item.title.slice('Prompted '.length) }, salt);
    return;
  }
  const parsed = parseJson(text);
  if (!Array.isArray(parsed)) {
    if (isObject(parsed) && ('sessionId' in parsed || 'parentUuid' in parsed)) throw new ImportError('CLAUDE_CODE_UNSUPPORTED');
    throw new ImportError('UNKNOWN_FILE');
  }
  if (parsed.length === 0) {
    if (/my ?activity\.json$/i.test(name)) { provider(acc, 'gemini'); warning(acc, 'EMPTY_EXPORT'); return; }
    throw new ImportError('EMPTY_AMBIGUOUS');
  }
  const probes = parsed.filter(isObject);
  const kinds = new Set<Provider>();
  if (probes.some(item => isObject(item['mapping']))) kinds.add('chatgpt');
  if (probes.some(item => Array.isArray(item['chat_messages']))) kinds.add('claude');
  if (probes.some(isGeminiActivity)) kinds.add('gemini');
  if (kinds.size !== 1) throw new ImportError(kinds.size > 1 ? 'AMBIGUOUS_FILE' : 'UNKNOWN_FILE');
  if (kinds.has('chatgpt')) await chatgpt(parsed, acc, salt);
  else if (kinds.has('claude')) await claude(parsed, acc, salt);
  else await gemini(parsed, acc, salt);
}

export async function parseFile(file: Pick<File, 'name' | 'size' | 'arrayBuffer'> & { slice?: File['slice'] }, options: ParseOptions): Promise<ParsedSource & { inputBytes: number; expandedBytes: number }> {
  if (file.size > LIMITS.archiveBytes) throw new ImportError('FILE_TOO_LARGE');
  if (/\.jsonl$/i.test(file.name)) throw new ImportError('CLAUDE_CODE_UNSUPPORTED');
  options.progress?.({ stage: 'checking', filename: file.name, current: 0, total: file.size });
  if (file.size > LIMITS.memberBytes) {
    if (file.slice) {
      const prefix = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      if (prefix[0] !== 0x50 || prefix[1] !== 0x4b) throw new ImportError('FILE_TOO_LARGE');
    } else if (!/\.zip$/i.test(file.name)) throw new ImportError('FILE_TOO_LARGE');
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length !== file.size) throw new ImportError('READ_FAILED');
  const fileDigest = await digest(bytes);
  const acc: Accumulator = { records: [], titles: [], provider: null, skipped: 0, warnings: new Map() };
  let expandedBytes = 0;
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) {
    for await (const member of readArchive(bytes)) {
      expandedBytes += member.bytes.length;
      options.progress?.({ stage: 'reading', filename: file.name, current: expandedBytes, total: 0 });
      await parseMember(member.name, member.bytes, acc, options.salt);
    }
  } else {
    expandedBytes = bytes.length;
    options.progress?.({ stage: 'reading', filename: file.name, current: 0, total: bytes.length });
    await parseMember(file.name, bytes, acc, options.salt);
  }
  if (!acc.provider) throw new ImportError('UNKNOWN_FILE');
  const warnings: Diagnostic[] = [...acc.warnings].map(([code, count]) => ({ code, count }));
  return {
    fileDigest, records: acc.records, titles: acc.titles, inputBytes: file.size, expandedBytes,
    report: { id: options.sourceId, name: file.name, provider: acc.provider, userMessages: acc.records.filter(record => record.role === 'user').length, skipped: acc.skipped, duplicates: 0, warnings },
  };
}
