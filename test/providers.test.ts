import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProviderError, ProviderTimeoutError } from '../src/providers/errors.ts';
import { FakeMailProvider } from '../src/providers/fake-mail.ts';
import { FakePaymentProvider } from '../src/providers/fake-payment.ts';
import { openProviderStore } from '../src/providers/store.ts';

function newPayment(): FakePaymentProvider {
  return new FakePaymentProvider(openProviderStore(':memory:'));
}

const CHARGE = { amountMinor: 5000, currency: 'INR', reference: 'bkg_1' };

test('a charge with an idempotency key is taken once however often it is sent', async () => {
  const payment = newPayment();

  const first = await payment.charge({ ...CHARGE, idempotencyKey: 'charge:bkg_1' });
  const repeat = await payment.charge({ ...CHARGE, idempotencyKey: 'charge:bkg_1' });

  assert.deepEqual(repeat, first);
  assert.deepEqual(payment.ledger().charges, [
    { id: first.id, amountMinor: 5000, currency: 'INR', reference: 'bkg_1', idempotencyKey: 'charge:bkg_1' },
  ]);
});

test('a charge without a key is a new charge every time', async () => {
  const payment = newPayment();

  const first = await payment.charge(CHARGE);
  const second = await payment.charge(CHARGE);

  assert.notEqual(first.id, second.id);
  assert.equal(payment.ledger().charges.length, 2);
  assert.equal(payment.ledger().charges[0]?.idempotencyKey, null);
});

test('refunds follow the same rule as charges', async () => {
  const payment = newPayment();
  const charge = await payment.charge(CHARGE);

  const keyed = await payment.refund({ chargeId: charge.id, amountMinor: 5000, idempotencyKey: 'refund:bkg_1' });
  const keyedRepeat = await payment.refund({ chargeId: charge.id, amountMinor: 5000, idempotencyKey: 'refund:bkg_1' });
  assert.deepEqual(keyedRepeat, keyed);
  assert.deepEqual(payment.ledger().refunds, [
    { id: keyed.id, chargeId: charge.id, amountMinor: 5000, idempotencyKey: 'refund:bkg_1' },
  ]);

  await payment.refund({ chargeId: charge.id, amountMinor: 1000 });
  await payment.refund({ chargeId: charge.id, amountMinor: 1000 });
  assert.equal(payment.ledger().refunds.length, 3);
});

test('bad provider calls are rejected', async () => {
  const payment = newPayment();

  await assert.rejects(payment.refund({ chargeId: 'ch_missing', amountMinor: 100 }), ProviderError);
  await assert.rejects(payment.charge({ ...CHARGE, amountMinor: 0 }), ProviderError);
  await assert.rejects(payment.charge({ ...CHARGE, amountMinor: 10.5 }), ProviderError);
  assert.deepEqual(payment.ledger(), { charges: [], refunds: [] });
});

test('a lose-response fault does the work, records it, then times out', async () => {
  const payment = newPayment();
  payment.injectFault({ op: 'charge', mode: 'lose-response', times: 1 });

  await assert.rejects(payment.charge({ ...CHARGE, idempotencyKey: 'k' }), ProviderTimeoutError);
  assert.equal(payment.ledger().charges.length, 1);

  const retry = await payment.charge({ ...CHARGE, idempotencyKey: 'k' });
  assert.equal(payment.ledger().charges.length, 1);
  assert.equal(retry.id, payment.ledger().charges[0]?.id);

  payment.injectFault({ op: 'refund', mode: 'lose-response', times: 2 });
  await assert.rejects(payment.refund({ chargeId: retry.id, amountMinor: 5000 }), ProviderTimeoutError);
  await assert.rejects(payment.refund({ chargeId: retry.id, amountMinor: 5000 }), ProviderTimeoutError);
  await payment.refund({ chargeId: retry.id, amountMinor: 5000 });
  assert.equal(payment.ledger().refunds.length, 3);
  assert.equal(payment.ledger().charges.length, 1, 'a refund fault leaves charges alone');
});

test('the fake mail provider records what it sent and can be told to fail', async () => {
  const mail = new FakeMailProvider(openProviderStore(':memory:'));
  const message = { to: 'asha@example.com', template: 'booking-confirmed', bookingId: 'bkg_1' };

  mail.failNext(1);
  await assert.rejects(mail.send(message), ProviderError);
  assert.deepEqual(mail.sent(), []);

  await mail.send(message);
  assert.deepEqual(mail.sent(), [message]);
});
