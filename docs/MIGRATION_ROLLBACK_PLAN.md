# Tradibu Migration Rollback and Recovery Plan

Date: 2026-12-28  
Status: **Draft only — no rollback operation performed**

## Principles

- Production migrations are forward-only; do not edit or roll back an applied historical migration.
- Never delete financial history or manually rewrite migration history.
- Prefer a corrective forward migration, feature rollback, or verified database restore according to the failure type.
- Keep production and staging credentials and data separate.

## Failure response

1. Stop the migration immediately at the first error.
2. Record the exact migration version, command context, database identity, error, and observed catalog state.
3. Keep the failed state available for diagnosis; do not force a version or insert a migration record.
4. Disable only the affected application path through an approved reversible application/configuration change if necessary.
5. Determine whether the failure is a missing dependency, malformed SQL, privilege issue, lock/timeout, data constraint issue, or application compatibility issue.
6. Create and test a forward repair migration or use the approved restore procedure. Do not edit a migration already applied anywhere relevant.
7. Rebuild a clean disposable staging database and replay the corrected manifest.
8. Obtain separate approval before any production retry or restore.

## Malformed migration handling

- `20261029001000...sql`: if unapplied everywhere relevant, remove only the standalone `o;` through an approved source correction; otherwise create a forward repair.
- `20261122120000...sql`: if unapplied everywhere relevant, remove only the standalone `mulator` through an approved source correction; otherwise create a forward repair.

## Recovery evidence required

- Backup identifier and restore verification.
- Migration manifest and repository commit.
- Pre/post migration-history output.
- Catalog diff for tables, constraints, functions, grants, RLS, triggers, storage and jobs.
- Application smoke-test results.
- Monitoring and error review.
