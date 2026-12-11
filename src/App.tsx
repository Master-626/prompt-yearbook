import { useCallback, useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { LOCALES, PROVIDERS, type AiNote, type ImportFailure, type ImportProgress, type Locale, type Period, type Provider, type YearSummary } from './types';
import { YearbookEngine } from './services/engine';
import { loadLocaleFonts } from './fontLoader';
import { detectLocale, isLocale, localeNames, t } from './i18n';
import { YearbookCard } from './cards/YearbookCard';
import { cardNameKeys, providerNames } from './cards/presentation';
import { previewSummary } from './cards/preview';
import { Icon } from './components/Icon';
import { Modal } from './components/Modal';
import { Coverage, HelpPage, PrivacyPage, SourceList, SummaryPage } from './components/ContentPages';
import { AiPanel } from './ai/AiPanel';
import { forgetSavedKey } from './ai/storage';
import { cardFilename, downloadBlob, exportCard, exportYearbook } from './export';
import './styles/app.css';

const PREF_KEY = 'prompt-yearbook.preferences.v1';
type View = 'home' | 'import' | 'story' | 'summary' | 'help' | 'privacy';
type Dialog = 'settings' | 'sources' | 'ai' | null;
type Motion = 'system' | 'reduced';
interface Preferences { locale: Locale | 'auto'; motion: Motion; timeZone: string | 'auto' }
interface ExportSnapshot { summary: YearSummary; locale: Locale; note: AiNote | null }

function validTimeZone(zone: string): boolean { try { new Intl.DateTimeFormat('en', { timeZone: zone }).format(); return true; } catch { return false; } }
function browserTimeZone(): string { const zone = Intl.DateTimeFormat().resolvedOptions().timeZone; return zone && validTimeZone(zone) ? zone : 'UTC'; }
function readPreferences(): Preferences {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PREF_KEY) ?? 'null');
    if (saved && typeof saved === 'object') {
      const value = saved as Record<string, unknown>;
      return { locale: isLocale(value.locale) ? value.locale : 'auto', motion: value.motion === 'reduced' ? 'reduced' : 'system', timeZone: typeof value.timeZone === 'string' && validTimeZone(value.timeZone) ? value.timeZone : 'auto' };
    }
  } catch { /* Unavailable storage does not prevent local use. */ }
  return { locale: 'auto', motion: 'system', timeZone: 'auto' };
}
function currentRoute(): { view: View; index: number } {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (/^story\/[1-8]$/.test(hash)) return { view: 'story', index: Number(hash.split('/')[1]) - 1 };
  if (['import', 'summary', 'help', 'privacy'].includes(hash)) return { view: hash as View, index: 0 };
  return { view: 'home', index: 0 };
}
const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

