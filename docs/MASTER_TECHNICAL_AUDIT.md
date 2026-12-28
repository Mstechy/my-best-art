# Tradibu Master Technical Audit

Date: 2026-12-27  
Phase: Stage 1 — repository and architecture audit  
Repository: `C:\marketplace-masters-main\marketplace-masters-main`

## Executive summary

Tradibu is a substantial React/Supabase multi-vendor marketplace foundation with public storefront, buyer, seller, and administrator route surfaces. The public application builds and its current unit and public browser/accessibility suites pass. The repository also contains meaningful checkout, Paystack, inventory, RLS, SEO, and seller-workflow code.

It is not production-ready yet. The highest-risk issue is database deployment drift: the linked Supabase migration history is only aligned through `20260714003000`, with isolated later entries, while the repository contains 115 migrations. Several later migrations define payment, inventory, checkout, RLS, storage, and fulfillment controls that cannot be assumed to exist remotely. Two local migrations contain malformed trailing SQL. Financial operations are incomplete: refund handling is manual-only, seller payout is a success toast without a server-backed request, and commission accounting is a hard-coded delivery trigger rather than a complete auditable ledger policy.

No production database, production data, real payment, refund, transfer, or deployment operation was performed.

## Current repository inventory

Verified current counts:

| Surface | Count / status |
|---|---:|
| Source files under `src` | 350 |
| Component files | 132 |
| Page files | 54 |
| Supabase migrations | 115 |
| Vitest files | 67 |
| Playwright specs | 4 |
| Framework | React 18, Vite 8, TypeScript |
| Routing | React Router 6 |
| Styling/UI | Tailwind CSS, Radix primitives, shadcn-style configuration |
| Backend | Supabase PostgreSQL, RLS, Edge Functions |
| Payments | Paystack |
| Hosting configuration | Vercel |
| Local browser tooling | Playwright and axe-core installed |
| MCP browser tooling | Playwright MCP and Chrome DevTools MCP unavailable |
| Lighthouse | Not installed/detected |
| Storybook | Not installed/detected |

## Verification performed

- `npm run typecheck`: passed.
- `npm run typecheck:edge`: passed.
- `npm run lint`: passed with 0 errors and 20 warnings. Warnings are primarily missing React Hook dependencies and fast-refresh export warnings.
- `npm test -- --reporter=dot`: **66 test files and 370 tests passed**.
- Public Playwright/axe suite: **13 tests passed** across homepage, marketplace, categories, login, public storefront, product detail, responsive behavior, and product-surface checks.
- `npm run build`: passed. The build prerendered 23 product heads and 17 public route heads. Vite reported several chunks over 400 kB after minification, including `xlsx`, charts, React, Supabase, and product/seller bundles.
- `supabase migration list --linked`: read-only remote comparison completed. It confirmed partial/non-linear migration history.
- `supabase status`: local database inspection was blocked because the Docker Desktop Linux engine was unavailable.

The generated `dist`, Playwright report, and test-result artifacts are ignored by the repository. No source or production database changes were made during Stage 1.

## Architecture

### Frontend

`src/App.tsx` defines public, buyer, seller, and admin route surfaces. Route-level lazy loading is used through `React.lazy` and a route suspense fallback. Shared layout and UI primitives live under `src/components`, with Tailwind tokens and Radix/shadcn-style components configured through `components.json`.

The application supports public catalogue discovery, product detail, seller storefronts, checkout, authentication, buyer dashboards, seller operations, and admin operations. Category configuration is data-driven and includes more than an iPhone-only path, supporting broader merchandise expansion.

### Authentication and authorization

`src/hooks/useAuth.tsx` uses Supabase Auth, retrieves profiles and `user_roles`, and gives admin priority when a user has multiple roles. `ProtectedRoute` checks the session, role, approval status, ban/freeze state, and safe redirect. These are client navigation controls; database RLS and server-side authorization remain authoritative.

The Supabase browser client uses the publishable/anonymous key and persists the Supabase session in browser storage. No service-role key is present in browser source. This means XSS prevention and CSP hardening remain important because a browser compromise can expose the active session.

### Backend and database

Supabase Edge Functions currently include Paystack, offer creation/response, visual product search, Google feed, and Google Search Console integrations. The SQL migration chain defines products, variants, orders, order items, inventory reservations, wallets, payout methods, roles, policies, triggers, and RPCs.

### Deployment

Vercel is configured to build `dist`, provide SPA rewrites, publish sitemap/feed routes, and send security headers including HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, and CSP. The CSP still allows `unsafe-inline` for scripts/styles and broad HTTPS images; this should be reduced where compatibility permits.

## Working and verified areas

