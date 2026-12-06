export type AiErrorCode =
  | 'invalid_config' | 'invalid_endpoint' | 'invalid_payload' | 'unsafe_title'
  | 'request_too_large' | 'response_too_large' | 'invalid_response'
  | 'credentials' | 'browser_restricted' | 'workspace_required' | 'model_not_found'
  | 'rate_limit' | 'provider_error' | 'network' | 'timeout' | 'cancelled';

/** Safe machine codes only: provider response bodies and credentials never become errors. */
export class AiError extends Error {
  readonly code: AiErrorCode;
  constructor(code: AiErrorCode) {
    super(code);
    this.name = 'AiError';
    this.code = code;
  }
}

export function aiErrorCode(error: unknown): AiErrorCode {
  return error instanceof AiError ? error.code : 'network';
}
