# Architecture

Boxoffice is one Node.js process and one SQLite file. This page is the short tour.

```
  Buyer or organiser
        |
        |  HTTP, JSON
        v
+-------------------+     +---------------------+
| api/              |---->| contract/           |  request and response shapes,
| routes, errors    |     | runtime validation  |  error codes
+-------------------+     +---------------------+
        |
        v
+-------------------+  charge (the only provider call   +----------------------+
| domain/           |  made while the buyer waits)      | providers/           |
| events, holds,    |---------------------------------->| payment (fake)       |
| checkout          |                                   | mail (fake)          |
+-------------------+                                   +----------------------+
        |                                                          ^
        |  one transaction: change the booking                     |
        |  and write the outbox job                                |
        v                                                          |
+-------------------+     +-------------------+     +-------------------+
| db/               |     | outbox/           |---->| worker/           |
| bookings, events  |     | pending jobs      |     | tick: free expired|
| (SQLite)          |     |                   |     | holds, run jobs   |
+-------------------+     +-------------------+     +-------------------+
        ^
        |  reads
+-------------------+
| dashboard/        |  organiser summary as JSON and as an HTML page
+-------------------+
```

## Folders

| Folder | What lives there |
|---|---|
| `src/main.ts` | Entry point. Reads the settings, starts the server, prints the `listening on` line |
| `src/app.ts` | Builds the application: database, providers, worker, routes |
| `src/clock.ts` | The one place the code reads the time from |
| `src/contract/` | The shapes the API promises, with runtime validation and error codes |
| `src/api/` | HTTP routing, the public routes, and the `/_` test-support routes |
| `src/domain/` | The rules: listing events, holding seats, checkout |
| `src/db/` | SQLite schema and queries |
| `src/outbox/` | Jobs to run after a change is saved |
| `src/worker/` | Runs the outbox jobs and frees expired holds |
| `src/providers/` | The payment and mail interfaces, and the local fakes behind them |
| `src/dashboard/` | The organiser summary: queries, numbers, HTML page |
| `test/` | Tests. Most of them start the application and talk to it over HTTP |
| `test-support/` | The helper that checks use to reach a running application |
| `scripts/` | `seed`, `doctor`, `reset`, `verify` |
| `assess/` | The workshop commands: `practice`, `unlock`, `assess`. Not part of the application |
| `docs/decisions/` | Decision records: what was chosen, what was rejected, and why |

## How a checkout runs

1. The API validates the body against the contract and passes it to `domain/checkout.ts`.
2. Checkout looks up the `Idempotency-Key`. A finished request gets its stored answer back.
3. The seats are set aside as a booking with status `held`.
4. The payment provider is charged. This is the only provider call made inside a request.
5. In one transaction the booking becomes `confirmed` and a confirmation email job is written to the outbox.
6. The worker picks the job up on its next tick and sends the email.

If step 4 times out, the buyer gets a 504 and retries with the same key. The retry continues from step 3 with the same booking.

## Seats

A seat is taken while a row for it exists in the `bookings` table. `seatsAvailable` is the event's capacity minus the seats in those rows. A hold that is not paid for within ten minutes is removed by the worker, and its seats go back on sale.

## The outbox

A job is written in the same transaction as the change it belongs to, so a job exists if and only if the change was saved. The worker runs each pending job on every tick. A job that throws stays pending and is tried again on the next tick, up to five attempts. This means a job can run more than once.

## Time

Nothing calls `Date.now()` directly. Code that needs the time takes the clock from `src/clock.ts`. A check can set the clock through `POST /_test/clock`.

## Data

The application's tables are in `data/boxoffice.db`. The fake providers keep their own records in `data/boxoffice.providers.db`, because they stand in for services outside the application.