- Public storefront routes load in browser tests at mobile and desktop widths.
- Public axe scans pass for `/`, `/marketplace`, `/categories`, and `/auth/login` in the existing suite.
- Product detail has responsive tests and a recoverable missing-product state.
- Category/storefront routing and product-surface checks pass for the tested public paths.
- TypeScript, Edge Function type checks, unit tests, and production build pass.
- SEO infrastructure exists: `useSEO`, product JSON-LD, canonical URLs, prerender scripts, sitemap generation, feed generation, and public metadata tests.
- Checkout source uses seller grouping, shipping quotes, reconciliation, an atomic marketplace checkout RPC, idempotency keys, and Paystack initialization.
- Paystack source verifies HMAC, re-verifies transactions, checks amount/currency/metadata, and uses conditional fulfillment.
- SQL source includes row-locked stock decrementing, reservation records, reservation expiry, seller-scoped checkout idempotency, and direct order-write restrictions.
- Protected routes and seller approval/ban/freeze gates exist in the client route layer.

These are verified source/build/test findings. They do not prove the linked production database has the corresponding later migrations or RLS state.

## Critical and high-priority findings

| Severity | Finding | Evidence | Affected areas |
|---|---|---|---|
| Critical | Linked migration history is incomplete and non-linear | Remote aligns through `20260714003000`, then has isolated later entries; 115 local migrations exist | Supabase deployment, every later schema/RLS/payment control |
| Critical | Clean migration replay is blocked by malformed SQL | `20261029001000...sql:48` contains `o;`; `20261122120000...sql:10` contains `mulator` | Migration chain and staging recovery |
| High | Payment/inventory/RLS deployment is unverified | Important lifecycle migrations are absent from linked history; local Docker database unavailable | Checkout, payment, inventory, storage, authorization |
| High | Offer response has a TOCTOU race | `respond-offer/index.ts:44-77` reads pending then updates by ID without conditional state transition | Offers and negotiation integrity |
| High | Seller payout button is nonfunctional | `SellerWallet.tsx:102-109` only shows a toast | Seller wallet, payouts, financial operations |
| High | Refund workflow is incomplete | Paystack flags `refund_required` but no persistent refund/reconciliation workflow was found | Paystack, refunds, buyer/seller/admin operations |
| High | Commission accounting is incomplete | Delivered trigger uses hard-coded 10% and credits balance; no complete reversal/chargeback ledger policy | Wallets, commissions, disputes, refunds |
| Medium | Authenticated/RLS behavior lacks real integration coverage | Public E2E passes, but buyer/seller/admin and cross-tenant tests were not run against a real database | RLS, IDOR, role isolation |
| Medium | Offer/send endpoints have no durable rate limiting or idempotency evidence | `send-offer` and `respond-offer` validate input/auth but do not show a distributed rate-limit layer | API abuse and duplicate business actions |
| Medium | Seller onboarding has an accessibility label association gap | `SellerOnboarding.tsx` generic field label does not consistently associate an explicit control ID | Seller onboarding accessibility |
| Medium | Build has large chunks | Vite warns about chunks over 400 kB; `xlsx`, charts, Supabase, and seller/product bundles are large | Performance and mobile loading |
| Low/Medium | Lint warnings remain | 20 warnings, including missing hook dependencies and fast-refresh exports | Maintainability and regression risk |
| Medium | CSP is permissive in places | Vercel CSP allows `unsafe-inline` and broad image sources | Browser security hardening |

## Database and migration assessment

The repository has 115 local migrations, while the README still references 74. The linked remote migration table shows local/remote alignment through `20260714003000`, followed by only `20261016090000`, `20261111100000`, and `20261111113000` as isolated later matches. Most migrations after the first boundary are absent remotely, including payment lifecycle, reservation expiry, authoritative shipping, atomic checkout, direct order-write lockdown, seller fulfillment hardening, storage restrictions, and later profile/moderation protections.

The migration chain must not be pushed blindly. Stage 2 requires a migration-by-migration reconciliation matrix, dependency analysis, clean disposable staging replay, catalog verification, and an approved forward-only repair policy. No migration should be manually marked as applied to hide drift.

## Payment, inventory, and financial assessment

The source payment flow has strong controls but is not deployment-proven. Paystack webhook handling verifies the signature and provider transaction, validates order metadata and amount/currency, and conditionally fulfills pending unpaid orders. Initialization claims orders before calling the gateway and conditionally releases failed attempts.

Inventory code uses row locks and reservation records in the intended migration chain, but the corresponding remote deployment is unverified. Reservation expiry and webhook races require authenticated integration testing.

The seller wallet delivery trigger records a sale and fee using a hard-coded 10% commission and updates available balance. This is not a complete financial ledger: refunds, partial refunds, chargebacks, disputes, payout reservations, payout success/failure, and reversals require immutable auditable events and reconciliation rules.

