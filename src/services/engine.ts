import type { AnalysisOptions, ImportOutcome, ImportProgress, SourceReport, YearSummary } from '../types';
import { ImportError, LIMITS, safeErrorCode } from '../core/limits';
import type { AnalysisRequest, ParserProgress, WorkerResponse } from '../workers/protocol';

type WithoutRequestId<T> = T extends { requestId: number } ? Omit<T, 'requestId'> : never;
interface Pending { resolve: (result: unknown) => void; reject: (error: ImportError) => void }
function createSalt(): string { return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join(''); }

/** Main-thread facade. File objects travel directly to parsers; message bodies never return here. */
export class YearbookEngine {
  private readonly analysis: Worker;
  private salt: string;
  private readonly pending = new Map<number, Pending>();
  private sequence = 0;
  private generation = 0;
  private disposed = false;
  private importing = false;
  private active: { worker: Worker; requestId: number } | null = null;

  constructor(private readonly onProgress?: (progress: ImportProgress) => void) {
    this.salt = createSalt();
    this.analysis = new Worker(new URL('../workers/analysis.worker.ts', import.meta.url), { type: 'module' });
    this.analysis.onmessage = (event: MessageEvent<WorkerResponse>): void => {
      const message = event.data; const pending = this.pending.get(message.requestId);
      if (!pending) return; this.pending.delete(message.requestId);
      if (message.ok) pending.resolve(message.result); else pending.reject(new ImportError(message.code ?? 'WORKER_FAILED'));
    };
    this.analysis.onerror = (): void => {
      this.disposed = true; this.active?.worker.terminate(); this.active = null; this.analysis.terminate();
      for (const pending of this.pending.values()) pending.reject(new ImportError('WORKER_FAILED'));
      this.pending.clear();
    };
  }

  private request<T>(request: WithoutRequestId<AnalysisRequest>, transfer: Transferable[] = []): { requestId: number; promise: Promise<T> } {
    const requestId = ++this.sequence;
    if (this.disposed) return { requestId, promise: Promise.reject(new ImportError('DISPOSED')) };
    const promise = new Promise<T>((resolve, reject) => {
      this.pending.set(requestId, { resolve: value => resolve(value as T), reject });
      try { this.analysis.postMessage({ ...request, requestId }, transfer); }
      catch { this.pending.delete(requestId); reject(new ImportError('WORKER_FAILED')); }
    });
    return { requestId, promise };
  }

  async importFiles(files: File[]): Promise<ImportOutcome> {
    if (this.disposed) throw new ImportError('DISPOSED');
    if (this.importing) throw new ImportError('IMPORT_BUSY');
    if (files.length > LIMITS.files) throw new ImportError('FILE_COUNT_LIMIT');
    if (files.reduce((total, file) => total + file.size, 0) > LIMITS.inputBytes) throw new ImportError('SESSION_INPUT_LIMIT');
    this.importing = true; const generation = ++this.generation;
    const outcome: ImportOutcome = { sources: [], failures: [] };
    try {
      for (const file of files) {
        if (generation !== this.generation) break;
        let parser: Worker | null = null;
        try {
          parser = new Worker(new URL('../workers/parser.worker.ts', import.meta.url), { type: 'module' });
          const channel = new MessageChannel();
          const transaction = this.request<SourceReport>({ type: 'attach', port: channel.port1 }, [channel.port1]);
          this.active = { worker: parser, requestId: transaction.requestId };
          parser.onmessage = (event: MessageEvent<ParserProgress>): void => { if (generation === this.generation && event.data.type === 'progress') this.onProgress?.(event.data.progress); };
          parser.onerror = (): void => { void this.request({ type: 'abort', transactionId: transaction.requestId, code: 'WORKER_FAILED' }).promise.catch(() => undefined); };
          try { parser.postMessage({ file, sourceId: `source-${crypto.randomUUID()}`, salt: this.salt, port: channel.port2 }, [channel.port2]); }
          catch {
            void this.request({ type: 'abort', transactionId: transaction.requestId, code: 'WORKER_FAILED' }).promise.catch(() => undefined);
            await transaction.promise.catch(() => undefined);
            throw new ImportError('WORKER_FAILED');
          }
          const report = await transaction.promise;
          outcome.sources.push(report);
          if (generation === this.generation) this.onProgress?.({ stage: 'counting', filename: file.name, current: outcome.sources.length, total: files.length });
        } catch (error) {
          outcome.failures.push({ name: file.name, code: safeErrorCode(error) });
          if (generation !== this.generation) break;
        } finally { parser?.terminate(); this.active = null; }
      }
    } finally { this.importing = false; }
    return outcome;
  }

  async loadSample(): Promise<void> { this.cancelImport(); this.salt = createSalt(); await this.request<void>({ type: 'sample', salt: this.salt }).promise; }
  async summarize(options: AnalysisOptions): Promise<YearSummary> { return this.request<YearSummary>({ type: 'summary', options }).promise; }
  async removeSource(id: string): Promise<void> { await this.request<void>({ type: 'remove', sourceId: id }).promise; }

  cancelImport(): void {
    this.generation += 1;
    if (this.active) {
      this.active.worker.terminate();
      void this.request({ type: 'abort', transactionId: this.active.requestId }).promise.catch(() => undefined);
      this.active = null;
    }
  }

  clear(): void { this.cancelImport(); this.salt = createSalt(); void this.request({ type: 'clear' }).promise.catch(() => undefined); }
  dispose(): void {
    if (this.disposed) return;
    this.cancelImport(); this.disposed = true; this.analysis.terminate();
    for (const pending of this.pending.values()) pending.reject(new ImportError('DISPOSED'));
    this.pending.clear();
  }
}
