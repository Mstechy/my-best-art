# Tradibu Stage 2 Migration Reconciliation Report

Date: 2026-12-28  
Status: **Partially complete; staging replay blocked pending explicit external-resource approval**

## 1. Executive summary

The local repository contains 115 SQL migrations. A read-only comparison with the linked Supabase migration history found 34 local versions matching the remote history and 81 local versions absent from that history. The remote history is therefore incomplete/non-linear relative to the repository. No staging project or branch was created, no migration was replayed, and no production database or data was modified.

Two malformed local migrations remain release blockers:

- `20261029001000_protect_product_moderation_fields.sql:48` ends with standalone `o;`.
- `20261122120000_restore_shipping_quote_execute.sql:10` ends with standalone `mulator`.

Both are absent from the linked migration history. That is evidence about the linked project only; it does not prove that no other environment has applied either version. Their intended preceding SQL is structurally complete by manual inspection, but a PostgreSQL parser/staging replay could not be run because external staging is not approved and the local Docker Linux engine is unavailable.

Production readiness is **not recommended**. The next safe step is approval and provisioning of a disposable staging project or branch, followed by clean replay of an approved migration sequence.

## 2. Migration inventory

The complete 115-row matrix is in [MIGRATION_RECONCILIATION_MATRIX.md](MIGRATION_RECONCILIATION_MATRIX.md).

| Item | Result |
|---|---:|
| Local migration files | 115 |
| Matching entries in linked remote history | 34 |
| Local files absent from linked remote history | 81 |
| Remote-only versions observed in the displayed comparison | 0 |
| Duplicate local version prefixes | None detected |
| Malformed local files | 2 |
| Staging replay | Not run; blocked pending approval/resources |

The matrix includes each filename, linked-remote status, staging status, static created/changed objects, dependency clues, problems, and recommended action. Dependencies are static source evidence; SQL files do not declare migration-level dependencies, so the final dependency graph requires replay and PostgreSQL catalog verification.

## 3. Linked migration-history reconciliation

Read-only `supabase migration list --linked` inspection showed:

- Local/remote alignment through `20260714003000`.
- Isolated later matches at `20261016090000`, `20261111100000`, and `20261111113000`.
- Most migrations after the first boundary are absent from the linked history, including payment lifecycle, reservation expiry, authoritative shipping, atomic checkout, direct order-write lockdown, later seller/security hardening, and December fulfillment/storage protections.

The comparison does not classify the 81 local-only files as “never applied” globally. Their status is **present locally; absent from linked remote history; other environments unknown**. No remote-only version was observed in the displayed comparison, and no duplicate local version prefix was detected.

No migration-history records were inserted or altered.

## 4. Malformed migration investigation

### `20261029001000_protect_product_moderation_fields.sql`

The file creates `public.prevent_seller_moderation_field_changes()`, installs `trg_prevent_seller_moderation_field_changes` on `public.products`, revokes public function execution, and notifies PostgREST. Line 48 contains only `o;` after the completed `NOTIFY` statement.

Dependency evidence:

- Requires the earlier `products` table and moderation columns.
- Requires the earlier `has_role` function.
- The trigger protects seller-owned product updates; later application behavior depends on the protection being installed, but no later migration directly references this trigger/function by name.

Assessment: removing the stray token is the smallest source correction if the migration is confirmed unapplied in all relevant environments. If any relevant environment records this version as applied, the historical file must remain immutable and a forward-only repair migration must be proposed instead. The linked history does not show it as applied.

### `20261122120000_restore_shipping_quote_execute.sql`

The file revokes public/anonymous execution and grants authenticated execution on `public.quote_marketplace_shipping(uuid, jsonb, text)`, then notifies PostgREST. Line 10 contains only `mulator` after the completed `NOTIFY` statement.

Dependency evidence:

- Requires the function created in `20261019002000_authoritative_shipping_quotes.sql`.
- The authoritative shipping function is called by the checkout writer in that migration and by `src/lib/checkoutService.ts` through the RPC.
- `20261019006000_atomic_marketplace_checkout.sql` depends on the trusted checkout writer, which in turn depends on the shipping quote function.

Assessment: removing the stray token is the smallest source correction if unapplied everywhere relevant. If applied anywhere, preserve the historical file and use a forward-only repair migration. The linked history does not show it as applied.

## 5. Staging environment requirements

No external infrastructure was created or connected for this assignment.

Required before replay:

