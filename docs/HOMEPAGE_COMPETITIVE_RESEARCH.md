# Tradibu Homepage Competitive Research

Updated: 2026-12-29

## Decision

Tradibu should not present one electronics campaign as if it represents the
whole marketplace. The mobile homepage should expose a compact department
discovery moment before the campaign, then continue into the campaign, trust
signals, and real product feeds. The department moment must use only populated
categories from Tradibu's existing snapshot; empty departments must not be
invented to imitate larger competitors.

## What the competitors actually do

### Amazon

The live Amazon mobile homepage was inspected at 390px. It opened with a
horizontal set of broad editorial/category cards including kitchen, beauty,
technology, beauty deals, toys, and fashion, followed by grouped product
content. It was not an electronics-only hero. Amazon's own description of its
homepage redesign explicitly calls out personalized recommendations, trending
products, new releases, best sellers, deals, horizontal scrolling, and grouping
products by topic or interest: [Amazon's homepage redesign](https://www.aboutamazon.com/news/retail/amazon-homepage-redesign-features).
The live surface used for the inspection is [Amazon](https://www.amazon.com/).

### Jumia

The live Jumia Nigeria mobile homepage was inspected at 390px. Its hierarchy
was category navigation first (Official Store, Appliances, Phones & Tablets,
Health & Beauty, Home & Office, Electronics, Fashion, Supermarket, Computing,
Baby Products, and Gaming), then a campaign hero, shortcut cards, and Flash
Sales. Jumia's public homepage exposes multiple product modules, while its
Flash Sales page makes the category/deal relationship explicit across phones,
home, electronics, beauty, fashion, and groceries: [Jumia Nigeria](https://www.jumia.com.ng/),
[Jumia Flash Sales](https://www.jumia.com.ng/flash-sales/).

### Konga

The live Konga mobile homepage was inspected at 390px. It placed a category
strip before the campaign hero, then four compact service/deal shortcuts
(Verified Best Prices, KongaNow, Buy More. Save More, and Flash Sales Reloaded)
before product content. Konga's current app description also lists a broad
marketplace spanning electronics, phones, computing, fashion, groceries,
beauty, home, appliances, baby, office, gaming, sports, automotive, and health:
[Konga](https://www.konga.com/), [Konga App listing](https://apps.apple.com/ng/app/konga/id880918394).

## Tradibu comparison

Tradibu already has the honest building blocks: a CMS-managed campaign hero,
trust/value messaging, circular category links, real product feeds, and a
full-market fallback. The problem is hierarchy, not missing fake content:

- The mobile quick links are useful global actions, but they are not a visible
  department preview.
- The electronics campaign appears before the only visual department discovery
  block, so the first impression is narrower than the actual marketplace model.
- The circle treatment is ownable and should remain; replacing it with generic
  competitor cards would remove a useful Tradibu detail.
- Tradibu currently has only populated Electronics, Computers, and Watches in
  the inspected data. Showing Fashion, Beauty, or Home as active destinations
  without inventory would be misleading.

## Implemented response

- On phone-sized viewports, the existing circular category discovery becomes a
  compact horizontal rail before the campaign hero. A partial next circle is a
  deliberate browse cue, matching the successful mobile discovery pattern seen
  in the competitors without copying their branding.
- The rail remains backed by `populatedCategories`; it does not add categories,
  products, counts, or placeholder campaigns.
- The hero remains campaign-led and keeps its truthful electronics copy when
  that is the active CMS campaign.
- The hero and trust strip remain first on desktop, where the existing
  editorial split composition and category sidebar pattern are appropriate.
- Product rails, marketplace grids, SEO, database contracts, and migration
  status are unchanged.

## Research limits

Competitor homepages are dynamic, personalized, campaign-driven surfaces. The
observations above describe the live mobile states inspected on 2026-12-29, not
permanent guarantees about their layouts. The research informs hierarchy and
interaction patterns; it does not justify copying proprietary ranking logic,
assets, or campaign content.
