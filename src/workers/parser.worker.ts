import { parseFile } from '../core/parser';
import { safeErrorCode } from '../core/limits';
import type { ParserRequest, ParserResult } from './protocol';

self.onmessage = async (event: MessageEvent<ParserRequest>): Promise<void> => {
  const { file, sourceId, salt, port } = event.data;
  try {
    const source = await parseFile(file, { salt, sourceId, progress: progress => self.postMessage({ type: 'progress', progress }) });
    const result: ParserResult = { ok: true, source };
    port.postMessage(result);
  } catch (error) {
    const result: ParserResult = { ok: false, code: safeErrorCode(error) };
    port.postMessage(result);
  } finally { port.close(); }
};
