# Tradibu Implementation Progress

Updated: 2026-12-29

## Current batch

This batch implements the first safe application changes from the master implementation order. It is limited to public category/product URL correctness and related SEO consistency. No migration, database, production, payment, or infrastructure change was made.

### Root causes addressed

1. The product-detail recommendation rail used `category_id` directly in its “View all” link. That produced a UUID category URL even though public department routes are slug-based.
2. Category links were assembled independently in several public surfaces, which allowed normalization and encoding rules to drift.
3. `/categories/:slug` accepted a category UUID or non-canonical casing but did not normalize it to the public slug route.

### Changes made

- Added `src/lib/categoryUrls.ts` with shared category slug normalization and canonical path generation.
- Updated landing-page, navigation-drawer, category-drawer, discovery-shortcut, breadcrumb, and recommendation links to use the shared helper.
- Passed the already-loaded category slug into `RecommendedProducts`; the category-id query remains unchanged and is still used only for filtering.
- Added canonical category-route matching for legacy IDs and non-canonical slug casing; matching legacy paths now redirect with `replace` and preserve query parameters.
- Added `src/test/categoryUrls.test.ts` covering normalized paths and the safe marketplace fallback when no slug exists.

## Verification evidence

Baseline before the patch:

- Focused unit tests: 8 passed.
- Public browser checks: 6 passed.
- TypeScript typecheck: passed.

After the patch:

- Typecheck: passed.
- Lint: passed with 0 errors and the repository’s existing 20 warnings.
- Focused SEO/URL/category tests: 65 passed across 5 files.
- Public Playwright checks: 6 passed across product surface and storefront suites.
- Production build: passed; public page and product prerendering completed.

The Playwright server logged existing Supabase fetch-fallback warnings during catalogue loading. The browser assertions recorded no console errors and the suite exited successfully.

## Scope and remaining gates

- Product slug-first routing and UUID compatibility remain in place; this batch did not change product database lookup or URL formats.
- The category canonical redirect is client-side and depends on the public category query resolving. It does not claim that a category exists when the catalog is unavailable.
- The existing migration reconciliation decision remains **DO NOT APPROVE STAGING SETUP**. No staging setup, migration replay, database inspection, or production access was performed.
- Payment lifecycle, inventory, seller balances, RLS, and migration corrections remain outside this batch and require their previously defined evidence gates.

## Recommended next implementation step

Review this batch, then continue with the next explicitly approved frontend-safe item. Keep database-dependent changes blocked until the missing migration/object evidence and separately approved read-only database verification are available.

## Batch 2 — SEO metadata and indexation policy

### Issue and root cause

The shared runtime SEO hook always emitted `index, follow`, including authentication, checkout, order-confirmation, dashboard, user-wishlist, missing-record, and unknown routes. Several public states also had no route-specific metadata, allowing the homepage shell metadata to persist during SPA navigation.

### Implementation

- Added `src/lib/seoRobots.ts` as the route indexation policy.
- Updated `useSEO` and `useProductSEO` to apply route-aware robots directives with explicit overrides for unavailable/private states.
- Added a global route policy for protected and unknown routes that do not mount their own SEO hook.
- Added route metadata for public wishlists, 404 pages, and order confirmations.
- Marked unavailable products, collections, storefronts, and invalid categories as `noindex` after their load state is known.

### Tests and remaining limits

- Added `src/test/seoRobots.test.ts` and extended `src/test/useSeoReconcile.test.tsx`.
- Added `e2e/seo-metadata.spec.ts` with browser checks for indexable public routes and noindex auth/unknown routes.
- Batch 2 verification: 68 unit test files / 375 tests passed; 2 SEO browser tests passed; 5 public accessibility browser tests passed; typecheck passed; lint passed with 0 errors and 20 existing warnings; production build passed.
- Google Search Console and production crawler behavior remain unverified; this is runtime/static-head correctness, not proof of external indexing.
- No database or migration changes were required. Staging remains blocked under the existing migration decision.

## Batch 3 — Technical SEO completion

### Issue and root cause

Batch 2 had verified indexation controls but had not yet demonstrated that static prerendered category heads carried the same structured data as the React runtime, nor that titles, canonicals, social metadata, and structured data changed during client-side navigation. The repository did contain `public/robots.txt`, a sitemap index, dynamic product/storefront sitemap routes, and build-time category sitemap generation, but those delivery paths were not covered by a dedicated artifact test.

### Implementation

- Updated `buildDepartmentSeo()` to emit canonical `CollectionPage` and `BreadcrumbList` JSON-LD using the shared category URL helper.
- Reused that builder from `MarketplacePage` so prerendered and runtime category structured data share one source of truth.
- Added `src/test/technicalSeoArtifacts.test.ts` for `robots.txt`, sitemap index wiring, Vercel product/storefront rewrites, and build-time category sitemap generation.
- Added `e2e/technical-seo-navigation.spec.ts` covering homepage → marketplace → category → product client-side navigation, including title, canonical, `og:url`, robots, `CollectionPage`, `Product`, `Offer.url`, and breadcrumb assertions.
- Extended `src/test/pageSeoHead.test.ts` with static category structured-data parity coverage.

