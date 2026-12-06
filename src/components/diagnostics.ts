import { number, t, type MessageKey } from '../i18n';
import type { Locale } from '../types';
export function errorCopy(locale: Locale, code: string): string {
  let key: MessageKey = 'failedGeneric';
  if (/UNKNOWN|AMBIGUOUS|UNSUPPORTED_ARCHIVE|MIXED_ARCHIVE|ENCODING/.test(code)) key = 'failedUnknown';
  if (/LIMIT|TOO_LARGE/.test(code)) key = 'failedLimit';
  if (/CORRUPT/.test(code)) key = 'failedCorrupt';
  if (/CLAUDE_CODE/.test(code)) key = 'failedCode';
  if (/GEMS/.test(code)) key = 'failedGems';
  if (code === 'CANCELLED') key = 'stopped';
  return t(locale, key);
}

export function diagnosticCopy(locale: Locale, code: string, count?: number): string {
  const keys: Record<string, MessageKey> = {
    UNDATED_PROMPTS: 'warningUndated', TEXT_TRUNCATED: 'warningTruncated', FALLBACK_IDENTITIES: 'warningFallback', BROKEN_THREADING: 'warningThreading',
    UNRELATED_ACTIVITY: 'warningUnrelated', UNSUPPORTED_ACTIVITY: 'warningUnsupported', EMPTY_EXPORT: 'warningEmpty', DUPLICATE_FILE: 'warningDuplicateFile',
    CONFLICTING_SNAPSHOTS: 'warningConflict', DUPLICATE_RECORDS: 'warningDuplicateRecords', UNTHREADED_PROMPTS: 'warningUnthreaded',
  };
  return `${t(locale, keys[code] ?? 'warningGeneric')}${count !== undefined ? ` (${number(locale, count)})` : ''}`;
}
