# 0004. Money is integer minor units

Status: accepted
Date: 2026-10-07

## Context

Prices, charges and revenue are added up, multiplied by seat counts, and compared with what the payment provider reports. Floating point numbers cannot hold most decimal amounts exactly: `0.1 + 0.2` is not `0.3`. A total that is off by a fraction of a paisa does not match the provider's ledger, and someone has to explain the difference.

## Decision

Every amount of money is a whole number of the currency's minor unit, in a field whose name ends in `Minor`: `priceMinor`, `amountMinor`, `revenueMinor`. INR 450.00 is `45000`.

- The currency travels with the amount as a three-letter code.
- Amounts are stored as `INTEGER` in SQLite.
- The API refuses an amount that is not a whole number.
- An amount is turned into text such as "INR 450.00" only at the moment it is shown to a person.

## Options rejected

- **Floating point amounts in major units.** Rounding errors, as above.
- **Decimal strings such as `"450.00"`.** Exact, but every sum needs parsing, and it is easy to compare them as text by mistake.
- **A decimal library.** A dependency we do not need while every amount fits in a whole number.

## Revisit when

- We support a currency whose minor unit is not one hundredth, and something starts to assume two decimal places.
- We need amounts smaller than one minor unit, such as per-seat fees that are a percentage.
