import type { AnalysisOptions, ImportProgress, ParsedSource } from '../types';

export type AnalysisRequest =
  | { requestId: number; type: 'attach'; port: MessagePort }
  | { requestId: number; type: 'abort'; transactionId: number; code?: 'CANCELLED' | 'WORKER_FAILED' }
  | { requestId: number; type: 'summary'; options: AnalysisOptions }
  | { requestId: number; type: 'sample'; salt: string }
  | { requestId: number; type: 'remove'; sourceId: string }
  | { requestId: number; type: 'clear' };
export interface WorkerResponse { requestId: number; ok: boolean; result?: unknown; code?: string }
export interface ParserRequest { file: File; sourceId: string; salt: string; port: MessagePort }
export type ParserResult = { ok: true; source: ParsedSource & { inputBytes: number; expandedBytes: number } } | { ok: false; code: string };
export interface ParserProgress { type: 'progress'; progress: ImportProgress }
