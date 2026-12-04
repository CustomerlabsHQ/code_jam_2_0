---
name: add-notification-type
description: Add or change a kind of notification (an email to a buyer or an organiser) in Boxoffice. Use when a change makes the app send a new mail, changes what an existing mail carries, or changes when it is sent. Covers the template name, the outbox job, the worker handler, the tests through the fake mail provider, and the checks to run at the end.
---

# Add a notification type

Written from what the booking confirmation mail needed.
The code that causes a notification never sends it. It writes an outbox job, and the worker sends the mail.
If you are tempted to do otherwise, read `docs/decisions/0001-side-effects-go-through-the-outbox.md` first.

Do the steps in order. Each one names its file.

1. **Template name.** Lower case with hyphens, saying what happened. The one that exists is `booking-confirmed`.
2. **What the mail is about.** `MailMessage` in `src/providers/mail.ts` carries `to`, `template` and `bookingId`.
   A mail about something other than a booking needs its own id field there, stored and returned by
   `src/providers/fake-mail.ts`. Ids only: no names, no amounts.
3. **Job type.** Add a constant in `src/worker/handlers.ts`, named `<thing>.<what_happened>_email`.
   The one that exists is `booking.confirmation_email`. The payload holds ids only.
4. **Queue the job where the change is saved.** Call `enqueue(db, JOB, { bookingId }, now)` inside the same
   `transaction(...)` as the change, so the job exists exactly when the change does.
   `src/domain/checkout.ts` shows how.
5. **Handler.** Add it to `createHandlers` in `src/worker/handlers.ts`. Load the record by id,
   throw if it is missing (the job is tried again), then call `ctx.mail.send(...)`.
   A job can run more than once, so the handler must be safe to repeat.
6. **Tests, through the fake mail provider,** in `test/`. Copy the shape of `test/outbox.test.ts`. At least these four:
   - the code that causes the notification queues one job and sends nothing itself;
   - after a tick, `sentEmails(t)` holds exactly the message you expect;
   - with `t.app.mail.failNext(1)` the first tick reports `failed: 1`, the next tick delivers, and there is exactly one mail;
   - more ticks send nothing more.
7. **Finish.** Run `npm test` and `npm run typecheck`. Both must pass. If a caller can see the change, add it to the README.

Never:

- call `mail.send` outside `src/worker/handlers.ts`;
- send first and save the change afterwards;
- send the same person the same mail twice.
