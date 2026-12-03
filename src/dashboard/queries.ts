// Reads what the dashboard needs for one organiser.

import type { Database } from '../db/database.ts';
import type { DashboardBooking, DashboardBookingStatus, DashboardEvent } from './types.ts';

export interface DashboardData {
  events: DashboardEvent[];
  bookings: DashboardBooking[];
}

export function loadDashboardData(db: Database, organiserId: string): DashboardData {
  const events = db
    .prepare('SELECT id, name, starts_at, capacity, currency FROM events WHERE organiser_id = ? ORDER BY starts_at, id')
    .all(organiserId)
    .map((row) => ({
      id: String(row.id),
      name: String(row.name),
      startsAt: String(row.starts_at),
      capacity: Number(row.capacity),
      currency: String(row.currency),
    }));

  const bookings = db
    .prepare(
      `SELECT b.id, b.event_id, b.buyer_email, b.seats, b.status, b.amount_minor, b.currency, b.created_at
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE e.organiser_id = ?
       ORDER BY b.created_at, b.rowid`,
    )
    .all(organiserId)
    .map((row) => ({
      id: String(row.id),
      eventId: String(row.event_id),
      buyerEmail: String(row.buyer_email),
      seats: Number(row.seats),
      status: row.status as DashboardBookingStatus,
      amountMinor: Number(row.amount_minor),
      currency: String(row.currency),
      createdAt: String(row.created_at),
    }));

  return { events, bookings };
}