- A separate disposable Supabase project or branch, with a unique project reference that is not `bnkyddmmhaaefzfvzpqs`.
- Permission to link the Supabase CLI to that staging target and inspect its database catalog. A project owner/admin or equivalent database/migration permission is required.
- Staging-only environment values provisioned through Supabase/Vercel configuration, never pasted into source or chat:
  - `SUPABASE_URL`
  - `SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `PAYSTACK_SECRET_KEY` and public key for Paystack test mode, if payment tests are approved
  - `FEED_SECRET` and Google OAuth test values only if those functions are included in the test scope
  - Vite staging values such as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`
- Synthetic buyer, seller, admin, pending seller, suspended/frozen account, and unauthorized test identities.
- Synthetic products, variants, limited inventory, multiple sellers, pending/expired/cancelled orders, payout methods, and offer records.
- A webhook replay mechanism using Paystack test mode only.

Estimated resources: one small disposable Supabase project/branch, synthetic database/storage data, and no production data copy. Cost and quota impact are account-plan dependent and must be confirmed by the project owner before creation. No real payment, refund, transfer, or production secret is required.

## 6. Migration replay results

**Not run.** The replay is blocked until staging is approved and a verified staging target is supplied. `supabase status` against the local environment also remains unavailable because the Docker Desktop Linux engine is not running.

No migration failure was manufactured, bypassed, skipped, or hidden. No migration-history row was manually inserted.

## 7. Schema, security, and catalog verification

**Outstanding / not run against staging.** Source inspection identifies expected tables, functions, policies, triggers, storage policies, extensions, and cron definitions, but source files cannot prove the deployed catalog. The following remain to be verified in staging:

- tables, columns, primary/foreign/unique/check constraints and indexes;
- RPC signatures, function owners, `SECURITY DEFINER` attributes, fixed search paths and execute grants;
- RLS enabled state, policy definitions and effective positive/negative permissions;
- triggers and trigger functions;
- storage buckets and object policies;
- extensions and scheduled jobs;
- PostgREST schema visibility/reload;
- migration-history consistency.

## 8. Edge Function and marketplace tests

**Not run against staging.** Existing local verification remains limited to type checking and public browser tests. The following require staging identities and Paystack test credentials:

- single/multi-seller checkout and seller-scoped idempotency;
- concurrent last-unit checkout, reservation creation/expiry, and atomic rollback;
- valid/invalid/duplicate Paystack webhooks, wrong amount/currency/reference, unknown order, unauthorized buyer, cancelled order, and initialization timeout recovery;
- delivered-order wallet credit, duplicate delivery protection, commission calculation, ledger consistency and wallet isolation;
- concurrent offer accept/reject/cancel/counter and stale conflict handling;
- cross-buyer, cross-seller, unverified-seller, admin, product, fulfillment and storage authorization boundaries.

No actual transfer or refund was initiated.

## 9. Problems discovered and changes implemented

Confirmed problems:

1. Remote migration history does not match the local migration chain.
2. Two local migration files contain malformed trailing tokens.
3. Deployment of later payment, inventory, RLS, storage and fulfillment controls is unverified.

Changes implemented during Stage 2:

- Created [MIGRATION_RECONCILIATION_MATRIX.md](MIGRATION_RECONCILIATION_MATRIX.md) with all 115 local migrations and static dependency clues.
- Created this report.
- No SQL, application code, environment configuration, database object, migration-history record, production data, payment, refund, or transfer was changed.

## 10. Rollback and recovery plan

- Do not push the local directory to the linked project.
- Do not mark migrations as applied manually.
- Do not edit a historical migration after confirming it has been applied in any relevant environment.
- For an unapplied malformed file, correct the source only through an approved review and replay it first in a clean disposable staging project.
- For an applied malformed file, create a forward-only repair migration that performs only the missing/corrective operation and verify it in staging.
- If staging replay fails, record the exact version/error, discard or recreate the disposable staging target, investigate dependencies, and repeat only after an approved correction.
- Production recovery requires a backup, a versioned release manifest, a maintenance/rollout window, catalog verification, and a tested forward-repair/restore plan.

## 11. Production readiness recommendation

**Not ready for production migration or production financial testing.** Stage 2 is partially complete: the local inventory, linked-history comparison, malformed-file investigation, and migration matrix are complete. Staging provisioning, clean replay, catalog/security verification, and marketplace integration tests are blocked pending explicit approval and staging resources.
