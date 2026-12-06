import { describe, expect, it } from 'vitest';
import { BYOK_STORAGE_KEY, forgetSavedKey, readSavedConfig, saveConfig } from '../../src/ai/storage';

function memoryStorage() {
  const values = new Map<string, string>();
  return { values, getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
}

describe('explicit key persistence', () => {
  it('keeps a single provider/base binding and forgets only this app item', () => {
    const storage = memoryStorage(); storage.setItem('unrelated', 'preserve');
    expect(readSavedConfig(storage)).toBeNull();
    expect(saveConfig({ provider: 'custom', endpoint: 'https://example.com/v1/', model: '', key: 'synthetic-key' }, storage)).toBe(true);
    expect(readSavedConfig(storage)).toEqual({ provider: 'custom', endpoint: 'https://example.com/v1', model: '', key: 'synthetic-key' });
    forgetSavedKey(storage);
    expect(storage.getItem(BYOK_STORAGE_KEY)).toBeNull();
    expect(storage.getItem('unrelated')).toBe('preserve');
  });
  it('falls back without claiming a blocked write succeeded', () => {
    const storage = { getItem: () => null, setItem: () => { throw new Error('denied'); }, removeItem: () => { throw new Error('denied'); } };
    expect(saveConfig({ provider: 'openai', endpoint: '', model: '', key: 'synthetic-key' }, storage)).toBe(false);
    expect(forgetSavedKey(storage)).toBe(false);
  });
  it('never trusts malformed or unexpected stored configuration', () => {
    const storage = memoryStorage();
    storage.setItem(BYOK_STORAGE_KEY, '{not JSON'); expect(readSavedConfig(storage)).toBeNull();
    storage.setItem(BYOK_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, provider: 'custom', endpoint: 'https://example.com?key=x', model: 'x', key: 'synthetic' }));
    expect(readSavedConfig(storage)).toBeNull();
  });
});
