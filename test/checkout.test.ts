import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import {
  checkout,
  createEvent,
  hold,
  ledger,
  loseNext,
  organiserBookings,
  seatsAvailable,
  sentEmails,
  setClock,
  startApp,
  tick,
} from './helpers.ts';
import type { TestApp } from './helpers.ts';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

const ASHA = 'asha@example.com';

test('checkout charges the buyer and confirms the booking', async () => {
  const event = await createEvent(t, { capacity: 5, priceMinor: 2500 });

  const result = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 2 });

  assert.equal(result.status, 201);
  const booking = result.body.booking;
  assert.equal(booking.status, 'confirmed');
  assert.equal(booking.eventId, event.id);
  assert.equal(booking.buyerEmail, ASHA);
  assert.equal(booking.seats, 2);
  assert.equal(booking.amountMinor, 5000);
  assert.equal(booking.currency, 'INR');
  assert.equal(booking.expiresAt, null);

  const { charges, refunds } = await ledger(t);
  assert.equal(charges.length, 1);
  assert.equal(charges[0].id, booking.chargeId);
  assert.equal(charges[0].amountMinor, 5000);
  assert.equal(charges[0].currency, 'INR');
  assert.equal(charges[0].reference, booking.id);
  assert.equal(refunds.length, 0);

  assert.equal(await seatsAvailable(t, event.id), 3);
  const read = await t.call('GET', `/api/bookings/${booking.id}`);
  assert.equal(read.status, 200);
  assert.deepEqual(read.body.booking, booking);
});

test('checkout for more seats than are left is refused and nothing is charged', async () => {
  const event = await createEvent(t, { capacity: 2 });
  await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 2 });

  const result = await checkout(t, event.id, 'key-2', { buyerEmail: 'ben@example.com', seats: 1 });

  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, 'sold_out');
  assert.equal((await ledger(t)).charges.length, 1);
  assert.equal((await organiserBookings(t)).length, 1);
  assert.equal(await seatsAvailable(t, event.id), 0);
});

test('a retry with the same key after a lost charge response gives one charge and one booking', async () => {
  const event = await createEvent(t, { capacity: 5 });
  await loseNext(t, 'charge');

  const first = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 2 });
  assert.equal(first.status, 504);
  assert.equal(first.body.error.code, 'payment_timeout');
  assert.equal((await ledger(t)).charges.length, 1, 'the provider took the money before the response was lost');

  const retry = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 2 });
  assert.equal(retry.status, 201);
  assert.equal(retry.body.booking.status, 'confirmed');

  const { charges } = await ledger(t);
  assert.equal(charges.length, 1);
  assert.equal(retry.body.booking.chargeId, charges[0].id);
  const bookings = await organiserBookings(t);
  assert.equal(bookings.length, 1);
  assert.equal(bookings[0].status, 'confirmed');
  assert.equal(await seatsAvailable(t, event.id), 3);
});

test('a retry that arrives after the reservation lapsed still gives one charge and one booking', async () => {
  await setClock(t, '2027-01-10T10:00:00.000Z');
  const event = await createEvent(t, { capacity: 5 });
  await loseNext(t, 'charge');
  assert.equal((await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 2 })).status, 504);

  await setClock(t, '2027-01-10T10:11:00.000Z');
  await tick(t);
  assert.equal(await seatsAvailable(t, event.id), 5);

  const retry = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 2 });
  assert.equal(retry.status, 201);
  assert.equal((await ledger(t)).charges.length, 1);
  assert.equal((await organiserBookings(t)).length, 1);
  assert.equal(await seatsAvailable(t, event.id), 3);
});

test('the same key with the same body returns the original response and charges nothing new', async () => {
  const event = await createEvent(t);
  const first = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 1 });

  const again = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 1 });

  assert.equal(again.status, 201);
  assert.deepEqual(again.body, first.body);
  assert.equal((await ledger(t)).charges.length, 1);
  assert.equal((await organiserBookings(t)).length, 1);
  await tick(t);
  assert.equal((await sentEmails(t)).length, 1);
});

test('the same key with a different body is refused with 422', async () => {
  const event = await createEvent(t);
  await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 1 });

  const result = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 2 });

  assert.equal(result.status, 422);
  assert.equal(result.body.error.code, 'idempotency_key_reused');
  assert.equal((await ledger(t)).charges.length, 1);
  assert.equal(await seatsAvailable(t, event.id), 4);
});

test('a genuine second purchase by the same buyer gives two bookings and two charges', async () => {
  const event = await createEvent(t);

  const first = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 1 });
  const second = await checkout(t, event.id, 'key-2', { buyerEmail: ASHA, seats: 1 });

  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.notEqual(first.body.booking.id, second.body.booking.id);
  const { charges } = await ledger(t);
  assert.equal(charges.length, 2);
  assert.notEqual(charges[0].id, charges[1].id);
  assert.equal((await organiserBookings(t)).length, 2);
  assert.equal(await seatsAvailable(t, event.id), 3);
});

