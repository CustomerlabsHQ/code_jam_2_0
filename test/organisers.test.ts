import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { ORG, OTHER_ORG, checkout, createEvent, organiserBookings, startApp } from './helpers.ts';
import type { TestApp } from './helpers.ts';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

const EVENT_BODY = {
  name: 'Open Air Film Evening',
  startsAt: '2027-04-02T18:00:00.000Z',
  capacity: 60,
  priceMinor: 25000,
  currency: 'INR',
};

test('creating an event needs the organiser header to match the path', async () => {
  const noHeader = await t.call('POST', `/api/organisers/${ORG}/events`, { body: EVENT_BODY });
  assert.equal(noHeader.status, 403);
  assert.equal(noHeader.body.error.code, 'forbidden');

  const wrongHeader = await t.call('POST', `/api/organisers/${ORG}/events`, {
    headers: { 'X-Organiser-Id': OTHER_ORG },
    body: EVENT_BODY,
  });
  assert.equal(wrongHeader.status, 403);

  const ok = await t.call('POST', `/api/organisers/${ORG}/events`, {
    headers: { 'X-Organiser-Id': ORG },
    body: EVENT_BODY,
  });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.event.organiserId, ORG);
});

test('an organiser cannot read another organiser\'s bookings or dashboard', async () => {
  const event = await createEvent(t, {}, ORG);
  await checkout(t, event.id, 'key-1', { buyerEmail: 'asha@example.com', seats: 1 });

  for (const path of [`/api/organisers/${ORG}/bookings`, `/api/organisers/${ORG}/dashboard`]) {
    const asOther = await t.call('GET', path, { headers: { 'X-Organiser-Id': OTHER_ORG } });
    assert.equal(asOther.status, 403, path);
    assert.equal(asOther.body.error.code, 'forbidden');
    const anonymous = await t.call('GET', path);
    assert.equal(anonymous.status, 403, path);
  }
});

test('each organiser sees only bookings for their own events', async () => {
  const mine = await createEvent(t, { name: 'Mine' }, ORG);
  const theirs = await createEvent(t, { name: 'Theirs' }, OTHER_ORG);
  await checkout(t, mine.id, 'key-1', { buyerEmail: 'asha@example.com', seats: 1 });
  await checkout(t, theirs.id, 'key-2', { buyerEmail: 'ben@example.com', seats: 2 });
  await checkout(t, theirs.id, 'key-3', { buyerEmail: 'chitra@example.com', seats: 1 });

  const myBookings = await organiserBookings(t, ORG);
  const theirBookings = await organiserBookings(t, OTHER_ORG);

  assert.deepEqual(myBookings.map((booking) => booking.eventId), [mine.id]);
  assert.equal(theirBookings.length, 2);
  assert.ok(theirBookings.every((booking) => booking.eventId === theirs.id));
});
