// npm run seed
// Starts from an empty database and fills it with sample data: two organisers,
// three events and a few bookings. Bookings go through the real checkout, so
// the fake payment provider's ledger and the sent mail match the bookings.

import { rmSync } from 'node:fs';
import { createApp } from '../src/app.ts';
import { DEFAULT_PORT, readConfig } from '../src/config.ts';
import { ensureOrganiser } from '../src/db/events.ts';
import { checkout } from '../src/domain/checkout.ts';
import { createEvent, getEvent } from '../src/domain/events.ts';
import { createHold } from '../src/domain/holds.ts';
import { providerStorePath } from '../src/providers/store.ts';

const ORGANISERS = [
  { id: 'org_lakeside', name: 'Lakeside Arts Centre' },
  { id: 'org_foundry', name: 'Foundry Comedy Club' },
];

const EVENTS = [
  { id: 'evt_jazz_night', organiserId: 'org_lakeside', name: 'Friday Jazz Night', daysAhead: 14, capacity: 120, priceMinor: 45000 },
  { id: 'evt_film_evening', organiserId: 'org_lakeside', name: 'Open Air Film Evening', daysAhead: 21, capacity: 60, priceMinor: 25000 },
  { id: 'evt_standup', organiserId: 'org_foundry', name: 'Late Stand-up Showcase', daysAhead: 9, capacity: 40, priceMinor: 35000 },
];

const PURCHASES = [
  { eventId: 'evt_jazz_night', buyerEmail: 'asha@example.com', seats: 2 },
  { eventId: 'evt_jazz_night', buyerEmail: 'ben@example.com', seats: 4 },
  { eventId: 'evt_jazz_night', buyerEmail: 'chitra@example.com', seats: 1 },
  { eventId: 'evt_film_evening', buyerEmail: 'asha@example.com', seats: 2 },
  { eventId: 'evt_standup', buyerEmail: 'dev@example.com', seats: 2 },
  { eventId: 'evt_standup', buyerEmail: 'esther@example.com', seats: 2 },
];

const HOLDS = [{ eventId: 'evt_film_evening', buyerEmail: 'farid@example.com', seats: 3 }];

const config = readConfig(process.env);
if (config.dbPath === ':memory:') {
  console.error('Seeding an in-memory database has no effect. Unset BOXOFFICE_DB or point it at a file.');
  process.exit(1);
}

try {
  rmSync(config.dbPath, { force: true });
  rmSync(providerStorePath(config.dbPath), { force: true });
} catch (error) {
  console.error(`Could not replace ${config.dbPath}. Stop the server first, then run the seed again.`);
  console.error(String(error));
  process.exit(1);
}

const app = createApp({ dbPath: config.dbPath });
const { ctx } = app;
const now = ctx.clock.now();

for (const organiser of ORGANISERS) {
  ensureOrganiser(ctx.db, organiser.id, organiser.name, now.toISOString());
}

for (const event of EVENTS) {
  const startsAt = new Date(now.getTime() + event.daysAhead * 24 * 60 * 60_000);
  startsAt.setUTCHours(14, 0, 0, 0);
  const request = {
    name: event.name,
    startsAt: startsAt.toISOString(),
    capacity: event.capacity,
    priceMinor: event.priceMinor,
    currency: 'INR',
  };
  createEvent(ctx, event.organiserId, request, event.id);
}

const bookings = [];
for (const [index, { eventId, buyerEmail, seats }] of PURCHASES.entries()) {
  const result = await checkout(ctx, eventId, `seed-${index + 1}`, { buyerEmail, seats, holdId: null });
  bookings.push(result.body.booking);
}
for (const { eventId, buyerEmail, seats } of HOLDS) {
  bookings.push(createHold(ctx, eventId, { buyerEmail, seats }));
}

// Send the confirmation emails for the bookings above.
await app.worker.tick();

const events = EVENTS.map((event) => getEvent(ctx, event.id));
await app.close();

const baseUrl = `http://127.0.0.1:${DEFAULT_PORT}`;
console.log(`Seeded ${config.dbPath}`);
console.log('');
console.log('Organisers');
for (const organiser of ORGANISERS) {
  console.log(`  ${organiser.id.padEnd(18)} ${organiser.name}`);
}
console.log('');
console.log('Events');
for (const event of events) {
  console.log(`  ${event.id.padEnd(18)} ${event.name} (${event.seatsAvailable} of ${event.capacity} seats left)`);
}
console.log('');
console.log('Bookings');
for (const booking of bookings) {
  console.log(`  ${booking.id}  ${booking.status.padEnd(9)} ${booking.seats} seat(s)  ${booking.buyerEmail}`);
}
console.log('');
console.log('Start the server with `npm start`, then try:');
console.log(`  ${baseUrl}/api/events/${events[0].id}`);
console.log(`  ${baseUrl}/dashboard/${ORGANISERS[0].id}`);
