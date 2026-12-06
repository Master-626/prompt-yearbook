import type { ThemeId } from '../types';
import { boundedText } from './text';

export const LEXICON_VERSION = 1;
const GROUPS: { theme: Exclude<ThemeId, 'other'>; terms: string[] }[] = [
  { theme: 'coding', terms: ['code','python','javascript','debug','sql','código','programar','depurar','编程','代码','调试','程式','程式碼','除錯','コード','プログラミング','デバッグ'] },
  { theme: 'writing', terms: ['story','poem','rewrite','essay','cuento','poema','reescribir','故事','诗歌','改写','詩歌','改寫','物語','詩','書き直し'] },
  { theme: 'learning', terms: ['explain','learn','lesson','practice','explicar','aprender','lección','解释','学习','练习','解釋','學習','練習','説明','学習'] },
  { theme: 'planning', terms: ['plan','schedule','itinerary','checklist','horario','itinerario','计划','日程','清单','計畫','行程','清單','計画','予定','チェックリスト'] },
  { theme: 'design', terms: ['layout','typography','palette','poster','diseño','tipografía','cartel','排版','字体','海报','字體','海報','レイアウト','書体','ポスター'] },
  { theme: 'play', terms: ['puzzle','game','riddle','chess','juego','acertijo','ajedrez','游戏','谜题','象棋','遊戲','謎題','ゲーム','パズル','なぞなぞ'] },
  { theme: 'cooking', terms: ['recipe','bake','soup','bread','receta','hornear','sopa','食谱','烘焙','面包','食譜','麵包','レシピ','パン','スープ'] },
];

export const LEXICON = GROUPS.flatMap(group => [...new Set(group.terms.map(t => t.normalize('NFKC').toLowerCase()))].map(term => ({ term, theme: group.theme })));
export const TERM_ORDER = new Map(LEXICON.map((entry, index) => [entry.term, index]));
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function analyzeText(raw: string): { theme: ThemeId; terms: string[]; readable: boolean; truncated: boolean } {
  const bounded = boundedText(raw);
  const text = bounded.text.normalize('NFKC').toLowerCase()
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/(?:https?:\/\/|www\.)\S+/giu, ' ')
    .replace(/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/gu, ' ')
    .replace(/(?:[a-z]:\\|\/)[\w./\\-]+/giu, ' ')
    .replace(/\b(?:sk-|api[_-]?key[:=]\s*)[a-z0-9_-]{8,}/giu, ' ');
  const matches: { start: number; end: number; index: number; term: string; theme: ThemeId }[] = [];
  for (const [index, entry] of LEXICON.entries()) {
    const pattern = cjk.test(entry.term) ? escape(entry.term) : `(?<![\\p{L}\\p{N}_])${escape(entry.term)}(?![\\p{L}\\p{N}_])`;
    const regex = new RegExp(pattern, 'gu');
    for (const match of text.matchAll(regex)) {
      const start = match.index;
      matches.push({ start, end: start + entry.term.length, index, ...entry });
    }
  }
  // Prefer the longest phrase at each overlapping position, then lexicon order.
  matches.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start) || a.index - b.index);
  const terms = new Set<string>(); let end = -1;
  for (const match of matches) {
    if (match.start < end) continue;
    terms.add(match.term); end = match.end;
  }
  let theme: ThemeId = 'other'; let best = 0;
  for (const group of GROUPS) {
    const score = LEXICON.filter(entry => entry.theme === group.theme && terms.has(entry.term)).length;
    if (score > best) { best = score; theme = group.theme; }
  }
  return { theme, terms: [...terms].sort((a, b) => (TERM_ORDER.get(a) ?? 0) - (TERM_ORDER.get(b) ?? 0)), readable: raw.trim().length > 0, truncated: bounded.truncated };
}
