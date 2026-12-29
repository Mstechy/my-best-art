# Tradibu Homepage Product Distribution Research

**Status:** Implemented guidance
**Scope:** Buyer-facing homepage discovery only
**Safety boundary:** No database, migration, production, payment, or staging changes

## Decision

Tradibu must not treat the homepage as a full catalogue printed into horizontal
slides. The homepage is a guided discovery surface. Each section needs one clear
shopping job, a bounded preview, a truthful label, and a `View all` destination
that opens the complete scoped result set.

The complete product catalogue remains a grid/list experience with search,
filters, stable sorting, and pagination. A homepage rail is a preview, not a
replacement for that experience.

## Competitive evidence

### Amazon

Amazon's current homepage model combines broad editorial/category cards with
grouped product modules. Its own description names trending products, new
releases, best sellers, deals, and topic-based groupings; the page uses horizontal
scrolling for some groups rather than presenting one undifferentiated catalogue
rail. The mobile experience observed during review included kitchen, beauty,
technology, toys, fashion, and fitness groupings—not electronics alone.

Source: [Amazon homepage redesign](https://www.aboutamazon.com/news/retail/amazon-homepage-redesign-features)

### Jumia

Jumia's Nigeria storefront places category discovery near the top, followed by
campaign/deal entry points and category-specific product modules such as large
screen TVs, mobile accessories, and groceries. Deal pages then provide the full
catalogue context with filters and result navigation. The important pattern is
progressive narrowing: department discovery first, then a relevant collection,
then the complete result page.

Source: [Jumia Nigeria](https://www.jumia.com.ng/)

### Konga

Konga's mobile storefront similarly uses category discovery, service/trust
messaging, campaign content, shortcut cards, and product modules. Product groups
are contextual rather than one giant mixed slider. The homepage helps a shopper
choose a direction; the catalogue page does the exhaustive work.

Source: [Konga](https://www.konga.com/)

### Independent UX research

Baymard's homepage research reports that shoppers use the homepage to infer the
range of a catalogue. It recommends showing meaningful breadth across product
types, while also finding that a carousel alone is insufficient because many
shoppers never see every slide. Its mobile-navigation research also finds that
product categories should be immediately visible rather than hidden under a
generic `Shop` layer.

Sources: [Baymard: homepage product breadth](https://baymard.com/research-articles/inferring-product-catalog-from-homepage),
[Baymard: product categories as mobile top-level navigation](https://baymard.com/research-articles/main-navigation-product-categories)

## Product-distribution rules for Tradibu

| Layer | Job | What belongs there | What must not happen |
| --- | --- | --- | --- |
| Department discovery | Choose a direction | Real, populated categories with counts and imagery | Empty departments or invented category tiles |
| Campaign hero | Explain the current editorial moment | Approved CMS collection with one clear CTA | A hero that pretends to be the catalogue |
| Flash Deals | Time-sensitive shopping | Active scheduled deals only; price, discount, expiry, stock | Ordinary products labelled as deals |
| Evidence-backed modules | Social proof | Best sellers with delivered units; trending with real events | Zero-signal products under ranking labels |
| Broad discovery preview | Show catalogue breadth | A small newest-first sample across live inventory; two-column grid on mobile | Endless pagination inside a horizontal rail |
| Full catalogue | Exhaustive shopping | Search, category, filters, stable sort, and cursor pagination | Randomized or duplicated result pages |

### Same category vs different categories

Products from the same category should be grouped only when the module has a
specific reason to exist—for example `Mobile accessories deals` or `Laptops for
work`. Products from different categories may appear in the broad discovery
preview, but the section must be labelled as broad discovery and remain short.

Tradibu's current homepage snapshot `FeedItem` contains product data and ranking
signals, but it does not provide a category identifier per item. Therefore the
frontend must not manufacture category-specific rails by filtering an unlabelled
mixed feed. A real category rail requires a category-scoped backend result or a
verified category relationship in the response.

## Implemented in this batch

- Flash Deals now uses the dedicated `MasonryFeedGrid`/`ProductRail` contract:
  mobile is a swipe preview, desktop keeps the existing masonry treatment.
- The broad `Explore the market` module uses a two-column mobile grid so shoppers
  can scan different products side by side. Only curated modules remain horizontal
  rails.
- Every homepage product section is capped at eight preview cards.
- The broad newest-first section no longer fetches additional catalogue pages from
  inside the homepage. Its `View all` link remains `/marketplace?sort=newest`.
- The broad section is labelled `Explore the market`, so it does not claim that a
  short preview is the complete catalogue.
- No fake products, duplicate padding, client-side category invention, or new
  database dependency was introduced.

## Next safe expansion

When Tradibu has enough inventory and the API can return category-scoped products,
add at most one or two high-value category modules per visit, chosen from real
inventory. Each module should contain:

1. a specific category title;
2. a stable category URL;
3. a small preview rail on mobile;
4. a complete category result page behind `View all`;
5. seller/category diversity checks after measurement, not arbitrary visual
   padding.

Until that contract exists, the current department circles plus evidence-backed
feeds are the honest structure for Tradibu's available catalogue.

## Verification contract

The homepage implementation must continue to pass these checks before another
product-distribution batch:

- no section renders when its evidence-backed source is empty;
- no homepage rail exceeds its deliberate preview limit;
- every `View all` link maps to a complete, matching result surface;
- mobile rails reveal overflow without auto-scrolling;
- category discovery contains only real populated categories;
- full catalogue pagination remains separate from homepage merchandising;
- 320px, 375px, 390px, 768px, 1024px, and desktop widths are checked visually;
- focused tests, type-check, lint, production build, and public browser QA are run.
