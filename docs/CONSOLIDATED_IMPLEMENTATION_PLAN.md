# Tradibu Consolidated Implementation Plan

Date: 2026-12-27  
Status: Stage 1 complete; implementation has not started.

## Immediate release blockers

1. Reconcile the 115-file local migration chain against the linked Supabase history.
2. Resolve the malformed `o;` and `mulator` migration tails without editing any migration already applied in an environment.
3. Establish a disposable Supabase staging project or branch and replay the approved chain from clean state.
4. Verify deployed RLS, grants, SECURITY DEFINER functions, triggers, storage policies, and scheduled jobs.
5. Do not push migrations, issue refunds, transfer money, or change live commission policy without explicit approval.

## Stage 2 status — 2026-12-28

| Task | Status | Evidence |
|---|---|---|
| Inspect local migrations/configuration and source dependencies | Completed | 115 local migrations inspected; Supabase config, functions, SQL object patterns and environment references reviewed |
| Reconcile local and linked migration history | Partially completed | `docs/MIGRATION_RECONCILIATION_MATRIX.md`: 34 matching linked entries, 81 local-only entries, no duplicate local version prefixes detected |
| Investigate malformed migrations | Partially completed | `o;` and `mulator` confirmed; surrounding SQL and dependency clues inspected; other environments remain unknown |
| Prepare separate disposable staging | Blocked | Requires explicit approval, separate project/branch, access, and staging-only credentials |
| Replay migrations in staging | Blocked | No staging target exists; local Docker Linux engine is unavailable |
| Verify staging schema/RLS/security catalog | Outstanding | Cannot verify source definitions against a live staging catalog yet |
| Execute checkout/inventory/payment/wallet/offer staging tests | Outstanding | Requires staging accounts, synthetic data, and Paystack test credentials; no real financial operations allowed |
| Fix issues discovered | Outstanding | No SQL or application fixes made before staging/environment status is established |
| Produce Stage 2 report | Completed with blocked status | `docs/STAGE_2_MIGRATION_RECONCILIATION_REPORT.md` records evidence, limits, and next gate |

Stage 2 is therefore **partially complete and blocked**, not complete under the definition of done. External staging approval is the next gate.

## Ordered stages

### Stage 2 — Migration reconciliation and staging recovery

Deliverables:

- `docs/MIGRATION_RECONCILIATION_MATRIX.md`
- `docs/STAGING_MIGRATION_RESULTS.md`
- `docs/PRODUCTION_MIGRATION_PLAN.md`
- `docs/MIGRATION_ROLLBACK_PLAN.md`

Actions:

- Enumerate every local migration and compare it with remote status.
- Record dependencies and affected objects.
- Validate malformed files and determine whether they are unapplied or require forward repair.
- Replay only in disposable staging.
- Verify the PostgreSQL catalog and migration history.

Exit gate: clean staging replay and catalog verification, with no manual migration-history manipulation.

### Stage 3 — Authentication, RLS, and database security

Deliverables:

- `docs/SECURITY_AUDIT.md`

Actions:

- Test buyer, seller, admin, suspended, frozen, pending, and unauthenticated identities against real RLS.
- Verify sensitive tables, storage objects, RPC grants, SECURITY DEFINER ownership, fixed search paths, and actor checks.
- Add durable rate limiting for mutation/expensive Edge Functions.
- Confirm no secrets or sensitive provider data reach browser bundles or logs.

Exit gate: cross-user and cross-seller negative tests pass against staging.

### Stage 4 — Checkout and inventory integrity

Deliverable: `docs/CHECKOUT_INVENTORY_INTEGRITY.md`.

Actions:

- Test concurrent same-key and different-key checkout.
- Test last-unit competition, multi-seller rollback, initialization timeout, duplicate submission, expiry, and webhook races.
- Verify no negative stock, duplicate reservations, or partial seller orders.

Exit gate: all inventory and checkout concurrency tests pass in staging.

### Stage 5 — Paystack payment security

Deliverable: `docs/PAYSTACK_PAYMENT_SECURITY.md`.

Actions:

- Preserve HMAC and provider re-verification controls.
- Add test-mode initialization, duplicate webhook, wrong amount/currency/reference, cancelled order, timeout, and reconciliation tests.
- Create auditable states for pending, paid, failed, and refund-required transactions.

