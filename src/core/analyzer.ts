import { PROVIDERS, THEMES, type AnalysisOptions, type Diagnostic, type NormalizedRecord, type ParsedSource, type SourceReport, type TitleCandidate, type YearSummary, type SignatureId, type ModelStat } from '../types';
import { safeTitleText } from '../ai/privacy';
import { ImportError, LIMITS } from './limits';
import { TERM_ORDER } from './lexicon';

interface StoredSource extends ParsedSource { inputBytes?: number; expandedBytes?: number }
interface LocalInstant { date: string; year: number; hour: number }

function winner(a: NormalizedRecord, b: NormalizedRecord): NormalizedRecord {
  const delta = (a.messageRevision ?? -Infinity) - (b.messageRevision ?? -Infinity);
  if (!Number.isNaN(delta) && delta !== 0) return delta > 0 ? a : b;
  const conversationDelta = (a.conversationRevision ?? -Infinity) - (b.conversationRevision ?? -Infinity);
  if (!Number.isNaN(conversationDelta) && conversationDelta !== 0) return conversationDelta > 0 ? a : b;
  // Lexical digest and normalized-record tie-break never depends on import order.
  const aa = a.contentDigest + JSON.stringify(a); const bb = b.contentDigest + JSON.stringify(b);
  return aa <= bb ? a : b;
}

function localInstant(at: number, formatter: Intl.DateTimeFormat): LocalInstant {
  const parts = formatter.formatToParts(new Date(at));
  const value = (type: Intl.DateTimeFormatPartTypes): string => parts.find(part => part.type === type)?.value ?? '';
  return { date: `${value('year')}-${value('month')}-${value('day')}`, year: Number(value('year')), hour: Number(value('hour')) % 24 };
}

function ordinal(date: string): number { return Date.parse(`${date}T00:00:00Z`) / 86_400_000; }

function modelDisplay(raw: string, isDemo: boolean): { label: string; recognized: boolean } {
  if (isDemo && /^demo-model-[abc]$/.test(raw)) return { label: `Demo model ${raw.slice(-1).toUpperCase()}`, recognized: true };
  if (/^gpt-(?:4o|4\.1|5)(?:-mini|-nano)?(?:-\d{4}-\d{2}-\d{2})?$/.test(raw)) return { label: raw.replace(/-\d{4}-\d{2}-\d{2}$/, ''), recognized: true };
  if (/^claude-(?:sonnet|opus|haiku)-[345](?:[.-]\d)?(?:-\d{8})?$/.test(raw)) return { label: raw.replace(/-\d{8}$/, ''), recognized: true };
  if (/^gemini-[123](?:\.\d)?-(?:flash|pro)(?:-lite)?$/.test(raw)) return { label: raw, recognized: true };
  return { label: 'Other recorded model', recognized: false };
}

export function chooseSignature(total: number, themeCounts: Map<string, number>, streak: number, lateNightShare: number | null, lateNightMessages: number): SignatureId {
  if (total < 10) return 'first';
  const names: Record<string, SignatureId> = { coding: 'builder', writing: 'storyteller', learning: 'reader', planning: 'planner', design: 'visual', play: 'playful', cooking: 'kitchen' };
  const sorted = THEMES.filter(theme => theme !== 'other').map(id => ({ id, count: themeCounts.get(id) ?? 0 })).sort((a, b) => b.count - a.count || THEMES.indexOf(a.id) - THEMES.indexOf(b.id));
  const top = sorted[0];
  if (top && top.count >= 10 && top.count / total >= 0.4) return names[top.id] ?? 'generalist';
  if (streak >= 7) return 'steady';
  if (lateNightMessages >= 10 && lateNightShare !== null && lateNightShare >= 0.35) return 'night';
  return 'generalist';
}

/** Keeps every per-source normalized variant, so removing a winning snapshot is reversible. */
export class AnalysisStore {
  private readonly sources = new Map<string, StoredSource>();
  private revision = 0;
  private demo = false;
  private selectionKey = '';

  get sourceCount(): number { return this.sources.size; }
  get inputBytes(): number { return [...this.sources.values()].reduce((sum, source) => sum + (source.inputBytes ?? 0), 0); }
  get expandedBytes(): number { return [...this.sources.values()].reduce((sum, source) => sum + (source.expandedBytes ?? 0), 0); }
  get recordsCount(): number { return [...this.sources.values()].reduce((sum, source) => sum + source.records.length, 0); }

