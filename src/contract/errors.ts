// Error codes the API can answer with, and the HTTP status each one maps to.

export const ERROR_STATUS = {
  invalid_request: 400,
  idempotency_key_required: 400,
  forbidden: 403,
  not_found: 404,
  hold_not_found: 404,
  sold_out: 409,
  hold_expired: 409,
  hold_already_used: 409,
  hold_mismatch: 422,
  idempotency_key_reused: 422,
  internal_error: 500,
  payment_failed: 502,
  payment_timeout: 504,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export interface ErrorBody {
  error: { code: ErrorCode; message: string; details?: string[] };
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: string[] | undefined;

  constructor(code: ErrorCode, message: string, details?: string[]) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }

  get status(): number {
    return ERROR_STATUS[this.code];
  }

  toBody(): ErrorBody {
    const error: ErrorBody['error'] = { code: this.code, message: this.message };
    if (this.details) error.details = this.details;
    return { error };
  }
}
