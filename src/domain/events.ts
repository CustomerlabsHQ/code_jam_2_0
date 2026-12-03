import type { Context } from '../context.ts';
import { AppError } from '../contract/errors.ts';
import type { CreateEventRequest, EventDetails } from '../contract/events.ts';
import { seatsTaken } from '../db/bookings.ts';
import type { Database } from '../db/database.ts';
import { ensureOrganiser, findEvent, insertEvent } from '../db/events.ts';
import type { EventRecord } from '../db/events.ts';
import { newId } from '../ids.ts';

/** Seats that can still be held or bought: capacity minus the seats already taken. */
export function seatsAvailable(db: Database, event: EventRecord): number {
  return event.capacity - seatsTaken(db, event.id);
}

function withAvailability(db: Database, event: EventRecord): EventDetails {
  return { ...event, seatsAvailable: seatsAvailable(db, event) };
}

/**
 * Lists a new event for an organiser. An organiser we have not seen before is
 * registered on the spot. `id` is only given when seeding sample data.
 */
export function createEvent(ctx: Context, organiserId: string, request: CreateEventRequest, id?: string): EventDetails {
  const createdAt = ctx.clock.now().toISOString();
  const event: EventRecord = { id: id ?? newId('evt'), organiserId, ...request, createdAt };
  ensureOrganiser(ctx.db, organiserId, organiserId, createdAt);
  insertEvent(ctx.db, event);
  return withAvailability(ctx.db, event);
}

export function getEvent(ctx: Context, eventId: string): EventDetails {
  const event = findEvent(ctx.db, eventId);
  if (!event) throw new AppError('not_found', `No event with id ${eventId}`);
  return withAvailability(ctx.db, event);
}
