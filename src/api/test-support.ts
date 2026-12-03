// Routes for checks. They drive the worker by hand, look inside the fake
// payment and mail providers, and set the clock. Only registered when
// BOXOFFICE_TEST_SUPPORT=1.

import type { Clock } from '../clock.ts';
import { AppError } from '../contract/errors.ts';
import { asFields } from '../contract/validate.ts';
import type { FakeMailProvider } from '../providers/fake-mail.ts';
import type { FakePaymentProvider } from '../providers/fake-payment.ts';
import type { Worker } from '../worker/worker.ts';
import type { Router } from './http.ts';

export interface TestSupport {
  clock: Clock;
  worker: Worker;
  payment: FakePaymentProvider;
  mail: FakeMailProvider;
}

export function registerTestSupportRoutes(router: Router, support: TestSupport): void {
  router.add('POST', '/_worker/tick', async () => {
    return { status: 200, json: await support.worker.tick() };
  });

  router.add('GET', '/_providers/payment/ledger', () => {
    return { status: 200, json: support.payment.ledger() };
  });

  router.add('POST', '/_providers/payment/faults', (request) => {
    const fields = asFields(request.body) ?? {};
    const { op, mode } = fields;
    const times = fields.times ?? 1;
    const issues: string[] = [];
    if (op !== 'charge' && op !== 'refund') issues.push('op must be "charge" or "refund"');
    if (mode !== 'lose-response') issues.push('mode must be "lose-response"');
    if (typeof times !== 'number' || !Number.isInteger(times) || times < 0 || times > 100) {
      issues.push('times must be a whole number from 0 to 100');
    }
    if (issues.length > 0 || (op !== 'charge' && op !== 'refund') || typeof times !== 'number') {
      throw new AppError('invalid_request', 'The fault is not valid', issues);
    }
    return { status: 200, json: { faults: support.payment.injectFault({ op, mode: 'lose-response', times }) } };
  });

  router.add('GET', '/_providers/email/sent', () => {
    return { status: 200, json: { messages: support.mail.sent() } };
  });

  router.add('POST', '/_test/clock', (request) => {
    const now = (asFields(request.body) ?? {}).now;
    if (now === null) {
      support.clock.set(null);
      return { status: 200, json: { now: null } };
    }
    if (typeof now !== 'string' || Number.isNaN(Date.parse(now))) {
      throw new AppError('invalid_request', 'now must be an ISO 8601 date and time, or null for the real time');
    }
    support.clock.set(new Date(now));
    return { status: 200, json: { now: support.clock.now().toISOString() } };
  });
}
