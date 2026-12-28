# Tradibu Stage 2 Pre-Staging Migration Risk Review

Date: 2026-12-28  
Decision status: **Do not approve staging setup at this time**

## Scope and safety boundary

This is a read-only final risk review before staging. No code, migration, production database, database state, environment configuration, external infrastructure, payment, refund, or transfer was changed. The linked migration history was previously inspected read-only; this review does not treat migration-history absence as proof that a file was never applied.

## Decision summary

The 81 local-only migration versions cannot be safely replayed as a batch yet. The linked history proves only that 34 local versions match the linked project history. It does not establish the actual deployed schema, whether local-only migrations were applied through another environment or manually, or whether the linked catalog matches the migration files. No unresolved migration is approved for replay until a separate staging target and an approved dependency/replay manifest exist.

## Answers to the ten required questions

### 1. Why do 81 local migrations not appear in linked history?

The evidence establishes a history mismatch, not its cause. Plausible causes include a partial deployment, a different Supabase project/branch, local-only development migrations, a branch/history reset, out-of-order deployment, or schema changes made outside the migration workflow. Timestamps and local presence cannot distinguish these possibilities. No claim that the 81 were never applied is justified.

### 2. Which are confirmed unapplied and which remain unknown?

**Confirmed unapplied in all relevant environments: none.**

**Absent from the linked migration history: 81.** All 81 remain unknown for other environments and for manual/schema-only application. They are listed and classified below. The 34 matching entries are confirmed present in the linked history, not proof that their objects are currently correct.

### 3. Is the remote schema consistent with the expected objects?

Unknown. Migration history is not a schema catalog, and no production catalog query was performed for this review. The local Docker Supabase engine is unavailable, and staging does not exist. Therefore table/function/policy definitions, grants, triggers, constraints, storage policies, extensions, jobs, and PostgREST visibility remain unverified.

### 4. Are production objects missing?

No production table, policy, function, trigger, or constraint can responsibly be declared missing without a catalog comparison. The matrix identifies expected objects defined or altered by local-only migrations, but those are not proof of absence. The highest-risk unverified objects include payment lifecycle columns/checks, reservation writer/expiry job, authoritative shipping quote and atomic checkout RPCs, direct order-write revocations, seller fulfillment/storage protections, and profile/moderation protections.

### 5. Do migrations depend on earlier missing migrations?

Yes. Static source inspection shows dependency chains among local-only files. Examples include:

- `20260927000000_reservation_ledger_writer_and_expiry_cron.sql` depends on earlier order/item/product/variant and inventory-reservation/release objects.
- `20261019002000_authoritative_shipping_quotes.sql` defines the shipping quote function and replaces the checkout writer; `20261019006000_atomic_marketplace_checkout.sql` depends on that writer.
- `20261122120000_restore_shipping_quote_execute.sql` depends on `quote_marketplace_shipping(uuid, jsonb, text)` from `20261019002000`.
- December seller hardening depends on earlier profiles, roles, products, orders, storage, and seller-capability objects.

The complete static dependency clues are in `docs/MIGRATION_RECONCILIATION_MATRIX.md`; only a clean replay/catalog can validate the final graph.

### 6. Could replaying the 81 cause duplicate objects, data loss, privilege changes, or broken functionality?

Yes. Risks include `CREATE OR REPLACE` changing existing functions, trigger/policy recreation changing effective permissions, `GRANT`/`REVOKE` changing access, data backfills or normalization changing rows, cron registration creating jobs, extensions requiring privileges, index/constraint conflicts, and dependent RPCs failing if an earlier object is absent or differs. Some migrations are idempotent by source pattern, but idempotency is not established for the complete chain. Blind production replay is unsafe.

### 7. Safest way to reconstruct clean staging

Use a newly created disposable Supabase project or branch approved by the owner, with a project reference visibly different from the linked project. Use synthetic data, staging-only secrets, Paystack test credentials only, and a pinned repository commit. Resolve the malformed files only under the approved environment-status policy, replay from a clean baseline, stop at the first error, preserve the exact output, inspect the catalog, and recreate staging from clean state after every approved correction. Never manually insert migration-history records or disable RLS.

