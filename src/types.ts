export const PROVIDERS = ['chatgpt', 'claude', 'gemini'] as const;
export type Provider = (typeof PROVIDERS)[number];
export const LOCALES = ['en', 'zh-Hans', 'zh-Hant', 'ja', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export type Period = `${number}` | 'all';
export const THEMES = ['coding', 'writing', 'learning', 'planning', 'design', 'play', 'cooking', 'other'] as const;
export type ThemeId = (typeof THEMES)[number];
export type Coverage = 'complete' | 'partial' | 'unavailable';
export type SignatureId = 'first' | 'builder' | 'storyteller' | 'reader' | 'planner' | 'visual' | 'playful' | 'kitchen' | 'steady' | 'night' | 'generalist';

export interface Diagnostic { code: string; count?: number }
export interface NormalizedRecord {
  id: string;
  provider: Provider;
  conversationId: string | null;
  role: 'user' | 'assistant';
  at: number | null;
  messageRevision: number | null;
  conversationRevision: number | null;
  model: string | null;
  theme: ThemeId;
  terms: string[];
  readable: boolean;
  truncated: boolean;
  contentDigest: string;
}
export interface TitleCandidate {
  id: string;
  provider: Provider;
  text: string;
  conversationId: string;
  digest: string;
}
export interface SourceReport {
  id: string;
  name: string;
  provider: Provider;
  userMessages: number;
  skipped: number;
  duplicates: number;
  warnings: Diagnostic[];
}
export interface ParsedSource {
  report: SourceReport;
  records: NormalizedRecord[];
  titles: TitleCandidate[];
  fileDigest: string;
}
export interface ProviderStat {
  provider: Provider;
  userMessages: number;
  conversations: number;
  unthreaded: number;
}
export interface ModelStat {
  provider: Provider;
  label: string;
  count: number;
  recognized: boolean;
}
export interface ThemeStat { id: ThemeId; count: number }
export interface KeywordStat { term: string; count: number }
export interface AnalysisOptions {
  period: Period;
  timeZone: string;
  providers: Provider[];
}
export interface YearSummary {
  schemaVersion: 1;
  revision: number;
  isDemo: boolean;
  period: Period;
  timeZone: string;
  availableYears: number[];
  userMessages: number;
  datedUserMessages: number;
  undatedIncluded: number;
  undatedExcluded: number;
  knownConversations: number;
  unthreadedUserMessages: number;
  conversationCoverage: Coverage;
  timeCoverage: Coverage;
  activeDays: number;
  firstDate: string | null;
  lastDate: string | null;
  busiestDay: { date: string; count: number } | null;
  longestStreak: { days: number; start: string; end: string } | null;
  dailyCounts: { date: string; count: number }[];
  hourCounts: number[];
  peakHour: number | null;
  lateNightMessages: number;
  lateNightShare: number | null;
  providers: ProviderStat[];
  models: ModelStat[];
  observedAssistantMessages: number;
  labeledAssistantMessages: number;
  distinctRecordedModels: number;
  themes: ThemeStat[];
  keywords: KeywordStat[];
  readableUserMessages: number;
  signature: SignatureId;
  titleCandidates: TitleCandidate[];
  sources: SourceReport[];
  warnings: Diagnostic[];
}
export interface ImportProgress {
  stage: 'checking' | 'reading' | 'combining' | 'counting';
  filename: string;
  current: number;
  total: number;
}
export interface ImportFailure { name: string; code: string }
export interface ImportOutcome { sources: SourceReport[]; failures: ImportFailure[] }
export type AiProvider = 'openai' | 'openrouter' | 'custom' | 'anthropic' | 'gemini';
export interface ByokConfig {
  provider: AiProvider;
  endpoint: string;
  model: string;
  key: string;
  workspaceId?: string;
}
export interface AiNote {
  headline: string;
  note: string;
  comments: { volume: string; rhythm: string; themes: string };
  titleCount: number;
  summaryRevision: number;
  locale: Locale;
}