export default function App() {
  const [initialPreferences] = useState(readPreferences);
  const [localePreference, setLocalePreference] = useState<Locale | 'auto'>(initialPreferences.locale);
  const locale = localePreference === 'auto' ? detectLocale() : localePreference;
  const [motion, setMotion] = useState<Motion>(initialPreferences.motion);
  const [systemReduced, setSystemReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const reduced = motion === 'reduced' || systemReduced;
  const [preferredZone, setPreferredZone] = useState(initialPreferences.timeZone);
  const [timeZone, setTimeZone] = useState(initialPreferences.timeZone === 'auto' ? browserTimeZone() : initialPreferences.timeZone);
  const [zoneDraft, setZoneDraft] = useState(timeZone);
  const [zoneError, setZoneError] = useState(false);
  const [period, setPeriod] = useState<Period>('2026');
  const [providers, setProviders] = useState<Provider[]>([...PROVIDERS]);
  const [summary, setSummary] = useState<YearSummary | null>(null);
  const [hasSession, setHasSession] = useState(false);
  const [datasetRevision, setDatasetRevision] = useState(0);
  const [route, setRoute] = useState(currentRoute);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [playing, setPlaying] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [failures, setFailures] = useState<ImportFailure[]>([]);
  const [notice, setNotice] = useState('');
  const [dragging, setDragging] = useState(false);
  const [aiNote, setAiNote] = useState<AiNote | null>(null);
  const [candidateNote, setCandidateNote] = useState<AiNote | null>(null);
  const [exportSnapshot, setExportSnapshot] = useState<ExportSnapshot | null>(null);
  const [exportIndex, setExportIndex] = useState(0);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(null);
  const [preparedImage, setPreparedImage] = useState<File | null>(null);
  const [preparedDownload, setPreparedDownload] = useState<{ blob: Blob; filename: string } | null>(null);
  const [analyzedSelection, setAnalyzedSelection] = useState('');
  const engineRef = useRef<YearbookEngine | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const exportStage = useRef<HTMLDivElement>(null);
  const validationStage = useRef<HTMLDivElement>(null);
  const exportAbort = useRef<AbortController | null>(null);
  const analysisGeneration = useRef(0);
  const importGeneration = useRef(0);
  const cardFrame = useRef<HTMLDivElement>(null);
  const [cardScale, setCardScale] = useState(1);
  const appMounted = useRef(true);
  const currentCardIndex = useRef(route.index); currentCardIndex.current = route.index;
  const localeRef = useRef(locale); localeRef.current = locale;
  const selectionKey = JSON.stringify([period, timeZone, [...providers].sort(), datasetRevision]);
  const summaryCurrent = !!summary && analyzedSelection === selectionKey && !importing;
  const invalidateExport = useCallback(() => {
    const previous = exportAbort.current; exportAbort.current = null; previous?.abort();
    setExportSnapshot(null); setExportProgress(null); setPreparedImage(null); setPreparedDownload(null);
  }, []);

  const navigate = useCallback((view: View, index = 0) => {
    const safeIndex = Math.max(0, Math.min(7, index));
    setRoute({ view, index: safeIndex });
    window.location.hash = view === 'home' ? '#/' : view === 'story' ? `#/story/${safeIndex + 1}` : `#/${view}`;
    setPlaying(false);
  }, []);

  useEffect(() => {
    appMounted.current = true;
    const engine = new YearbookEngine(value => { if (appMounted.current) setProgress(value); });
    engineRef.current = engine;
    return () => { appMounted.current = false; engine.dispose(); if (engineRef.current === engine) engineRef.current = null; exportAbort.current?.abort(); };
  }, []);

  useEffect(() => {
    const handleHash = () => { setRoute(currentRoute()); setPlaying(false); };
    const visibility = () => { if (document.hidden) setPlaying(false); };
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setSystemReduced(media.matches);
    window.addEventListener('hashchange', handleHash); document.addEventListener('visibilitychange', visibility); media.addEventListener('change', updateMotion);
    return () => { window.removeEventListener('hashchange', handleHash); document.removeEventListener('visibilitychange', visibility); media.removeEventListener('change', updateMotion); };
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    void loadLocaleFonts(locale).catch(() => { /* Export gives a recoverable error if fonts cannot be loaded. */ });
    try { localStorage.setItem(PREF_KEY, JSON.stringify({ schemaVersion: 1, locale: localePreference, motion, timeZone: preferredZone })); } catch { /* Preferences may remain tab-only. */ }
  }, [locale, localePreference, motion, preferredZone]);

  useEffect(() => {
    if (!hasSession || !engineRef.current) return;
    const generation = ++analysisGeneration.current;
    setPlaying(false); setAiNote(null); setCandidateNote(null);
    void engineRef.current.summarize({ period, timeZone, providers }).then(value => { if (appMounted.current && generation === analysisGeneration.current) { setSummary(value); setAnalyzedSelection(selectionKey); } }).catch(() => { if (appMounted.current && generation === analysisGeneration.current) setNotice(t(localeRef.current, 'failedGeneric')); });
  }, [hasSession, datasetRevision, period, timeZone, providers, selectionKey]);

  useEffect(() => {
    invalidateExport(); setPlaying(false); setAiNote(null); setCandidateNote(null);
  }, [locale, invalidateExport]);
  useEffect(() => { invalidateExport(); }, [period, timeZone, providers, datasetRevision, aiNote, summary?.revision, invalidateExport]);
  useEffect(() => { setPreparedImage(null); }, [route.index]);
  useEffect(() => { if (dialog || reduced) setPlaying(false); }, [dialog, reduced]);

  useEffect(() => {
    if (!hasSession && (route.view === 'story' || route.view === 'summary')) { navigate('home'); setNotice(t(locale, 'noReport')); }
  }, [hasSession, route.view, navigate, locale]);

  useEffect(() => {
    if (!playing || reduced || dialog || route.view !== 'story') return;
    const timer = window.setTimeout(() => {
      if (route.index >= 7) setPlaying(false);
      else { const index = route.index + 1; setRoute({ view: 'story', index }); window.history.replaceState(null, '', `#/story/${index + 1}`); }
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [playing, reduced, dialog, route]);

  useEffect(() => {
    const element = cardFrame.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => { const width = entries[0]?.contentRect.width; if (width) setCardScale(width / 360); });
    observer.observe(element); return () => observer.disconnect();
  }, [route.view, summary?.userMessages]);

  useEffect(() => {
    if (!candidateNote || !summary) return;
    let cancelled = false;
    void (async () => {
      try {
        await loadLocaleFonts(locale); await document.fonts.ready; await nextFrame();
        if (cancelled) return;
        const fields = validationStage.current?.querySelectorAll<HTMLElement>('[data-fit]');
        const overflow = !fields?.length || Array.from(fields).some(node => node.scrollHeight > node.clientHeight + 1 || node.scrollWidth > node.clientWidth + 1);
        if (overflow) setNotice(t(locale, 'noteTooLong'));
        else if (candidateNote.summaryRevision === summary.revision && candidateNote.locale === locale) { setAiNote(candidateNote); setDialog(null); }
      } catch { if (!cancelled) setNotice(t(locale, 'noteTooLong')); }
      finally { if (!cancelled) setCandidateNote(null); }
    })();
    return () => { cancelled = true; };
  }, [candidateNote, summary, locale]);

  const chooseFiles = () => fileInput.current?.click();
  const showDialog = (next: Dialog) => { setPlaying(false); setZoneDraft(timeZone); setZoneError(false); setNotice(''); setDialog(next); };
  const onFiles = async (files: File[]) => {
    const engine = engineRef.current;
    if (!files.length || importing || !engine) return;
    const generation = ++importGeneration.current;
    setImporting(true); setProgress(null); setFailures([]); setNotice(''); setDialog(null); setAiNote(null); setCandidateNote(null); invalidateExport(); navigate('import');
    try {
      const result = await engine.importFiles(files);
      if (!appMounted.current || generation !== importGeneration.current) return;
      const nextZone = summary?.isDemo ? (preferredZone === 'auto' ? browserTimeZone() : preferredZone) : timeZone;
      const nextProviders = summary?.isDemo ? [...PROVIDERS] : providers;
      let current = await engine.summarize({ period, timeZone: nextZone, providers: nextProviders });
      if (!appMounted.current || generation !== importGeneration.current) return;
      if (current.isDemo && nextZone !== 'UTC') current = await engine.summarize({ period, timeZone: 'UTC', providers });
      if (!appMounted.current || generation !== importGeneration.current) return;
      setFailures(result.failures); setSummary(current); setHasSession(current.isDemo || current.sources.length > 0);
      setTimeZone(current.isDemo ? 'UTC' : nextZone); if (!current.isDemo && summary?.isDemo) setProviders(nextProviders);
      setDatasetRevision(revision => revision + 1);
    } catch { if (appMounted.current && generation === importGeneration.current) setNotice(t(locale, 'failedGeneric')); }
    finally { if (appMounted.current && generation === importGeneration.current) { setImporting(false); setProgress(null); } }
  };
  const stopImport = () => { engineRef.current?.cancelImport(); setNotice(t(locale, 'stopped')); };
  const onDrop = (event: DragEvent<HTMLElement>) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault(); setDragging(false); void onFiles(Array.from(event.dataTransfer.files));
  };
  const loadSample = async () => {
    if (!engineRef.current || importing) return;
    setNotice(''); setAiNote(null); setFailures([]); setPlaying(false); invalidateExport();
    try {
      await engineRef.current.loadSample();
      setPeriod('2026'); setTimeZone('UTC'); setProviders([...PROVIDERS]); setHasSession(true); setDatasetRevision(revision => revision + 1); navigate('story', 0);
    } catch { if (appMounted.current) setNotice(t(locale, 'failedGeneric')); }
  };
  const removeSource = async (id: string) => { if (!engineRef.current || importing) return; invalidateExport(); setAnalyzedSelection(''); try { await engineRef.current.removeSource(id); setDatasetRevision(revision => revision + 1); } catch { setNotice(t(locale, 'failedGeneric')); } };
  const clearData = () => {
    ++analysisGeneration.current; ++importGeneration.current; engineRef.current?.cancelImport(); engineRef.current?.clear(); invalidateExport();
    setSummary(null); setHasSession(false); setAiNote(null); setCandidateNote(null); setFailures([]); setImporting(false); setProgress(null); setPreparedImage(null); setProviders([...PROVIDERS]); setTimeZone(preferredZone === 'auto' ? browserTimeZone() : preferredZone); setDialog(null); navigate('home'); setNotice(t(locale, 'dataCleared'));
  };
  const forgetKey = () => { const forgotten = forgetSavedKey(); setNotice(t(locale, forgotten ? 'keyForgotten' : 'keyForgetFailed')); };
  const resetAll = () => { clearData(); const forgotten = forgetSavedKey(); try { localStorage.removeItem(PREF_KEY); } catch { /* Remain usable without storage. */ } setLocalePreference('auto'); setMotion('system'); setPreferredZone('auto'); setTimeZone(browserTimeZone()); setPeriod('2026'); setNotice(t(locale, forgotten ? 'resetDone' : 'keyForgetFailed')); };
  const applyTimeZone = () => { const zone = zoneDraft.trim(); if (!validTimeZone(zone)) { setZoneError(true); return; } setTimeZone(zone); if (!summary?.isDemo) setPreferredZone(zone); setZoneError(false); };
  const changePage = (index: number) => navigate('story', index);
  const onReaderKey = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target;
    if (target instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); changePage(route.index + 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); changePage(route.index - 1); }
    if (event.key === 'Home') { event.preventDefault(); changePage(0); }
    if (event.key === 'End') { event.preventDefault(); changePage(7); }
    if (event.key === ' ' && event.target === event.currentTarget && !reduced) { event.preventDefault(); setPlaying(value => !value); }
  };

  const prepareExport = async (all: boolean) => {
    if (!summary || !summary.userMessages || exportProgress || !summaryCurrent) return;
    setPlaying(false); setNotice(''); setPreparedImage(null);
    const controller = new AbortController(); exportAbort.current = controller;
    const snapshot: ExportSnapshot = { summary, locale, note: aiNote };
    flushSync(() => { setExportSnapshot(snapshot); setExportIndex(all ? 0 : route.index); setExportProgress({ done: 0, total: all ? 8 : 1 }); });
    try {
      await loadLocaleFonts(locale);
      const getCard = async (index: number): Promise<HTMLElement> => {
        if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        flushSync(() => setExportIndex(index)); await nextFrame(); await nextFrame();
        const node = exportStage.current?.querySelector<HTMLElement>('[data-yearbook-card]');
        if (!node) throw new Error('EXPORT_RENDER_UNAVAILABLE');
        return node;
      };
      if (all) {
        const result = await exportYearbook({ getCard, period: snapshot.summary.period, locale, isDemo: summary.isDemo, signal: controller.signal, onProgress: (done, total) => { if (appMounted.current && exportAbort.current === controller) setExportProgress({ done, total }); } });
        if (!controller.signal.aborted && appMounted.current && exportAbort.current === controller) { setPreparedDownload(result); downloadBlob(result.blob, result.filename); }
      } else {
        const blob = await exportCard(await getCard(route.index), { signal: controller.signal });
        if (!controller.signal.aborted && appMounted.current && exportAbort.current === controller) { const name = `${summary.isDemo ? 'demo-' : ''}${cardFilename(route.index)}`; setPreparedDownload({ blob, filename: name }); downloadBlob(blob, name); if (currentCardIndex.current === route.index) setPreparedImage(new File([blob], name, { type: 'image/png' })); }
      }
      if (!controller.signal.aborted && appMounted.current && exportAbort.current === controller) setNotice(t(locale, 'exportReady'));
    } catch { if (appMounted.current && exportAbort.current === controller) setNotice(t(locale, controller.signal.aborted ? 'exportCancelled' : 'exportFailed')); }
    finally { if (appMounted.current && exportAbort.current === controller) { exportAbort.current = null; setExportProgress(null); setExportSnapshot(null); } }
  };
  const shareImage = async () => { if (!preparedImage || !navigator.canShare?.({ files: [preparedImage] })) return; try { await navigator.share({ files: [preparedImage] }); } catch { /* A dismissed native share sheet is not a failure. */ } };

  const years = Array.from(new Set([2026, 2025, ...(summary?.availableYears ?? [])])).sort((a, b) => b - a);
  const timeZones = (() => { try { const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] }; return Array.from(new Set([browserTimeZone(), 'UTC', ...(intl.supportedValuesOf?.('timeZone') ?? [])])); } catch { return ['UTC', browserTimeZone()]; } })();
  const periodLabel = period === 'all' ? t(locale, 'allYears') : period;
  const stepKeys = { checking: 'progressChecking', reading: 'progressReading', combining: 'progressCombining', counting: 'progressCounting' } as const;
  const localePicker = <label className="locale-control"><span className="sr-only">{t(locale, 'language')}</span><select data-testid="locale-picker" aria-label={t(locale, 'language')} value={locale} onChange={event => { if (isLocale(event.target.value)) setLocalePreference(event.target.value); }}>{LOCALES.map(value => <option value={value} key={value}>{localeNames[value]}</option>)}</select></label>;
  const periodPicker = <label className="period-control"><span>{t(locale, 'period')}</span><select data-testid="period-picker" value={period} onChange={event => { const value = event.target.value; if (value === 'all' || /^\d{4}$/.test(value)) setPeriod(value as Period); }}>{years.map(year => <option key={year} value={year}>{year}</option>)}<option value="all">{t(locale, 'allYears')}</option></select></label>;

  return <div className={`app ${reduced ? 'reduced-motion' : ''}`} data-locale={locale} onDrop={onDrop} onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }}>
    <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); const main = document.getElementById('main-content'); main?.focus(); main?.scrollIntoView({ block: 'start' }); }}>{t(locale, 'skipContent')}</a>
    <input ref={fileInput} data-testid="import-input" className="sr-only" type="file" multiple accept=".zip,.json,.html,.htm" tabIndex={-1} aria-label={t(locale, 'chooseFiles')} onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ''; void onFiles(files); }} />
    <header className="app-header"><button type="button" className="wordmark" onClick={() => navigate('home')} aria-label={`Prompt Yearbook · ${t(locale, 'home')}`}><span className="wordmark-icon" aria-hidden="true"><i /><i /><i /></span><span>Prompt <em>Yearbook</em></span></button>
      <nav className="header-nav" aria-label={t(locale, 'contents')}><button className="text-button help-nav" onClick={() => navigate('help')}>{t(locale, 'help')}</button><button className="text-button privacy-nav" onClick={() => navigate('privacy')}>{t(locale, 'privacy')}</button><a className="source-link" href="https://github.com/Master-626/prompt-yearbook" target="_blank" rel="noreferrer" aria-label={t(locale, 'source')}>GitHub <Icon name="arrow" size={13} style={{ transform: 'rotate(-45deg)' }} /></a>{localePicker}</nav>
    </header>
    {notice && <div className="toast" role="status"><span>{notice}</span><button className="icon-button" onClick={() => setNotice('')} aria-label={t(locale, 'close')}><Icon name="close" size={16} /></button></div>}
    <main id="main-content" tabIndex={-1}>
      {route.view === 'home' && <>
        <section className="landing-grid"><div className="landing-copy"><p className="eyebrow">{t(locale, 'landingEyebrow')}</p><h1>{t(locale, 'landingTitleA')}<br /><em>{t(locale, 'landingTitleB')}</em></h1><p className="landing-description">{t(locale, 'landingDescription')}</p>
          <div className={`drop-zone ${dragging ? 'dragging' : ''}`} onDragEnter={event => { if (event.dataTransfer.types.includes('Files')) setDragging(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}>
            <div className="drop-zone-heading"><Icon name="upload" size={24} /><h2>{t(locale, 'dropTitle')}</h2></div><p>{t(locale, 'dropDescription')}</p><div className="landing-actions"><button className="button primary" onClick={chooseFiles} disabled={importing}>{t(locale, 'chooseFiles')}<Icon name="plus" size={18} /></button><button className="button sample-button" onClick={() => void loadSample()} disabled={importing}>{t(locale, 'tryDemo')}<Icon name="arrow" size={18} /></button></div><span className="format-note">{t(locale, 'formats')}</span>
          </div><p className="privacy-promise"><Icon name="shield" size={18} />{t(locale, 'localPromise')}</p><div className="provider-line"><span>{t(locale, 'supports')}</span><strong>ChatGPT</strong><i /> <strong>Claude</strong><i /><strong>Gemini</strong></div>
        </div><div className="landing-book-scene" aria-hidden="true"><div className="book-shadow" /><div className="book-back-sheet sheet-one" /><div className="book-back-sheet sheet-two" /><div className="landing-cover"><YearbookCard summary={previewSummary} locale={locale} index={0} /></div><span className="book-side-label">VOL. 01 — 2026</span><span className="scene-caption">{t(locale, 'sampleBadge')} / 01—08</span></div></section>
        <section className="feature-grid">{([1, 2, 3] as const).map(index => <article key={index}><span className="section-number">0{index}</span><h2>{t(locale, `feature${index}Title`)}</h2><p>{t(locale, `feature${index}Text`)}</p></article>)}</section>
      </>}

      {route.view === 'import' && <div className="import-page content-page"><p className="eyebrow">PROMPT YEARBOOK / {t(locale, 'importDetails')}</p><h1>{t(locale, importing ? 'importTitle' : 'importReviewTitle')}</h1><p className="lead">{t(locale, importing ? 'importSubtitle' : 'importReviewDescription')}</p>
        {importing && <section className="import-progress" role="status"><span className="progress-book" aria-hidden="true"><Icon name="book" size={32} /></span><div><strong>{progress ? t(locale, stepKeys[progress.stage]) : t(locale, 'progressChecking')}</strong><span className="filename">{progress?.filename}</span>{progress && progress.total > 0 && <small>{progress.current} / {progress.total}</small>}</div><button className="button secondary" onClick={stopImport}>{t(locale, 'stopImport')}</button></section>}
        <SourceList sources={summary?.sources ?? []} failures={failures} locale={locale} onRemove={id => void removeSource(id)} />
        {summary && <Coverage summary={summary} locale={locale} />}
        <div className="page-actions"><button className="button secondary" onClick={chooseFiles} disabled={importing}><Icon name="plus" />{t(locale, 'importMore')}</button>{hasSession && <button className="button primary" onClick={() => navigate('story', 0)} disabled={importing}>{t(locale, 'openYearbook')}<Icon name="arrow" /></button>}</div>
      </div>}

      {(route.view === 'story' || route.view === 'summary') && hasSession && <>
        <div className="report-toolbar"><div className="report-filters">{periodPicker}<button className="timezone-button" onClick={() => showDialog('settings')} aria-label={`${t(locale, 'changeTimeZone')}: ${timeZone}`}>{timeZone}<span aria-hidden="true">⌄</span></button>{summary?.isDemo && <span className="demo-pill">{t(locale, 'sampleBadge')}</span>}</div><div className="report-actions"><button className="text-button" onClick={() => showDialog('sources')}>{t(locale, 'importDetails')}</button><button className="icon-button" onClick={() => showDialog('settings')} aria-label={t(locale, 'settings')}><Icon name="settings" /></button></div></div>
        {summary && summary.userMessages === 0 ? <section className="empty-state"><Icon name="book" size={44} /><h1>{t(locale, 'emptyTitle', { period: periodLabel })}</h1><p>{t(locale, 'emptyText')}</p><button className="button primary" onClick={() => setPeriod('all')}>{t(locale, 'showAll')}</button><button className="button secondary" onClick={chooseFiles}>{t(locale, 'importMore')}</button></section> : summary && <>
          {route.view === 'summary' ? <><div className="back-row"><button className="text-button" onClick={() => navigate('story', 0)}><Icon name="left" size={16} />{t(locale, 'storyView')}</button></div><SummaryPage summary={summary} locale={locale} aiNote={aiNote} summaryCurrent={summaryCurrent} /></> : <section className="reader-layout">
            <aside className="reader-index"><p className="eyebrow">{t(locale, 'edition')}</p><h1>{t(locale, 'editionTitle', { period: periodLabel })}</h1><p className="contents-label">{t(locale, 'contents')}</p><ol>{cardNameKeys.map((key, index) => <li key={key}><button className={route.index === index ? 'active' : ''} onClick={() => changePage(index)} aria-current={route.index === index ? 'page' : undefined}><span>{String(index + 1).padStart(2, '0')}</span>{t(locale, key)}</button></li>)}</ol></aside>
            <div className="reader-center" tabIndex={0} onKeyDown={onReaderKey} aria-label={t(locale, 'pageOf', { page: route.index + 1 })} onFocusCapture={event => { if (event.target instanceof HTMLElement && !event.target.closest('[data-playback-control]')) setPlaying(false); }}>
              <div className="card-frame" ref={cardFrame} data-testid="story-card" onPointerEnter={() => setPlaying(false)} style={{ height: 640 * cardScale }}><div className="card-scaler" style={{ transform: `scale(${cardScale})` }} key={`${route.index}-${summary.revision}-${locale}`}><YearbookCard summary={summary} locale={locale} index={route.index} aiNote={aiNote} /></div></div>
              <div className="reader-controls"><button className="icon-button" data-testid="previous-card" onClick={() => changePage(route.index - 1)} disabled={route.index === 0} aria-label={t(locale, 'previous')}><Icon name="left" /></button><span aria-live="polite">{t(locale, 'pageOf', { page: route.index + 1 })}</span><button className="icon-button" data-testid="next-card" onClick={() => changePage(route.index + 1)} disabled={route.index === 7} aria-label={t(locale, 'next')}><Icon name="arrow" /></button></div>
              <div className="page-dots" aria-hidden="true">{cardNameKeys.map((key, index) => <i className={route.index === index ? 'active' : ''} key={key} />)}</div>
              {!reduced && <button className="text-button playback-button" data-playback-control onClick={() => { if (route.index === 7) { setRoute({ view: 'story', index: 0 }); window.history.replaceState(null, '', '#/story/1'); } setPlaying(value => !value); }}><Icon name={playing ? 'pause' : 'play'} size={15} />{t(locale, playing ? 'pause' : 'play')}</button>}
            </div>
            <aside className="reader-tools"><div className="download-block"><span className="small-label">9:16 / PNG</span><button className="button primary" onClick={() => void prepareExport(true)} disabled={!!exportProgress || !summaryCurrent}><Icon name="download" size={18} />{t(locale, 'downloadSet')}</button><button className="button secondary" onClick={() => void prepareExport(false)} disabled={!!exportProgress || !summaryCurrent}>{t(locale, 'downloadCard')}</button><p>{t(locale, 'exportNote')}</p>{preparedDownload && <button className="text-button prepared-download" onClick={() => downloadBlob(preparedDownload.blob, preparedDownload.filename)}>{t(locale, 'downloadPrepared')}</button>}{preparedImage && navigator.canShare?.({ files: [preparedImage] }) && <button className="text-button" onClick={() => void shareImage()}>{t(locale, 'shareCard')}</button>}</div>
              {exportProgress && <div className="export-status" role="status"><p>{t(locale, 'exportPreparing', { page: Math.min(exportProgress.done + 1, exportProgress.total), total: exportProgress.total })}</p><progress value={exportProgress.done} max={exportProgress.total} /><button className="text-button" onClick={() => { invalidateExport(); setNotice(t(locale, 'exportCancelled')); }}>{t(locale, 'cancel')}</button></div>}
              <div className="ai-entry"><span className="ornamental-rule" aria-hidden="true" /><button className="text-button" onClick={() => showDialog('ai')} disabled={!summaryCurrent}>{t(locale, 'addAi')}<Icon name="arrow" size={16} /></button><p>{t(locale, 'aiOptional')}</p>{aiNote && <button className="text-button" onClick={() => setAiNote(null)}>{t(locale, 'useLocal')}</button>}</div>
              <p className="reader-privacy">{t(locale, 'shareReview')}</p><p className="reader-persistence">{t(locale, 'keepTab')}</p><button className="text-button mobile-text-link" data-testid="text-view" onClick={() => navigate('summary')}>{t(locale, 'textView')}</button>
            </aside>
          </section>}
        </>}
      </>}
      {route.view === 'help' && <HelpPage locale={locale} />}
      {route.view === 'privacy' && <PrivacyPage locale={locale} onForget={forgetKey} onReset={resetAll} />}
    </main>
    <footer className="app-footer"><div><span>Prompt Yearbook</span><p>{t(locale, 'independent')} {t(locale, 'notAffiliated')}</p></div><div><button className="text-button" onClick={() => navigate('help')}>{t(locale, 'help')}</button><button className="text-button" onClick={() => navigate('privacy')}>{t(locale, 'privacy')}</button><span>MIT / 2026</span></div></footer>

    {dialog === 'sources' && <Modal notice={notice} title={t(locale, 'importDetails')} locale={locale} onClose={() => setDialog(null)}><SourceList sources={summary?.sources ?? []} failures={failures} locale={locale} onRemove={id => void removeSource(id)} />{summary && <Coverage summary={summary} locale={locale} />}<button className="button secondary" onClick={chooseFiles} disabled={importing}><Icon name="plus" />{t(locale, 'importMore')}</button></Modal>}
    {dialog === 'settings' && <Modal notice={notice} title={t(locale, 'settings')} locale={locale} onClose={() => setDialog(null)}><p className="modal-intro">{t(locale, 'settingsDescription')}</p><section className="settings-section"><h3>{t(locale, 'timeZone')}</h3><div className="timezone-field"><input data-testid="timezone-picker" value={zoneDraft} onChange={event => { setZoneDraft(event.target.value); setZoneError(false); }} list="timezones" aria-label={t(locale, 'timeZone')} aria-invalid={zoneError} /><datalist id="timezones">{timeZones.map(zone => <option value={zone} key={zone} />)}</datalist><button className="button secondary" onClick={applyTimeZone}>{t(locale, 'applyZone')}</button></div>{zoneError && <p className="field-error" role="alert">{t(locale, 'invalidZone')}</p>}</section>
      <fieldset className="settings-section"><legend>{t(locale, 'providers')}</legend><p>{t(locale, 'sourceFilterDescription')}</p><div className="provider-checkboxes">{PROVIDERS.map(provider => <label key={provider}><input type="checkbox" checked={providers.includes(provider)} onChange={event => setProviders(current => event.target.checked ? [...current, provider] : current.filter(value => value !== provider))} /><span>{providerNames[provider]}</span></label>)}</div></fieldset>
      <fieldset className="settings-section"><legend>{t(locale, 'motion')}</legend><label className="radio-row"><input type="radio" name="motion" checked={motion === 'system'} onChange={() => setMotion('system')} />{t(locale, 'motionSystem')}</label><label className="radio-row"><input type="radio" name="motion" checked={motion === 'reduced'} onChange={() => setMotion('reduced')} />{t(locale, 'motionReduced')}</label><p className="fine-print">{t(locale, 'reducedNote')}</p></fieldset>
      <section className="data-controls"><div><button className="text-button" onClick={clearData}>{t(locale, 'clearData')}</button><p>{t(locale, 'clearDataDescription')}</p></div><div><button className="text-button" onClick={forgetKey}>{t(locale, 'forgetKey')}</button><p>{t(locale, 'forgetDescription')}</p></div><div><button className="text-button danger-text" onClick={resetAll}>{t(locale, 'resetAll')}</button><p>{t(locale, 'resetDescription')}</p></div></section>
    </Modal>}
    {dialog === 'ai' && summary && <Modal notice={notice} title={t(locale, 'addAi')} locale={locale} onClose={() => setDialog(null)} wide><AiPanel summary={summary} locale={locale} onApply={note => setCandidateNote(note)} onClose={() => setDialog(null)} /></Modal>}
    {exportSnapshot && <div className="export-stage" ref={exportStage} aria-hidden="true"><YearbookCard summary={exportSnapshot.summary} locale={exportSnapshot.locale} index={exportIndex} aiNote={exportSnapshot.note} exportMode /></div>}
    {candidateNote && summary && <div className="export-stage" ref={validationStage} aria-hidden="true">{[1, 2, 4, 6].map(index => <YearbookCard key={index} summary={summary} locale={locale} index={index} aiNote={candidateNote} exportMode />)}</div>}
  </div>;
}
