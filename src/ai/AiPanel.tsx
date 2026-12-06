import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { AiNote, AiProvider, ByokConfig, Locale, YearSummary } from '../types';
import { AiRequestController } from './client';
import { emptyConfig } from './config';
import { aiErrorCode, type AiErrorCode } from './errors';
import { aiErrorText, aiText } from './i18n';
import { buildAiPayload, getTitleCandidates } from './payload';
import { prepareAiRequest, redactedRequestPreview } from './request';
import { BYOK_STORAGE_KEY, FORGET_KEY_EVENT, forgetSavedKey, readSavedConfig, saveConfig } from './storage';
import styles from './AiPanel.module.css';

export interface AiPanelProps {
  summary: YearSummary;
  locale: Locale;
  onApply: (note: AiNote) => void;
  onClose: () => void;
  onForget?: () => void;
}

const providers: { id: AiProvider; label: string }[] = [
  { id: 'openai', label: 'OpenAI' }, { id: 'anthropic', label: 'Anthropic' },
  { id: 'gemini', label: 'Google Gemini' }, { id: 'openrouter', label: 'OpenRouter' },
  { id: 'custom', label: 'OpenAI-compatible' },
];

export function AiPanel({ summary, locale, onApply, onClose, onForget }: AiPanelProps) {
  const uid = useId();
  const [config, setConfig] = useState<ByokConfig>(() => readSavedConfig() ?? emptyConfig());
  const [selected, setSelected] = useState<string[]>([]);
  const [controller] = useState(() => new AiRequestController());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AiNote | null>(null);
  const [error, setError] = useState<AiErrorCode | null>(null);
  const [status, setStatus] = useState('');
  const generation = useRef(0);
  const mounted = useRef(true);
  const text = (key: Parameters<typeof aiText>[1], values?: Record<string, string | number>) => aiText(locale, key, values);
  const candidates = useMemo(() => getTitleCandidates(summary), [summary]);

  const invalidate = useCallback(() => {
    generation.current += 1;
    controller.cancel();
    setBusy(false);
    setResult(null);
    setError(null);
  }, [controller]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; generation.current += 1; controller.cancel(); };
  }, [controller]);

  useEffect(() => {
    setSelected([]);
    invalidate();
  }, [summary.revision, locale, invalidate]);

  useEffect(() => { invalidate(); }, [config, selected, invalidate]);

  useEffect(() => {
    const clear = () => { invalidate(); setConfig(previous => ({ ...previous, key: '' })); };
    const storage = (event: StorageEvent) => {
      if ((event.key === BYOK_STORAGE_KEY && event.newValue === null) || event.key === null) clear();
    };
    window.addEventListener(FORGET_KEY_EVENT, clear);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener(FORGET_KEY_EVENT, clear);
      window.removeEventListener('storage', storage);
    };
  }, [invalidate]);

  const payload = useMemo(() => {
    try { return buildAiPayload(summary, locale, selected); } catch { return null; }
  }, [summary, locale, selected]);
  const prepared = useMemo(() => {
    try { return prepareAiRequest(config, summary, locale, selected); } catch { return null; }
  }, [config, summary, locale, selected]);
  const currentResult = result?.summaryRevision === summary.revision && result.locale === locale ? result : null;

  function changeProvider(provider: AiProvider) { invalidate(); setConfig(emptyConfig(provider)); setStatus(''); }
  function updateConfig(field: keyof ByokConfig, value: string) {
    invalidate();
    setConfig(previous => ({ ...previous, [field]: value, ...(field === 'endpoint' ? { key: '' } : {}) }));
    setStatus('');
  }
  function save() {
    try { setStatus(text(saveConfig(config) ? 'saved' : 'tabOnly')); setError(null); }
    catch (cause) { setError(aiErrorCode(cause)); }
  }
  function forget() {
    const cleared = forgetSavedKey();
    setStatus(text(cleared ? 'forgotten' : 'forgetFailed'));
    onForget?.();
  }
  function cancel() { invalidate(); setError('cancelled'); }
  async function generate() {
    if (!prepared || busy) return;
    const current = ++generation.current;
    setBusy(true); setError(null); setResult(null); setStatus('');
    try {
      const note = await controller.generate(prepared);
      if (mounted.current && generation.current === current) { setResult(note); setStatus(text('preview')); }
    } catch (cause) {
      if (mounted.current && generation.current === current) setError(aiErrorCode(cause));
    } finally {
      if (mounted.current && generation.current === current) setBusy(false);
    }
  }

  return <section className={styles.panel} aria-labelledby={`${uid}-title`}>
    <header><h2 id={`${uid}-title`}>{text('title')}</h2><p>{text('intro')}</p></header>
    <form onSubmit={event => { event.preventDefault(); void generate(); }}>
      <fieldset className={styles.fields}>
        <label htmlFor={`${uid}-provider`}>{text('provider')}</label>
        <select id={`${uid}-provider`} value={config.provider} onChange={event => changeProvider(event.target.value as AiProvider)}>
          {providers.map(provider => <option key={provider.id} value={provider.id}>{provider.label}</option>)}
        </select>
        {config.provider === 'custom' && <>
          <label htmlFor={`${uid}-base`}>{text('base')}</label>
          <input id={`${uid}-base`} type="url" inputMode="url" autoComplete="off" spellCheck={false} value={config.endpoint}
            aria-describedby={`${uid}-base-help`} onChange={event => updateConfig('endpoint', event.target.value)} />
          <p className={styles.help} id={`${uid}-base-help`}>{text('baseHelp')}</p>
        </>}
        <label htmlFor={`${uid}-model`}>{text('model')}</label>
        <input id={`${uid}-model`} autoComplete="off" spellCheck={false} value={config.model} maxLength={200}
          aria-describedby={`${uid}-model-help`} onChange={event => updateConfig('model', event.target.value)} />
        <p className={styles.help} id={`${uid}-model-help`}>{text('modelHelp')}</p>
        <label htmlFor={`${uid}-key`}>{text('key')}</label>
        <input id={`${uid}-key`} type="password" autoComplete="off" spellCheck={false} value={config.key} maxLength={4096}
          onChange={event => updateConfig('key', event.target.value)} />
        {config.provider === 'anthropic' && <>
          <label htmlFor={`${uid}-workspace`}>{text('workspace')}</label>
          <input id={`${uid}-workspace`} autoComplete="off" spellCheck={false} maxLength={160} value={config.workspaceId ?? ''}
            onChange={event => updateConfig('workspaceId', event.target.value)} />
        </>}
        <div className={styles.actions}>
          <button type="button" onClick={save} disabled={!config.key.trim()}>{text('save')}</button>
          <button type="button" onClick={forget}>{text('forget')}</button>
        </div>
        <p className={styles.help}>{text('storage')}</p>
        <fieldset className={styles.titles}>
          <legend>{text('titles')}</legend>
          <p>{text('titlesHelp')}</p>
          {candidates.length === 0 ? <p className={styles.help}>{text('noTitles')}</p> : candidates.map(candidate => <label key={candidate.id} className={styles.check}>
            <input type="checkbox" checked={selected.includes(candidate.id)} disabled={!selected.includes(candidate.id) && selected.length >= 3}
              onChange={event => { invalidate(); setSelected(previous => event.target.checked ? [...previous, candidate.id] : previous.filter(id => id !== candidate.id)); }} />
            <span>{candidate.text}</span>
          </label>)}
          <p className={styles.help}>{text('selected', { n: selected.length })}</p>
        </fieldset>
      </fieldset>
      <section className={styles.review} aria-labelledby={`${uid}-payload`}>
        <h3 id={`${uid}-payload`}>{text('payload')}</h3>
        {prepared && <p className={styles.destination}>{text('destination', { host: prepared.host })}</p>}
        <p>{text('privacy')}</p>
        {payload && <pre tabIndex={0} aria-label={text('payload')}>{JSON.stringify(payload, null, 2)}</pre>}
        {prepared ? <details><summary>{text('request')}</summary><pre tabIndex={0}>{redactedRequestPreview(prepared)}</pre></details> : <p className={styles.help}>{text('fill')}</p>}
        <p className={styles.help}>{text('charges')}</p>
        {config.provider === 'openrouter' && <p className={styles.help}>{text('router')}</p>}
      </section>
      <div className={styles.actions}>
        <button type="submit" className={styles.primary} disabled={!prepared || busy || summary.userMessages === 0}>{text(busy ? 'generating' : 'generate')}</button>
        {busy && <button type="button" onClick={cancel}>{text('cancel')}</button>}
        <button type="button" onClick={() => { controller.cancel(); onClose(); }}>{text('close')}</button>
      </div>
    </form>
    <div aria-live="polite" aria-atomic="true">{status && <p className={styles.status}>{status}</p>}</div>
    {error && <p role="alert" className={styles.error}>{aiErrorText(locale, error)}</p>}
    {currentResult && <section className={styles.result} aria-labelledby={`${uid}-preview`}>
      <h3 id={`${uid}-preview`}>{text('preview')}</h3>
      <p className={styles.help}>{text(currentResult.titleCount ? 'withTitles' : 'aggregate', { n: currentResult.titleCount })}</p>
      <h4>{currentResult.headline}</h4><p>{currentResult.note}</p>
      <dl>{(['volume', 'rhythm', 'themes'] as const).map(key => <div key={key}><dt>{text(key)}</dt><dd>{currentResult.comments[key]}</dd></div>)}</dl>
      <p className={styles.help}>{text('interpretation')}</p>
      <button type="button" className={styles.primary} onClick={() => {
        if (currentResult.summaryRevision === summary.revision && currentResult.locale === locale) onApply(currentResult);
      }}>{text('apply')}</button>
    </section>}
  </section>;
}

export default AiPanel;
