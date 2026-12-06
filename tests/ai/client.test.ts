import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiRequestController, MAX_RESPONSE_BYTES, readLimitedResponse, sendPreparedRequest } from '../../src/ai/client';
import { prepareAiRequest } from '../../src/ai/request';
import { summaryFixture, validNote } from './fixture';

const request = () => prepareAiRequest({ provider: 'openai', endpoint: '', model: 'test-model', key: 'synthetic-key' }, summaryFixture(), 'en');
const response = () => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(validNote) } }] }), { status: 200 });
afterEach(() => vi.useRealTimers());

describe('direct request lifecycle', () => {
  it('makes exactly the reviewed request without cookies, redirects, tracking, or retries', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response());
    const snapshot = request();
    const result = await sendPreparedRequest(snapshot, { fetcher });
    expect(result.headline).toBe(validNote.headline);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(snapshot.url, expect.objectContaining({
      body: snapshot.body, method: 'POST', mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
    }));
  });
  it('does not echo private provider errors and does not retry', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('secret key and prompt echoed here', { status: 401 }));
    await expect(sendPreparedRequest(request(), { fetcher })).rejects.toMatchObject({ code: 'credentials', message: 'credentials' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('distinguishes an Anthropic browser restriction from bad credentials', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"error":{"message":"CORS requests are not allowed for this Organization"}}', { status: 401 }));
    await expect(sendPreparedRequest(request(), { fetcher })).rejects.toMatchObject({ code: 'browser_restricted' });
  });
  it('bounds actual streamed response bytes even when declared size is missing', async () => {
    await expect(readLimitedResponse(new Response(new Uint8Array(MAX_RESPONSE_BYTES + 1)))).rejects.toMatchObject({ code: 'response_too_large' });
  });
  it('rejects oversized declared lengths before decoding', async () => {
    await expect(readLimitedResponse(new Response('tiny', { headers: { 'content-length': String(MAX_RESPONSE_BYTES + 1) } }))).rejects.toMatchObject({ code: 'response_too_large' });
  });
  it('cannot apply a late response after a cancellation, even if fetch ignores abort', async () => {
    let resolve: (value: Response) => void = () => undefined;
    const fetcher = vi.fn<typeof fetch>(() => new Promise<Response>(done => { resolve = done; }));
    const controller = new AiRequestController();
    const result = controller.generate(request(), { fetcher });
    controller.cancel();
    resolve(response());
    await expect(result).rejects.toMatchObject({ code: 'cancelled' });
    expect(controller.pending).toBe(false);
  });
  it('times out with a safe bounded error and cleans up its timer', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>((_url, init) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }));
    const task = sendPreparedRequest(request(), { fetcher, timeoutMs: 100 });
    const assertion = expect(task).rejects.toMatchObject({ code: 'timeout' });
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });
});