### Verification

- Full unit suite: 69 test files / 378 tests passed.
- Technical SEO artifact tests: passed.
- Client-side technical SEO navigation test: passed.
- Public accessibility suite: previously 5 tests passed with axe-core.
- Application and E2E TypeScript checks: passed.
- Production build: passed; 23 product heads and 17 public route heads prerendered.
- ESLint: 0 errors and 20 existing warnings.

### Remaining limits

- This verifies repository output and browser runtime behavior; Google Search Console, Rich Results Test, and production crawler observations remain external verification steps.
- The sitemap product and seller children are runtime endpoints; their live production response still depends on deployed environment configuration and database availability.
- No database, migration, production, payment, or infrastructure changes were made.

## Batch 4 — Product-detail quality hardening

### Scope

This batch stays on the existing buyer product-detail surface. It does not add
catalogue fields, change shipping policy data, run migrations, or access a
database. The existing product page already rendered saved category attributes,
seller-uploaded description images, and resolved shipping policy rows; this
batch made their presentation rules explicit and regression-tested.

### Changes

- Centralized low-stock presentation so a configured threshold is respected,
  `0` stock remains **Out of stock**, and a configured threshold of `0` can
  intentionally disable the low-stock label.
- Centralized description-image ordering and omitted blank image URLs.
- Added a product-title fallback alt label for seller description images when a
  seller did not save alt text; seller-provided alt text remains authoritative.
- Changed specification labels to semantic table row headers for screen-reader
  navigation.
- Updated the existing desktop/mobile product smoke test to assert the
  seller-detail image alt contract and preserve the no-horizontal-overflow
  check.

### Verification

- Focused product-detail tests: 9 passed.
- Full unit suite: 69 test files / 381 tests passed.
- TypeScript typecheck: passed.
- Product-detail Playwright smoke test: 2 passed (desktop and mobile).
- ESLint: 0 errors and the repository's existing 20 warnings.
- No database, migration, production, payment, or infrastructure changes were
  made.

### Remaining limits

- Live catalogue data determines which saved specifications and description
  images a particular product displays; this batch does not invent missing
  seller data.
- Shipping is still presented from the existing resolved policy row in the buy
  box; payment-time shipping quote correctness remains a separate blocked
  database/payment evidence track.

## Discovery and Deals — Phase 0 and Homepage Step 1

### Phase 0 contract audit

- Added `docs/DISCOVERY_AND_DEALS_PHASE_0_AUDIT.md`.
- Confirmed the combined catalogue RPC is the primary browser path and the
  legacy ID RPC remains a compatibility fallback with different pagination and
  filtering behavior.
- Confirmed local SQL definitions are expected-object evidence only; deployed
  RPC bodies, grants, and indexes remain unverified under the blocked migration
  track.
- Did not replace the fallback, change a database function, edit migrations, or
  claim deployed Flash Deal eligibility.

### Homepage Step 1 — three-column hero

- Added the existing `CategorySidebar` to the desktop homepage hero.
- Kept the existing `HeroSlider` and snapshot data source unchanged.
- Added truthful Flash Deals/New Arrivals and Join Tradibu promo shortcuts using
  existing routes; Flash Deals is shown only when the resolved feed contains
  products.
- Sidebar and promo tiles are hidden below the desktop breakpoint so mobile
  remains carousel-first.
- Added `src/test/homepageHeroLayout.test.ts` for the structural contract.

### Homepage Step 2 — Flash Deals countdown rail

- Replaced the homepage Flash Deals grid with the existing accessible
  `HorizontalScrollSection`.
- Preserved the database-provided deal list, product cards, discount values, and
  `flashDealEndAt` countdown behavior; no deal eligibility was reimplemented in
  the browser.
- Added visible rail arrows and dots while keeping the full Deals route at
  `/marketplace?sort=flash_deals`.
- Placed the rail before the category section in the homepage flow and kept the
  section conditional on a non-empty resolved Flash Deals feed.

### Homepage Step 3 and Step 4 — trust strip and category grid

- Verified the existing three-item trust/value strip remains directly below the
  hero and uses truthful seller, delivery, and returns language from the
  homepage translations.
- Converted the homepage category area to a responsive 2/4/6/8-column grid;
  it no longer requires horizontal scrolling on phones.
- Kept the populated-category gate, real category links, category artwork, and
  full department fallback unchanged.

### Homepage Step 5 - single category discovery hierarchy

- Removed the duplicate category pill rail above the hero after mobile review
  showed three competing category entry points.
- Kept the circular category discovery section below the hero as the single
  richer browsing moment, while the navbar retains the global category action.
- Hid horizontal scrollbar mechanics and tightened the mobile quick-link strip
  and trust row so the first viewport reads as header, hero, trust, browse.
- Verified the mobile composition at 390x844 and the desktop composition at
  1440x900; no database, migration, payment, or production changes were made.
