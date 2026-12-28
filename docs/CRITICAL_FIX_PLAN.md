# Tradibu Critical Fix Plan

Date: 2026-12-27  
Status: proposed only — awaiting approval. No implementation changes have been made.

## P0 release blockers

### 1. Reconcile the Supabase migration chain

Affected files:

- `supabase/migrations/20261029001000_protect_product_moderation_fields.sql`
- `supabase/migrations/20261122120000_restore_shipping_quote_execute.sql`
- all local migrations after the linked remote history boundary
- `README.md` migration count

Proposed change:

- Inventory migration history in every relevant environment.
- Decide whether the two malformed versions are unapplied source defects or require forward repair migrations.
- Correct unapplied source before staging replay; never rewrite a migration already recorded as applied.
- Build a release manifest and replay the chain in disposable staging.
- Update README only after the migration/deployment baseline is agreed.

Risk and rollback: migration ordering, partial remote state, and existing data make blind replay unsafe. Rollback is a restore/forward-repair plan, not deletion or history rewriting. Production execution requires an approved backup and operator window.

Acceptance: clean staging replay completes; catalog checks confirm all intended functions, grants, policies, triggers, storage rules, and cron jobs; linked history matches the approved manifest.

### 2. Verify and harden payment/inventory deployment

Affected areas:

- `supabase/migrations/20260926000000_paystack_payment_lifecycle.sql`
- `supabase/migrations/20260927000000_reservation_ledger_writer_and_expiry_cron.sql`
- `supabase/migrations/20261019002000_authoritative_shipping_quotes.sql`
- `supabase/migrations/20261019006000_atomic_marketplace_checkout.sql`
- `supabase/migrations/20261029000000_lock_down_direct_order_writes.sql`
- `supabase/functions/paystack/index.ts`
- `src/pages/CheckoutPage.tsx`
- `src/lib/checkoutService.ts`

Proposed change:

- First prove the deployed schema and grants in staging.
- Add integration tests for amount/reference validation, duplicate webhooks, retries, expired reservations, cancellation/refund-required state, and atomic multi-seller checkout.
- Add an explicit reconciliation/refund workflow before changing user-facing claims about refund completion.

Risk and rollback: payment state changes can strand funds or stock. Use test Paystack credentials, disposable orders, idempotent provider references, and a documented operator rollback/reconciliation procedure.

Acceptance: all payment and inventory cases in `docs/PAYMENT_SECURITY_REPORT.md` pass against staging; no direct buyer order insert bypass remains; external and internal states reconcile after retry.

### 3. Close the offer concurrency race

Affected files:

- `supabase/functions/respond-offer/index.ts`
- new forward-only SQL migration for an atomic offer response RPC, if approved
- offer/concurrency test fixtures and E2E coverage

Proposed implementation:

- Prefer a database transaction/RPC that locks the offer row, verifies the actor, performs a conditional pending-to-terminal transition, and creates a counter offer in the same transaction.
- Return a conflict response for stale actions.
- If an RPC is not approved, use a conditional `UPDATE ... WHERE id = ... AND status = 'pending' RETURNING ...` and ensure counter insertion cannot leave a countered parent without its child.

Risk and rollback: changing response semantics can affect clients that currently expect a generic 400. Preserve the existing response shape where possible and add a feature-compatible conflict status.

Acceptance: concurrent accept/reject/cancel/counter tests produce exactly one winning transition; no duplicate counter offers; unauthorized actors remain rejected.

## P1 functional and operational work

### 4. Implement seller payout requests or remove the false success state

Affected areas:

- `src/pages/seller/SellerWallet.tsx`
- payout request schema/API/Edge Function, subject to product and provider approval
- admin payout operations and reconciliation

Proposed implementation: define payout states, idempotency keys, balance reservation, payout-method validation, approval/authorization, provider transfer, failure/reversal handling, and audit events. Until that exists, change the button to a truthful unavailable/coming-soon state rather than reporting a request as submitted.

Risk and rollback: payout logic is financial functionality and needs explicit business, accounting, and provider decisions before code changes.

Acceptance: every displayed payout has a persisted request ID and auditable state, duplicate clicks are idempotent, and failed transfers release or reconcile reserved funds.

### 5. Add authenticated security and integrity coverage

Add staging tests for buyer/seller/admin authorization, cross-seller reads, storage path restrictions, moderation-field protection, fulfillment transitions, wallet isolation, and RLS behavior. Include a real Supabase catalog check so source-level policies are not mistaken for deployed policies.

## Required staging prerequisites

- Disposable Supabase project or branch.
- Test buyer, seller, administrator, and unauthorized accounts.
- Paystack test credentials and a webhook delivery/replay mechanism.
- Seeded products with variants, limited inventory, multiple sellers, pending/expired/cancelled orders, and payout methods.
- Database backup and migration manifest before any production rollout.
- Approval of the migration repair policy and payout/refund business rules.

## Approval checkpoint

Please approve or revise the scope above before any code, SQL, payment, or production migration changes are made. The current repository remains unchanged apart from these audit reports.
