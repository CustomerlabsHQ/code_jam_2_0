// The public HTTP interface.

import type { Context } from '../context.ts';
import { parseCheckoutRequest, parseHoldRequest } from '../contract/bookings.ts';
import { AppError } from '../contract/errors.ts';
import { parseCreateEventRequest } from '../contract/events.ts';
import { getDashboardPage, getDashboardSummary } from '../dashboard/index.ts';
import { findBooking, listBookingsForOrganiser } from '../db/bookings.ts';
import { checkout } from '../domain/checkout.ts';
import { createEvent, getEvent } from '../domain/events.ts';
import { createHold } from '../domain/holds.ts';
import { header, param } from './http.ts';
import type { ApiRequest, Router } from './http.ts';

/**
 * Organiser-only routes: the X-Organiser-Id header must name the organiser in the path.
 * The header stands in for a real sign-in, which this project does not have.
 */
function requireOrganiser(request: ApiRequest): string {
  const organiserId = param(request, 'orgId');
  if (header(request, 'x-organiser-id') !== organiserId) {
    throw new AppError('forbidden', 'X-Organiser-Id must match the organiser in the path');
  }
  return organiserId;
}

export function registerRoutes(router: Router, ctx: Context): void {
  router.add('POST', '/api/organisers/:orgId/events', (request) => {
    const organiserId = requireOrganiser(request);
    const event = createEvent(ctx, organiserId, parseCreateEventRequest(request.body));
    return { status: 201, json: { event } };
  });

  router.add('GET', '/api/events/:eventId', (request) => {
    return { status: 200, json: { event: getEvent(ctx, param(request, 'eventId')) } };
  });

  router.add('POST', '/api/events/:eventId/holds', (request) => {
    const booking = createHold(ctx, param(request, 'eventId'), parseHoldRequest(request.body));
    return { status: 201, json: { booking } };
  });

  router.add('POST', '/api/events/:eventId/checkout', async (request) => {
    const result = await checkout(
      ctx,
      param(request, 'eventId'),
      header(request, 'idempotency-key'),
      parseCheckoutRequest(request.body),
    );
    return { status: result.status, json: result.body };
  });

  router.add('GET', '/api/bookings/:bookingId', (request) => {
    const bookingId = param(request, 'bookingId');
    const booking = findBooking(ctx.db, bookingId);
    if (!booking) throw new AppError('not_found', `No booking with id ${bookingId}`);
    return { status: 200, json: { booking } };
  });

  router.add('GET', '/api/organisers/:orgId/bookings', (request) => {
    const organiserId = requireOrganiser(request);
    return { status: 200, json: { bookings: listBookingsForOrganiser(ctx.db, organiserId) } };
  });

  router.add('GET', '/api/organisers/:orgId/dashboard', (request) => {
    const organiserId = requireOrganiser(request);
    return { status: 200, json: getDashboardSummary(ctx, organiserId) };
  });

  router.add('GET', '/dashboard/:orgId', (request) => {
    return { status: 200, html: getDashboardPage(ctx, param(request, 'orgId')) };
  });
}
