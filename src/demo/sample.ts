import type { ParsedSource, Provider, ThemeId } from '../types';
import { normalizeMessage, normalizeTitle } from '../core/normalize';

interface Group { id: string; provider: Provider; conversation: string | null; title: string | null; dates: [string, string[]][]; theme: ThemeId; model: string | null }
const GROUPS: Group[] = [
  { id: 'a', provider: 'chatgpt', conversation: 'demo-c01', title: 'Build a paper kite calculator', dates: [['2026-01-01',['00:20','09:00','09:05']],['2026-01-02',['09:00','09:05']]], theme: 'coding', model: 'demo-model-a' },
  { id: 'b', provider: 'claude', conversation: 'demo-c02', title: 'Write a tiny moon-garden tale', dates: [['2026-01-02',['15:00','15:05']],['2026-01-03',['01:15','13:00','13:05']]], theme: 'writing', model: 'demo-model-c' },
  { id: 'c', provider: 'gemini', conversation: null, title: null, dates: [['2026-01-04',['08:00','08:05','20:00','20:05']]], theme: 'learning', model: null },
  { id: 'd', provider: 'chatgpt', conversation: 'demo-c04', title: 'Make a pixel weather widget', dates: [['2026-01-05',['09:00','09:05','09:10','09:15','09:20']]], theme: 'coding', model: 'demo-model-a' },
  { id: 'e', provider: 'claude', conversation: 'demo-c05', title: 'Learn why rainbows curve', dates: [['2026-03-13',['02:00','02:05','10:00','10:05','10:10']]], theme: 'learning', model: 'demo-model-c' },
  { id: 'f', provider: 'gemini', conversation: null, title: null, dates: [['2026-09-11',['00:10','00:20','12:00','12:05','12:10','12:15']]], theme: 'writing', model: null },
  { id: 'g', provider: 'gemini', conversation: null, title: null, dates: [['2026-09-11',['18:00','18:05']]], theme: 'planning', model: null },
  { id: 'h', provider: 'chatgpt', conversation: 'demo-c07', title: 'Build a cardboard planetarium', dates: [['2026-12-01',['10:00','10:05','10:10','10:15','14:00','14:05','14:10','14:15']]], theme: 'coding', model: 'demo-model-b' },
  { id: 'i', provider: 'claude', conversation: 'demo-c08', title: 'A paper-lantern timer workshop', dates: [['2026-12-01',['03:00','03:05','11:00','11:05','11:10','11:15','11:20','11:25']]], theme: 'coding', model: null },
  { id: 'j', provider: 'chatgpt', conversation: 'demo-c10', title: 'A tiny snowflake maker', dates: [['2025-12-30',['09:00','09:05']],['2025-12-31',['09:00']]], theme: 'coding', model: 'demo-model-a' },
  { id: 'k', provider: 'claude', conversation: 'demo-c11', title: 'Write a winter postcard', dates: [['2025-12-31',['00:05','13:00']]], theme: 'writing', model: 'demo-model-c' },
];
const TEXT: Partial<Record<ThemeId, string>> = { coding: 'code a tiny paper machine', writing: 'story about a moon garden', learning: 'explain why a rainbow curves', planning: 'plan a pretend museum visit' };

export async function buildSample(salt: string): Promise<ParsedSource[]> {
  const sources = new Map<Provider, ParsedSource>();
  for (const group of GROUPS) {
    let source = sources.get(group.provider);
    if (!source) { source = { report: { id: `demo-${group.provider}`, name: 'Synthetic demo', provider: group.provider, userMessages: 0, skipped: 0, duplicates: 0, warnings: [] }, fileDigest: `synthetic-demo-v1-${group.provider}`, records: [], titles: [] }; sources.set(group.provider, source); }
    if (group.conversation && group.title) { const title = await normalizeTitle(group.provider, group.conversation, group.title, salt); if (title) source.titles.push(title); }
    let position = 0;
    for (const [date, times] of group.dates) for (const time of times) {
      position += 1; const id = `demo-${group.id}-${String(position).padStart(2, '0')}`; const at = Date.parse(`${date}T${time}:00Z`);
      source.records.push(await normalizeMessage({ provider: group.provider, conversationId: group.conversation, messageId: id, role: 'user', at, text: TEXT[group.theme] ?? '' }, salt));
      source.report.userMessages += 1;
      if (group.provider !== 'gemini') source.records.push(await normalizeMessage({ provider: group.provider, conversationId: group.conversation, messageId: `${id}-reply`, role: 'assistant', at: at + 60_000, text: 'Synthetic demonstration reply.', model: group.model }, salt));
    }
  }
  return [...sources.values()];
}
