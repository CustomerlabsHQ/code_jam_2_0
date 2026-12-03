import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AppError,
  assertBooking,
  parseCheckoutRequest,
  parseCreateEventRequest,
  parseHoldRequest,
} from '../src/contract/index.ts';

function issuesOf(run: () => unknown): string[] {
  try {
    run();
  } catch (error) {
    assert.ok(error instanceof AppError);
    assert.equal(error.code, 'invalid_request');
    return error.details ?? [];
  }
  assert.fail('expected the request to be rejected');
}

test('a valid event request is returned as plain data', () => {
  const request = parseCreateEventRequest({
    name: '  Friday Jazz Night ',
    startsAt: '2027-03-12T19:30:00+05:30',
    capacity: 120,
    priceMinor: 45000,
    currency: 'INR',
    ignored: true,
  });

  assert.deepEqual(request, {
    name: 'Friday Jazz Night',
    startsAt: '2027-03-12T14:00:00.000Z',
    capacity: 120,
    priceMinor: 45000,
    currency: 'INR',
  });
});

test('an event request lists every problem it finds', () => {
  const issues = issuesOf(() =>
    parseCreateEventRequest({ name: '', startsAt: 'next friday', capacity: 0, priceMinor: 12.5, currency: 'rupees' }),
  );

  assert.equal(issues.length, 5);
  assert.ok(issues.some((issue) => issue.startsWith('priceMinor')));
  assert.deepEqual(issuesOf(() => parseCreateEventRequest(null)), ['body must be a JSON object']);
  assert.deepEqual(issuesOf(() => parseCreateEventRequest([])), ['body must be a JSON object']);
});

test('hold and checkout requests normalise the buyer email', () => {
  assert.deepEqual(parseHoldRequest({ buyerEmail: ' Asha@Example.COM ', seats: 2 }), {
    buyerEmail: 'asha@example.com',
    seats: 2,
  });
  assert.deepEqual(parseCheckoutRequest({ buyerEmail: 'ben@example.com', seats: 1 }), {
    buyerEmail: 'ben@example.com',
    seats: 1,
    holdId: null,
  });
  assert.deepEqual(parseCheckoutRequest({ buyerEmail: 'ben@example.com', seats: 1, holdId: 'bkg_1' }), {
    buyerEmail: 'ben@example.com',
    seats: 1,
    holdId: 'bkg_1',
  });
});

test('seats must be a whole number from 1 to 10', () => {
  for (const seats of [0, 11, 1.5, '2', null, undefined]) {
    const issues = issuesOf(() => parseHoldRequest({ buyerEmail: 'asha@example.com', seats }));
    assert.equal(issues.length, 1, `seats: ${String(seats)}`);
  }
  assert.equal(issuesOf(() => parseCheckoutRequest({ buyerEmail: 'asha@example.com', seats: 1, holdId: 7 })).length, 1);
});

test('a booking leaving the API must match the contract', () => {
  const booking = {
    id: 'bkg_1',
    eventId: 'evt_1',
    buyerEmail: 'asha@example.com',
    seats: 1,
    status: 'confirmed',
    amountMinor: 2500,
    currency: 'INR',
    chargeId: 'ch_1',
    expiresAt: null,
    createdAt: '2027-01-10T10:00:00.000Z',
    confirmedAt: '2027-01-10T10:00:00.000Z',
  };

  assert.deepEqual(assertBooking(booking), booking);
  assert.throws(() => assertBooking({ ...booking, status: 'refunded' }), /status/);
  assert.throws(() => assertBooking({ ...booking, amountMinor: 25.5 }), /amountMinor/);
});
