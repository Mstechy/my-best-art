# Tradibu Phase 3 Verification

Date: 2026-12-27  
Scope: database migration state, payment lifecycle, inventory concurrency, RLS/security boundaries, and deployment readiness.

## Executive status

Phase 3 confirms several audit findings from source and linked Supabase migration metadata. No application code, SQL migration, or database state was changed during this verification.

| Area | Status | Evidence | Production confidence |
|---|---|---|---|
| Local migration inventory | Confirmed | `supabase/migrations` contains 115 files; README says 74 | High |
| Linked migration history | Critical drift confirmed | `supabase migration list --linked` shows history through `20260714003000`, plus isolated later entries `20261016090000`, `20261111100000`, and `20261111113000`; many local migrations are absent | High |
| Malformed migration tails | Confirmed | `20261029001000...sql:48` contains `o;`; `20261122120000...sql:10` contains `mulator` | High |
| Paystack source controls | Partially confirmed | HMAC validation, Paystack re-verification, amount/currency/metadata checks, conditional fulfillment, and initialization claims are present in `supabase/functions/paystack/index.ts` | Source only |
| Payment lifecycle deployed state | Unverified / high risk | The linked history omits `20260926000000_paystack_payment_lifecycle.sql` and subsequent lifecycle hardening | Low |
| Inventory reservation safety | Source present, deployment unverified | `20260927000000...sql` adds reservation ledger writes, backfill, and a five-minute expiry cron; linked history does not show it | Low |
| Direct order-write protection | Source present, deployment unverified | `20261029000000_lock_down_direct_order_writes.sql` revokes direct inserts and is absent from linked history | Low |
| Offer concurrency | Confirmed defect | `respond-offer` reads `pending`, then updates by ID without a conditional status check or transaction | High |
| Seller wallet credit | Source present, deployment unverified | Delivered-order trigger credits net amount and records a 10% fee in `20260609213052...sql` | Low to medium |
| Seller payout request | Functional gap confirmed | `SellerWallet.tsx:102-109` only displays a success toast; no payout request insert or Edge Function call exists | High |
| RLS and SECURITY DEFINER | Partially confirmed | Targeted migrations contain owner checks, `search_path = public`, and restricted grants; live policies/functions could not be queried because migration drift is unresolved | Source only |

## Verification performed

- Inspected the repository structure, package scripts, Supabase functions, checkout code, targeted migrations, RLS policies, wallet code, and existing audit documents.
- Ran the linked migration history command read-only. It connected to the linked project `bnkyddmmhaaefzfvzpqs` and did not push or replay migrations.
- Attempted `supabase status`; local database inspection was blocked because the Docker Desktop Linux engine was unavailable.
- Existing verification from Phase 1/2 remains: 370 Vitest tests passed, type checks passed, public Playwright/axe checks passed (13/13), while lint failed on generated Playwright trace files plus existing warnings. No authenticated checkout, seller, admin, payment, webhook, or concurrency E2E was run.

## Confirmed migration drift

The local repository contains a chronological migration chain extending beyond December 2026. The linked remote history is not a clean prefix of that chain: it reaches `20260714003000`, then contains isolated later entries while omitting a large range of intervening and newer migrations. This is not safe evidence that the deployed schema matches the repository.

The following important controls are therefore not proven live:

- Paystack payment status columns/check/index and payment lifecycle hardening.
- Inventory reservation ledger writes, reservation backfill, and expiry scheduling.
- Authoritative shipping quote and atomic multi-seller checkout functions.
- Direct order/order-item insert revocations.
- Seller fulfillment hardening and product-upload storage restrictions from December migrations.
- Product moderation-field protection and the restored shipping-quote execute grant.

The two malformed files are not present in the linked migration history, so they must not be described as applied remotely. They remain a release-blocking defect for any clean replay.

## Confirmed payment and order controls in source

`supabase/functions/paystack/index.ts` has meaningful safeguards:

1. Webhooks require the Paystack HMAC signature and compare it with a SHA-512 digest.
2. The transaction is re-verified against Paystack, including success status and reference.
3. Order IDs are deduplicated, all referenced orders must exist, and the verified amount/currency must equal the order total.
4. Optional user metadata is checked against buyer IDs.
5. Initialization authenticates the buyer and requires pending, unpaid, NGN orders.
6. Initialization claims the orders before calling Paystack, reducing the browser/webhook race.
7. Webhook fulfillment uses a pending/unpaid predicate and reservation-window check.
8. Payments arriving for cancelled orders are marked `refund_required` and logged for manual handling.

These controls are source-level findings. They are not a deployment guarantee while the migrations that define the required columns, constraints, functions, and grants are missing from the linked history.

## Confirmed integrity and functional gaps

### Offer response race — high

`supabase/functions/respond-offer/index.ts:44-46` reads an offer and checks `pending`. Each action then updates only by `id` (`:50`, `:61`, and `:77`). Two authorized requests can both observe `pending`; the later update can overwrite the earlier decision. Countering also performs the status update and new-offer insert as separate operations.

Recommended fix: a transactional RPC or conditional `UPDATE ... WHERE id = ... AND status = 'pending' RETURNING ...`, with counter creation in the same transaction and a stale-action conflict response.

### Seller payout request — high functional gap

Seller wallet balances and delivered-order crediting are represented in the database migrations, but `src/pages/seller/SellerWallet.tsx:102-109` only validates the local balance and shows “Payout requested.” It does not persist a request, reserve the amount, select a payout method, or call a settlement service. This must not be presented as a completed payout workflow.

### Refunds and reconciliation — operational gap

The Paystack webhook flags cancelled-order payments as `refund_required` and logs them. No automated refund call, reconciliation queue, or settlement status transition was found in the inspected source. This needs an explicit operator workflow and idempotent refund handling before production payment operations can be called complete.

## Required staging verification

Before any production migration or payment change:

1. Create a disposable Supabase staging project or branch.
2. Resolve the malformed migration files under an approved migration policy.
3. Replay the full chain on a clean staging database and record the first failing migration.
4. Verify tables, constraints, RLS policies, SECURITY DEFINER functions, grants, triggers, storage policies, and scheduled jobs from the catalog.
5. Run authenticated buyer, seller, and admin E2E tests, including multi-seller checkout, payment retries, duplicate webhooks, expired reservations, cancelled-order payment, seller fulfillment, and offer races.
6. Compare staging schema and migration history with the intended release manifest before considering a production rollout.

## Approval gate

No fixes have been implemented. The next step requires approval of the proposed changes in `docs/CRITICAL_FIX_PLAN.md`, followed by staging-only verification. Production migration replay, payment behavior changes, and settlement changes remain intentionally blocked.
