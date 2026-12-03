import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { checkout, createEvent, hold, sentEmails, startApp, tick } from './helpers.ts';
import type { TestApp } from './helpers.ts';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

test('the confirmation email is sent by the worker, not by the request', async () => {
  const event = await createEvent(t);
  const booking = (await checkout(t, event.id, 'key-1', { buyerEmail: 'asha@example.com', seats: 1 })).body.booking;

  assert.deepEqual(await sentEmails(t), []);

  assert.deepEqual(await tick(t), { processed: 1, failed: 0 });
  assert.deepEqual(await sentEmails(t), [
    { to: 'asha@example.com', template: 'booking-confirmed', bookingId: booking.id },
  ]);
});

test('a job that fails is retried on the next tick and sends one email per booking', async () => {
  const event = await createEvent(t);
  const first = (await checkout(t, event.id, 'key-1', { buyerEmail: 'asha@example.com', seats: 1 })).body.booking;
  const second = (await checkout(t, event.id, 'key-2', { buyerEmail: 'ben@example.com', seats: 1 })).body.booking;
  t.app.mail.failNext(1);

  assert.deepEqual(await tick(t), { processed: 1, failed: 1 });
  assert.equal((await sentEmails(t)).length, 1);

  assert.deepEqual(await tick(t), { processed: 1, failed: 0 });
  assert.deepEqual(await tick(t), { processed: 0, failed: 0 });

  const messages = await sentEmails(t);
  assert.equal(messages.length, 2);
  assert.deepEqual(messages.map((message) => message.bookingId).sort(), [first.id, second.id].sort());
});

test('a job that keeps failing is given up after five attempts', async () => {
  const event = await createEvent(t);
  await checkout(t, event.id, 'key-1', { buyerEmail: 'asha@example.com', seats: 1 });
  t.app.mail.failNext(10);

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    assert.deepEqual(await tick(t), { processed: 0, failed: 1 }, `attempt ${attempt}`);
  }
  assert.deepEqual(await tick(t), { processed: 0, failed: 0 });
  assert.deepEqual(await sentEmails(t), []);
});

test('a hold on its own sends no email', async () => {
  const event = await createEvent(t);
  await hold(t, event.id, { buyerEmail: 'asha@example.com', seats: 1 });

  assert.deepEqual(await tick(t), { processed: 0, failed: 0 });
  assert.deepEqual(await sentEmails(t), []);
});
