# 0002. A confirmed booking is never deleted

Status: accepted
Date: 2026-09-02

## Context

Once a buyer has paid, the booking is a record of money changing hands. Organisers ask about bookings weeks after an event. Payment disputes can arrive months later. In both cases we must be able to show what was booked, when, for how much, and what happened to it afterwards.

A hold is different. No money has moved, and the buyer was only promised the seats for a few minutes.

## Decision

A row for a confirmed booking stays in the `bookings` table for good.

- Only unpaid holds may be removed. An expired hold is removed by the worker.
- Cancellation, when it comes, is a change of state on the booking. The row is kept for audit and for refund disputes. It is not removed.

## Options rejected

- **Deleting the row when a booking ends.** It is the shortest way to free a seat. It also destroys the only record that the buyer paid, which is exactly what we need when a refund is disputed.
- **Moving ended bookings to an archive table.** The history survives, but every reader has to look in two places, and the booking's id stops resolving through the API.
- **A `deleted` flag.** It hides what happened. "Cancelled by the buyer" and "removed by mistake" must not look the same.

## Revisit when

- Data protection rules require us to erase a buyer's personal details. Even then, erase the personal fields and keep the booking.
- The table grows large enough to slow down the seat count.
