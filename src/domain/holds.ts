// Holds: seats set aside for a buyer for a short time before they pay.

import type { Context } from '../context.ts';
import type { Booking, HoldRequest } from '../contract/bookings.ts';
import { AppError } from '../contract/errors.ts';
import { findExpiredHoldIds, insertBooking } from '../db/bookings.ts';
import type { Database } from '../db/database.ts';
import { findEvent } from '../db/events.ts';
import { newId } from '../ids.ts';
import { seatsAvailable } from './events.ts';

export const HOLD_MINUTES = 10;

export function holdExpiry(from: Date): string {
  return new Date(from.getTime() + HOLD_MINUTES * 60_000).toISOString();
}

/** Sets seats aside for a buyer. The hold lapses after HOLD_MINUTES unless it is paid for. */
export function createHold(ctx: Context, eventId: string, request: HoldRequest): Booking {
  const event = findEvent(ctx.db, eventId);
  if (!event) throw new AppError('not_found', `No event with id ${eventId}`);
  if (seatsAvailable(ctx.db, event) < request.seats) {
    throw new AppError('sold_out', `Not enough seats left for ${event.name}`);
  }

  const now = ctx.clock.now();
  const booking: Booking = {
    id: newId('bkg'),
    eventId: event.id,
    buyerEmail: request.buyerEmail,
    seats: request.seats,
    status: 'held',
    amountMinor: request.seats * event.priceMinor,
    currency: event.currency,
    chargeId: null,
    expiresAt: holdExpiry(now),
    createdAt: now.toISOString(),
    confirmedAt: null,
  };
  insertBooking(ctx.db, booking);
  return booking;
}

/** Puts a booking's seats back on sale by removing its row. */
export function releaseSeats(db: Database, bookingId: string): void {
  db.prepare('DELETE FROM bookings WHERE id = ?').run(bookingId);
}

/** Frees the seats of every hold whose time has run out. Returns how many were released. */
export function releaseExpiredHolds(ctx: Context): number {
  const expired = findExpiredHoldIds(ctx.db, ctx.clock.now().toISOString());
  for (const bookingId of expired) releaseSeats(ctx.db, bookingId);
  return expired.length;
}