### 8. Recommended migration replay sequence

1. Freeze the repository commit and generate the 115-file manifest.
2. Confirm staging identity and CLI target before every database command.
3. Resolve whether either malformed version is recorded in any relevant environment.
4. If a malformed version is unapplied everywhere relevant, correct only the stray token and review the diff; if applied anywhere, leave history immutable and create a forward-only repair.
5. Replay all approved migrations chronologically from a clean staging database, stopping at the first failure.
6. Verify the catalog after replay: tables, columns, constraints, indexes, functions, security attributes, grants, RLS, triggers, storage, extensions, cron and PostgREST.
7. Run the critical checkout, inventory, payment, wallet, offer and security tests.
8. Produce a reviewed release manifest and only then prepare a separate production plan.

### 9. Exact safeguards against accidental production access

- Do not use the linked production project reference for staging.
- Require a separate staging project/branch and separate CLI link configuration.
- Use staging-only `SUPABASE_URL`, anon key, service-role key and Paystack test secrets; never copy production secrets.
- Print and verify the target project identity before every database operation.
- Keep production credentials out of shell history, source, logs and chat.
- Do not run `supabase db push`, `supabase db reset`, SQL repair, or migration replay against the linked project.
- Do not grant staging credentials production access.
- Use a disposable synthetic dataset and no real payment/refund/transfer.
- Stop on any unexpected target, migration version, or error.

### 10. Evidence still missing before staging can safely begin

- Explicit approval for a separate Supabase staging project or branch.
- Staging project reference and approved access method.
- Confirmation that the linked production history has been checked across all relevant environments for the two malformed versions.
- Staging-only Supabase and Paystack test credentials provisioned outside source control.
- Approved handling of malformed migrations and the release manifest policy.
- A clean staging baseline and replay operator.
- A test identity/data plan for buyer, seller, admin, pending/frozen accounts, inventory races, payments and offers.
- A method to inspect staging catalog/RLS/storage/cron/PostgREST definitions.

## Malformed migration correction review

### `20261029001000_protect_product_moderation_fields.sql`

Surrounding source shows a complete `SECURITY DEFINER` trigger function with `SET search_path = public`, a trigger drop/create, a function revoke, and `NOTIFY pgrst, 'reload schema';`. The next line is only `o;`. The source-supported minimal correction is removal of that stray token. The actual database definition was not queried, so the report cannot confirm whether the function or trigger already exists in any environment. If the version is recorded as applied anywhere, do not edit the historical file; use a forward-only repair. If it is confirmed unapplied everywhere relevant, a reviewed source correction may be replayed in clean staging.

### `20261122120000_restore_shipping_quote_execute.sql`

Surrounding source shows a complete `REVOKE ALL ON FUNCTION ...`, `GRANT EXECUTE ... TO authenticated`, and `NOTIFY pgrst, 'reload schema';`. The next line is only `mulator`. The source-supported minimal correction is removal of that stray token. The actual database function/grant definition was not queried, so the report cannot confirm whether the grant already exists in any environment. Apply the same immutable-history rule: source correction only if confirmed unapplied everywhere relevant; otherwise forward-only repair.

## Classification of all 81 unresolved migrations

The classification below is conservative static triage, not approval to replay. No unresolved migration is currently classified as safe to replay without the clean staging baseline and dependency checks. `Requires correction` applies to the two malformed files. `Requires manual review` covers privilege, security, runtime, destructive, data-mutating, or other side-effect signals. `Requires dependency investigation` covers files with no flagged side effect but unresolved object-order/deployment status.

