# Tradibu Category Taxonomy and Management Research

**Generated:** 2026-12-29
**Status:** Decision recorded; category-management surface implemented
**Scope:** Marketplace taxonomy, product classification, and admin category setup
**Safety boundary:** No migration replay, production database write, staging setup, or category data mutation was performed

## Executive decision

Tradibu should **not** merge Computers, Watches, and every other technology-related
product into one customer-facing `Electronics` category.

They may be grouped under a navigation theme such as `Technology`, but they should
remain distinct categories or child departments because the buyer intent, required
attributes, filters, SEO language, and product-comparison logic are different.

- `Computers & Office`: laptops, desktops, monitors, components, networking,
  printers and office equipment.
- `Consumer Electronics`: audio, cameras, televisions, smart-home devices and
  general electronics accessories.
- `Phones & Tablets`: mobile phones, tablets and phone/tablet accessories.
- `Watches`: traditional watches and watch accessories.
- `Wearables / Smartwatches`: electronic devices with operating-system,
  connectivity, battery and compatibility attributes.

The same principle applies to fashion: use a `Fashion & Accessories` navigation
group with distinct Clothing, Shoes, Bags, Jewelry and traditional Watches
departments when the inventory supports them. Do not force different product
types into one category simply because they appear in the same promotional
collection.

## 2026 competitive evidence

### Amazon

Amazon's seller taxonomy distinguishes Computers from Consumer Electronics. Its
Computers definition includes laptops, desktops, tablets, e-book readers and
computer components, while Consumer Electronics includes phones, cameras,
speakers, printers and smart watches but explicitly excludes computer systems,
tablets and laptops. Amazon also treats traditional Watches separately and says
smart watches themselves belong to Consumer Electronics.

Sources: [Amazon Computers and Consumer Electronics category definitions](https://sellercentral.amazon.com/help/hub/reference/external/GFD6HLGAEZC9VBGJ?locale=en-),
[Amazon Watches category definition](https://sellercentral-europe.amazon.com/help/hub/reference/external/GFD6HLGAEZC9VBGJ),
[Amazon consumer-electronics style guide](https://sellercentral.amazon.com/gp/help/external/200288470)

### Jumia Nigeria

Jumia's current category navigation keeps `Computing`, `Electronics`, `Phones &
Tablets`, `Watches`, Fashion, Home and other departments as separate shopping
destinations. This is a useful local-market reference for Tradibu because it
matches the breadth and buyer context of the Nigerian marketplace rather than
copying an electronics-only launch.

Source: [Jumia Nigeria official stores and categories](https://www.jumia.com.ng/mlp-official-stores/)

### eBay

eBay's category hierarchy also separates `Computers/Tablets & Networking`,
`Consumer Electronics`, `Cell Phones & Accessories`, and `Jewelry & Watches`.
Its public category list shows more granular leaf categories such as Laptops &
Netbooks, Computer Components & Parts, Smart Watches, Portable Audio and TV,
Video & Home Audio.

Sources: [eBay category list](https://export.ebay.com/documents/161/eBay-Block-category-list.pdf),
[eBay category browsing example](https://www.ebay.com/str/mobilephonesparesandaccessories)

## Platform and feed standards

Google separates a store's own `product_type` hierarchy from its standardized
`google_product_category`. A store can define its own breadcrumb structure, but
Google expects the product type to be consistent and granular, such as
`Apparel & Accessories > Clothing > Outerwear > Coats & Jackets`.

Sources: [Google product type](https://support.google.com/merchants/answer/6324406),
[Google product category](https://support.google.com/merchants/answer/6324436),
[Google product-data optimization guidance](https://support.google.com/merchants/answer/7380908)

Shopify's current taxonomy follows the same separation: one standard product
category, one custom product type, and category-specific attributes/metafields.
That pattern is the right long-term model for Tradibu: the category tree controls
discovery, while a product-type schema controls the fields needed to compare a
specific kind of product.

Source: [Shopify Standard Product Taxonomy](https://help.shopify.com/en/manual/products/details/product-category)

## Tradibu's current state

The repository currently has:

- a `categories` table with `parent_id`, `description`, `image_url`, `is_active`,
  and `sort_order` support in the migration history;
- products assigned to one `category_id`;
- category-specific seller fields held in the code-level `categoryConfig` and
  saved in `variants.categoryAttributes`;
- `Computers`, `Watches`, `Phones & Accessories`, and many other rows seeded as
  separate categories, but with limited parent assignments;
- an admin navigation with no dedicated category-management page;
- a seller form that falls back to a general product configuration when a newly
  created category has no matching schema alias.

The category tree is therefore capable of hierarchy, but the operational workflow
for creating and reviewing categories is missing. Creating a new category without
an attribute schema would make the route exist while giving sellers weak listing
fields and buyers weak filters. That must remain visible as a limitation rather
than being presented as complete category support.

## Proposed Tradibu hierarchy

This is a navigation and data-ownership proposal, not a request to mutate the
linked database immediately:

```text
Technology
├── Phones & Tablets
│   ├── Mobile Phones
│   ├── Tablets
│   └── Phone & Tablet Accessories
├── Computers & Office
│   ├── Laptops
│   ├── Desktops & Workstations
│   ├── Monitors
│   ├── Computer Components
│   ├── Networking
│   └── Printers & Office Equipment
├── Consumer Electronics
│   ├── Audio
│   ├── Cameras
│   ├── TVs & Home Entertainment
│   ├── Smart Home
│   └── Electronics Accessories
└── Wearables
    └── Smartwatches & Fitness Trackers

Fashion & Accessories
├── Clothing
├── Shoes
├── Bags
├── Jewelry
└── Traditional Watches
```

The mobile homepage may feature leaf categories such as Laptops, Mobile Phones,
Watches or Sneakers when they have approved inventory. The full navigation can
show the parent groups. Empty categories remain inactive or `Coming soon`.

## Manual category creation workflow

The admin workflow should be:

1. Create a category in draft/inactive state with name, slug, parent, image,
   description and sort order.
2. Choose an existing product-schema template, or submit a schema request before
   publishing. A new leaf without a suitable schema must not silently inherit
   phone, laptop or watch fields.
3. Preview the breadcrumb, public URL, seller category label and buyer filter
   destination.
4. Validate unique slug, no circular parent, a maximum of four levels, and no
   reserved route collision.
5. Publish only after at least one complete seller form path and one buyer
   category path have been tested.
6. Archive instead of deleting. Reclassification of existing products must be an
   explicit, audited operation; it must not happen because a category is renamed.

The category-management page added in this batch covers the reversible basics:
create, edit, activate/deactivate, parent assignment, slug, description, image
URL and ordering. It deliberately does not claim to create arbitrary attribute
schemas yet.

## Category/schema rules

- A category is a navigation and ownership node.
- A product type is a specific sellable kind of product.
- Attributes belong to the product type, not to every broad department.
- Variants hold values that change price, stock, or selection (for example size,
  colour, storage); descriptive attributes remain product facts.
- One product has one primary category for search, SEO and reporting. Collections,
  tags and merchandising rules can provide additional discovery without creating
  ambiguous category ownership.
- Smartwatches and traditional watches must not share one schema merely because
  both contain the word “watch”.
- A category with no approved inventory should not be promoted on the homepage.

## Next implementation gate

The next safe technical batch after category CRUD is a schema registry for
category/product types: versioned field definitions, required fields, filterable
fields, display labels, and migration-safe versioning. It requires a reviewed
database migration and disposable staging verification because it affects seller
submission, buyer filters, CSV import, search, Google Merchant output and existing
JSON attributes.

No such migration is being created or executed in this batch.
