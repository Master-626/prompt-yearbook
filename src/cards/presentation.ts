import type { Locale, ThemeStat, YearSummary } from '../types';
import { number, t, type MessageKey } from '../i18n';

export const cardNameKeys: readonly MessageKey[] = ['cardCover', 'cardVolume', 'cardClock', 'cardStreak', 'cardThemes', 'cardTools', 'cardSignature', 'cardClosing'];
export const providerNames = { chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini' } as const;
export function visibleThemes(summary: YearSummary): ThemeStat[] {
  const top = summary.themes.filter(theme => theme.id !== 'other' && theme.count >= 3).sort((a, b) => b.count - a.count).slice(0, 3);
  const rest = summary.userMessages - top.reduce((sum, theme) => sum + theme.count, 0);
  return rest > 0 ? [...top, { id: 'other', count: rest }] : top;
}
export function signatureEvidence(summary: YearSummary, locale: Locale): [string, string] {
  const theme = visibleThemes(summary).find(row => row.id !== 'other');
  return [
    theme ? t(locale, 'evidenceTheme', { count: number(locale, theme.count), theme: t(locale, `theme_${theme.id}`) }) : t(locale, 'evidencePrompts', { count: number(locale, summary.userMessages) }),
    summary.longestStreak ? t(locale, 'evidenceStreak', { count: number(locale, summary.longestStreak.days) }) : t(locale, 'evidenceProviders', { count: summary.providers.filter(provider => provider.userMessages > 0).length }),
  ];
}
export function hourRange(hour: number): string { const h = String(hour).padStart(2, '0'); return `${h}:00–${h}:59`; }
export function percent(locale: Locale, value: number): string { return new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value); }
