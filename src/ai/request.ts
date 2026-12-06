import type { AiProvider, ByokConfig, Locale, YearSummary } from '../types';
import { endpointFor, normalizeConfig } from './config';
import { AiError } from './errors';
import { buildAiPayload, utf8Bytes, validatePayload, type AiPayload } from './payload';
import { systemInstruction } from './prompt';

export interface PreparedAiRequest {
  readonly provider: AiProvider;
  readonly url: string;
  readonly host: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
  readonly payload: AiPayload;
  readonly summaryRevision: number;
  readonly locale: Locale;
}

function freezePayload(payload: AiPayload): AiPayload {
  Object.freeze(payload.metrics);
  payload.themes.forEach(Object.freeze); Object.freeze(payload.themes);
  payload.providers.forEach(Object.freeze); Object.freeze(payload.providers);
  Object.freeze(payload.approved_titles);
  return Object.freeze(payload);
}

/** Snapshot reviewed values once. Neither fetch nor the UI rebuilds this request. */
export function prepareAiRequest(config: ByokConfig, summary: YearSummary, locale: Locale, selectedTitleIds: readonly string[] = []): PreparedAiRequest {
  return prepareFromPayload(config, buildAiPayload(summary, locale, selectedTitleIds), summary.revision);
}

export function prepareFromPayload(config: ByokConfig, input: AiPayload, summaryRevision: number): PreparedAiRequest {
  const normalized = normalizeConfig(config);
  const payload = freezePayload(validatePayload(input));
  const url = endpointFor(normalized);
  const instruction = systemInstruction(payload.locale);
  const userData = JSON.stringify(payload);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: Record<string, unknown>;
  if (normalized.provider === 'gemini') {
    headers['x-goog-api-key'] = normalized.key;
    body = {
      systemInstruction: { parts: [{ text: instruction }] },
      contents: [{ role: 'user', parts: [{ text: userData }] }],
      generationConfig: { candidateCount: 1, maxOutputTokens: 1200 },
    };
  } else if (normalized.provider === 'anthropic') {
    headers.Authorization = `Bearer ${normalized.key}`;
    headers['anthropic-version'] = '2026-10-21';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    if (normalized.workspaceId) headers['anthropic-workspace-id'] = normalized.workspaceId;
    body = { model: normalized.model, max_tokens: 1200, system: instruction, messages: [{ role: 'user', content: userData }], stream: false };
  } else {
    headers.Authorization = `Bearer ${normalized.key}`;
    body = {
      model: normalized.model,
      messages: [{ role: 'system', content: instruction }, { role: 'user', content: userData }],
      stream: false,
      ...(normalized.provider === 'openai' ? { max_completion_tokens: 1200, store: false } : { max_tokens: 1200 }),
    };
  }
  const serialized = JSON.stringify(body);
  if (utf8Bytes(serialized) > 16 * 1024) throw new AiError('request_too_large');
  return Object.freeze({ provider: normalized.provider, url, host: new URL(url).host, headers: Object.freeze(headers), body: serialized, payload, summaryRevision, locale: payload.locale });
}

export function redactedRequestPreview(request: PreparedAiRequest): string {
  const headers = Object.fromEntries(Object.entries(request.headers).map(([key, value]) => [
    key, /^(?:authorization|x-goog-api-key)$/iu.test(key) ? '[REDACTED]' : value,
  ]));
  return JSON.stringify({ method: 'POST', url: request.url, headers, body: JSON.parse(request.body) }, null, 2);
}
