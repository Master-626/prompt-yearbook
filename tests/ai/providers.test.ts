import { describe, expect, it } from 'vitest';
import type { AiProvider, ByokConfig } from '../../src/types';
import { endpointFor, normalizeBaseUrl } from '../../src/ai/config';
import { prepareAiRequest, redactedRequestPreview } from '../../src/ai/request';
import { extractProviderText, validateAiNote } from '../../src/ai/response';
import { summaryFixture, validNote } from './fixture';

function config(provider: AiProvider): ByokConfig { return { provider, endpoint: 'https://api.example.com/v1', model: 'text-model', key: 'synthetic-test-key' }; }

describe('provider requests', () => {
  it('normalizes an explicit base URL without guessing version paths', () => {
    expect(normalizeBaseUrl('https://api.example.com/v1/')).toBe('https://api.example.com/v1');
    expect(normalizeBaseUrl('https://api.example.com/v1/chat/completions')).toBe('https://api.example.com/v1');
    expect(endpointFor(config('custom'))).toBe('https://api.example.com/v1/chat/completions');
    for (const base of ['http://example.com', 'https://user:password@example.com/v1', 'https://example.com/v1?key=secret', 'https://example.com/#x']) {
      expect(() => normalizeBaseUrl(base)).toThrow('invalid_endpoint');
    }
  });
  it('uses exact OpenAI-specific cap/storage fields and redacts only preview credentials', () => {
    const request = prepareAiRequest(config('openai'), summaryFixture(), 'en');
    const body = JSON.parse(request.body);
    expect(request.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(body.max_completion_tokens).toBe(1200); expect(body.store).toBe(false); expect(body.max_tokens).toBeUndefined();
    expect(request.headers.Authorization).toBe('Bearer synthetic-test-key');
    expect(redactedRequestPreview(request)).not.toContain('synthetic-test-key');
    expect(Object.isFrozen(request.payload.metrics)).toBe(true);
  });
  it('sends current Anthropic browser headers and optional workspace', () => {
    const request = prepareAiRequest({ ...config('anthropic'), workspaceId: 'wrkspc_test' }, summaryFixture(), 'en');
    expect(request.headers).toMatchObject({ 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true', 'anthropic-workspace-id': 'wrkspc_test' });
    expect(request.headers['x-api-key']).toBeUndefined();
    expect(JSON.parse(request.body)).toMatchObject({ max_tokens: 1200, stream: false });
  });
  it('keeps the Gemini key out of the URL and validates the model path', () => {
    const request = prepareAiRequest({ ...config('gemini'), model: 'models/test-text' }, summaryFixture(), 'ja');
    expect(request.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/test-text:generateContent');
    expect(request.url).not.toContain('key='); expect(request.headers['x-goog-api-key']).toBe('synthetic-test-key');
    expect(() => endpointFor({ ...config('gemini'), model: '../bad?key=abc' })).toThrow('invalid_config');
  });
  it.each(['openrouter', 'custom'] as const)('uses a minimal compatible request for %s', provider => {
    const request = prepareAiRequest(config(provider), summaryFixture(), 'en');
    expect(Object.keys(JSON.parse(request.body))).toEqual(['model', 'messages', 'stream', 'max_tokens']);
    expect(Object.keys(request.headers)).toEqual(['Content-Type', 'Authorization']);
  });
});

describe('strict result boundary', () => {
  it('accepts a valid bounded plain JSON note', () => {
    expect(validateAiNote(JSON.stringify(validNote), 'en', 7, [])).toMatchObject({ ...validNote, summaryRevision: 7, titleCount: 0 });
  });
  it.each([
    { ...validNote, link: 'https://example.com' }, { ...validNote, headline: '<img src=x>' },
    { ...validNote, note: 'You sent 50 prompts.' }, { ...validNote, headline: 'A'.repeat(33) },
    { ...validNote, note: '' }, { ...validNote, note: 'Email private@example.com' },
  ])('rejects malformed, sensitive, or overflowing output', value => {
    expect(() => validateAiNote(JSON.stringify(value), 'en', 7, [])).toThrow('invalid_response');
  });
  it('rejects copying a title and refuses to repair fenced JSON', () => {
    expect(() => validateAiNote(JSON.stringify({ ...validNote, note: 'Garden sketches inspired you.' }), 'en', 7, ['Garden sketches'])).toThrow('invalid_response');
    expect(() => validateAiNote(`\`\`\`json\n${JSON.stringify(validNote)}\n\`\`\``, 'en', 7, [])).toThrow('invalid_response');
  });
  it('rejects copied approved titles after Unicode and whitespace normalization', () => {
    expect(() => validateAiNote(JSON.stringify({ ...validNote, note: 'Ｇａｒｄｅｎ　ｓｋｅｔｃｈｅｓ inspired you.' }), 'en', 7, ['Garden sketches'])).toThrow('invalid_response');
    expect(() => validateAiNote(JSON.stringify({ ...validNote, note: 'Garden   sketches inspired you.' }), 'en', 7, ['Garden sketches'])).toThrow('invalid_response');
  });
  it('reads only complete supported text outputs', () => {
    const text = JSON.stringify(validNote);
    expect(extractProviderText('openai', { choices: [{ finish_reason: 'stop', message: { content: text } }] })).toBe(text);
    expect(extractProviderText('anthropic', { stop_reason: 'end_turn', content: [{ type: 'text', text }] })).toBe(text);
    expect(extractProviderText('gemini', { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'hidden', thought: true }, { text }] } }] })).toBe(text);
    expect(() => extractProviderText('openrouter', { choices: [{ finish_reason: 'length', message: { content: text } }] })).toThrow('invalid_response');
    expect(() => extractProviderText('gemini', { candidates: [] })).toThrow('invalid_response');
  });
});
