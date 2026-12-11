import type { AiNote, ImportFailure, Locale, SourceReport, YearSummary } from '../types';
import { dateRange, formatDate, number, quantity, t, type MessageKey } from '../i18n';
import { hourRange, percent, providerNames, signatureEvidence, visibleThemes } from '../cards/presentation';
import { diagnosticCopy, errorCopy } from './diagnostics';
import { Icon } from './Icon';
import { downloadBlob, exportHourlyCsv } from '../export';

export function Coverage({ summary: s, locale }: { summary: YearSummary; locale: Locale }) {
  const skipped = s.sources.reduce((sum, source) => sum + source.skipped, 0);
  return <section className="coverage-note"><h3>{t(locale, 'coverageTitle')}</h3><p>{t(locale, s.conversationCoverage === 'complete' && s.timeCoverage === 'complete' ? 'coverageComplete' : 'coveragePartial')}</p>
    {s.unthreadedUserMessages > 0 && <p>{t(locale, 'coverageUngrouped', { count: number(locale, s.unthreadedUserMessages) })}</p>}
    {s.undatedExcluded > 0 && <p>{t(locale, 'coverageUndated', { count: number(locale, s.undatedExcluded) })}</p>}
    {s.undatedIncluded > 0 && <p>{t(locale, 'coverageUndatedIncluded', { count: number(locale, s.undatedIncluded) })}</p>}
    {skipped > 0 && <p>{t(locale, 'coverageSkipped', { count: number(locale, skipped) })}</p>}
  </section>;
}

export function SourceList({ sources, failures, locale, onRemove }: { sources: SourceReport[]; failures: ImportFailure[]; locale: Locale; onRemove: (id: string) => void }) {
  return <div className="source-list-block">
    <h3>{t(locale, 'importedSources')}</h3>
    {!sources.length && <p className="muted">{t(locale, 'noSources')}</p>}
    <ul className="source-list">{sources.map(source => <li key={source.id}>
      <span className={`source-file-mark provider-${source.provider}`} aria-hidden="true"><Icon name="book" /></span>
      <div className="source-file-content"><strong className="filename">{source.name}</strong><span>{providerNames[source.provider]} · {quantity(locale, 'prompts', source.userMessages)}</span>
        {(source.duplicates > 0 || source.skipped > 0) && <small>{t(locale, 'duplicates')}: {number(locale, source.duplicates)} · {t(locale, 'skipped')}: {number(locale, source.skipped)}</small>}
        {source.warnings.length > 0 && <details><summary>{t(locale, 'diagnostics')} ({source.warnings.length})</summary><ul>{source.warnings.map((warning, index) => <li key={`${warning.code}-${index}`}>{diagnosticCopy(locale, warning.code, warning.count)}</li>)}</ul></details>}
      </div><button className="text-button danger-text" type="button" onClick={() => onRemove(source.id)} aria-label={`${t(locale, 'remove')} ${source.name}`}>{t(locale, 'remove')}</button>
    </li>)}</ul>
    {failures.length > 0 && <section className="import-errors"><h3>{t(locale, 'importFailures')}</h3>{failures.map((failure, index) => <div className="import-error" key={`${failure.name}-${index}`}><strong className="filename">{failure.name}</strong><p>{errorCopy(locale, failure.code)}</p></div>)}</section>}
    <p className="fine-print">{t(locale, 'importedLocal')}</p>
  </div>;
}

