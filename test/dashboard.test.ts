import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { buildSummary } from '../src/dashboard/summary.ts';
import { ORG, OTHER_ORG, checkout, createEvent, hold, setClock, startApp } from './helpers.ts';
import type { TestApp } from './helpers.ts';

let t: TestApp;
beforeEach(async () => {
  t = await startApp();
});
afterEach(async () => {
  await t.close();
});

async function dashboard(orgId: string): Promise<any> {
  const result = await t.call('GET', `/api/organisers/${orgId}/dashboard`, {
    headers: { 'X-Organiser-Id': orgId },
  });
  assert.equal(result.status, 200);
  return result.body;
}

test('the dashboard summary adds up seats and revenue per event', async () => {
  await setClock(t, '2027-01-10T10:00:00.000Z');
  const jazz = await createEvent(t, { name: 'Friday Jazz Night', capacity: 10, priceMinor: 1000 });
  const film = await createEvent(t, { name: 'Open Air Film Evening', capacity: 4, priceMinor: 700 });
  await createEvent(t, { name: 'Someone else' }, OTHER_ORG);

  await checkout(t, jazz.id, 'key-1', { buyerEmail: 'asha@example.com', seats: 2 });
  await setClock(t, '2027-01-10T10:01:00.000Z');
  await checkout(t, jazz.id, 'key-2', { buyerEmail: 'ben@example.com', seats: 3 });
  await setClock(t, '2027-01-10T10:02:00.000Z');
  await hold(t, jazz.id, { buyerEmail: 'chitra@example.com', seats: 1 });

  const summary = await dashboard(ORG);

  assert.equal(summary.organiserId, ORG);
  assert.equal(summary.events.length, 2);
  const jazzRow = summary.events.find((row: any) => row.id === jazz.id);
  assert.deepEqual(jazzRow, {
    id: jazz.id,
    name: 'Friday Jazz Night',
    startsAt: jazz.startsAt,
    capacity: 10,
    sold: 5,
    held: 1,
    available: 4,
    revenueMinor: 5000,
    currency: 'INR',
  });
  const filmRow = summary.events.find((row: any) => row.id === film.id);
  assert.equal(filmRow.sold, 0);
  assert.equal(filmRow.held, 0);
  assert.equal(filmRow.available, 4);
  assert.equal(filmRow.revenueMinor, 0);

  assert.deepEqual(
    summary.recent.map((row: any) => [row.buyerEmail, row.status, row.statusLabel, row.eventName]),
    [
      ['chitra@example.com', 'held', 'On hold', 'Friday Jazz Night'],
      ['ben@example.com', 'confirmed', 'Confirmed', 'Friday Jazz Night'],
      ['asha@example.com', 'confirmed', 'Confirmed', 'Friday Jazz Night'],
    ],
  );
  assert.equal(summary.recent[1].amountMinor, 3000);
});

test('an organiser with no events gets an empty summary', async () => {
  const summary = await dashboard('org_new');
  assert.deepEqual(summary.events, []);
  assert.deepEqual(summary.recent, []);
});

test('the dashboard page shows the same summary as HTML', async () => {
  const event = await createEvent(t, { name: 'Late <Stand-up> Showcase', capacity: 3, priceMinor: 123456 });
  await checkout(t, event.id, 'key-1', { buyerEmail: 'asha@example.com', seats: 1 });

  const response = await fetch(`${t.baseUrl}/dashboard/${ORG}`);
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /text\/html/);
  assert.match(html, /Late &lt;Stand-up&gt; Showcase/);
  assert.match(html, /asha@example\.com/);
  assert.match(html, /Confirmed/);
  assert.match(html, /INR 1,234\.56/);
});

test('buildSummary keeps the ten most recent bookings, newest first', () => {
  const events = [{ id: 'evt_1', name: 'Gig', startsAt: '2027-03-01T19:00:00.000Z', capacity: 50, currency: 'INR' }];
  const bookings = Array.from({ length: 12 }, (_, index) => ({
    id: `bkg_${index}`,
    eventId: 'evt_1',
    buyerEmail: `buyer${index}@example.com`,
    seats: 1,
    status: 'confirmed' as const,
    amountMinor: 500,
    currency: 'INR',
    createdAt: `2027-01-10T10:${String(index).padStart(2, '0')}:00.000Z`,
  }));

  const summary = buildSummary('org_1', events, bookings, '2027-01-10T11:00:00.000Z');

  assert.equal(summary.events[0]?.sold, 12);
  assert.equal(summary.events[0]?.revenueMinor, 6000);
  assert.equal(summary.events[0]?.available, 38);
  assert.equal(summary.recent.length, 10);
  assert.equal(summary.recent[0]?.id, 'bkg_11');
  assert.equal(summary.recent[9]?.id, 'bkg_2');
});
