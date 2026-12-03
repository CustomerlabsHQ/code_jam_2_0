import { asFields, isIsoTimestamp, isMinorUnits, parseBody, readEmail, readInteger } from './validate.ts';

export const BOOKING_STATUSES = ['held', 'confirmed'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const MAX_SEATS_PER_BOOKING = 10;

/** A booking as the API returns it. A hold is a booking with status `held`. */
export interface Booking {
  id: string;
  eventId: string;
  buyerEmail: string;
  seats: number;
  status: BookingStatus;
  /** Price of the seats in minor units (seats x the event's priceMinor). */
  amountMinor: number;
  currency: string;
  /** The payment provider's charge id once the booking is paid, otherwise null. */
  chargeId: string | null;
  /** When a hold lapses. Null once the booking is confirmed. */
  expiresAt: string | null;
  createdAt: string;
  confirmedAt: string | null;
}

export interface HoldRequest {
  buyerEmail: string;
  seats: number;
}

export interface CheckoutRequest {
  buyerEmail: string;
  seats: number;
  holdId: string | null;
}

export function isBookingStatus(value: unknown): value is BookingStatus {
  return (BOOKING_STATUSES as readonly unknown[]).includes(value);
}

export function parseHoldRequest(body: unknown): HoldRequest {
  return parseBody(body, (fields, issues) => ({
    buyerEmail: readEmail(fields, 'buyerEmail', issues),
    seats: readInteger(fields, 'seats', issues, 1, MAX_SEATS_PER_BOOKING),
  }));
}

export function parseCheckoutRequest(body: unknown): CheckoutRequest {
  return parseBody(body, (fields, issues) => {
    const holdId = fields.holdId ?? null;
    if (holdId !== null && (typeof holdId !== 'string' || holdId === '')) {
      issues.push('holdId must be a booking id when it is given');
    }
    return {
      buyerEmail: readEmail(fields, 'buyerEmail', issues),
      seats: readInteger(fields, 'seats', issues, 1, MAX_SEATS_PER_BOOKING),
      holdId: typeof holdId === 'string' ? holdId : null,
    };
  });
}

/** Checks that a value really is a Booking before it leaves the application. */
export function assertBooking(value: unknown): Booking {
  const fields = asFields(value);
  const problems: string[] = [];
  if (!fields) throw new Error('Booking does not match the contract: not an object');
  for (const name of ['id', 'eventId', 'buyerEmail', 'currency'] as const) {
    if (typeof fields[name] !== 'string' || fields[name] === '') problems.push(name);
  }
  if (!isBookingStatus(fields.status)) problems.push('status');
  if (!isMinorUnits(fields.seats) || fields.seats < 1) problems.push('seats');
  if (!isMinorUnits(fields.amountMinor)) problems.push('amountMinor');
  if (fields.chargeId !== null && typeof fields.chargeId !== 'string') problems.push('chargeId');
  if (!isIsoTimestamp(fields.createdAt)) problems.push('createdAt');
  for (const name of ['expiresAt', 'confirmedAt'] as const) {
    if (fields[name] !== null && !isIsoTimestamp(fields[name])) problems.push(name);
  }
  if (problems.length > 0) {
    throw new Error(`Booking does not match the contract: ${problems.join(', ')}`);
  }
  return value as Booking;
}
