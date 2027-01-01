# Tradibu product attribute schema capability

## CAPABILITY

Administrators can define reviewed product types and product fields for any active category. Sellers can then create products one at a time or through the existing CSV import using those fields; buyers receive the resulting facts in product details and catalogue filters where a field is marked filterable.

## CONSTRAINTS

- Existing code-defined categories and saved products remain valid while persistent schemas are empty or unavailable.
- Draft and archived product types are never shown to sellers or public buyers.
- A category must remain inactive until its seller schema is reviewed.
- Every write using a persistent product type is validated again in the database trigger; browser validation and CSV preview are not security boundaries. Existing code-defined types remain on their current reviewed path for backward compatibility.
- Product facts remain seller-provided. The system does not invent product names, prices, specifications, images, or competitor content.
- Attribute keys are stable URL/database-safe identifiers. Labels, help text, options, units, and validation rules are admin-managed presentation metadata.
- Product values continue to be stored in the existing `products.variants.categoryAttributes` JSON object for backward compatibility. Normalizing those values into separate rows is a later, separately reviewed migration.
- “Unlimited fields” means administrators are not restricted to the original hard-coded electronics fields. It does not mean unbounded payloads: field values, option lists, and the aggregate JSON payload remain bounded for safety and performance.

## IMPLEMENTATION CONTRACT

- Actors: administrators manage category product types and fields; sellers fill active schemas; buyers read approved product facts; the database enforces active-schema required fields and type rules.
- States: a product type moves `draft -> active -> archived`; only `active` is seller/public visible. Existing seller product approval remains unchanged.
- Field types: text, long text, number, boolean, single select, multi-select, date, and URL.
- Interfaces: admin schema builder, seller single-product form, seller CSV/Excel template and validator, database product-write trigger, product details display, and catalogue filter metadata.
- Rollout: additive migration only. The migration file is created but must not be executed against production until the previously blocked migration evidence review is resolved and a disposable database has validated it.

## NON-GOALS

- No product seeding, competitor scraping, fake inventory, checkout changes, payment changes, or production database execution.
- No removal of the current category configuration or existing product URLs.
- No automatic category or field guessing from a seller's description.

## OPEN QUESTIONS

- Which new category/type definitions should Tradibu activate first is a merchandising decision; the implementation does not guess it.
- Production schema application remains blocked by the existing migration reconciliation decision.

## HANDOFF

The code path is ready for review and local testing. Apply the additive migration only in a clean disposable environment after migration-risk approval, then use the admin schema builder to create and review the first seller-facing definitions.
