// A local stand-in for a mail service. It records what it was asked to send.

import type { Database } from '../db/database.ts';
import { ProviderError } from './errors.ts';
import type { MailMessage, MailProvider } from './mail.ts';

export class FakeMailProvider implements MailProvider {
  readonly #store: Database;
  #failuresLeft = 0;

  constructor(store: Database) {
    this.#store = store;
  }

  async send(message: MailMessage): Promise<void> {
    await new Promise<void>((resolve) => setImmediate(resolve));
    if (this.#failuresLeft > 0) {
      this.#failuresLeft -= 1;
      throw new ProviderError('The mail service is unavailable');
    }
    this.#store
      .prepare('INSERT INTO sent_mail (recipient, template, booking_id) VALUES (?, ?, ?)')
      .run(message.to, message.template, message.bookingId);
  }

  /** Every message sent so far, oldest first. */
  sent(): MailMessage[] {
    return this.#store
      .prepare('SELECT recipient, template, booking_id FROM sent_mail ORDER BY id')
      .all()
      .map((row) => ({ to: String(row.recipient), template: String(row.template), bookingId: String(row.booking_id) }));
  }

  /** Makes the next `times` sends fail before anything is sent. */
  failNext(times: number): void {
    this.#failuresLeft = times;
  }
}
