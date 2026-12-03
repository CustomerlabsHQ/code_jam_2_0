// The payment provider as the application sees it. Amounts are integer minor units.

export interface ChargeRequest {
  amountMinor: number;
  currency: string;
  /** Our own name for what is being paid for. Shown on the provider's ledger. */
  reference: string;
  /** With a key, sending the same call again returns the first result. Without one, it is a new charge. */
  idempotencyKey?: string;
}

export interface Charge {
  id: string;
  amountMinor: number;
  currency: string;
  reference: string;
  idempotencyKey: string | null;
}

export interface RefundRequest {
  chargeId: string;
  amountMinor: number;
  /** With a key, sending the same call again returns the first result. Without one, it is a new refund. */
  idempotencyKey?: string;
}

export interface Refund {
  id: string;
  chargeId: string;
  amountMinor: number;
  idempotencyKey: string | null;
}

export interface PaymentProvider {
  charge(request: ChargeRequest): Promise<Charge>;
  refund(request: RefundRequest): Promise<Refund>;
}
