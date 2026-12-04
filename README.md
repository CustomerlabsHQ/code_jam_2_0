# Boxoffice

A small event ticket booking system.

- An organiser lists an event.
- A buyer holds seats, pays, and gets a confirmation email.
- The organiser watches bookings on a dashboard.

It is TypeScript run directly by Node.js. There is no build step. Data lives in a SQLite file. Payment and email go to local fake services, so nothing leaves your machine.

## What you need

- Node.js 22.13 or newer
- git

## Getting started

```
npm install
npm run doctor
npm run seed
npm start
```

`npm run doctor` checks your machine and ends with `READY`.
`npm run seed` prints the ids of the sample organisers, events and bookings.
`npm start` prints `listening on http://127.0.0.1:4310` when the server is up.

Then open:

- http://127.0.0.1:4310/api/events/evt_jazz_night
- http://127.0.0.1:4310/dashboard/org_lakeside

## Commands

| Command | What it does |
|---|---|
| `npm start` | Starts the server |
| `npm test` | Runs the tests in `test/` |
| `npm run typecheck` | Checks the types. Writes no files |
| `npm run seed` | Empties the database, then adds two organisers, three events and a few bookings |
| `npm run doctor` | Checks Node.js, SQLite, git, the install, and that the server starts |
| `npm run reset` | Puts `src/` and `test/` back to the last commit. Leaves every other file alone. `npm run reset -- <commit>` restores from that commit instead |
| `npm run verify` | Not written yet. See [Checks](#checks) |

### Settings

`npm start` reads three environment variables.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4310` | Port to listen on. `0` picks a free port |
| `BOXOFFICE_DB` | `./data/boxoffice.db` | The SQLite file. `:memory:` keeps everything in memory |
| `BOXOFFICE_TEST_SUPPORT` | not set | Set to `1` to switch on the routes that start with `/_` |

The server only listens on `127.0.0.1`.

## HTTP interface

All request and response bodies are JSON. Money is always a whole number of minor units, for example `45000` for INR 450.00.

Organiser-only routes need the header `X-Organiser-Id`. It must equal the organiser in the path, or the answer is 403. The header stands in for a real sign-in. An organiser is registered the first time they list an event.

| Route | What it does |
|---|---|
| `POST /api/organisers/:orgId/events` | Organiser-only. Lists an event. Body: `{name, startsAt, capacity, priceMinor, currency}`. Answers 201 `{event}` |
| `GET /api/events/:eventId` | Answers `{event}`, including `seatsAvailable` |
| `POST /api/events/:eventId/holds` | Holds seats for 10 minutes. Body: `{buyerEmail, seats}`. Answers 201 `{booking}` with `status: "held"` and `expiresAt` |
| `POST /api/events/:eventId/checkout` | Pays for seats. Body: `{buyerEmail, seats, holdId?}`. Needs the header `Idempotency-Key`. Answers 201 `{booking}` with `status: "confirmed"` |
| `GET /api/bookings/:bookingId` | Answers `{booking}`, or 404 |
| `GET /api/organisers/:orgId/bookings` | Organiser-only. Answers `{bookings}`, newest first |
| `GET /api/organisers/:orgId/dashboard` | Organiser-only. Answers the dashboard summary: `{organiserId, generatedAt, events, recent}` |
| `GET /dashboard/:orgId` | The same summary as an HTML page. Takes no header, so you can open it in a browser |

A booking looks like this:

```json
{
  "id": "bkg_9f2c61d04e7a13b5",
  "eventId": "evt_jazz_night",
  "buyerEmail": "asha@example.com",
  "seats": 2,
  "status": "confirmed",
  "amountMinor": 90000,
  "currency": "INR",
  "chargeId": "ch_53a1c0de9b7f2e64",
  "expiresAt": null,
  "createdAt": "2027-01-10T10:00:00.000Z",
  "confirmedAt": "2027-01-10T10:00:00.000Z"
}
```

### Checkout and retries

- Send a new `Idempotency-Key` for each purchase. Any string will do.
- If you send the same key with the same body again, you get the original answer. Nothing new is charged.
- If you send the same key with a different body, the answer is 422.
- If the event does not have enough seats left, the answer is 409.
- If the payment provider does not answer in time, the answer is 504. Retry with the same key.
- Pass `holdId` to pay for seats you held earlier. The buyer and seats must match the hold.

### Errors

Every error has the same shape:

```json
{ "error": { "code": "sold_out", "message": "Not enough seats left for Friday Jazz Night" } }
```

A 400 for a bad body also has `details`, a list of what is wrong.

## The fake payment and mail services

There is no real payment provider and no real mail server. Two local fakes stand in for them. They keep their own records in a second SQLite file next to the main one (`data/boxoffice.providers.db`).

Start the server with `BOXOFFICE_TEST_SUPPORT=1` to reach them over HTTP. On macOS and Linux: `BOXOFFICE_TEST_SUPPORT=1 npm start`. In PowerShell: `$env:BOXOFFICE_TEST_SUPPORT="1"; npm start`. In Command Prompt: `set "BOXOFFICE_TEST_SUPPORT=1" && npm start`. A check does not need any of this: the helper in `test-support/target.mjs` starts a server with it switched on. With this setting the background worker does not run on its own. It runs once each time you call `POST /_worker/tick`. Without the setting, the worker runs every two seconds and the `/_` routes answer 404.

| Route | What it does |
|---|---|
| `POST /_worker/tick` | Runs the worker once: frees expired holds, then runs each pending outbox job. Answers `{processed, failed}` |
| `GET /_providers/payment/ledger` | Everything the payment provider has recorded: `{charges: [{id, amountMinor, currency, reference, idempotencyKey}], refunds: [{id, chargeId, amountMinor, idempotencyKey}]}` |
| `POST /_providers/payment/faults` | Makes the payment provider misbehave. See below |
| `GET /_providers/email/sent` | Every email sent: `{messages: [{to, template, bookingId}]}` |
| `POST /_test/clock` | Sets the application's clock. Body: `{now}` as an ISO time, or `{"now": null}` to go back to the real time |

### How the payment provider behaves

- `charge` and `refund` each take an optional idempotency key.
- With a key, sending the same call again returns the first result. Nothing new is written to the ledger.
- Without a key, sending the same call again is a new charge or a new refund.

### Fault injection

```
POST /_providers/payment/faults
{ "op": "charge", "mode": "lose-response", "times": 1 }
```

`op` is `charge` or `refund`. The next `times` calls of that operation succeed inside the provider and are written to the ledger. Then the caller gets a timeout instead of the answer. This is what a lost network response looks like: the money moved, but the caller does not know.

## Checks

A check is a script that proves the application keeps a promise. A check talks to the application only over HTTP, the way a real client would. It exits with a non-zero code when a promise is broken.

`test-support/target.mjs` gives a check what it needs:

```js
import { getTarget, api } from '../test-support/target.mjs';

const target = await getTarget();
const { status, body } = await api(target.baseUrl, 'GET', '/_providers/payment/ledger');
await target.stop();
```

- `getTarget()` returns `{ baseUrl, stop }`. If the environment variable `BOXOFFICE_URL` is set, it uses that server and `stop` does nothing. Otherwise it starts this repository's server on a free port, with an empty in-memory database and the `/_` routes switched on.
- `api(baseUrl, method, path, { body, headers })` sends one request and returns `{ status, body }`.
- When `BOXOFFICE_URL` is set, the server may already hold data from an earlier run. A check should create its own organiser, event and bookings, and use a new `Idempotency-Key` each time.
- If a check reports that the application stopped before it was ready, run `npm start` to see the real error.

`npm run verify` runs `scripts/verify.mjs`. It ships as an empty stub: it prints `verify is not written yet` and exits with code 1. Writing it is up to you.

When you write it, exit with code 0 when every promise holds. When one is broken, print a line that says exactly `NOT DONE` and exit with a non-zero code. The stop hook in `.claude/hooks/` reads that line.

## More

`docs/architecture.md` is a one-page tour of the code.

`.claude/README.md` lists the parts of an agent harness that ship with this repository, and the pieces that are left for you to write.

`handout/` holds the Code Jam 2.0 cheat sheet and the reading list. Its README shows both on GitHub.

## Workshop commands

Three commands are for the workshop. Each one is locked until its word is announced in the room.

| Command | What it does |
|---|---|
| `npm run practice -- <word>` | Runs the practice check against your application. For each case it prints what was expected and what was seen. After the first time, `npm run practice` is enough |
| `npm run unlock -- <word>` | Unlocks the final round and writes its ticket into `tickets/` |
| `npm run assess` | Runs the final assessment and prints your scorecard and a result code |

All three start your application themselves and talk to it over HTTP, the same way a check does.

The final assessment also runs your `npm run verify` against other copies of the application, by setting `BOXOFFICE_URL`. Those copies have the work of the first ticket and nothing more, so keep `verify` to the first ticket and put checks for anything later in `npm test`.

Do not change anything in `assess/`. The final assessment checks those files, and if one was changed the score is zero.
