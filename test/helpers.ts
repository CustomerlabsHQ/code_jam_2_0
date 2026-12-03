import { createApp } from '../src/app.ts';
import type { App } from '../src/app.ts';
import { api } from '../test-support/target.mjs';

export interface ApiResult {
  status: number;
  body: any;
}

export interface CallOptions {
  body?: unknown;
  headers?: Record<string, string>;
}

export interface TestApp {
  app: App;
  baseUrl: string;
  call(method: string, path: string, options?: CallOptions): Promise<ApiResult>;
  close(): Promise<void>;
}

export const ORG = 'org_test';
export const OTHER_ORG = 'org_other';

/** Starts the application in this process on a free port with an empty in-memory database. */
export async function startApp(options: { testSupport?: boolean } = {}): Promise<TestApp> {
  const app = createApp({ dbPath: ':memory:', testSupport: options.testSupport ?? true });
  const { baseUrl } = await app.listen(0);
  return {
    app,
    baseUrl,
    call: (method, path, callOptions) => api(baseUrl, method, path, callOptions),
    close: () => app.close(),
  };
}

export async function createEvent(
  t: TestApp,
  overrides: Record<string, unknown> = {},
  orgId: string = ORG,
): Promise<any> {
  const result = await t.call('POST', `/api/organisers/${orgId}/events`, {
    headers: { 'X-Organiser-Id': orgId },
    body: {
      name: 'Friday Jazz Night',
      startsAt: '2027-03-12T19:30:00.000Z',
      capacity: 5,
      priceMinor: 2500,
      currency: 'INR',
      ...overrides,
    },
  });
  if (result.status !== 201) {
    throw new Error(`createEvent failed: ${result.status} ${JSON.stringify(result.body)}`);
  }
  return result.body.event;
}

export function checkout(
  t: TestApp,
  eventId: string,
  key: string | null,
  body: Record<string, unknown>,
): Promise<ApiResult> {
  const headers: Record<string, string> = key === null ? {} : { 'Idempotency-Key': key };
  return t.call('POST', `/api/events/${eventId}/checkout`, { headers, body });
}

export function hold(t: TestApp, eventId: string, body: Record<string, unknown>): Promise<ApiResult> {
  return t.call('POST', `/api/events/${eventId}/holds`, { body });
}

export async function seatsAvailable(t: TestApp, eventId: string): Promise<number> {
  const result = await t.call('GET', `/api/events/${eventId}`);
  return result.body.event.seatsAvailable;
}

export async function ledger(t: TestApp): Promise<{ charges: any[]; refunds: any[] }> {
  return (await t.call('GET', '/_providers/payment/ledger')).body;
}

export async function sentEmails(t: TestApp): Promise<any[]> {
  return (await t.call('GET', '/_providers/email/sent')).body.messages;
}

export async function tick(t: TestApp): Promise<{ processed: number; failed: number }> {
  return (await t.call('POST', '/_worker/tick')).body;
}

export async function setClock(t: TestApp, now: string): Promise<void> {
  const result = await t.call('POST', '/_test/clock', { body: { now } });
  if (result.status !== 200) throw new Error(`setClock failed: ${result.status}`);
}

export async function loseNext(t: TestApp, op: 'charge' | 'refund', times = 1): Promise<void> {
  const result = await t.call('POST', '/_providers/payment/faults', {
    body: { op, mode: 'lose-response', times },
  });
  if (result.status !== 200) throw new Error(`loseNext failed: ${result.status}`);
}

export async function organiserBookings(t: TestApp, orgId: string = ORG): Promise<any[]> {
  const result = await t.call('GET', `/api/organisers/${orgId}/bookings`, {
    headers: { 'X-Organiser-Id': orgId },
  });
  return result.body.bookings;
}
