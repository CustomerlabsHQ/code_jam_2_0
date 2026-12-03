import { assertBooking } from '../contract/bookings.ts';
import type { Booking } from '../contract/bookings.ts';
import type { Database, Row } from './database.ts';

function toBooking(row: Row): Booking {
  return assertBooking({
    id: row.id,
    eventId: row.event_id,
    buyerEmail: row.buyer_email,
    seats: row.seats,
    status: row.status,
    amountMinor: row.amount_minor,
    currency: row.currency,
    chargeId: row.charge_id,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
  });
}

export function insertBooking(db: Database, booking: Booking): void {
  db.prepare(
    `INSERT INTO bookings
       (id, event_id, buyer_email, seats, status, amount_minor, currency, charge_id, expires_at, created_at, confirmed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    booking.id,
    booking.eventId,
    booking.buyerEmail,
    booking.seats,
    booking.status,
    booking.amountMinor,
    booking.currency,
    booking.chargeId,
    booking.expiresAt,
    booking.createdAt,
    booking.confirmedAt,
  );
}

export function findBooking(db: Database, id: string): Booking | undefined {
  const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  return row ? toBooking(row) : undefined;
}

/** Every booking for the organiser's events, newest first. */
export function listBookingsForOrganiser(db: Database, organiserId: string): Booking[] {
  return db
    .prepare(
      `SELECT b.* FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE e.organiser_id = ?
       ORDER BY b.created_at DESC, b.rowid DESC`,
    )
    .all(organiserId)
    .map(toBooking);
}

/** Seats taken for an event: the seats in every row of the bookings table for it. */
export function seatsTaken(db: Database, eventId: string): number {
  const row = db.prepare('SELECT COALESCE(SUM(seats), 0) AS taken FROM bookings WHERE event_id = ?').get(eventId);
  return Number(row?.taken ?? 0);
}

/** Ids of holds whose time ran out at or before `now`. */
export function findExpiredHoldIds(db: Database, now: string): string[] {
  return db
    .prepare("SELECT id FROM bookings WHERE status = 'held' AND expires_at <= ? ORDER BY expires_at")
    .all(now)
    .map((row) => String(row.id));
}
