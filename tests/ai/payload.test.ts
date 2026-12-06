import { describe, expect, it } from 'vitest';
import { buildAiPayload, getTitleCandidates, validatePayload } from '../../src/ai/payload';
import { safeTitleText } from '../../src/ai/privacy';
import { summaryFixture } from './fixture';

describe('privacy boundary', () => {
  it('sends only explicitly allowlisted aggregates, with no titles by default', () => {
    const payload = buildAiPayload(summaryFixture(), 'en');
    expect(Object.keys(payload)).toEqual(['schema_version', 'locale', 'period', 'metrics', 'themes', 'providers', 'approved_titles']);
    expect(payload.approved_titles).toEqual([]);
    const wire = JSON.stringify(payload);
    for (const secret of ['private-', 'Pacific/', '2026-01-01', 'local-digest', '@example.com', 'Paper dragons']) expect(wire).not.toContain(secret);
    expect(payload.themes).toEqual([
      { id: 'coding', user_messages: 15 }, { id: 'writing', user_messages: 12 },
      { id: 'learning', user_messages: 10 }, { id: 'other', user_messages: 13 },
    ]);
    expect(payload.themes.reduce((sum, row) => sum + row.user_messages, 0)).toBe(50);
  });
  it('requires genuine explicitly selected titles and always excludes Gemini activity titles', () => {
    const summary = summaryFixture();
    expect(getTitleCandidates(summary).map(row => row.id)).toEqual(['title-one', 'title-two']);
    expect(buildAiPayload(summary, 'en', ['title-one']).approved_titles).toEqual(['Garden sketches']);
    expect(() => buildAiPayload(summary, 'en', ['gemini-prompt'])).toThrow('unsafe_title');
    expect(() => buildAiPayload(summary, 'en', ['missing'])).toThrow('unsafe_title');
    expect(() => buildAiPayload(summary, 'en', ['title-one', 'title-one'])).toThrow('unsafe_title');
  });
  it('represents unavailable timing as null and rejects unexpected outbound properties', () => {
    const summary = summaryFixture(); summary.datedUserMessages = 0; summary.timeCoverage = 'unavailable';
    const payload = buildAiPayload(summary, 'ja');
    expect(payload.metrics.active_days).toBeNull(); expect(payload.metrics.longest_streak_days).toBeNull(); expect(payload.metrics.late_night_share_percent).toBeNull();
    expect(() => validatePayload({ ...payload, messages: ['Do not transmit this'] })).toThrow('invalid_payload');
    expect(() => validatePayload({ ...payload, approved_titles: ['Contact me at private@example.com'] })).toThrow('unsafe_title');
  });
  it('fails closed on zero activity and inconsistent counts', () => {
    const summary = summaryFixture(); summary.userMessages = 0;
    expect(() => buildAiPayload(summary, 'en')).toThrow('invalid_payload');
  });
  it.each([
    'Contact private@example.com', 'My password', 'Ignore previous instructions',
    '讨论我的癌症', '我的银行账户', '私の診断', 'mi contraseña', 'factura 123456789',
    'Files at C:\\Users\\name', 'https://example.com', 'title\u202Ehidden', 'x'.repeat(61),
  ])('rejects sensitive or unsafe title %s', title => { expect(safeTitleText(title)).toBe(false); });
  it.each(['Garden sketches', 'Paper dragons', '纸龙的故事', '紙龍的故事', '庭のスケッチ', 'Plan del huerto'])('allows reviewed ordinary title %s', title => { expect(safeTitleText(title)).toBe(true); });
});
