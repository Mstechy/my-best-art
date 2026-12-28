# Discovery and Deals — Phase 0 Contract Audit

Updated: 2026-12-29

## Decision

The static repository audit is complete. The homepage’s existing snapshot feeds
and category read model are safe inputs for a presentation-only hero change. The
full Deals/RPC consolidation is **not approved from static evidence alone**.
No database connection, migration replay, catalog write, or production change was
performed.

## Current catalogue request paths

`src/pages/MarketplacePage.tsx` uses `search_products_combined` as its primary
catalogue request. The request passes search, category, country, price, rating,
stock, condition, category attributes, product type, sort, page size, cursor
fields, and the deterministic random seed. The response contains product rows
and `has_more`, so the normal path does not need a second product hydration
query.

The same file retains `search_marketplace_product_ids` as a compatibility
fallback when the combined RPC returns an error. That fallback is materially
different: it returns IDs, then the browser selects `products` and
`product_images`, applies some attribute/product-type filtering locally, and
uses a weaker `hasMore` approximation. Removing it or declaring the two paths
equivalent would be unsafe while the deployed schema is unverified.

## Cursor contract findings

The combined RPC’s local migration definitions use the existing three cursor
values (`relevance`, `created_at`, and `id`) and calculate `relevance` from the
active sort. The browser stores those values in `CatalogueCursor` and resets the
cursor when the catalogue cache key changes.

The cursor is not currently a serialized, versioned payload containing the sort
name. That means the repository does not yet have an explicit contract that can
reject a cursor produced for one sort being used with another sort. A future
cursor change must include at least:

```text
{ version, sort, key, createdAt, id }
```

and must be rejected when `sort` or `version` does not match the active request.
That change should be coordinated with the deployed RPC definition; it should
not be implemented by changing migration files in this blocked track.

## Eligibility and index evidence

The local SQL definitions consistently show `status = 'active'` and
`is_approved = true` in the main catalogue predicates. The local migration set
also defines or references search-document, category-attribute, shipping, and
sort-related indexes. These are **expected local definitions**, not verified
deployed objects. The migration reconciliation reports explicitly say that
absence from linked history does not prove absence from the live database.

The local migration history also contains multiple later replacements of
`search_products_combined`, including product-type filtering and explicit
Flash Deal eligibility. Therefore a local file read cannot establish which
function body, grant, or index is deployed.

## Safe implementation boundary

Approved in this batch:

- Use the existing populated category read model for the homepage hero sidebar.
- Keep the existing `HeroSlider` and snapshot feeds as the only hero data source.
- Link promo tiles only to existing catalogue/auth routes.
- Hide the sidebar and promo tiles below the desktop breakpoint so mobile keeps
  the carousel-first experience.

Not approved in this batch:

- Replacing the compatibility fallback.
- Replaying or editing migrations.
- Adding a new RPC or changing database function signatures.
- Claiming that `sort=flash_deals` has been verified against the deployed schema.

## Next gate

Before implementing the full Deals path, obtain separately approved read-only
catalog evidence for the deployed function signatures, active/approved
eligibility, Flash Deal predicate, grants, and relevant indexes. Then add a
versioned cursor contract and test the inactive, expired, unavailable, and valid
deal cases against an isolated approved environment.
