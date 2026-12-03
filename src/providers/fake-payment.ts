// A local stand-in for a payment provider. It keeps a ledger of charges and
// refunds, honours idempotency keys, and can be told to lose its responses.

import type { Database, Row } from '../db/database.ts';
import { newId } from '../ids.ts';
import { ProviderError, ProviderTimeoutError } from './errors.ts';
import type { Charge, ChargeRequest, PaymentProvider, Refund, RefundRequest } from './payment.ts';

export type PaymentOp = 'charge' | 'refund';

export interface PaymentFault {
  op: PaymentOp;
  /** The call succeeds inside the provider and is written to the ledger, then the caller gets a timeout. */
  mode: 'lose-response';
  times: number;
}

export interface Ledger {
  charges: Charge[];
  refunds: Refund[];
}

function toCharge(row: Row): Charge {
  return {
    id: String(row.id),
    amountMinor: Number(row.amount_minor),
    currency: String(row.currency),
    reference: String(row.reference),
    idempotencyKey: row.idempotency_key === null ? null : String(row.idempotency_key),
  };
}

function toRefund(row: Row): Refund {
  return {
    id: String(row.id),
    chargeId: String(row.charge_id),
    amountMinor: Number(row.amount_minor),
    idempotencyKey: row.idempotency_key === null ? null : String(row.idempotency_key),
  };
}

function assertAmount(amountMinor: number): void {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new ProviderError(`amountMinor must be a positive whole number of minor units, got ${amountMinor}`);
  }
}

export class FakePaymentProvider implements PaymentProvider {
  readonly #store: Database;
  readonly #responsesToLose: Record<PaymentOp, number> = { charge: 0, refund: 0 };

  constructor(store: Database) {
    this.#store = store;
  }

  async charge(request: ChargeRequest): Promise<Charge> {
    assertAmount(request.amountMinor);
    const key = request.idempotencyKey ?? null;
    let charge = key === null ? undefined : this.#chargeByKey(key);
    if (!charge) {
      charge = {
        id: newId('ch'),
        amountMinor: request.amountMinor,
        currency: request.currency,
        reference: request.reference,
        idempotencyKey: key,
      };
      this.#store
        .prepare('INSERT INTO charges (id, amount_minor, currency, reference, idempotency_key) VALUES (?, ?, ?, ?, ?)')
        .run(charge.id, charge.amountMinor, charge.currency, charge.reference, charge.idempotencyKey);
    }
    await this.#respond('charge');
    return charge;
  }

  async refund(request: RefundRequest): Promise<Refund> {
    assertAmount(request.amountMinor);
    const key = request.idempotencyKey ?? null;
    let refund = key === null ? undefined : this.#refundByKey(key);
    if (!refund) {
      if (!this.#store.prepare('SELECT id FROM charges WHERE id = ?').get(request.chargeId)) {
        throw new ProviderError(`No such charge: ${request.chargeId}`);
      }
      refund = { id: newId('re'), chargeId: request.chargeId, amountMinor: request.amountMinor, idempotencyKey: key };
      this.#store
        .prepare('INSERT INTO refunds (id, charge_id, amount_minor, idempotency_key) VALUES (?, ?, ?, ?)')
        .run(refund.id, refund.chargeId, refund.amountMinor, refund.idempotencyKey);
    }
    await this.#respond('refund');
    return refund;
  }

  /** Everything the provider has recorded, oldest first. */
  ledger(): Ledger {
    return {
      charges: this.#store.prepare('SELECT * FROM charges ORDER BY rowid').all().map(toCharge),
      refunds: this.#store.prepare('SELECT * FROM refunds ORDER BY rowid').all().map(toRefund),
    };
  }

  /** Makes the next `times` calls of `op` lose their response. Returns how many are now queued per operation. */
  injectFault(fault: PaymentFault): Record<PaymentOp, number> {
    this.#responsesToLose[fault.op] = fault.times;
    return { ...this.#responsesToLose };
  }

  #chargeByKey(key: string): Charge | undefined {
    const row = this.#store.prepare('SELECT * FROM charges WHERE idempotency_key = ?').get(key);
    return row ? toCharge(row) : undefined;
  }

  #refundByKey(key: string): Refund | undefined {
    const row = this.#store.prepare('SELECT * FROM refunds WHERE idempotency_key = ?').get(key);
    return row ? toRefund(row) : undefined;
  }

  /** The network hop back to the caller. This is where a response gets lost. */
  async #respond(op: PaymentOp): Promise<void> {
    await new Promise<void>((resolve) => setImmediate(resolve));
    if (this.#responsesToLose[op] > 0) {
      this.#responsesToLose[op] -= 1;
      throw new ProviderTimeoutError(op);
    }
  }
}
