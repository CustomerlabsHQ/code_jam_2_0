import type { Clock } from './clock.ts';
import type { Database } from './db/database.ts';
import type { MailProvider } from './providers/mail.ts';
import type { PaymentProvider } from './providers/payment.ts';

/** What the domain code is given to work with. Built once in app.ts. */
export interface Context {
  db: Database;
  clock: Clock;
  payment: PaymentProvider;
  mail: MailProvider;
}
