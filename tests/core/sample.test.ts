import { beforeAll, describe, expect, it } from 'vitest';
import { AnalysisStore } from '../../src/core/analyzer';
import { buildSample } from '../../src/demo/sample';
import { PROVIDERS } from '../../src/types';

describe('canonical synthetic demo golden results', () => {
  const store = new AnalysisStore();
  beforeAll(async () => { for (const source of await buildSample('test-salt')) store.addSource(source); store.setDemo(true); });
  it.each([
    ['2025', 5, 2, 0, 2, 2, 1, 5, 5, 2],
    ['2026', 48, 6, 12, 8, 5, 8, 36, 28, 3],
    ['all', 53, 8, 12, 10, 7, 9, 41, 33, 3],
  ] as const)('%s totals and invariants match the brief', (period, messages, conversations, unthreaded, days, streak, night, replies, labeled, models) => {
    const result = store.summarize({ period, timeZone: 'UTC', providers: [...PROVIDERS] });
    expect(result.isDemo).toBe(true);
    expect(result.userMessages).toBe(messages);
    expect(result.knownConversations).toBe(conversations);
    expect(result.unthreadedUserMessages).toBe(unthreaded);
    expect(result.activeDays).toBe(days);
    expect(result.longestStreak?.days).toBe(streak);
    expect(result.lateNightMessages).toBe(night);
    expect(result.observedAssistantMessages).toBe(replies);
    expect(result.labeledAssistantMessages).toBe(labeled);
    expect(result.distinctRecordedModels).toBe(models);
    expect(result.peakHour).toBe(9);
    expect(result.themes.reduce((sum, theme) => sum + theme.count, 0)).toBe(messages);
    expect(result.providers.reduce((sum, provider) => sum + provider.userMessages, 0)).toBe(messages);
    expect(result.hourCounts.reduce((sum, count) => sum + count, 0)).toBe(messages);
    expect(result.dailyCounts.reduce((sum, date) => sum + date.count, 0)).toBe(messages);
    expect(result.signature).toBe(period === '2025' ? 'first' : 'builder');
  });
  it('2026 hour bins, day counts and theme totals are exact', () => {
    const result = store.summarize({ period: '2026', timeZone: 'UTC', providers: [...PROVIDERS] });
    expect(result.hourCounts).toEqual([3,1,2,2,0,0,0,0,2,9,7,6,4,2,4,2,0,0,2,0,2,0,0,0]);
    expect(result.dailyCounts.map(row => row.count)).toEqual([3,4,3,4,5,5,8,16]);
    expect(result.busiestDay).toEqual({ date: '2026-12-01', count: 16 });
    expect(result.longestStreak).toEqual({ days: 5, start: '2026-01-01', end: '2026-01-05' });
    expect(result.providers.map(row => row.userMessages)).toEqual([18,18,12]);
    expect(result.themes.slice(0,4).map(row => row.count)).toEqual([26,11,9,2]);
    expect(result.keywords).toEqual([{ term:'code', count:26 }, { term:'story', count:11 }, { term:'explain', count:9 }]);
    expect(result.conversationCoverage).toBe('partial');
    expect(result.timeCoverage).toBe('complete');
  });
  it('all-time stitches the cross-year calendar streak', () => {
    const result = store.summarize({ period: 'all', timeZone: 'UTC', providers: [...PROVIDERS] });
    expect(result.longestStreak).toEqual({ days: 7, start:'2025-12-30', end:'2026-01-05' });
    expect(result.hourCounts).toEqual([4,1,2,2,0,0,0,0,2,12,7,6,4,3,4,2,0,0,2,0,2,0,0,0]);
  });
});
