import type { YearSummary } from '../../src/types';

export function summaryFixture(): YearSummary {
  return {
    schemaVersion: 1, revision: 7, isDemo: false, period: '2026', timeZone: 'Pacific/Auckland', availableYears: [2026],
    userMessages: 50, datedUserMessages: 50, undatedIncluded: 0, undatedExcluded: 0, knownConversations: 5, unthreadedUserMessages: 10,
    conversationCoverage: 'partial', timeCoverage: 'complete', activeDays: 8, firstDate: '2026-01-01', lastDate: '2026-12-01',
    busiestDay: { date: '2026-12-01', count: 12 }, longestStreak: { days: 5, start: '2026-01-01', end: '2026-01-05' },
    dailyCounts: [{ date: '2026-01-01', count: 50 }], hourCounts: [50, ...Array<number>(23).fill(0)], peakHour: 0,
    lateNightMessages: 8, lateNightShare: 0.16,
    providers: [
      { provider: 'chatgpt', userMessages: 25, conversations: 3, unthreaded: 0 },
      { provider: 'claude', userMessages: 15, conversations: 2, unthreaded: 0 },
      { provider: 'gemini', userMessages: 10, conversations: 0, unthreaded: 10 },
    ], models: [], observedAssistantMessages: 0, labeledAssistantMessages: 0, distinctRecordedModels: 0,
    themes: [{ id: 'coding', count: 15 }, { id: 'writing', count: 12 }, { id: 'learning', count: 10 }, { id: 'planning', count: 8 }, { id: 'other', count: 5 }],
    keywords: [{ term: 'private-person@example.com', count: 50 }], readableUserMessages: 50, signature: 'generalist',
    titleCandidates: [
      { id: 'title-one', provider: 'chatgpt', text: 'Garden sketches', conversationId: 'private-conversation-id', digest: 'local-digest' },
      { id: 'title-two', provider: 'claude', text: 'Paper dragons', conversationId: 'private-claude-id', digest: 'local-digest-two' },
      { id: 'gemini-prompt', provider: 'gemini', text: 'Prompted my entire message', conversationId: 'never-send', digest: 'never-send' },
    ],
    sources: [{ id: 'private-file-id', name: 'private-finances.zip', provider: 'chatgpt', userMessages: 25, skipped: 0, duplicates: 0, warnings: [] }], warnings: [],
  };
}

export const validNote = {
  headline: 'The curious maker',
  note: 'Your questions often became things to build, with room left for stories and discovery.',
  comments: {
    volume: 'A growing collection of questions.',
    rhythm: 'Your pages filled at their own pace.',
    themes: 'Making things kept returning to the margins.',
  },
};
