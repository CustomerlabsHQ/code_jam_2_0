import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { checkout, createEvent, hold, organiserBookings, seatsAvailable, setClock, startApp, tick } from './helpers.ts';
import type { TestApp } from './helpers.ts';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

test('a hold reserves seats for ten minutes without charging', async () => {
  await setClock(t, '2027-01-10T10:00:00.000Z');
  const event = await createEvent(t, { capacity: 5, priceMinor: 2500 });

  const result = await hold(t, event.id, { buyerEmail: 'Asha@Example.com', seats: 2 });

  assert.equal(result.status, 201);
  const booking = result.body.booking;
  assert.equal(booking.status, 'held');
  assert.equal(booking.buyerEmail, 'asha@example.com');
  assert.equal(booking.seats, 2);
  assert.equal(booking.amountMinor, 5000);
  assert.equal(booking.chargeId, null);
  assert.equal(booking.expiresAt, '2027-01-10T10:10:00.000Z');
  assert.equal(await seatsAvailable(t, event.id), 3);
  assert.equal((await t.call('GET', '/_providers/payment/ledger')).body.charges.length, 0);
});

test('a hold for more seats than are left is refused', async () => {
  const event = await createEvent(t, { capacity: 2 });
  await hold(t, event.id, { buyerEmail: 'asha@example.com', seats: 2 });

  const result = await hold(t, event.id, { buyerEmail: 'ben@example.com', seats: 1 });

  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, 'sold_out');
});

test('an expired hold frees its seats on the next worker tick', async () => {
  await setClock(t, '2027-01-10T10:00:00.000Z');
  const event = await createEvent(t, { capacity: 5 });
  const held = (await hold(t, event.id, { buyerEmail: 'asha@example.com', seats: 2 })).body.booking;

  await setClock(t, '2027-01-10T10:09:00.000Z');
  await tick(t);
  assert.equal(await seatsAvailable(t, event.id), 3, 'still held one minute before expiry');

  await setClock(t, '2027-01-10T10:10:01.000Z');
  await tick(t);
  assert.equal(await seatsAvailable(t, event.id), 5);
  assert.equal((await t.call('GET', `/api/bookings/${held.id}`)).status, 404);
  assert.equal((await organiserBookings(t)).length, 0);

  const next = await checkout(t, event.id, 'key-1', { buyerEmail: 'ben@example.com', seats: 5 });
  assert.equal(next.status, 201, 'the freed seats can be bought by someone else');
});

test('a confirmed booking is untouched by hold expiry', async () => {
  await setClock(t, '2027-01-10T10:00:00.000Z');
  const event = await createEvent(t, { capacity: 5 });
  const held = (await hold(t, event.id, { buyerEmail: 'asha@example.com', seats: 1 })).body.booking;
  await checkout(t, event.id, 'key-1', { buyerEmail: 'asha@example.com', seats: 1, holdId: held.id });
  await checkout(t, event.id, 'key-2', { buyerEmail: 'ben@example.com', seats: 1 });

  await setClock(t, '2027-01-11T10:00:00.000Z');
  await tick(t);

  const bookings = await organiserBookings(t);
  assert.equal(bookings.length, 2);
  assert.ok(bookings.every((booking) => booking.status === 'confirmed'));
  assert.equal(await seatsAvailable(t, event.id), 3);
});

test('hold requests are validated', async () => {
  const event = await createEvent(t);

  const bad = await hold(t, event.id, { buyerEmail: 'asha@example.com', seats: 11 });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'invalid_request');

  const missing = await hold(t, 'evt_missing', { buyerEmail: 'asha@example.com', seats: 1 });
  assert.equal(missing.status, 404);
});
