// What the worker does for each type of outbox job.

import type { Context } from '../context.ts';
import { findBooking } from '../db/bookings.ts';
import type { JobPayload } from '../outbox/outbox.ts';

export type JobHandler = (payload: JobPayload) => Promise<void>;

export const CONFIRMATION_EMAIL_JOB = 'booking.confirmation_email';

export function createHandlers(ctx: Context): Record<string, JobHandler> {
  return {
    [CONFIRMATION_EMAIL_JOB]: async (payload) => {
      const bookingId = String(payload.bookingId);
      const booking = findBooking(ctx.db, bookingId);
      if (!booking) throw new Error(`Booking ${bookingId} not found`);
      await ctx.mail.send({ to: booking.buyerEmail, template: 'booking-confirmed', bookingId: booking.id });
    },
  };
}