  addSource(source: StoredSource): SourceReport {
    const duplicate = [...this.sources.values()].find(existing => existing.fileDigest === source.fileDigest);
    if (duplicate) {
      const previousCopies = duplicate.report.warnings.find(warning => warning.code === 'DUPLICATE_FILE')?.count ?? 0;
      const report: SourceReport = {
        ...duplicate.report,
        duplicates: duplicate.report.duplicates + source.records.length,
        warnings: [
          ...duplicate.report.warnings.filter(warning => warning.code !== 'DUPLICATE_FILE'),
          { code: 'DUPLICATE_FILE', count: previousCopies + 1 },
        ],
      };
      // Persist diagnostic-only changes: the UI reads the refreshed summary, not this return value.
      this.sources.set(report.id, { ...duplicate, report }); this.revision += 1;
      return report;
    }
    if (this.sources.size >= LIMITS.files) throw new ImportError('FILE_COUNT_LIMIT');
    if (this.inputBytes + (source.inputBytes ?? 0) > LIMITS.inputBytes) throw new ImportError('SESSION_INPUT_LIMIT');
    if (this.expandedBytes + (source.expandedBytes ?? 0) > LIMITS.expandedBytes) throw new ImportError('EXPANDED_LIMIT');
    if (this.recordsCount + source.records.length > LIMITS.records) throw new ImportError('RECORD_LIMIT');
    const existing = new Set([...this.sources.values()].flatMap(item => item.records.map(record => record.id)));
    const seen = new Set<string>(); let duplicates = 0;
    for (const record of source.records) { if (existing.has(record.id) || seen.has(record.id)) duplicates += 1; seen.add(record.id); }
    const report = { ...source.report, duplicates };
    this.sources.set(report.id, { ...source, report }); this.revision += 1;
    return report;
  }

  removeSource(id: string): void { if (this.sources.delete(id)) this.revision += 1; if (!this.sources.size) this.demo = false; }
  clear(): void { this.sources.clear(); this.demo = false; this.revision += 1; }
  setDemo(value: boolean): void { this.demo = value; }
  isDemo(): boolean { return this.demo; }

