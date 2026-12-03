// Turns an organiser's events and bookings into the numbers shown on the dashboard.

import { STATUS_LABELS } from './types.ts';
import type { DashboardBooking, DashboardEvent, DashboardSummary, EventSummary, RecentBooking } from './types.ts';

export const RECENT_LIMIT = 10;

/** `bookings` must be in the order they were made, oldest first. */
export function buildSummary(
  organiserId: string,
  events: DashboardEvent[],
  bookings: DashboardBooking[],
  generatedAt: string,
): DashboardSummary {
  const rows = new Map<string, EventSummary>();
  for (const event of events) {
    rows.set(event.id, {
      id: event.id,
      name: event.name,
      startsAt: event.startsAt,
      capacity: event.capacity,
      sold: 0,
      held: 0,
      available: event.capacity,
      revenueMinor: 0,
      currency: event.currency,
    });
  }

  for (const booking of bookings) {
    const row = rows.get(booking.eventId);
    if (!row) continue;
    if (booking.status === 'held') {
      row.held += booking.seats;
    } else {
      row.sold += booking.seats;
      row.revenueMinor += booking.amountMinor;
    }
    row.available = row.capacity - row.sold - row.held;
  }

  const recent: RecentBooking[] = bookings
    .slice(-RECENT_LIMIT)
    .reverse()
    .map((booking) => ({
      id: booking.id,
      eventId: booking.eventId,
      eventName: rows.get(booking.eventId)?.name ?? '',
      buyerEmail: booking.buyerEmail,
      seats: booking.seats,
      status: booking.status,
      statusLabel: STATUS_LABELS[booking.status],
      amountMinor: booking.amountMinor,
      currency: booking.currency,
      createdAt: booking.createdAt,
    }));

  return { organiserId, generatedAt, events: [...rows.values()], recent };
}
