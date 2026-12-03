// Checkout: take payment for seats and confirm the booking.
//
// TODO(meera): split the hold branch into its own function once the
// "reserve first" screen has shipped.

import { createHash } from 'node:crypto';
import type { Context } from '../context.ts';
import type { Booking, CheckoutRequest } from '../contract/bookings.ts';
import { AppError } from '../contract/errors.ts';
import { findBooking, insertBooking } from '../db/bookings.ts';
import { transaction } from '../db/database.ts';
import { findEvent } from '../db/events.ts';
import { newId } from '../ids.ts';
import { enqueue } from '../outbox/outbox.ts';
import { ProviderTimeoutError } from '../providers/errors.ts';
import { CONFIRMATION_EMAIL_JOB } from '../worker/handlers.ts';
import { seatsAvailable } from './events.ts';
import { holdExpiry } from './holds.ts';

export interface CheckoutResult {
  status: number;
  body: { booking: Booking };
}

export async function checkout(
  ctx: Context,
  eventId: string,
  idempotencyKey: string | undefined,
  request: CheckoutRequest,
): Promise<CheckoutResult> {
  const db = ctx.db;

  if (idempotencyKey === undefined || idempotencyKey.trim() === '') {
    throw new AppError('idempotency_key_required', 'Send an Idempotency-Key header with every checkout');
  }
  const key = idempotencyKey.trim();

  const event = findEvent(db, eventId);
  if (!event) {
    throw new AppError('not_found', `No event with id ${eventId}`);
  }

  // fingerprint of the request, so a key cannot be reused for something else
  const hash = createHash('sha256')
    .update(JSON.stringify([eventId, request.buyerEmail, request.seats, request.holdId]))
    .digest('hex');

  const rec = db.prepare('SELECT * FROM idempotency_keys WHERE key = ?').get(key);
  if (rec) {
    if (rec.request_hash !== hash) {
      throw new AppError('idempotency_key_reused', 'This Idempotency-Key was already used for a different request');
    }
    if (rec.response_body !== null) {
      // this request finished before: answer exactly as we did the first time
      return { status: Number(rec.response_status), body: JSON.parse(String(rec.response_body)) };
    }
  }

  let b: Booking | undefined;
  let res: CheckoutResult;

  if (request.holdId !== null) {
    // ---------- paying for seats that were held earlier ----------
    b = findBooking(db, request.holdId);
    if (rec) {
      // we have seen this key but never finished: the buyer is retrying
      if (!b) {
        // the hold lapsed in the meantime, so take the seats again under the same id
        if (seatsAvailable(db, event) < request.seats) {
          throw new AppError('sold_out', `Not enough seats left for ${event.name}`);
        }
        const t = ctx.clock.now();
        b = {
          id: String(rec.booking_id),
          eventId: event.id,
          buyerEmail: request.buyerEmail,
          seats: request.seats,
          status: 'held',
          amountMinor: request.seats * event.priceMinor,
          currency: event.currency,
          chargeId: null,
          expiresAt: holdExpiry(t),
          createdAt: t.toISOString(),
          confirmedAt: null,
        };
        insertBooking(db, b);
      }
    } else {
      if (!b || b.eventId !== eventId) {
        throw new AppError('hold_not_found', `No hold with id ${request.holdId} for this event`);
      }
      if (b.buyerEmail !== request.buyerEmail || b.seats !== request.seats) {
        throw new AppError('hold_mismatch', 'The buyer and seats must match the hold');
      }
      if (b.status !== 'held') {
        throw new AppError('hold_already_used', 'This hold has already been paid for');
      }
      if (b.expiresAt !== null && new Date(b.expiresAt).getTime() <= ctx.clock.now().getTime()) {
        throw new AppError('hold_expired', 'This hold has expired');
      }
      db.prepare('INSERT INTO idempotency_keys (key, request_hash, booking_id, created_at) VALUES (?, ?, ?, ?)').run(
        key,
        hash,
        b.id,
        ctx.clock.now().toISOString(),
      );
    }

    // keep the seats while the payment is in flight
    db.prepare("UPDATE bookings SET expires_at = ? WHERE id = ? AND status = 'held'").run(
      holdExpiry(ctx.clock.now()),
      b.id,
    );

    let chargeId = '';
    try {
      // NOTE: the sandbox SDK answers synchronously, the await only matters on the live SDK
      const charge = await ctx.payment.charge({
        amountMinor: b.amountMinor,
        currency: b.currency,
        reference: b.id,
        idempotencyKey: 'charge:' + b.id,
      });
      chargeId = charge.id;
    } catch (err) {
      if (err instanceof ProviderTimeoutError) {
        throw new AppError(
          'payment_timeout',
          'The payment provider did not answer in time. Retry with the same Idempotency-Key.',
        );
      }
      throw new AppError('payment_failed', 'The payment could not be taken. Retry with the same Idempotency-Key.');
    }

    const ts = ctx.clock.now().toISOString();
    const bookingId = b.id;
    res = transaction(db, () => {
      const r = db
        .prepare(
          "UPDATE bookings SET status = 'confirmed', charge_id = ?, confirmed_at = ?, expires_at = NULL WHERE id = ? AND status = 'held'",
        )
        .run(chargeId, ts, bookingId);
      if (Number(r.changes) === 1) {
        enqueue(db, CONFIRMATION_EMAIL_JOB, { bookingId: bookingId }, ts);
      }
      const saved = findBooking(db, bookingId);
      if (!saved) {
        throw new Error(`Booking ${bookingId} went missing during checkout`);
      }
      const out = { status: 201, body: { booking: saved } };
      db.prepare('UPDATE idempotency_keys SET response_status = ?, response_body = ? WHERE key = ?').run(
        out.status,
        JSON.stringify(out.body),
        key,
      );
      return out;
    });
  } else {
    // ---------- straight to payment, no hold ----------
    if (rec) {
      // we have seen this key but never finished: the buyer is retrying
      b = findBooking(db, String(rec.booking_id));
    }
    if (!b) {
      if (seatsAvailable(db, event) < request.seats) {
        throw new AppError('sold_out', `Not enough seats left for ${event.name}`);
      }
      const t = ctx.clock.now();
      const fresh: Booking = {
        id: rec ? String(rec.booking_id) : newId('bkg'),
        eventId: event.id,
        buyerEmail: request.buyerEmail,
        seats: request.seats,
        status: 'held',
        amountMinor: request.seats * event.priceMinor,
        currency: event.currency,
        chargeId: null,
        expiresAt: holdExpiry(t),
        createdAt: t.toISOString(),
        confirmedAt: null,
      };
      // seats are set aside first so two buyers cannot both pay for the last one
      transaction(db, () => {
        insertBooking(db, fresh);
        if (!rec) {
          db.prepare(
            'INSERT INTO idempotency_keys (key, request_hash, booking_id, created_at) VALUES (?, ?, ?, ?)',
          ).run(key, hash, fresh.id, t.toISOString());
        }
      });
      b = fresh;
    }

    // keep the seats while the payment is in flight
    db.prepare("UPDATE bookings SET expires_at = ? WHERE id = ? AND status = 'held'").run(
      holdExpiry(ctx.clock.now()),
      b.id,
    );

    let chargeId = '';
    try {
      const charge = await ctx.payment.charge({
        amountMinor: b.amountMinor,
        currency: b.currency,
        reference: b.id,
        idempotencyKey: 'charge:' + b.id,
      });
      chargeId = charge.id;
    } catch (err) {
      if (err instanceof ProviderTimeoutError) {
        throw new AppError(
          'payment_timeout',
          'The payment provider did not answer in time. Retry with the same Idempotency-Key.',
        );
      }
      throw new AppError('payment_failed', 'The payment could not be taken. Retry with the same Idempotency-Key.');
    }

    const ts = ctx.clock.now().toISOString();
    const bookingId = b.id;
    res = transaction(db, () => {
      const r = db
        .prepare(
          "UPDATE bookings SET status = 'confirmed', charge_id = ?, confirmed_at = ?, expires_at = NULL WHERE id = ? AND status = 'held'",
        )
        .run(chargeId, ts, bookingId);
      if (Number(r.changes) === 1) {
        enqueue(db, CONFIRMATION_EMAIL_JOB, { bookingId: bookingId }, ts);
      }
      const saved = findBooking(db, bookingId);
      if (!saved) {
        throw new Error(`Booking ${bookingId} went missing during checkout`);
      }
      const out = { status: 201, body: { booking: saved } };
      db.prepare('UPDATE idempotency_keys SET response_status = ?, response_body = ? WHERE key = ?').run(
        out.status,
        JSON.stringify(out.body),
        key,
      );
      return out;
    });
  }

  return res;
}