| Version | Filename | Classification | Static risk signal |
|---|---|---|---|
| `20260714004000` | `20260714004000_marketplace_collections.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260714005000` | `20260714005000_product_variant_inventory.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20260714006000` | `20260714006000_secure_marketplace_checkout.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20260715000000` | `20260715000000_free_visual_fingerprint_search.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260715001000` | `20260715001000_checkout_destination_validation.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20260716000000` | `20260716000000_collection_scoping_and_listing_integrity.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260717000000` | `20260717000000_restore_public_seller_profiles_access.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260717010000` | `20260717010000_real_homepage_product_feeds.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260718000001` | `20260718000001_marketplace_collections_enhancement.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20260718000002` | `20260718000002_fix_collection_resolver.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260719000000` | `20260719000000_allow_sellers_view_buyer_profiles.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20260720000000` | `20260720000000_fix_public_access_and_rls_policies.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20260721000000` | `20260721000000_add_check_constraints.sql` | **Requires dependency investigation** | No flagged side effect; dependency/order still unverified |
| `20260721010000` | `20260721010000_upload_validation.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20260722000000` | `20260722000000_flash_deals.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260722000001` | `20260722000001_flash_deal_rpc_extensions.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260723000000` | `20260723000000_search_products_combined_rpc.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260725000000` | `20260725000000_persistent_carts.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260726000000` | `20260726000000_add_idempotency_and_audit.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260727000000` | `20260727000000_add_order_events_trigger.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20260731000000` | `20260731000000_performance_indexes.sql` | **Requires dependency investigation** | No flagged side effect; dependency/order still unverified |
| `20260801000000` | `20260801000000_add_flash_deal_fields_to_search_rpc.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260804000000` | `20260804000000_product_page_and_upload_phase1.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260805000000` | `20260805000000_homepage_flash_deal_rail.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260807000000` | `20260807000000_rotate_homepage_discovery_feeds.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260808000000` | `20260808000000_random_search_products_combined_rpc.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260918000000` | `20260918000000_sort_aware_catalogue_cursor.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260918010000` | `20260918010000_marketplace_security_and_inventory_hardening.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260918020000` | `20260918020000_inventory_lifecycle_and_ranking_metrics.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260918030000` | `20260918030000_pending_order_expiry.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260918040000` | `20260918040000_catalogue_exact_title_and_variant_search.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260918050000` | `20260918050000_homepage_feed_integrity.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260918060000` | `20260918060000_collection_resolver_integrity.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260918070000` | `20260918070000_dashboard_order_transition_integrity.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20260918080000` | `20260918080000_buyer_delivery_confirmation.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20260919000000` | `20260919000000_collection_hero_banner_integrity.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20260922000000` | `20260922000000_platform_visitor_analytics.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20260923000000` | `20260923000000_cart_variant_snapshots.sql` | **Requires dependency investigation** | No flagged side effect; dependency/order still unverified |
| `20260923001000` | `20260923001000_default_marketplace_currency_ngn.sql` | **Requires dependency investigation** | No flagged side effect; dependency/order still unverified |
| `20260923020000` | `20260923020000_editable_product_policies.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20260924000000` | `20260924000000_order_item_snapshots_and_seller_order_rls.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260925000000` | `20260925000000_marketplace_safety_audit_controls.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20260926000000` | `20260926000000_paystack_payment_lifecycle.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20260927000000` | `20260927000000_reservation_ledger_writer_and_expiry_cron.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20260927010000` | `20260927010000_rls_auth_uid_initplan_and_anon_write_hardening.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20260927020000` | `20260927020000_product_image_card_small_variant.sql` | **Requires dependency investigation** | No flagged side effect; dependency/order still unverified |
| `20260930000000` | `20260930000000_product_image_dimensions.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20261001000000` | `20261001000000_upgrade_mixed_content_image_urls.sql` | **Requires manual review** | data mutation/backfill |
| `20261002000000` | `20261002000000_replace_escrow_copy_with_paystack.sql` | **Requires manual review** | data mutation/backfill |
| `20261015000000` | `20261015000000_google_merchant_feed.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20261015010000` | `20261015010000_google_search_console.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20261015020000` | `20261015020000_seller_product_csv_import.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20261016000000` | `20261016000000_homepage_snapshot_rpc.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20261016120000` | `20261016120000_brand_aware_product_titlecase.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20261019000000` | `20261019000000_product_moderation_queue_metadata.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20261019001000` | `20261019001000_seller_listing_cloud_drafts.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20261019002000` | `20261019002000_authoritative_shipping_quotes.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20261019003000` | `20261019003000_seller_marketplace_stats.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20261019004000` | `20261019004000_homepage_snapshot_public_metrics.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20261019005000` | `20261019005000_paystack_payment_hardening.sql` | **Requires manual review** | destructive DDL/DML |
| `20261019006000` | `20261019006000_atomic_marketplace_checkout.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20261020000000` | `20261020000000_flash_deals_require_explicit_schedule.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20261020001000` | `20261020001000_admin_analytics_aggregates.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20261020002000` | `20261020002000_homepage_sections_require_evidence.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20261020003001` | `20261020003001_replace_product_variants_rpc.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20261022010000` | `20261022010000_product_slug_integrity.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20261025000000` | `20261025000000_replace_remaining_legacy_branding.sql` | **Requires manual review** | data mutation/backfill |
| `20261029000000` | `20261029000000_lock_down_direct_order_writes.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20261029001000` | `20261029001000_protect_product_moderation_fields.sql` | **Requires correction** | malformed trailing token; destructive DDL/DML; privilege/security/runtime side effect |
| `20261029002000` | `20261029002000_fix_order_item_price_constraint.sql` | **Requires dependency investigation** | No flagged side effect; dependency/order still unverified |
| `20261029003000` | `20261029003000_require_paid_orders_before_fulfillment.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20261109130000` | `20261109130000_normalize_electronics_category_tree.sql` | **Requires manual review** | data mutation/backfill |
| `20261116100000` | `20261116100000_buyer_dashboard_summary.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20261118120000` | `20261118120000_restore_buyer_order_cancellation_rpc.sql` | **Requires manual review** | data mutation/backfill; privilege/security/runtime side effect |
| `20261122120000` | `20261122120000_restore_shipping_quote_execute.sql` | **Requires correction** | malformed trailing token; privilege/security/runtime side effect |
| `20261124120000` | `20261124120000_search_products_combined_product_type.sql` | **Requires manual review** | privilege/security/runtime side effect |
| `20261130100000` | `20261130100000_seller_applications.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20261130110000` | `20261130110000_ensure_user_roles_user_role_unique.sql` | **Requires dependency investigation** | No flagged side effect; dependency/order still unverified |
| `20261205100000` | `20261205100000_protect_profile_moderation_and_active_seller.sql` | **Requires manual review** | destructive DDL/DML; privilege/security/runtime side effect |
| `20261206141033` | `20261206141033_harden_seller_fulfillment_and_product_uploads.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |
| `20261206143300` | `20261206143300_notify_sellers_after_payment.sql` | **Requires manual review** | destructive DDL/DML; data mutation/backfill; privilege/security/runtime side effect |

### Classification policy

- **Safe to replay in a clean staging database:** none at this pre-staging checkpoint. A migration may move into this class only after chain-order, dependency, idempotency and SQL validation in disposable staging.
- **Requires dependency investigation:** static source does not show a flagged side effect, but object availability/order is not established.
- **Requires correction:** the two malformed files contain stray tokens that block clean replay.
- **Requires a forward-only migration:** no version is placed in this class yet because application in another environment has not been established. Any version later confirmed applied but requiring a change moves here.
- **Requires manual review:** privilege/security/runtime side effects, data changes, destructive statements, triggers, policies, extensions, cron jobs, or function replacement require human review before replay.

## Final recommendation

**DO NOT APPROVE STAGING SETUP** yet. First obtain the missing environment-status evidence for the malformed versions and approve the separate staging project, credentials, target-verification safeguards, and replay manifest. No staging infrastructure or migration execution was performed.

