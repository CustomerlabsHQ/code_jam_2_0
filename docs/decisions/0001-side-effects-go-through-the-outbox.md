# 0001. Side effects go through the outbox

Status: accepted
Date: 2026-08-18

## Context

A booking does more than change a row. A confirmation email has to go out, and later features will need to tell other systems about changes too.

Our first version sent the email from the request handler, straight after saving the booking. Two things went wrong. When the mail service was slow, checkout was slow. When the mail call failed after the booking was saved, the buyer got an error for a booking that existed, and no email was ever sent.

## Decision

Anything the application does to the outside world as a result of a change goes through the outbox.

- The request handler saves the change and writes an outbox job in the same transaction.
- The worker runs the job afterwards.
- A job that fails stays pending and is tried again on the next tick, up to five attempts.

Delivery is at-least-once. A job may run more than once, so every job must be safe to run again.

There is one exception. The charge at checkout is made inside the request, because the buyer is waiting to hear whether they have a seat. It is the only provider call made inside a request.

## Options rejected

- **Calling mail or refunds straight from a request handler.** This is what we had. A slow or failing provider becomes a slow or failing request, and a crash between the save and the call loses the side effect for good.
- **Saving the change and then calling the provider in the background without recording a job.** Nothing survives a restart, and nothing retries.
- **A separate message queue.** More to install and run than this project needs. A table in the same database gives us the transaction for free.

## Revisit when

- Jobs need to run within milliseconds of the change.
- One worker can no longer keep up with the jobs.
