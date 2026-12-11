import { describe, expect, it } from 'vitest';
import { AnalysisStore } from '../../src/core/analyzer';
import { normalizeMessage, normalizeTitle } from '../../src/core/normalize';
import { analyzeText } from '../../src/core/lexicon';
import type { ParsedSource } from '../../src/types';
import { PROVIDERS } from '../../src/types';

const salt = 'same-salt';
const options = { period:'2026' as const, timeZone:'UTC', providers:[...PROVIDERS] };
const record = (text: string, at: number | null, id: string | null = 'one', revision: number | null = null) => normalizeMessage({provider:'chatgpt',conversationId:'thread',messageId:id,role:'user',text,at,messageRevision:revision},salt);
function source(id: string, records: ParsedSource['records']): ParsedSource {
  return { report:{id,name:'synthetic.json',provider:'chatgpt',userMessages:records.length,skipped:0,duplicates:0,warnings:[]}, records, titles:[],fileDigest:id };
}

describe('aggregate invariants and privacy', () => {
  it('merges stable identities and restores an older source variant after removal', async () => {
    const store = new AnalysisStore();
    store.addSource(source('old',[await record('code',Date.parse('2026-01-01T12:00:00Z'),'same',1)]));
    store.addSource(source('new',[await record('story',Date.parse('2026-01-02T12:00:00Z'),'same',2)]));
    expect(store.summarize(options).userMessages).toBe(1);
    expect(store.summarize(options).firstDate).toBe('2026-01-02');
    store.removeSource('new');
    expect(store.summarize(options).firstDate).toBe('2026-01-01');
    expect(store.summarize(options).themes[0]?.count).toBe(1);
  });

  it('fallback digests merge overlapping exports but preserve repeated different-time prompts', async () => {
    const records = [await record('code',Date.parse('2026-01-01T12:00:00Z'),null),await record('code',Date.parse('2026-01-01T12:01:00Z'),null)];
    const store = new AnalysisStore(); store.addSource(source('one',records)); store.addSource(source('two',records));
    expect(store.summarize(options).userMessages).toBe(2);
    store.removeSource('one'); expect(store.summarize(options).userMessages).toBe(2);
    store.addSource(source('two',records)); expect(store.sourceCount).toBe(1);
  });

  it('persists exact-file duplicate diagnostics without another source or record copy', async () => {
    const records = [await record('code',Date.parse('2026-01-01T12:00:00Z'),'a'),await record('story',Date.parse('2026-01-01T12:01:00Z'),'b')];
    const original = source('original',records);
    const repeat = { ...source('repeat',records), fileDigest: original.fileDigest };
    const store = new AnalysisStore(); store.addSource(original);
    const before = store.summarize(options);
    store.addSource(repeat);
    const after = store.summarize(options);
    expect(store.sourceCount).toBe(1); expect(store.recordsCount).toBe(2);
    expect(after.userMessages).toBe(2);
    expect(after.revision).toBeGreaterThan(before.revision);
    expect(after.sources[0]?.duplicates).toBe(2);
    expect(after.sources[0]?.warnings).toContainEqual({code:'DUPLICATE_FILE',count:1});
    store.addSource(repeat);
    const third = store.summarize(options);
    expect(third.sources[0]?.duplicates).toBe(4);
    expect(third.sources[0]?.warnings.filter(warning => warning.code === 'DUPLICATE_FILE')).toEqual([{code:'DUPLICATE_FILE',count:2}]);
    expect(store.sourceCount).toBe(1); expect(store.recordsCount).toBe(2);
  });

  it('never replaces missing message timestamps with container dates', async () => {
    const store = new AnalysisStore();
    store.addSource(source('one',[await record('code',null,'missing'),await record('story',Date.parse('2026-01-01T00:00:00Z'),'dated')]));
    const year = store.summarize(options); const all = store.summarize({...options,period:'all'});
    expect(year.userMessages).toBe(1); expect(year.undatedExcluded).toBe(1); expect(year.timeCoverage).toBe('partial');
    expect(all.userMessages).toBe(2); expect(all.datedUserMessages).toBe(1); expect(all.undatedIncluded).toBe(1);
  });

  it('uses local calendar days across year and DST boundaries', async () => {
    const store = new AnalysisStore();
    const times = ['2026-01-01T00:30:00Z','2026-03-07T17:00:00Z','2026-03-08T16:00:00Z','2026-03-09T16:00:00Z'];
    store.addSource(source('one',await Promise.all(times.map((date,index)=>record('code',Date.parse(date),String(index))))));
    const report = store.summarize({...options,timeZone:'America/New_York'});
    expect(report.userMessages).toBe(3); expect(report.availableYears).toEqual([2025,2026]);
    expect(report.longestStreak).toEqual({days:3,start:'2026-03-07',end:'2026-03-09'});
  });

  it('buckets only dated prompts from selected providers in reporting time', async () => {
    const store = new AnalysisStore();
    const utc = Date.parse('2026-01-01T02:00:00Z');
    store.addSource(source('chatgpt', [await record('code', utc), await record('story', null, 'undated')]));
    const claude = await normalizeMessage({ provider: 'claude', conversationId: 'thread', messageId: 'prompt', role: 'user', at: utc, text: 'story' }, salt);
    const other = source('claude', [claude]);
    other.report.provider = 'claude';
    store.addSource(other);

    const report = store.summarize({ period: '2025', timeZone: 'America/New_York', providers: ['chatgpt'] });
    expect(report.hourCounts).toEqual(Array.from({ length: 24 }, (_, hour) => hour === 21 ? 1 : 0));
    expect(report.peakHour).toBe(21);
    expect(report.undatedExcluded).toBe(1);
  });

  it('rejects genuine titles equal to full message bodies', async () => {
    const data = source('one',[await record('Build a paper bird',Date.parse('2026-01-01T00:00:00Z'))]);
    const title = await normalizeTitle('chatgpt','thread','Build a paper bird',salt);
    if (title) data.titles.push(title);
    const store = new AnalysisStore(); store.addSource(data);
    expect(store.summarize(options).titleCandidates).toEqual([]);
    expect(await normalizeTitle('chatgpt','thread','Paper\nbirds',salt)).toBeNull();
  });

  it('never emits arbitrary user words as keywords and matches whole Latin words', () => {
    expect(analyzeText('supersecretname code code').terms).toEqual(['code']);
    expect(analyzeText('planned').terms).toEqual([]);
    expect(analyzeText('plan').terms).toEqual(['plan']);
    expect(analyzeText('故事').terms).toEqual(['故事']);
    expect(analyzeText('程式碼').terms).toEqual(['程式碼']);
    expect(analyzeText('```python\nprivate code\n``` story').theme).toBe('writing');
  });

  it('changes summary revision for settings and retains it for identical re-renders', async () => {
    const store = new AnalysisStore(); store.addSource(source('one',[await record('code',Date.parse('2026-01-01T00:00:00Z'))]));
    const first = store.summarize(options);
    expect(store.summarize(options).revision).toBe(first.revision);
    expect(store.summarize({...options, period:'all'}).revision).toBeGreaterThan(first.revision);
    const second = store.summarize(options);
    expect(second.revision).toBeGreaterThan(first.revision);
  });

  it('does not expose arbitrary model identifiers in the presentation summary', async () => {
    const assistant = await normalizeMessage({provider:'chatgpt',conversationId:'thread',messageId:'reply',role:'assistant',text:'reply',at:Date.parse('2026-01-01T00:01:00Z'),model:'private-account-credential'},salt);
    const store = new AnalysisStore(); store.addSource(source('one',[await record('code',Date.parse('2026-01-01T00:00:00Z')),assistant]));
    const summary = store.summarize(options);
    expect(summary.models).toEqual([{provider:'chatgpt',label:'Other recorded model',count:1,recognized:false}]);
    expect(JSON.stringify(summary)).not.toContain('private-account-credential');
  });
});
