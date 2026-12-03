# 0003. Every provider call carries an idempotency key

Status: accepted
Date: 2026-09-23

## Context

A call to the payment provider can succeed while its response is lost on the way back. The caller sees a timeout and cannot tell whether the money moved. We saw this in production: a buyer's checkout timed out, they pressed Pay again, and they were charged twice for the same seats.

Retries are not rare. Buyers retry. Clients retry. The outbox retries by design (see 0001). So any call to the provider may be sent more than once.

The provider accepts an optional idempotency key on `charge` and `refund`. With a key, a repeat returns the first result and nothing new happens. Without a key, a repeat is a new charge or a new refund.

## Decision

Every call that moves money carries an idempotency key.

- The key names the thing the call is for, not the attempt. A charge for a booking uses `charge:<bookingId>`. Every retry of that charge sends the same key.
- Checkout itself takes an `Idempotency-Key` header from the client. The same key with the same body returns the original answer. The same key with a different body is refused with 422.
- A new purchase uses a new key, so a buyer can still buy twice on purpose.

## Options rejected

- **Looking in the provider's ledger before calling.** Two retries can both look, both see nothing, and both charge.
- **Treating the same buyer and the same event as a duplicate.** It stops the double charge, and it also stops a buyer who really does want to book again.
- **Never retrying.** The buyer is left with a timeout and no way to find out whether they have a seat.
- **A random key for each attempt.** That is the same as no key.

## Revisit when

- We add a provider that does not support idempotency keys.
- A call needs to be repeated on purpose, for example a second partial refund against one charge. That needs a key that names each refund.
