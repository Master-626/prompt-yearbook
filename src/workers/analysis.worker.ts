import { AnalysisStore } from '../core/analyzer';
import { safeErrorCode } from '../core/limits';
import { buildSample } from '../demo/sample';
import type { AnalysisRequest, ParserResult, WorkerResponse } from './protocol';

const store = new AnalysisStore();
const ports = new Map<number, MessagePort>();
let queue = Promise.resolve();

function reply(requestId: number, result?: unknown): void { self.postMessage({ requestId, ok: true, result } satisfies WorkerResponse); }
function failure(requestId: number, code: string): void { self.postMessage({ requestId, ok: false, code } satisfies WorkerResponse); }
function abortAll(): void {
  for (const [requestId, port] of ports) { port.close(); failure(requestId, 'CANCELLED'); }
  ports.clear();
}

async function handle(request: AnalysisRequest): Promise<void> {
  try {
    switch (request.type) {
      case 'attach': {
        const { requestId, port } = request; ports.set(requestId, port);
        port.onmessage = (event: MessageEvent<ParserResult>): void => {
          if (!ports.has(requestId)) return;
          ports.delete(requestId); port.close();
          const result = event.data;
          if (!result.ok) { failure(requestId, result.code); return; }
          try {
            if (store.isDemo()) {
              const check = new AnalysisStore(); check.addSource(result.source);
              store.clear(); reply(requestId, store.addSource(result.source));
            } else reply(requestId, store.addSource(result.source));
          } catch (error) { failure(requestId, safeErrorCode(error)); }
        };
        port.start(); return;
      }
      case 'abort': {
        const port = ports.get(request.transactionId);
        if (port) { port.close(); ports.delete(request.transactionId); failure(request.transactionId, request.code ?? 'CANCELLED'); }
        reply(request.requestId); return;
      }
      case 'summary': reply(request.requestId, store.summarize(request.options)); return;
      case 'remove': store.removeSource(request.sourceId); reply(request.requestId); return;
      case 'clear': abortAll(); store.clear(); reply(request.requestId); return;
      case 'sample': {
        abortAll();
        const sources = await buildSample(request.salt);
        store.clear(); for (const source of sources) store.addSource(source);
        store.setDemo(true); reply(request.requestId); return;
      }
    }
  } catch (error) { failure(request.requestId, safeErrorCode(error)); }
}

self.onmessage = (event: MessageEvent<AnalysisRequest>): void => {
  queue = queue.then(() => handle(event.data)).catch(() => failure(event.data.requestId, 'WORKER_FAILED'));
};