  summarize(options: AnalysisOptions): YearSummary {
    if (options.period !== 'all' && !/^\d{4}$/.test(options.period)) throw new ImportError('INVALID_PERIOD');
    if (options.providers.some(value => !PROVIDERS.includes(value))) throw new ImportError('INVALID_PROVIDER');
    let formatter: Intl.DateTimeFormat;
    try { formatter = new Intl.DateTimeFormat('en-CA-u-ca-iso8601-nu-latn', { timeZone: options.timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }); }
    catch { throw new ImportError('INVALID_TIMEZONE'); }
    const selectionKey = JSON.stringify([options.period, options.timeZone, [...new Set(options.providers)].sort()]);
    if (selectionKey !== this.selectionKey) { this.selectionKey = selectionKey; this.revision += 1; }
    const enabled = new Set(options.providers);
    const enabledSources = [...this.sources.values()].filter(source => enabled.has(source.report.provider));
    const index = new Map<string, NormalizedRecord>(); let conflicts = 0; let duplicates = 0;
    for (const source of enabledSources) {
      for (const record of source.records) {
        const previous = index.get(record.id);
        if (previous) { duplicates += 1; if (JSON.stringify(previous) !== JSON.stringify(record)) conflicts += 1; index.set(record.id, winner(previous, record)); }
        else index.set(record.id, record);
      }
    }
    const records = [...index.values()];
    const local = new Map<string, LocalInstant>();
    for (const record of records) if (record.at !== null) local.set(record.id, localInstant(record.at, formatter));
    const allUsers = records.filter(record => record.role === 'user');
    const availableYears = [...new Set(allUsers.flatMap(record => { const date = local.get(record.id); return date ? [date.year] : []; }))].sort((a, b) => a - b);
    const undated = allUsers.filter(record => record.at === null).length;
    const selected = allUsers.filter(record => options.period === 'all' || local.get(record.id)?.year === Number(options.period));
    const conversations = new Set(selected.flatMap(record => record.conversationId === null ? [] : [record.conversationId]));
    const hourCounts = Array<number>(24).fill(0); const days = new Map<string, number>();
    const themes = new Map<string, number>(THEMES.map(theme => [theme, 0])); const terms = new Map<string, number>();
    for (const record of selected) {
      themes.set(record.theme, (themes.get(record.theme) ?? 0) + 1);
      for (const term of record.terms) terms.set(term, (terms.get(term) ?? 0) + 1);
      const stamp = local.get(record.id);
      if (stamp) { hourCounts[stamp.hour] = (hourCounts[stamp.hour] ?? 0) + 1; days.set(stamp.date, (days.get(stamp.date) ?? 0) + 1); }
    }
    const dailyCounts = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }));
    const dated = dailyCounts.reduce((sum, item) => sum + item.count, 0);
    const busiestDay = [...dailyCounts].sort((a, b) => b.count - a.count || a.date.localeCompare(b.date))[0] ?? null;
    let longestStreak: YearSummary['longestStreak'] = null; let start = ''; let previous = -Infinity; let current = 0;
    for (const item of dailyCounts) {
      const day = ordinal(item.date);
      if (day === previous + 1) current += 1; else { current = 1; start = item.date; }
      if (!longestStreak || current > longestStreak.days) longestStreak = { days: current, start, end: item.date };
      previous = day;
    }
    const lateNightMessages = hourCounts.slice(0, 5).reduce((sum, count) => sum + count, 0);
    const lateNightShare = dated ? lateNightMessages / dated : null;
    const unthreaded = selected.filter(record => record.conversationId === null).length;
    const providerRows = PROVIDERS.filter(kind => selected.some(record => record.provider === kind)).map(kind => {
      const users = selected.filter(record => record.provider === kind);
      return { provider: kind, userMessages: users.length, conversations: new Set(users.flatMap(record => record.conversationId ? [record.conversationId] : [])).size, unthreaded: users.filter(record => record.conversationId === null).length };
    });
    const assistants = records.filter(record => record.role === 'assistant' && record.conversationId !== null && conversations.has(record.conversationId) && (options.period === 'all' || local.get(record.id)?.year === Number(options.period)));
    const modelRows = new Map<string, ModelStat>(); const rawModels = new Set<string>(); let labeled = 0;
    for (const record of assistants) {
      if (!record.model) continue;
      labeled += 1; rawModels.add(`${record.provider}\0${record.model}`);
      const display = modelDisplay(record.model, this.demo); const key = `${record.provider}\0${display.label}`;
      const existing = modelRows.get(key);
      if (existing) existing.count += 1; else modelRows.set(key, { provider: record.provider, label: display.label, recognized: display.recognized, count: 1 });
    }
    const bodyDigests = new Set([...this.sources.values()].flatMap(source => source.records.filter(record => record.role === 'user').map(record => record.contentDigest)));
    const conversationCounts = new Map<string, number>();
    for (const record of selected) if (record.conversationId) conversationCounts.set(record.conversationId, (conversationCounts.get(record.conversationId) ?? 0) + 1);
    const candidateIndex = new Map<string, TitleCandidate>();
    for (const source of enabledSources) for (const candidate of source.titles) {
      if (conversations.has(candidate.conversationId) && !bodyDigests.has(candidate.digest) && candidate.provider !== 'gemini' && safeTitleText(candidate.text)) candidateIndex.set(candidate.id, candidate);
    }
    const titleCandidates = [...candidateIndex.values()].sort((a, b) => (conversationCounts.get(b.conversationId) ?? 0) - (conversationCounts.get(a.conversationId) ?? 0) || a.text.localeCompare(b.text, 'en')).filter((candidate, position, array) => array.findIndex(item => item.conversationId === candidate.conversationId) === position).slice(0, 6);
    const warningCounts = new Map<string, number>();
    for (const source of enabledSources) for (const item of source.report.warnings) warningCounts.set(item.code, (warningCounts.get(item.code) ?? 0) + (item.count ?? 1));
    if (conflicts) warningCounts.set('CONFLICTING_SNAPSHOTS', conflicts);
    if (duplicates) warningCounts.set('DUPLICATE_RECORDS', duplicates);
    if (unthreaded) warningCounts.set('UNTHREADED_PROMPTS', unthreaded);
    const warnings: Diagnostic[] = [...warningCounts].map(([code, count]) => ({ code, count }));
    return {
      schemaVersion: 1, revision: this.revision, isDemo: this.demo, period: options.period, timeZone: options.timeZone, availableYears,
      userMessages: selected.length, datedUserMessages: dated, undatedIncluded: options.period === 'all' ? undated : 0, undatedExcluded: options.period === 'all' ? 0 : undated,
      knownConversations: conversations.size, unthreadedUserMessages: unthreaded, conversationCoverage: selected.length === 0 || unthreaded === selected.length ? 'unavailable' : unthreaded ? 'partial' : 'complete',
      timeCoverage: dated === 0 ? 'unavailable' : undated ? 'partial' : 'complete', activeDays: dailyCounts.length, firstDate: dailyCounts[0]?.date ?? null, lastDate: dailyCounts.at(-1)?.date ?? null,
      busiestDay, longestStreak, dailyCounts, hourCounts, peakHour: dated ? hourCounts.indexOf(Math.max(...hourCounts)) : null, lateNightMessages, lateNightShare,
      providers: providerRows, models: [...modelRows.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'en')), observedAssistantMessages: assistants.length, labeledAssistantMessages: labeled, distinctRecordedModels: rawModels.size,
      themes: THEMES.map(id => ({ id, count: themes.get(id) ?? 0 })), keywords: [...terms].filter(([, count]) => count >= 3).sort(([a, ac], [b, bc]) => bc - ac || (TERM_ORDER.get(a) ?? 0) - (TERM_ORDER.get(b) ?? 0)).slice(0, 8).map(([term, count]) => ({ term, count })),
      readableUserMessages: selected.filter(record => record.readable).length,
      signature: chooseSignature(selected.length, themes, longestStreak?.days ?? 0, lateNightShare, lateNightMessages), titleCandidates, sources: [...this.sources.values()].map(source => source.report), warnings,
    };
  }
}
