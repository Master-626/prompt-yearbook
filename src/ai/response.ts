import { z } from 'zod';
import type { AiNote, AiProvider, Locale } from '../types';
import { AiError } from './errors';
import { graphemeCount, hasUnsafeOutput } from './privacy';
import { outputLimits } from './prompt';

const noteSchema = z.object({
  headline: z.string(), note: z.string(),
  comments: z.object({ volume: z.string(), rhythm: z.string(), themes: z.string() }).strict(),
}).strict();

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new AiError('invalid_response');
  return value as Record<string, unknown>;
}

export function extractProviderText(provider: AiProvider, value: unknown): string {
  const data = object(value);
  if (provider === 'anthropic') {
    if (data.stop_reason !== 'end_turn' || !Array.isArray(data.content)) throw new AiError('invalid_response');
    const blocks = data.content.map(object);
    if (blocks.some(block => !['text', 'thinking', 'redacted_thinking'].includes(String(block.type)))) throw new AiError('invalid_response');
    const text = blocks.filter(block => block.type === 'text').map(block => {
      if (typeof block.text !== 'string') throw new AiError('invalid_response');
      return block.text;
    }).join('');
    if (!text.trim()) throw new AiError('invalid_response');
    return text;
  }
  if (provider === 'gemini') {
    if (!Array.isArray(data.candidates) || data.candidates.length === 0) throw new AiError('invalid_response');
    const candidate = object(data.candidates[0]);
    if (candidate.finishReason !== 'STOP') throw new AiError('invalid_response');
    const content = object(candidate.content);
    if (!Array.isArray(content.parts)) throw new AiError('invalid_response');
    const parts = content.parts.map(object);
    if (parts.some(part => part.functionCall || part.executableCode || part.codeExecutionResult)) throw new AiError('invalid_response');
    const text = parts.filter(part => part.thought !== true && typeof part.text === 'string').map(part => String(part.text)).join('');
    if (!text.trim()) throw new AiError('invalid_response');
    return text;
  }
  if (!Array.isArray(data.choices) || data.choices.length === 0) throw new AiError('invalid_response');
  const choice = object(data.choices[0]);
  const message = object(choice.message);
  if (choice.finish_reason !== 'stop' || typeof message.content !== 'string' || !message.content.trim()
    || message.refusal || message.function_call || (Array.isArray(message.tool_calls) && message.tool_calls.length > 0)) {
    throw new AiError('invalid_response');
  }
  return message.content;
}

export function validateAiNote(text: string, locale: Locale, summaryRevision: number, approvedTitles: readonly string[]): AiNote {
  let value: unknown;
  try { value = JSON.parse(text.trim()); } catch { throw new AiError('invalid_response'); }
  const parsed = noteSchema.safeParse(value);
  if (!parsed.success) throw new AiError('invalid_response');
  const note = parsed.data;
  const limits = outputLimits(locale);
  const normalizeTitle = (value: string) => value.normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase();
  const protectedTitles = approvedTitles.map(normalizeTitle).filter(Boolean);
  const values: [string, number][] = [[note.headline, limits.headline], [note.note, limits.note],
    [note.comments.volume, limits.comment], [note.comments.rhythm, limits.comment], [note.comments.themes, limits.comment]];
  for (const [valueText, max] of values) {
    if (valueText !== valueText.trim() || !valueText || graphemeCount(valueText) > max || hasUnsafeOutput(valueText)
      || protectedTitles.some(title => normalizeTitle(valueText).includes(title))) throw new AiError('invalid_response');
  }
  return { ...note, titleCount: approvedTitles.length, summaryRevision, locale };
}