Exit gate: payment state is idempotent and reconciles after retry; no browser callback is trusted as payment proof.

### Stage 6 — Refund management

Deliverable: `docs/REFUND_MANAGEMENT.md`.

Actions:

- Define persistent refund records and requested/approved/processing/succeeded/failed/cancelled states.
- Implement idempotent provider calls, timeout/retry handling, verification, notifications, audit history, and reconciliation.
- Use Paystack test mode only; never issue real refunds during staging.

Exit gate: duplicate refund attempts cannot create duplicate provider refunds or ledger entries.

### Stage 7 — Ledger and commission accounting

Deliverables:

- `docs/FINANCIAL_LEDGER_DESIGN.md`
- `docs/COMMISSION_POLICY.md`
- `docs/WALLET_RECONCILIATION.md`

Actions:

- Document and preserve the current 10% policy until explicitly approved otherwise.
- Design immutable financial events and debit/credit entries for payment, delivery, commission, refund, chargeback, dispute, payout, failure, and reversal.
- Reconcile wallet balances against the ledger and prevent duplicate events.

Exit gate: every balance is derivable from auditable ledger events.

### Stage 8 — Seller wallet and payout workflow

Deliverable: `docs/SELLER_PAYOUT_WORKFLOW.md`.

Actions:

- Replace the misleading toast with a persisted, idempotent payout request.
- Validate seller authorization, payout method, amount, limits, and eligibility server-side.
- Reserve funds atomically, require admin approval where applicable, verify provider transfers, and handle failure/reversal safely.
- Add seller/admin notifications and audit events.

Exit gate: no UI reports a payout request or success unless a corresponding server-backed state exists.

### Stage 9 — Offer and order concurrency

Deliverable: `docs/OFFER_CONCURRENCY_FIX.md`.

Actions:

- Implement an atomic offer-response RPC or equivalent conditional transaction.
- Ensure only one pending decision wins and counter creation is atomic.
- Test simultaneous accept, reject, cancel, counter, and duplicate requests.

Exit gate: stale actions receive conflict responses and no duplicate counter offers are created.

### Stage 10 — Shipping and fulfillment

Deliverable: `docs/SHIPPING_FULFILLMENT.md`.

Actions:

- Verify authoritative quotes, seller-specific shipping, tracking, transitions, returns, delivery disputes, and notifications.
- Confirm a seller cannot fulfill another seller's order.

### Stage 11 — Authenticated product and operations journeys

Actions:

- Add buyer, seller, and administrator Playwright journeys.
- Verify every visible control performs its advertised action.
- Remove fake success states and define empty/error/loading/offline behavior.

### Stage 12 — UI, responsiveness, and accessibility

Actions:

- Fix verified label, focus, keyboard, contrast, and responsive issues.
- Preserve existing design tokens and shared components.
- Run axe and manual keyboard coverage across private dashboards.

### Stage 13 — Performance and SEO

Deliverables:

- `docs/PERFORMANCE_REPORT.md`
- `docs/SEO_REPORT.md`

Actions:

- Establish Lighthouse/Core Web Vitals baselines when tooling is approved/available.
- Split heavy chunks, especially spreadsheet/chart/product modules.
- Verify deployed canonical URLs, structured data, sitemap, robots, and indexability boundaries.

### Stage 14 — Testing and final QA

Deliverables:

- `docs/ACCESSIBILITY_REPORT.md`
- `docs/TEST_RESULTS.md`

Actions:

- Expand unit, integration, RLS, Edge Function, payment, refund, payout, concurrency, axe, keyboard, and E2E coverage.
- Keep lint warnings under control without broadly disabling rules.

### Stage 15 — Deployment readiness

Deliverable: `docs/PRODUCTION_READINESS_REPORT.md`.

Actions:

- Verify staging/production environment separation, secrets, builds, migrations, backups, monitoring, redirects, domain configuration, and rollback.
- Prepare exact production actions for separate approval.

Exit gate: no production-readiness claim without implementation evidence, test evidence, migration evidence, and documented rollback.

## Current next action

The next authorized implementation activity is Stage 2 planning and isolated staging setup. Production migration execution and financial operations remain blocked pending explicit approval and staging resources.
