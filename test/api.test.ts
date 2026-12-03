import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { ORG, createEvent, startApp } from './helpers.ts';
import type { TestApp } from './helpers.ts';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

test('an organiser creates an event and anyone can read it', async () => {
  await t.call('POST', '/_test/clock', { body: { now: '2027-01-10T10:00:00.000Z' } });

  const event = await createEvent(t, { name: 'Friday Jazz Night', capacity: 120, priceMinor: 45000 });

  assert.match(event.id, /^evt_/);
  const read = await t.call('GET', `/api/events/${event.id}`);
  assert.equal(read.status, 200);
  assert.deepEqual(read.body.event, {
    id: event.id,
    organiserId: ORG,
    name: 'Friday Jazz Night',
    startsAt: '2027-03-12T19:30:00.000Z',
    capacity: 120,
    priceMinor: 45000,
    currency: 'INR',
    seatsAvailable: 120,
    createdAt: '2027-01-10T10:00:00.000Z',
  });
});

test('an invalid event is refused with the list of problems', async () => {
  const result = await t.call('POST', `/api/organisers/${ORG}/events`, {
    headers: { 'X-Organiser-Id': ORG },
    body: { name: 'No price', startsAt: '2027-03-12T19:30:00.000Z', capacity: 10, currency: 'INR' },
  });

  assert.equal(result.status, 400);
  assert.equal(result.body.error.code, 'invalid_request');
  assert.equal(result.body.error.details.length, 1);
  assert.match(result.body.error.details[0], /^priceMinor/);
});

test('unknown things are 404 and broken JSON is 400', async () => {
  assert.equal((await t.call('GET', '/api/events/evt_missing')).status, 404);
  assert.equal((await t.call('GET', '/api/bookings/bkg_missing')).status, 404);
  assert.equal((await t.call('GET', '/api/nothing-here')).body.error.code, 'not_found');

  const response = await fetch(`${t.baseUrl}/api/organisers/${ORG}/events`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Organiser-Id': ORG },
    body: '{"name": ',
  });
  assert.equal(response.status, 400);
  const body = (await response.json()) as { error: { code: string } };
  assert.equal(body.error.code, 'invalid_request');
});

test('the clock can be pinned and released through the test-support route', async () => {
  const pinned = await t.call('POST', '/_test/clock', { body: { now: '2027-01-10T10:00:00.000Z' } });
  assert.deepEqual(pinned.body, { now: '2027-01-10T10:00:00.000Z' });
  assert.equal(t.app.clock.now().toISOString(), '2027-01-10T10:00:00.000Z');

  assert.equal((await t.call('POST', '/_test/clock', { body: { now: 'tomorrow' } })).status, 400);

  await t.call('POST', '/_test/clock', { body: { now: null } });
  assert.ok(Math.abs(t.app.clock.now().getTime() - Date.now()) < 5000);
});

test('fault injection only accepts what the fake provider understands', async () => {
  const ok = await t.call('POST', '/_providers/payment/faults', {
    body: { op: 'refund', mode: 'lose-response', times: 2 },
  });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body, { faults: { charge: 0, refund: 2 } });

  for (const body of [{ op: 'capture', mode: 'lose-response', times: 1 }, { op: 'charge', mode: 'explode', times: 1 }]) {
    assert.equal((await t.call('POST', '/_providers/payment/faults', { body })).status, 400);
  }
});

test('test-support routes do not exist unless they are switched on', async () => {
  const plain = await startApp({ testSupport: false });
  try {
    assert.equal((await plain.call('POST', '/_worker/tick')).status, 404);
    assert.equal((await plain.call('GET', '/_providers/payment/ledger')).status, 404);
    assert.equal((await plain.call('POST', '/_providers/payment/faults', { body: {} })).status, 404);
    assert.equal((await plain.call('GET', '/_providers/email/sent')).status, 404);
    assert.equal((await plain.call('POST', '/_test/clock', { body: { now: null } })).status, 404);
    assert.equal((await plain.call('GET', '/api/events/evt_missing')).status, 404);
  } finally {
    await plain.close();
  }
});
