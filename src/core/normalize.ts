import type { NormalizedRecord, Provider, TitleCandidate } from '../types';
import { analyzeText } from './lexicon';
import { canonicalText, digest } from './text';
import { safeTitleText } from '../ai/privacy';

export interface MessageInput {
  provider: Provider;
  messageId: string | null;
  conversationId: string | null;
  role: 'user' | 'assistant';
  at: number | null;
  messageRevision?: number | null;
  conversationRevision?: number | null;
  text: string;
  attachment?: boolean;
  model?: string | null;
}

export async function normalizeMessage(input: MessageInput, salt: string): Promise<NormalizedRecord> {
  const text = canonicalText(input.text);
  const contentDigest = await digest(text, salt);
  const identity = input.messageId === null ? await digest(JSON.stringify([input.provider, input.conversationId, input.role, input.at, contentDigest, !!input.attachment]), salt) : input.messageId;
  const analysis = input.role === 'user' ? analyzeText(input.text) : { theme: 'other' as const, terms: [], readable: false, truncated: false };
  return {
    id: JSON.stringify([input.provider, input.conversationId, identity]),
    provider: input.provider,
    conversationId: input.conversationId === null ? null : JSON.stringify([input.provider, input.conversationId]),
    role: input.role,
    at: input.at,
    messageRevision: input.messageRevision ?? null,
    conversationRevision: input.conversationRevision ?? null,
    model: input.role === 'assistant' ? input.model ?? null : null,
    ...analysis,
    contentDigest,
  };
}

export async function normalizeTitle(provider: Provider, conversationId: string, text: string, salt: string): Promise<TitleCandidate | null> {
  // Reject controls in the original metadata; canonicalization must not hide them.
  if (!safeTitleText(text)) return null;
  const clean = canonicalText(text);
  if (!clean || !safeTitleText(clean) || provider === 'gemini') return null;
  const fingerprint = await digest(clean, salt);
  return { id: await digest(JSON.stringify([provider, conversationId, fingerprint]), salt), provider, conversationId: JSON.stringify([provider, conversationId]), text: clean, digest: fingerprint };
}