test('two identical requests in flight at the same time end as one booking and one charge', async () => {
  const event = await createEvent(t);

  const [a, b] = await Promise.all([
    checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 1 }),
    checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 1 }),
  ]);

  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  assert.equal(a.body.booking.id, b.body.booking.id);
  assert.equal((await ledger(t)).charges.length, 1);
  assert.equal((await organiserBookings(t)).length, 1);
  await tick(t);
  assert.equal((await sentEmails(t)).length, 1);
});

test('checkout needs an Idempotency-Key header and a valid body', async () => {
  const event = await createEvent(t);

  const noKey = await checkout(t, event.id, null, { buyerEmail: ASHA, seats: 1 });
  assert.equal(noKey.status, 400);
  assert.equal(noKey.body.error.code, 'idempotency_key_required');

  const badBody = await checkout(t, event.id, 'key-1', { buyerEmail: 'not-an-email', seats: 0 });
  assert.equal(badBody.status, 400);
  assert.equal(badBody.body.error.code, 'invalid_request');

  const noEvent = await checkout(t, 'evt_missing', 'key-2', { buyerEmail: ASHA, seats: 1 });
  assert.equal(noEvent.status, 404);
  assert.equal((await ledger(t)).charges.length, 0);
});

test('checkout with a holdId pays for the held seats and keeps the same booking', async () => {
  const event = await createEvent(t, { capacity: 3, priceMinor: 1200 });
  const held = (await hold(t, event.id, { buyerEmail: ASHA, seats: 2 })).body.booking;
  assert.equal(await seatsAvailable(t, event.id), 1);

  const result = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 2, holdId: held.id });

  assert.equal(result.status, 201);
  assert.equal(result.body.booking.id, held.id);
  assert.equal(result.body.booking.status, 'confirmed');
  assert.equal(result.body.booking.amountMinor, 2400);
  assert.equal(await seatsAvailable(t, event.id), 1);
  assert.equal((await ledger(t)).charges.length, 1);
  assert.equal((await organiserBookings(t)).length, 1);
});

test('a held seat can be paid for even when the event is otherwise sold out', async () => {
  const event = await createEvent(t, { capacity: 1 });
  const held = (await hold(t, event.id, { buyerEmail: ASHA, seats: 1 })).body.booking;

  const other = await checkout(t, event.id, 'key-other', { buyerEmail: 'ben@example.com', seats: 1 });
  assert.equal(other.status, 409);

  const mine = await checkout(t, event.id, 'key-mine', { buyerEmail: ASHA, seats: 1, holdId: held.id });
  assert.equal(mine.status, 201);
});

test('a lost charge response while paying for a hold is safe to retry', async () => {
  const event = await createEvent(t);
  const held = (await hold(t, event.id, { buyerEmail: ASHA, seats: 1 })).body.booking;
  await loseNext(t, 'charge');

  const first = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 1, holdId: held.id });
  assert.equal(first.status, 504);
  const retry = await checkout(t, event.id, 'key-1', { buyerEmail: ASHA, seats: 1, holdId: held.id });
  assert.equal(retry.status, 201);

  assert.equal((await ledger(t)).charges.length, 1);
  const bookings = await organiserBookings(t);
  assert.equal(bookings.length, 1);
  assert.equal(bookings[0].status, 'confirmed');
});

test('a hold that cannot be used is refused before any charge', async () => {
  await setClock(t, '2027-01-10T10:00:00.000Z');
  const event = await createEvent(t, { capacity: 6 });
  const held = (await hold(t, event.id, { buyerEmail: ASHA, seats: 1 })).body.booking;

  const unknown = await checkout(t, event.id, 'k1', { buyerEmail: ASHA, seats: 1, holdId: 'bkg_missing' });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error.code, 'hold_not_found');

  const wrongBuyer = await checkout(t, event.id, 'k2', { buyerEmail: 'ben@example.com', seats: 1, holdId: held.id });
  assert.equal(wrongBuyer.status, 422);
  assert.equal(wrongBuyer.body.error.code, 'hold_mismatch');

  const paid = await checkout(t, event.id, 'k3', { buyerEmail: ASHA, seats: 1, holdId: held.id });
  assert.equal(paid.status, 201);
  const paidAgain = await checkout(t, event.id, 'k4', { buyerEmail: ASHA, seats: 1, holdId: held.id });
  assert.equal(paidAgain.status, 409);
  assert.equal(paidAgain.body.error.code, 'hold_already_used');

  const late = (await hold(t, event.id, { buyerEmail: ASHA, seats: 1 })).body.booking;
  await setClock(t, '2027-01-10T10:10:01.000Z');
  const expired = await checkout(t, event.id, 'k5', { buyerEmail: ASHA, seats: 1, holdId: late.id });
  assert.equal(expired.status, 409);
  assert.equal(expired.body.error.code, 'hold_expired');

  assert.equal((await ledger(t)).charges.length, 1);
});