export function SummaryPage({ summary: s, locale, aiNote, summaryCurrent }: { summary: YearSummary; locale: Locale; aiNote: AiNote | null; summaryCurrent: boolean }) {
  const [evidence1, evidence2] = signatureEvidence(s, locale);
  const note = aiNote?.summaryRevision === s.revision && aiNote.locale === locale ? aiNote : null;
  const downloadHours = () => {
    const { blob, filename } = exportHourlyCsv(s);
    downloadBlob(blob, filename);
  };
  const metrics: [string, string][] = [
    [t(locale, 'userMessages'), number(locale, s.userMessages)], [t(locale, 'knownConversations'), s.conversationCoverage === 'unavailable' ? t(locale, 'unavailable') : number(locale, s.knownConversations)],
    [t(locale, 'datedPrompts'), number(locale, s.datedUserMessages)], [t(locale, 'activeDays'), s.timeCoverage === 'unavailable' ? t(locale, 'unavailable') : number(locale, s.activeDays)],
    [t(locale, 'longestStreak'), s.longestStreak ? `${quantity(locale, 'days', s.longestStreak.days)} · ${dateRange(locale, s.longestStreak.start, s.longestStreak.end, true)}` : t(locale, 'unavailable')],
    [t(locale, 'busiestDay'), s.busiestDay ? `${formatDate(locale, s.busiestDay.date, true)} · ${quantity(locale, 'prompts', s.busiestDay.count)}` : t(locale, 'unavailable')],
    [t(locale, 'lateNight'), s.lateNightShare === null ? t(locale, 'unavailable') : `${number(locale, s.lateNightMessages)} · ${t(locale, 'percentDated', { percent: percent(locale, s.lateNightShare) })} · 00:00–04:59`],
  ];
  return <div className="text-summary content-page">
    <p className="eyebrow">{t(locale, 'edition')}</p><h1>{t(locale, 'summaryTitle')}</h1><p className="lead">{t(locale, 'summaryDescription')}</p>
    {s.isDemo && <p className="demo-banner">{t(locale, 'demoNotice')}</p>}
    <p>{s.period === 'all' ? t(locale, 'allYears') : s.period} · {s.timeZone}{s.firstDate && s.lastDate ? ` · ${dateRange(locale, s.firstDate, s.lastDate, true)}` : ''}</p>
    <dl className="summary-metrics">{metrics.map(([label, value], index) => <div key={label}><dt>{label}</dt><dd data-testid={index === 0 ? 'summary-total' : undefined}>{value}</dd></div>)}</dl>
    <Coverage summary={s} locale={locale} />
    <section><h2>{t(locale, 'cardClock')}</h2>{s.peakHour !== null ? <>
      <p><strong>{hourRange(s.peakHour)}</strong></p>
      <div className="text-hour-grid">{s.hourCounts.map((count, hour) => <span key={hour}><small>{String(hour).padStart(2, '0')}:00</small><strong>{number(locale, count)}</strong></span>)}</div>
      <button className="button secondary" type="button" onClick={downloadHours} disabled={!summaryCurrent}>{t(locale, 'downloadHourlyCsv')}</button>
    </> : <p>{t(locale, 'timeMissing')}</p>}{note && <p className="editorial-comment">{note.comments.rhythm} <small>({t(locale, 'aiComment')})</small></p>}</section>
    <section><h2>{t(locale, 'cardThemes')}</h2><ul className="ruled-list">{visibleThemes(s).map(theme => <li key={theme.id}><span>{theme.id === 'other' ? t(locale, 'otherTheme') : t(locale, `theme_${theme.id}`)}</span><strong>{number(locale, theme.count)}</strong></li>)}</ul><p className="fine-print">{t(locale, 'themesApprox')} {t(locale, 'readableCoverage', { count: number(locale, s.readableUserMessages) })}</p>{note && <p>{note.comments.themes} <small>({t(locale, 'aiComment')})</small></p>}</section>
    <section><h2>{t(locale, 'cardTools')}</h2><ul className="ruled-list">{s.providers.filter(provider => provider.userMessages > 0).map(provider => <li key={provider.provider}><span>{providerNames[provider.provider]}</span><strong>{quantity(locale, 'prompts', provider.userMessages)} · {percent(locale, provider.userMessages / s.userMessages)}</strong></li>)}</ul>
      <h3>{t(locale, 'modelCoverage')}</h3><p>{s.labeledAssistantMessages ? t(locale, 'modelsLabeled', { labeled: number(locale, s.labeledAssistantMessages), total: number(locale, s.observedAssistantMessages) }) : t(locale, 'modelsMissing')}</p>
      <ul className="ruled-list">{s.models.map((model, index) => <li key={`${model.label}-${index}`}><span>{providerNames[model.provider]} · {model.recognized ? model.label : t(locale, 'unknownModel')}</span><strong>{number(locale, model.count)}</strong></li>)}</ul>
    </section>
    <section><h2>{note?.headline ?? t(locale, `signature_${s.signature}`)}</h2><p>{note?.note ?? t(locale, `note_${s.signature}`)}</p><p>{evidence1} · {evidence2}</p><p className="fine-print">{note ? t(locale, note.titleCount ? 'aiTitlesProvenance' : 'aiProvenance', { count: note.titleCount }) : t(locale, 'localProvenance')}. {t(locale, 'interpretation')}</p></section>
    <section><h2>{t(locale, 'keywords')}</h2><p>{t(locale, 'keywordsNote')}</p>{s.keywords.length ? <ul className="keyword-list">{s.keywords.map(keyword => <li key={keyword.term}>{keyword.term}<span>{number(locale, keyword.count)}</span></li>)}</ul> : <p>{t(locale, 'noKeywords')}</p>}</section>
  </div>;
}

