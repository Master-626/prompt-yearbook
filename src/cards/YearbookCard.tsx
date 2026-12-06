import { useId, type CSSProperties } from 'react';
import type { AiNote, Locale, YearSummary } from '../types';
import { dateRange, formatDate, number, t, type MessageKey } from '../i18n';

import { cardNameKeys, hourRange, percent, providerNames, signatureEvidence, visibleThemes } from './presentation';
const hookKeys: readonly MessageKey[] = ['coverHook', 'volumeHook', 'clockHook', 'streakHook', 'themesHook', 'toolsHook', 'signatureHook', 'closingHook'];
function countStyle(value: number): CSSProperties {
  return { fontSize: value > 999999 ? 60 : value > 99999 ? 60 : value > 9999 ? 76 : 96 };
}
function largeCount(locale: Locale, value: number): string {
  return value > 999999 ? new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value) : number(locale, value);
}
function panelNumberSize(locale: Locale, value: number): CSSProperties {
  const length = largeCount(locale, value).length;
  return { fontSize: length > 6 ? 20 : length > 4 ? 26 : 32 };
}
function dateAt(start: string, offset: number): string {
  const date = new Date(`${start}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10);
}

export interface YearbookCardProps { summary: YearSummary; locale: Locale; index: number; aiNote?: AiNote | null; exportMode?: boolean }

/** Fixed logical artboard. The reader scales its wrapper; export keeps this at 360 × 640. */
export function YearbookCard({ summary: s, locale, index, aiNote, exportMode = false }: YearbookCardProps) {
  const headingId = useId();
  const names = cardNameKeys[index] ?? 'cardCover';
  const hook = hookKeys[index] ?? 'coverHook';
  const providers = s.providers.filter(provider => provider.userMessages > 0).sort((a, b) => b.userMessages - a.userMessages);
  const themes = visibleThemes(s);
  const topTheme = themes.find(theme => theme.id !== 'other');
  const period = s.period === 'all' ? t(locale, 'allYears') : s.period;
  const note = aiNote && aiNote.summaryRevision === s.revision && aiNote.locale === locale ? aiNote : null;
  const comment = index === 1 ? note?.comments.volume : index === 2 ? note?.comments.rhythm : index === 4 ? note?.comments.themes : undefined;
  const [evidence1, evidence2] = signatureEvidence(s, locale);
  const maxHour = Math.max(1, ...s.hourCounts);
  const modelLabels = Array.from(new Set(s.models.map(model => model.recognized ? model.label : t(locale, 'unknownModel'))));
  const streak = s.longestStreak;
  const stamps: (string | null)[] = !streak ? [] : streak.days <= 14 ? Array.from({ length: streak.days }, (_, day) => dateAt(streak.start, day)) : [...Array.from({ length: 6 }, (_, day) => dateAt(streak.start, day)), null, ...Array.from({ length: 7 }, (_, day) => dateAt(streak.end, day - 6))];

  return <article className={`yearbook-card card-${index} ${exportMode ? 'export-mode' : ''}`} lang={locale} data-yearbook-card data-card-index={index} data-export-mode={exportMode ? 'true' : undefined} aria-labelledby={headingId}>
    <div className="binding-rule" aria-hidden="true" />
    <header className="card-running-head"><span>{s.isDemo ? t(locale, 'sampleBadge') : 'PROMPT YEARBOOK'}</span><span>{String(index + 1).padStart(2, '0')} / 08</span></header>
    <h2 id={headingId} className="card-hook" data-fit>{t(locale, hook)}</h2>
    {index === 0 && <>
      <div className={`cover-year ${s.period === 'all' ? 'all-period' : ''}`} data-fit>{period}</div>
      <span className="cover-edition-mark" aria-hidden="true">PY / {s.period === 'all' ? 'ALL' : s.period.slice(-2)}</span>
      <div className="accession-panel"><div><strong style={s.userMessages > 9999 ? { fontSize: 30 } : undefined}>{largeCount(locale, s.userMessages)}</strong><span>{t(locale, 'promptsLabel')}</span></div><div><strong>{providers.length}</strong><span>{t(locale, 'sourcesLabel')}</span></div></div>
      <div className="cover-span"><span className="small-label">{t(locale, 'importedSpan')}</span><p data-fit>{s.firstDate && s.lastDate ? dateRange(locale, s.firstDate, s.lastDate, s.period === 'all') : t(locale, 'datesUnavailable')}</p></div>
    </>}
    {index === 1 && <>
      <div className="ledger-slips" aria-hidden="true"><i /><i /></div>
      <div className="card-big-count volume-number" style={countStyle(s.userMessages)}>{largeCount(locale, s.userMessages)}</div>
      <div className="volume-unit small-label">{t(locale, 'userMessages')}</div>
      {s.userMessages > 999999 && <div className="full-count">{number(locale, s.userMessages)}</div>}
      {comment && <p className="card-comment volume-comment" data-fit>{comment}</p>}
      <dl className="volume-ledger">
        <div><dt>{t(locale, s.conversationCoverage === 'complete' ? 'conversationCount' : 'knownConversations')}</dt><dd>{s.conversationCoverage === 'unavailable' ? '—' : number(locale, s.knownConversations)}</dd></div>
        <div><dt>{t(locale, 'activeDays')}</dt><dd>{s.timeCoverage === 'unavailable' ? '—' : number(locale, s.activeDays)}</dd></div>
        <div><dt>{t(locale, 'datedPrompts')}</dt><dd>{number(locale, s.datedUserMessages)}</dd></div>
      </dl>
      {s.unthreadedUserMessages > 0 && <p className="volume-caveat" data-fit>{t(locale, s.conversationCoverage === 'unavailable' ? 'conversationUnavailable' : 'ungroupedCard', { count: number(locale, s.unthreadedUserMessages) })}</p>}
    </>}
    {index === 2 && <>
      {s.peakHour !== null && s.datedUserMessages > 0 ? <>
        <div className="clock-hero">{hourRange(s.peakHour)}</div>
        {comment && <p className="card-comment clock-comment" data-fit>{comment}</p>}
        <div className="hour-chart" role="img" aria-label={s.hourCounts.map((count, hour) => `${hour}:00 ${count}`).join(', ')}>
          {s.hourCounts.map((count, hour) => <div className={`hour-column ${hour === s.peakHour ? 'is-peak' : ''}`} key={hour}>
            {hour === s.peakHour && <span className="peak-number">{number(locale, count)}</span>}
            <span className="hour-bar" style={{ height: `${count / maxHour * 90}px` }} />
            {hour % 6 === 0 && <span className="hour-tick">{String(hour).padStart(2, '0')}</span>}
          </div>)}
        </div>
        <div className="night-summary"><strong style={s.lateNightMessages > 9999 ? { fontSize: 18 } : undefined}>{t(locale, s.lateNightMessages === 1 ? 'lateNightOne' : 'lateNightCount', { count: number(locale, s.lateNightMessages) })}</strong><span>{t(locale, 'percentDated', { percent: percent(locale, s.lateNightShare ?? 0) })}</span><span className="clock-zone">00:00–04:59 · {s.timeZone}</span></div>
        {s.busiestDay && <p className="busiest-line" data-fit>{t(locale, 'busiestDay')}: {formatDate(locale, s.busiestDay.date, s.period === 'all')} · {number(locale, s.busiestDay.count)}</p>}
      </> : <div className="missing-panel"><strong>{t(locale, 'noTime')}</strong><p>{t(locale, 'timeMissing')}</p></div>}
    </>}
    {index === 3 && <>
      {streak ? <>
        <div className="card-big-count streak-number" style={countStyle(streak.days)}>{number(locale, streak.days)}</div>
        <span className="streak-unit small-label">{t(locale, streak.days === 1 ? 'dayInRow' : 'daysInRow')}</span>
        <div className="streak-range" data-fit>{dateRange(locale, streak.start, streak.end, s.period === 'all')}</div>
        <div className="date-stamps" aria-label={dateRange(locale, streak.start, streak.end, true)}>{stamps.map((date, position) => <span key={date ?? `gap-${position}`} className={date ? 'date-stamp' : 'date-gap'}>{date ? Number(date.slice(-2)) : '…'}</span>)}</div>
        <div className="streak-afterword"><span className="attendance-rule" aria-hidden="true" /><p>{streak.days === 1 ? t(locale, 'singleDay') : t(locale, 'activeSpan', { count: number(locale, s.activeDays) })}</p></div>
      </> : <div className="missing-panel"><strong>{t(locale, 'noStreak')}</strong><p>{t(locale, 'timeMissing')}</p></div>}
    </>}
    {index === 4 && <>
      <div className={`theme-hero ${!topTheme ? 'theme-fallback' : ''}`} data-fit>{topTheme ? t(locale, `theme_${topTheme.id}`) : t(locale, 'everything')}</div>
      {comment && <p className="card-comment theme-comment" data-fit>{comment}</p>}
      <div className="theme-rows">{themes.map((theme, position) => <div className={`theme-row theme-row-${position}`} key={theme.id}>
        <div className="theme-row-label"><span>{theme.id === 'other' ? t(locale, 'otherTheme') : t(locale, `theme_${theme.id}`)}</span><strong>{number(locale, theme.count)}</strong></div>
        <div className="theme-track"><span style={{ width: `${s.userMessages ? theme.count / s.userMessages * 100 : 0}%` }} /></div>
      </div>)}</div>
      <p className="theme-explanation">{!topTheme ? t(locale, 'readableCoverage', { count: number(locale, s.readableUserMessages) }) : t(locale, 'themesApprox')}</p>
    </>}
    {index === 5 && <>
      <div className="tools-number">{providers.length}</div><div className="tools-unit small-label">{t(locale, providers.length === 1 ? 'sourceInBook' : 'sourcesInBook')}</div>
      <div className="provider-slips">{providers.map(provider => <div className={`provider-slip provider-${provider.provider}`} key={provider.provider}>
        <span className="provider-swatch" aria-hidden="true" /><span>{providerNames[provider.provider]}</span><strong>{number(locale, provider.userMessages)}<small>{percent(locale, provider.userMessages / s.userMessages)}</small></strong>
      </div>)}</div>
      <div className="model-panel" data-fit>{s.labeledAssistantMessages > 0 ? <>
        <strong>{t(locale, 'modelsFound', { count: s.distinctRecordedModels })}</strong>
        <span>{t(locale, 'modelsLabeled', { labeled: number(locale, s.labeledAssistantMessages), total: number(locale, s.observedAssistantMessages) })}</span>
        <span className="model-names">{modelLabels.slice(0, 3).join(' · ')}{modelLabels.length > 3 ? ` · ${t(locale, 'more', { count: modelLabels.length - 3 })}` : ''}</span>
      </> : <p>{t(locale, 'modelsMissing')}</p>}</div>
    </>}
    {index === 6 && <>
      <div className="bookplate" aria-hidden="true"><span /><span /><span /><span /></div>
      <div className="signature-title" data-fit>{note?.headline ?? t(locale, `signature_${s.signature}`)}</div>
      <p className="signature-note" data-fit>{note?.note ?? t(locale, `note_${s.signature}`)}</p>
      <div className="signature-evidence"><p data-fit>{evidence1}</p><p data-fit>{evidence2}</p></div>
      <p className="signature-provenance" data-fit>{note ? t(locale, note.titleCount ? 'aiTitlesProvenance' : 'aiProvenance', { count: note.titleCount }) : t(locale, 'localProvenance')}</p>
    </>}
    {index === 7 && <>
      <div className="colophon-rule" aria-hidden="true" />
      <div className="closing-panels">
        <div><strong style={panelNumberSize(locale, s.userMessages)}>{largeCount(locale, s.userMessages)}</strong><span>{t(locale, 'promptsLabel')}</span></div>
        <div><strong className={s.timeCoverage === 'unavailable' ? 'missing-value' : ''} style={s.timeCoverage === 'unavailable' ? undefined : panelNumberSize(locale, s.activeDays)}>{s.timeCoverage === 'unavailable' ? t(locale, 'unavailable') : number(locale, s.activeDays)}</strong><span>{t(locale, 'activeDays')}</span></div>
        <div><strong className={!streak ? 'missing-value' : ''} style={streak ? panelNumberSize(locale, streak.days) : undefined}>{streak ? number(locale, streak.days) : t(locale, 'unavailable')}</strong><span>{t(locale, 'longestStreak')}</span></div>
      </div>
      <div className="closing-meta">{period}{topTheme ? ` · ${t(locale, `theme_${topTheme.id}`)}` : ''}</div>
      <div className="closing-brand"><strong>Prompt Yearbook</strong><span>master-626.github.io/<br />prompt-yearbook/</span></div>
    </>}
    <footer className="card-footer"><div><strong>Prompt Yearbook</strong><span>{t(locale, 'fromFiles')}</span>{comment && <span>{t(locale, 'aiComment')}</span>}</div><span className="folio" aria-label={t(locale, names)}>{String(index + 1).padStart(2, '0')}</span></footer>
  </article>;
}

export default YearbookCard;