- Corrected the light-mode accent contrast on the homepage labels after axe
  caught it; the 5-test public accessibility suite now passes, and Lighthouse
  reports 100 accessibility, 100 best practices, and 100 SEO on mobile.

### Homepage Step 6 - mobile discovery rails

- Changed homepage product previews to a single horizontal swipe rail on
  phone-sized viewports, with snap behavior and a partial next-card cue so the
  feed reads as intentionally browsable rather than as a compressed desktop
  grid.
- Preserved the desktop masonry presentation and the separate two-column grid
  contract on the full `/marketplace` results page.
- Kept the existing resolved product feeds, query behavior, product cards,
  loading path, empty path, and error path unchanged; no products were invented
  or padded for layout purposes.
- Verified the changed composition at 390x844 and 1440x900 and recorded the
  local rendered evidence in `test-results/homepage-mobile-rail-evidence.json`.
- Extracted the rail behavior into the dedicated `ProductRail` component named
  by the discovery PRD; `MasonryFeedGrid` now owns desktop masonry concerns while
  the full marketplace remains on its catalogue grid path.
- Rechecked the extracted component's loading and resolved states, preserving
  the existing screen-reader-hidden skeletons and priority loading behavior.
- Added the PRD's responsive/count regression matrix for 320, 375, 390, 768,
  and 1024px plus 0, 1, 5, 6, and 24-item feeds; the rail never pads with
  duplicate or invented products.

### Homepage Step 7 - broad mobile discovery grid

- Kept horizontal rails for genuinely curated modules such as Flash Deals,
  Best Sellers, and Trending.
- Changed the broad `Explore the market` module to a two-column mobile grid so
  shoppers can compare different products side by side instead of swiping
  through the entire broad feed.
- Verified the mobile result visually at 390x844; no horizontal page overflow.
- Focused regression tests: 29 passed; public Playwright + axe checks: 5
  passed; typecheck and production build passed.

### Category taxonomy and management batch

- Added `docs/CATEGORY_TAXONOMY_AND_MANAGEMENT_RESEARCH.md` with current 2026
  competitor evidence and the decision to keep Computers, Consumer Electronics,
  Phones & Tablets, Watches, and Smartwatches as distinct product contexts.
- Added protected `/admin/categories` management for category metadata,
  hierarchy, slugs, descriptions, images, ordering, activation and archival.
- Prevented circular parents and prevented archiving a parent with active child
  categories. Categories are never deleted from this surface.
- No arbitrary product-attribute schema editor was added: category-specific
  seller fields remain a separate migration-backed schema registry task.
- Category contract tests: 11 passed; typecheck and production build passed;
  lint has 0 errors and the repository's existing 20 warnings.

### Category schema-registry readiness batch

- Added a read-only `categorySchemaRegistry` projection over the existing
  code-level category and product-type definitions. It reports whether a
  category has a dedicated schema, a configured shared catalog schema, or no
  mapped schema.
- Added schema status and product-type counts to protected admin category
  management. Unknown categories are visibly marked for schema review rather
  than being presented as ready.
- Added a seller-side warning for unmapped categories without blocking the
  existing generic listing path. This preserves current behavior while making
  the risk explicit.
- No database migration, attribute-table change, staging setup, production
  query, or schema replay was performed. A persistent versioned schema registry
  still requires the blocked migration/staging evidence gate.

### Category artwork upload correction

- Replaced the admin category `Image URL` text field with a direct computer-file
  upload, preview, validation, progress state, and stored public image result.
- The flow uses the existing `product-images` storage path and existing upload
  policy model; it does not add a bucket, migration, or database column.
- This is a small workflow correction, not the next overall website milestone.
  The broader roadmap continues through catalogue discovery, buyer/seller/admin
  journeys, payment/inventory verification, accessibility, performance, SEO, and
  authenticated end-to-end QA.

### Buyer dashboard state correction

- Buyer KPI cards now reserve a loading state instead of briefly displaying
  zero-valued account totals before the protected summary query returns.
- Recent orders now have a stable loading skeleton and a useful first-order
  empty state with a direct marketplace action.
- Existing error and retry behavior remains unchanged; no order, payment, or
  database contract was modified.

### Buyer tracking journey correction

- Connected the tracking search button to the existing order-detail dialog and
  URL state. Exact order IDs and tracking numbers open the matching purchase;
  partial matches remain usable through the filtered result list.
- Added Enter-key submission, no-match feedback, and a retry/error state for
  tracking-history failures instead of presenting a failed query as an empty
  success state.
- The query remains buyer-scoped and bounded to the existing 100-order read;
  no order or tracking database contract changed.

### Seller onboarding media correction

- Removed the seller onboarding `Store logo URL` input so applicants are not
  asked to find and paste an image link.
- Kept legacy application logo values visible and preserved the existing RPC
  field for compatibility. New logo uploads remain in the authenticated Seller
  Store workflow, where the current storage path and seller-capable policy are
  designed for them.
- No new storage bucket or pre-approval upload policy was introduced while the
  migration/deployment evidence gate remains blocked.
