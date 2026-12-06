import { z } from 'zod';
import { LOCALES, PROVIDERS, THEMES, type Locale, type TitleCandidate, type YearSummary } from '../types';
import { AiError } from './errors';
import { safeTitleText, titleCandidateIsSafe } from './privacy';

const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const aiPayloadSchema = z.object({
  schema_version: z.literal(1),
  locale: z.enum(LOCALES),
  period: z.string().regex(/^(?:\d{4}|all)$/),
  metrics: z.object({
    user_messages: count,
    identified_conversations: count,
    conversation_coverage: z.enum(['complete', 'partial', 'unavailable']),
    ungrouped_user_messages: count,
    dated_user_messages: count,
    active_days: count.nullable(),
    longest_streak_days: count.nullable(),
    late_night_share_percent: z.number().int().min(0).max(100).nullable(),
  }).strict(),
  themes: z.array(z.object({ id: z.enum(THEMES), user_messages: count }).strict()).min(1).max(4),
  providers: z.array(z.object({ id: z.enum(PROVIDERS), user_messages: count }).strict()).min(1).max(3),
  approved_titles: z.array(z.string()).max(3),
}).strict();
export type AiPayload = z.infer<typeof aiPayloadSchema>;

export function utf8Bytes(text: string): number { return new TextEncoder().encode(text).byteLength; }

export function getTitleCandidates(summary: YearSummary): TitleCandidate[] {
  // The analysis worker has already sorted by selected message count and checked body digests.
  const seen = new Set<string>();
  return summary.titleCandidates.filter(candidate => {
    if (!titleCandidateIsSafe(candidate) || seen.has(candidate.id)) return false;
    seen.add(candidate.id);
    return true;
  }).slice(0, 6);
}

export function validatePayload(value: unknown): AiPayload {
  const parsed = aiPayloadSchema.safeParse(value);
  if (!parsed.success) throw new AiError('invalid_payload');
  const data = parsed.data;
  if (data.approved_titles.some(title => !safeTitleText(title))) throw new AiError('unsafe_title');
  const m = data.metrics;
  if (m.user_messages === 0 || m.dated_user_messages > m.user_messages
    || m.identified_conversations > m.user_messages || m.ungrouped_user_messages > m.user_messages
    || new Set(data.themes.map(row => row.id)).size !== data.themes.length
    || new Set(data.providers.map(row => row.id)).size !== data.providers.length
    || data.themes.reduce((sum, row) => sum + row.user_messages, 0) !== m.user_messages
    || data.providers.reduce((sum, row) => sum + row.user_messages, 0) !== m.user_messages) {
    throw new AiError('invalid_payload');
  }
  if (utf8Bytes(JSON.stringify(data)) > 8 * 1024) throw new AiError('request_too_large');
  return data;
}

export function buildAiPayload(summary: YearSummary, locale: Locale, selectedTitleIds: readonly string[] = []): AiPayload {
  if (selectedTitleIds.length > 3 || new Set(selectedTitleIds).size !== selectedTitleIds.length) throw new AiError('unsafe_title');
  const candidates = new Map(getTitleCandidates(summary).map(candidate => [candidate.id, candidate]));
  const titles = selectedTitleIds.map(id => {
    const candidate = candidates.get(id);
    if (!candidate || !titleCandidateIsSafe(candidate)) throw new AiError('unsafe_title');
    return candidate.text;
  });
  if (summary.themes.reduce((sum, row) => sum + row.count, 0) !== summary.userMessages) throw new AiError('invalid_payload');
  const top = summary.themes.filter(row => row.id !== 'other' && row.count >= 3)
    .sort((a, b) => b.count - a.count || THEMES.indexOf(a.id) - THEMES.indexOf(b.id)).slice(0, 3);
  const dated = summary.datedUserMessages > 0;
  const payload: AiPayload = {
    schema_version: 1,
    locale,
    period: summary.period,
    metrics: {
      user_messages: summary.userMessages,
      identified_conversations: summary.knownConversations,
      conversation_coverage: summary.conversationCoverage,
      ungrouped_user_messages: summary.unthreadedUserMessages,
      dated_user_messages: summary.datedUserMessages,
      active_days: dated ? summary.activeDays : null,
      longest_streak_days: dated ? summary.longestStreak?.days ?? 0 : null,
      late_night_share_percent: dated && summary.lateNightShare !== null ? Math.round(summary.lateNightShare * 100) : null,
    },
    themes: [
      ...top.map(row => ({ id: row.id, user_messages: row.count })),
      { id: 'other', user_messages: summary.userMessages - top.reduce((sum, row) => sum + row.count, 0) },
    ],
    providers: PROVIDERS.flatMap(provider => {
      const row = summary.providers.find(item => item.provider === provider);
      return row && row.userMessages > 0 ? [{ id: provider, user_messages: row.userMessages }] : [];
    }),
    approved_titles: titles,
  };
  return validatePayload(payload);
}
