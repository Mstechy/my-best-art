# Tradibu Database Migration Report

Date: 2026-12-27  
Repository: `C:\marketplace-masters-main\marketplace-masters-main`

## Inventory and history comparison

- Local migration files: **115**.
- Local chain extends through December 2026.
- `README.md` still states **74** migrations, which is documentation drift.
- Linked Supabase project: `bnkyddmmhaaefzfvzpqs`.
- Read-only `supabase migration list --linked` shows the remote history through `20260714003000`, then isolated entries at `20261016090000`, `20261111100000`, and `20261111113000`.
- The remote history omits a large range of local migrations between those points and many later migrations, including the payment, reservation, atomic-checkout, direct-write lockdown, seller-fulfillment, and December hardening migrations.

The remote history is therefore neither a complete current chain nor a reliable clean prefix of the local directory. Applying the newest local files blindly could create an invalid or semantically incomplete schema.

## Confirmed malformed migrations

### `20261029001000_protect_product_moderation_fields.sql`

Lines 39-46 create the intended trigger and revoke its public execute privilege. Line 48 contains the standalone token:

```sql
o;
```

That token is not a valid SQL statement. The migration is absent from the linked migration history, so it is not confirmed as applied to the linked project.

### `20261122120000_restore_shipping_quote_execute.sql`

Lines 5-9 revoke/grant execute on `quote_marketplace_shipping` and notify PostgREST. The final line contains the standalone token:

```sql
mulator
```

That token is also invalid SQL. The migration is absent from the linked migration history, so it is not confirmed as applied to the linked project.

These are source-level blockers for a clean replay. They must not be repaired by editing an already-applied migration in an environment where its version is recorded as applied. In this case the linked history does not show either version, but every other environment must be checked before deciding whether a source correction or forward-only repair migration is appropriate.

## Important dependency and behavior findings

### Payment lifecycle

`20260926000000_paystack_payment_lifecycle.sql` adds payment status/reference/timestamp columns, the allowed payment status constraint, and a payment-reference index. `20261019005000_paystack_payment_hardening.sql` expands the allowed statuses to include `refund_required` and removes the unique reference index because one Paystack transaction can cover multiple seller orders. Neither is demonstrated as applied remotely.

### Inventory reservation and expiry

`20260927000000_reservation_ledger_writer_and_expiry_cron.sql` replaces the checkout writer, records inventory reservations in the same transaction as stock decrements, backfills reservations, and schedules a five-minute expiry job. It explicitly repairs a prior stock-loss defect and a missing scheduler. The linked history does not demonstrate that this repair is live.

### Atomic multi-seller checkout

`20261019006000_atomic_marketplace_checkout.sql` wraps seller-specific checkout calls in one `SECURITY INVOKER` function, validates the authenticated user and seller list, and uses seller-scoped idempotency keys. This depends on the corresponding trusted single-seller writer and is not proven live remotely.

### Direct order writes

`20261029000000_lock_down_direct_order_writes.sql` removes buyer insert policies and revokes direct insert privileges on `orders` and `order_items`, leaving the trusted checkout functions as the intended write path. This control is not proven live remotely.

### Later security hardening

The December migrations add seller fulfillment authorization, storage path/type restrictions, profile moderation protections, and active-seller checks. They are absent from the linked history output and therefore cannot be treated as deployed.

## Idempotency and replay assessment

Many inspected migrations use `IF EXISTS`, `IF NOT EXISTS`, `CREATE OR REPLACE`, or explicit trigger drops. That is not sufficient to certify the complete chain as replay-safe. The malformed files and the remote partial history prevent a trustworthy local replay in the current environment; `supabase status` could not start because the Docker Desktop Linux engine was unavailable.

No `supabase db push`, production replay, `db reset`, destructive operation, or migration edit was performed.

## Safe staging replay procedure

1. Provision an isolated Supabase staging project or branch with no production data.
2. Record the repository commit and migration manifest used for the test.
3. Check every environment’s migration table before deciding how to handle the two malformed versions.
4. For versions not applied anywhere relevant, correct the source through an approved change. For any version already applied, leave the historical file immutable and create a forward repair migration.
5. Replay the chain on clean staging only. Stop at the first failure and preserve the error output.
6. Verify catalog state: tables, columns, constraints, indexes, policies, functions and security attributes, grants, triggers, storage policies, cron jobs, and PostgREST reload behavior.
7. Run unit, edge-function type checks, authenticated E2E, payment webhook replay tests, inventory concurrency tests, and offer concurrency tests.
8. Compare staging migration history and catalog output against an approved release manifest.
9. Take a production backup and prepare a reversible rollout/rollback plan before any production action.

Production migration execution remains blocked pending approval and staging evidence.
