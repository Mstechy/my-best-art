# Tradibu Payment and Settlement Security Report

Date: 2026-12-27  
Scope: checkout, Paystack initialization/webhooks, inventory reservation, refund handling, commissions, seller wallets, and payout behavior.

## Lifecycle traced from source

1. `src/pages/CheckoutPage.tsx` reconciles cart data, obtains seller shipping quotes, calls the marketplace checkout RPC, and retains order IDs when payment initialization fails.
2. `src/lib/checkoutService.ts` calls `place_marketplace_orders` with a client idempotency key.
3. `20261019006000_atomic_marketplace_checkout.sql` calls the trusted single-seller writer once per seller inside one database transaction.
4. `supabase/functions/paystack/index.ts` authenticates the buyer, validates order ownership/status/currency, marks orders `initialized`, and then calls Paystack initialization.
5. The Paystack webhook verifies the HMAC signature, re-fetches the transaction from Paystack, checks success/reference, validates order metadata, checks total amount and NGN currency, and conditionally changes pending unpaid orders to paid/processing.
6. If a payment arrives for a cancelled order, the webhook marks it `refund_required` and logs the reference. It does not issue the refund automatically.
7. A delivered-order database trigger credits the seller wallet with gross less a hard-coded 10% commission and records sale/fee transactions.
8. The seller wallet UI reads balances and transactions. Its "Request Payout" action only shows a toast; it does not persist a payout request or call a payment/settlement provider.

## Confirmed source controls

- Paystack secret material is read from Edge Function environment variables, not shipped to the browser.
- Webhooks require `x-paystack-signature` and verify a SHA-512 HMAC over the raw request body.
- The transaction is verified directly with Paystack rather than trusting the browser callback.
- Order IDs are deduplicated and every referenced order must exist.
- Verified amount and currency are compared with the sum of the referenced orders.
- Optional Paystack metadata user ID is compared with each order buyer.
- Payment initialization requires an authenticated buyer and buyer-owned pending unpaid orders.
- Orders are claimed as initialized before the gateway call; failed initialization attempts are conditionally released for retry.
- Webhook fulfillment uses a database update predicate requiring pending and unpaid state, reducing duplicate webhook effects.
- `20260927000000...sql` uses row locks while checking/decrementing stock and writes reservation rows in the same transaction; deployment is not confirmed.
- `20261029000000...sql` removes direct buyer inserts from the intended database path; deployment is not confirmed.

## Confirmed gaps and risks

### P0/P1: deployed payment schema is unverified

The linked migration history does not show the payment lifecycle migration or later hardening. The source function assumes payment columns/statuses and the intended checkout/RLS functions exist, but the live schema cannot be inferred safely from local files. This is a deployment-integrity blocker.

### High: refund handling is manual-only

Cancelled orders receiving a valid payment are marked `refund_required` and logged. No idempotent refund request, refund webhook handling, reconciliation queue, or operator settlement workflow was found in the inspected source. Money can therefore be received without an automated completion path.

### High: seller payout is not implemented end to end

The database has seller wallets, wallet transactions, and payout methods. However, `src/pages/seller/SellerWallet.tsx:102-109` performs no database write when the seller requests a payout. It only shows "Payout requested." There is no request status, balance reservation, payout-method selection, duplicate-request key, admin approval state, or provider transfer call in this path.

### High: offer decision race

`supabase/functions/respond-offer/index.ts:44-77` performs a read/check and then unconditional updates by ID. Concurrent accept/reject/cancel/counter calls can both pass the pending check and the last write wins. Counter creation is also outside a transaction. This is a business-integrity issue, though separate from Paystack.

### Medium: settlement assumptions need explicit policy

The delivered trigger in `20260609213052...sql:165-227` uses a hard-coded 10% commission and credits `available_balance` immediately when an order becomes delivered. It is source evidence of a wallet credit mechanism, not proof of a complete settlement policy. Refunds, chargebacks, partial refunds, delivery disputes, and payout reversals need explicit accounting rules and tests.

### Medium: duplicate/retry paths need integration tests

The source has useful predicates and idempotency keys, but no authenticated integration suite was run against a real Supabase database and Paystack test environment. Browser timeout after gateway acceptance, duplicate webhook delivery, mixed multi-seller status, expired reservations, and partial external failures remain unverified.

## Required security and payment test matrix

- Same checkout idempotency key submitted concurrently: one order set, no duplicate stock decrement.
- Two different checkout keys for the same stock: one succeeds and one fails atomically.
- Multi-seller checkout where the final seller fails: no earlier seller order or reservation remains.
- Paystack webhook with invalid signature, altered body, wrong reference, wrong amount, wrong currency, wrong buyer metadata, unknown order, duplicate delivery, and cancelled order.
- Payment initialization timeout after Paystack acceptance: reconciliation can recover without duplicate order/payment state.
- Expiry sweep racing a valid webhook: exactly one state transition wins and inventory is not double-released.
- Refund request retry: one provider refund and one internal ledger result.
- Delivery transition replay: no duplicate wallet sale/fee credit.
- Unauthorized seller attempts to read or change another seller's wallet, payout method, order, product upload, or fulfillment state.
- Concurrent offer responses: one terminal decision, one conflict response, and an atomic counter chain.

## Release conclusion

Paystack source handling is materially stronger than an unverified browser-only payment flow, but production payment safety cannot be claimed until migration history, live schema/RLS, webhook behavior, refund operations, and seller settlement are verified in staging. Do not enable or advertise seller payouts as completed based on the current UI.
