/** The provider answered and said no, or the call itself was wrong. */
export class ProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderError';
  }
}

/**
 * No answer came back in time. The provider may or may not have done the work,
 * so the caller cannot tell from this error alone.
 */
export class ProviderTimeoutError extends ProviderError {
  constructor(operation: string) {
    super(`The payment provider did not answer in time (${operation})`);
    this.name = 'ProviderTimeoutError';
  }
}