The seller payout UI currently reports a payout request without persisting one. This must be replaced with either a complete server-backed payout workflow or a truthful unavailable state before the feature is advertised.

## Security assessment

Positive controls include publishable browser keys, environment-based server secrets, role/profile gates, restricted Edge Function auth checks, SECURITY DEFINER functions with fixed search paths in newer migrations, seller ownership predicates, storage restrictions in later migrations, and Paystack provider verification.

Open security verification items:

- Query actual deployed RLS policies and grants for every sensitive table.
- Test buyer-to-buyer, seller-to-seller, seller-to-buyer, and admin boundary cases with real Supabase identities.
- Verify all SECURITY DEFINER functions have fixed search paths, restricted execute grants, and explicit actor checks.
- Verify storage path ownership and content-type/extension enforcement in the deployed catalog.
- Add durable rate limiting for expensive or mutation-oriented Edge Functions.
- Verify error responses and logs do not expose service credentials, tokens, payment details, or internal stack traces.
- Review CSP exceptions and external origins against the actual application needs.
- Confirm deployment secret separation between staging and production.

## UX, accessibility, performance, and SEO assessment

Public UX and accessibility are in a good tested baseline, but authenticated journeys remain unverified. Seller onboarding needs a complete label/control association review. Loading, error, empty, and success states exist in many surfaces, but fake payout success is a functional UX defect and refund-required state needs clear operator/buyer messaging.

SEO foundations are present and tested in source, including canonical URLs, product structured data, prerendering, sitemaps, and public metadata. Production verification still needs deployed URL checks, robots/sitemap checks, and category/product content validation.

The build has large chunks, especially spreadsheet, chart, Supabase, and product/seller bundles. Stage 13 should measure real Core Web Vitals, inspect route chunk ownership, and split heavy features without weakening the working public experience.

## Testing gaps

Existing tests do not establish:

- Authenticated buyer checkout and order journeys.
- Seller onboarding, product upload, fulfillment, wallet, and payout journeys.
- Admin seller/product/order/refund/payout operations.
- Real Supabase RLS and SECURITY DEFINER behavior.
- Concurrent checkout, inventory expiry, duplicate webhook, refund, payout, and offer decisions.
- Paystack test-mode initialization, webhook replay, and reconciliation.
- Real Lighthouse baselines.
- Manual keyboard/focus checks across private dashboards.

## Stage 1 conclusion

Stage 1 is complete for the current repository baseline. The application is buildable and has a meaningful public test baseline, but production readiness is blocked by migration reconciliation and financial/security verification. No implementation stage should bypass migration recovery and real permission testing.

## Required implementation sequence

1. **Stage 2 — Migration recovery:** create the complete migration matrix, resolve malformed files under forward-only rules, provision disposable staging, replay cleanly, and verify the catalog.
2. **Stage 3 — Authentication/RLS:** test actual permissions, close cross-tenant gaps, verify SECURITY DEFINER functions and storage policies.
3. **Stage 4 — Checkout/inventory:** test atomic multi-seller checkout, idempotency, stock races, reservation expiry, and webhook races.
4. **Stage 5 — Paystack:** add reconciliation and retry tests while preserving existing provider verification.
5. **Stage 6 — Refunds:** create persistent refund records, idempotent provider workflows, status transitions, notifications, and reconciliation.
6. **Stage 7 — Ledger/commission:** design an auditable ledger and document the current 10% policy before any policy change.
7. **Stage 8 — Seller payouts:** implement persisted payout requests, atomic fund reservation, approval, provider transfer verification, failure/reversal handling, and audit logs.
8. **Stage 9 — Offers/order state:** close the offer race with an atomic transaction/RPC and test order transitions.
9. **Stage 10 — Shipping/fulfillment:** verify quotes, seller boundaries, tracking, returns, disputes, and notifications.
10. **Stage 11 — Buyer/seller/admin journeys:** add authenticated E2E coverage and remove misleading controls.
11. **Stage 12 — UI/responsiveness:** address verified accessibility, state, and consistency issues.
12. **Stage 13 — Performance/SEO:** establish Lighthouse/Core Web Vitals baselines, reduce large chunks, and verify deployed SEO.
13. **Stage 14 — QA/accessibility:** expand integration, concurrency, keyboard, axe, and regression suites.
14. **Stage 15 — Deployment readiness:** document environment separation, backups, rollback, monitoring, and production approval gates.

## Approval and safety gate

Repository inspection, local builds/tests, and isolated staging work are authorized. Production migration execution, production data changes, real transfers, real refunds, live commission changes, and deployment of unapproved changes require explicit approval. The next safe action is Stage 2 staging/reconciliation planning, not a production migration push.
