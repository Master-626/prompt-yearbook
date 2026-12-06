import type { AiProvider, ByokConfig } from '../types';
import { AiError } from './errors';
/* eslint-disable no-control-regex -- These boundary checks intentionally reject control characters. */

export const PROVIDER_BASES: Record<AiProvider, string> = {
  openai: 'https://api.openai.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  custom: '',
  anthropic: 'https://api.anthropic.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
};

export function emptyConfig(provider: AiProvider = 'openai'): ByokConfig {
  return { provider, endpoint: PROVIDER_BASES[provider], model: '', key: '' };
}

/** Accept a base URL, or an existing completion URL without doubling the suffix. */
export function normalizeBaseUrl(input: string): string {
  if (!input.trim() || input.length > 2048 || /[\u0000-\u0020\u007f]/u.test(input.trim())) throw new AiError('invalid_endpoint');
  let url: URL;
  try { url = new URL(input.trim()); } catch { throw new AiError('invalid_endpoint'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || !url.hostname) throw new AiError('invalid_endpoint');
  let pathname = url.pathname.replace(/\/+$/u, '');
  if (pathname.endsWith('/chat/completions')) pathname = pathname.slice(0, -'/chat/completions'.length);
  return `${url.origin}${pathname}`;
}

export function normalizeConfig(config: ByokConfig, options: { requireModel?: boolean; requireKey?: boolean } = {}): ByokConfig {
  if (!Object.prototype.hasOwnProperty.call(PROVIDER_BASES, config.provider)) throw new AiError('invalid_config');
  const model = config.model.trim();
  const key = config.key.trim();
  if ((options.requireModel !== false && !model) || model.length > 200 || /[\s\u0000-\u001f\u007f]/u.test(model)) throw new AiError('invalid_config');
  if ((options.requireKey !== false && !key) || key.length > 4096 || /[\s\u0000-\u001f\u007f]/u.test(key)) throw new AiError('invalid_config');
  const endpoint = config.provider === 'custom' ? normalizeBaseUrl(config.endpoint) : PROVIDER_BASES[config.provider];
  const normalized: ByokConfig = { provider: config.provider, endpoint, model, key };
  if (config.provider === 'anthropic' && config.workspaceId?.trim()) {
    const workspaceId = config.workspaceId.trim();
    if (workspaceId.length > 160 || !/^[A-Za-z0-9_-]+$/u.test(workspaceId)) throw new AiError('invalid_config');
    normalized.workspaceId = workspaceId;
  }
  return normalized;
}

export function endpointFor(config: ByokConfig): string {
  const normalized = normalizeConfig(config);
  if (normalized.provider === 'anthropic') return `${normalized.endpoint}/messages`;
  if (normalized.provider === 'gemini') {
    const model = normalized.model.replace(/^models\//u, '');
    if (!/^[A-Za-z0-9._-]+$/u.test(model)) throw new AiError('invalid_config');
    return `${normalized.endpoint}/models/${model}:generateContent`;
  }
  return `${normalized.endpoint}/chat/completions`;
}

export function configBinding(config: ByokConfig): string {
  const normalized = normalizeConfig(config, { requireModel: false, requireKey: false });
  return `${normalized.provider}\n${normalized.endpoint}`;
}
