// The shared contract: the shapes and rules the API promises to its callers.

export { AppError, ERROR_STATUS } from './errors.ts';
export type { ErrorBody, ErrorCode } from './errors.ts';
export { MAX_CAPACITY, MAX_PRICE_MINOR, parseCreateEventRequest } from './events.ts';
export type { CreateEventRequest, EventDetails } from './events.ts';
export {
  BOOKING_STATUSES,
  MAX_SEATS_PER_BOOKING,
  assertBooking,
  isBookingStatus,
  parseCheckoutRequest,
  parseHoldRequest,
} from './bookings.ts';
export type { Booking, BookingStatus, CheckoutRequest, HoldRequest } from './bookings.ts';
