# Tradibu Production Migration Plan

Date: 2026-12-28  
Status: **Draft only — production execution is not approved**

## Preconditions

Production migration is blocked until:

- the 115-file local chain is reconciled with every relevant environment;
- malformed migration handling is approved;
- the chain replays cleanly in disposable staging;
- the staging catalog and security behavior are verified;
- checkout, inventory, payment, RLS and Edge Function tests pass in staging;
- a production backup and restore path are confirmed;
- an explicit production change window and approver are identified.

## Proposed controlled sequence

1. Freeze the approved migration manifest at a reviewed repository commit.
2. Confirm the exact production project identity before any command.
3. Take and verify a production backup according to the Supabase account's supported procedure.
4. Compare production migration history with the approved matrix; stop on any unexpected version or dirty state.
5. Apply only approved forward migrations through the supported migration workflow.
6. Stop immediately on the first failure; do not insert history rows or bypass RLS.
7. Verify catalog objects, grants, RLS, storage policies, triggers, extensions, jobs and PostgREST visibility.
8. Run smoke checks without real financial operations: authentication boundaries, public reads, checkout validation paths, and payment webhook negative cases.
9. Monitor errors and database health during the observation window.

## Explicit prohibitions

Do not run `supabase db push`, `supabase db reset`, migration replay, manual SQL repair, real transfer, or real refund against production without separate explicit approval.
