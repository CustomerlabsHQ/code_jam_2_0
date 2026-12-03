import { parseBody, readCurrency, readInteger, readText, readTimestamp } from './validate.ts';

export const MAX_CAPACITY = 100_000;
export const MAX_PRICE_MINOR = 100_000_000;

/** An event as the API returns it. */
export interface EventDetails {
  id: string;
  organiserId: string;
  name: string;
  startsAt: string;
  capacity: number;
  priceMinor: number;
  currency: string;
  seatsAvailable: number;
  createdAt: string;
}

export interface CreateEventRequest {
  name: string;
  startsAt: string;
  capacity: number;
  priceMinor: number;
  currency: string;
}

export function parseCreateEventRequest(body: unknown): CreateEventRequest {
  return parseBody(body, (fields, issues) => ({
    name: readText(fields, 'name', issues),
    startsAt: readTimestamp(fields, 'startsAt', issues),
    capacity: readInteger(fields, 'capacity', issues, 1, MAX_CAPACITY),
    priceMinor: readInteger(fields, 'priceMinor', issues, 1, MAX_PRICE_MINOR),
    currency: readCurrency(fields, 'currency', issues),
  }));
}
