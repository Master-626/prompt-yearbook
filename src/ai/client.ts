import type { AiNote } from '../types';
import { AiError } from './errors';
import { extractProviderText, validateAiNote } from './response';
import type { PreparedAiRequest } from './request';

export const MAX_RESPONSE_BYTES = 64 * 1024;
export type Fetcher = typeof fetch;

export async function readLimitedResponse(response: Response, signal?: AbortSignal): Promise<string> {
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) {
    await response.body?.cancel().catch(() => undefined);
    throw new AiError('response_too_large');
  }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const cancelRead = () => { void reader.cancel().catch(() => undefined); };
  signal?.addEventListener('abort', cancelRead, { once: true });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const chunks: string[] = [];
  let bytes = 0;
  try {
    while (true) {
      if (signal?.aborted) { await reader.cancel(); throw new AiError('cancelled'); }
      const result = await reader.read();
      if (result.done) break;
      bytes += result.value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) { await reader.cancel(); throw new AiError('response_too_large'); }
      chunks.push(decoder.decode(result.value, { stream: true }));
    }
    chunks.push(decoder.decode());
    return chunks.join('');
  } catch (error) {
    if (error instanceof AiError) throw error;
    if (signal?.aborted) throw new AiError('cancelled');
    throw new AiError('invalid_response');
  } finally { signal?.removeEventListener('abort', cancelRead); reader.releaseLock(); }
}

function providerFailure(status: number, body: string): AiError {
  // Examine only known codes internally; never render an error body that might echo input.
  if (body.includes('CORS requests are not allowed for this Organization')) return new AiError('browser_restricted');
  if (body.includes('anthropic-workspace-id') && /(?:must|require|not scoped)/iu.test(body)) return new AiError('workspace_required');
  if (status === 401 || status === 403) return new AiError('credentials');
  if (status === 404) return new AiError('model_not_found');
  if (status === 429) return new AiError('rate_limit');
  if (status === 400 || status === 422) return new AiError('invalid_config');
  return new AiError('provider_error');
}

export async function sendPreparedRequest(request: PreparedAiRequest, options: {
  signal?: AbortSignal; fetcher?: Fetcher; timeoutMs?: number;
} = {}): Promise<AiNote> {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  if (options.signal?.aborted) throw new AiError('cancelled');
  options.signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, options.timeoutMs ?? 45_000);
  try {
    const response = await (options.fetcher ?? fetch)(request.url, {
      method: 'POST', headers: request.headers, body: request.body,
      mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store', signal: controller.signal,
    });
    if (controller.signal.aborted) throw new AiError('cancelled');
    const text = await readLimitedResponse(response, controller.signal);
    if (controller.signal.aborted) throw new AiError('cancelled');
    if (!response.ok) throw providerFailure(response.status, text);
    let data: unknown;
    try { data = JSON.parse(text); } catch { throw new AiError('invalid_response'); }
    return validateAiNote(extractProviderText(request.provider, data), request.locale, request.summaryRevision, request.payload.approved_titles);
  } catch (error) {
    if (timedOut) throw new AiError('timeout');
    if (controller.signal.aborted) throw new AiError('cancelled');
    if (error instanceof AiError) throw error;
    throw new AiError('network');
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}

/** A controller refuses late responses even if a mock/server ignores AbortSignal. */
export class AiRequestController {
  private generation = 0;
  private active: AbortController | null = null;

  cancel(): void { this.generation += 1; this.active?.abort(); this.active = null; }
  get pending(): boolean { return this.active !== null; }

  async generate(request: PreparedAiRequest, options: { fetcher?: Fetcher; timeoutMs?: number } = {}): Promise<AiNote> {
    if (this.active) throw new AiError('invalid_config');
    this.cancel();
    const generation = this.generation;
    const active = new AbortController();
    this.active = active;
    try {
      const result = await sendPreparedRequest(request, { ...options, signal: active.signal });
      if (generation !== this.generation || active.signal.aborted) throw new AiError('cancelled');
      return result;
    } finally {
      if (generation === this.generation) this.active = null;
    }
  }
}