export function HelpPage({ locale }: { locale: Locale }) {
  const providers: { name: string; copy: MessageKey; url: string }[] = [
    { name: 'ChatGPT', copy: 'helpChatgpt', url: 'https://help.openai.com/en/articles/7260999-how-do-i-export-my-chatgpt-history-and-data' },
    { name: 'Claude', copy: 'helpClaude', url: 'https://support.claude.com/en/articles/9450526-export-your-claude-data' },
    { name: 'Gemini', copy: 'helpGemini', url: 'https://support.google.com/gemini/answer/16920332?hl=en' },
  ];
  return <div className="content-page"><p className="eyebrow">PROMPT YEARBOOK / {t(locale, 'help')}</p><h1 className="pre-line">{t(locale, 'helpTitle')}</h1><p className="lead">{t(locale, 'helpIntro')}</p>
    <div className="help-provider-grid">{providers.map((provider, index) => <section key={provider.name}><span className="section-number">0{index + 1}</span><h2>{provider.name}</h2><p>{t(locale, provider.copy)}</p><a href={provider.url} target="_blank" rel="noreferrer">{t(locale, 'officialInstructions')} <Icon name="arrow" size={13} style={{ transform: 'rotate(-45deg)', verticalAlign: 'middle' }} /></a></section>)}</div>
    <p className="coverage-note">{t(locale, 'formatCaveat')}</p>
    {(['counting', 'date', 'limit'] as const).map(key => <section key={key}><h2>{t(locale, `${key}Title`)}</h2><p>{t(locale, `${key}Text`)}</p></section>)}
  </div>;
}

export function PrivacyPage({ locale, onForget, onReset }: { locale: Locale; onForget: () => void; onReset: () => void }) {
  return <div className="content-page"><p className="eyebrow">PROMPT YEARBOOK / {t(locale, 'privacy')}</p><h1 className="pre-line">{t(locale, 'privacyTitle')}</h1><p className="lead">{t(locale, 'privacyIntro')}</p>
    {(['Local', 'Ai', 'Key', 'Hosting', 'Independent'] as const).map((key, index) => <section className="privacy-section" key={key}><span className="section-number">0{index + 1}</span><div><h2>{t(locale, `privacy${key}Title`)}</h2><p>{t(locale, `privacy${key}Text`)}</p></div></section>)}
    <section className="page-actions"><button className="button secondary" onClick={onForget}>{t(locale, 'forgetKey')}</button><button className="text-button danger-text" onClick={onReset}>{t(locale, 'resetAll')}</button></section>
  </div>;
}
