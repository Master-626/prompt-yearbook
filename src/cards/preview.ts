import type { YearSummary } from '../types';

/** Only fabricated aggregate values: the landing preview never reads an archive. */
export const previewSummary: YearSummary = {
  schemaVersion: 1, revision: 0, isDemo: true, period: '2026', timeZone: 'UTC', availableYears: [2026, 2025],
  userMessages: 48, datedUserMessages: 48, undatedIncluded: 0, undatedExcluded: 0, knownConversations: 6,
  unthreadedUserMessages: 12, conversationCoverage: 'partial', timeCoverage: 'complete', activeDays: 8,
  firstDate: '2026-01-01', lastDate: '2026-12-01', busiestDay: { date: '2026-12-01', count: 16 },
  longestStreak: { days: 5, start: '2026-01-01', end: '2026-01-05' },
  dailyCounts: [{ date: '2026-01-01', count: 3 }, { date: '2026-01-02', count: 4 }, { date: '2026-01-03', count: 3 }, { date: '2026-01-04', count: 4 }, { date: '2026-01-05', count: 5 }, { date: '2026-03-13', count: 5 }, { date: '2026-09-11', count: 8 }, { date: '2026-12-01', count: 16 }],
  hourCounts: [3, 1, 2, 2, 0, 0, 0, 0, 2, 9, 7, 6, 4, 2, 4, 2, 0, 0, 2, 0, 2, 0, 0, 0], peakHour: 9, lateNightMessages: 8, lateNightShare: 8 / 48,
  providers: [{ provider: 'chatgpt', userMessages: 18, conversations: 3, unthreaded: 0 }, { provider: 'claude', userMessages: 18, conversations: 3, unthreaded: 0 }, { provider: 'gemini', userMessages: 12, conversations: 0, unthreaded: 12 }],
  models: [{ provider: 'chatgpt', label: 'Demo model A', count: 10, recognized: true }, { provider: 'chatgpt', label: 'Demo model B', count: 8, recognized: true }, { provider: 'claude', label: 'Demo model C', count: 10, recognized: true }],
  observedAssistantMessages: 36, labeledAssistantMessages: 28, distinctRecordedModels: 3,
  themes: [{ id: 'coding', count: 26 }, { id: 'writing', count: 11 }, { id: 'learning', count: 9 }, { id: 'planning', count: 2 }],
  keywords: [{ term: 'code', count: 26 }, { term: 'story', count: 11 }, { term: 'explain', count: 9 }], readableUserMessages: 48,
  signature: 'builder', titleCandidates: [], sources: [], warnings: [],
};
