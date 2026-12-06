import { z } from 'zod';
import type { ByokConfig } from '../types';
import { normalizeConfig } from './config';

export const BYOK_STORAGE_KEY = 'prompt-yearbook.byok.v1';
export const FORGET_KEY_EVENT = 'prompt-yearbook:forget-key';
type StorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const savedSchema = z.object({
  schemaVersion: z.literal(1),
  provider: z.enum(['openai', 'openrouter', 'custom', 'anthropic', 'gemini']),
  endpoint: z.string().max(2048), model: z.string().max(200), key: z.string().max(4096),
  workspaceId: z.string().max(160).optional(),
}).strict();

function browserStorage(): StorageAccess | undefined {
  try { return typeof window === 'undefined' ? undefined : window.localStorage; } catch { return undefined; }
}

export function readSavedConfig(storage: StorageAccess | undefined = browserStorage()): ByokConfig | null {
  try {
    const raw = storage?.getItem(BYOK_STORAGE_KEY);
    if (!raw) return null;
    const value = savedSchema.safeParse(JSON.parse(raw));
    if (!value.success) return null;
    return normalizeConfig(value.data, { requireModel: false });
  } catch { return null; }
}

/** Returns false for blocked storage; callers retain the credential only in this tab. */
export function saveConfig(config: ByokConfig, storage: StorageAccess | undefined = browserStorage()): boolean {
  const normalized = normalizeConfig(config, { requireModel: false });
  try {
    if (!storage) return false;
    storage.setItem(BYOK_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, ...normalized }));
    return true;
  } catch { return false; }
}

export function forgetSavedKey(storage: StorageAccess | undefined = browserStorage()): boolean {
  let cleared = false;
  try {
    if (storage) { storage.removeItem(BYOK_STORAGE_KEY); cleared = true; }
  } catch { /* Still clear active credentials and abort local requests. */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(FORGET_KEY_EVENT));
  return cleared;
}
