/** Product resource limits, independent of a device's actual available memory. */
export const LIMITS = Object.freeze({
  files: 20,
  archiveBytes: 100 * 1024 * 1024,
  inputBytes: 200 * 1024 * 1024,
  memberBytes: 50 * 1024 * 1024,
  expandedBytes: 150 * 1024 * 1024,
  archiveEntries: 10_000,
  records: 250_000,
  nesting: 64,
  textPoints: 32_768,
});

export class ImportError extends Error {
  constructor(readonly code: string) { super(code); this.name = 'ImportError'; }
}

export function safeErrorCode(error: unknown): string {
  return error instanceof ImportError ? error.code : 'READ_FAILED';
}
