import { useEffect } from "react";
import {
  buildPageTitle,
  buildProductDescription,
  buildProductJsonLd,
  PRODUCT_STRUCTURED_DATA_ID,
  type ProductSeoInput,
} from "@/lib/productSeo";
import { getProductPath, getProductUrl } from "@/lib/productUrls";
import { PAGE_STRUCTURED_DATA_ID } from "@/lib/htmlHead";
import { INDEXABLE_ROBOTS, NOINDEX_ROBOTS, robotsForPath } from "@/lib/seoRobots";

interface SEOProps {
  title?: string;
  description?: string;
  image?: string;
  imagePreload?: string | null;
  url?: string;
  type?: "website" | "product" | "organization";
  publishedTime?: string;
  modifiedTime?: string;
  structuredData?: Record<string, unknown>;
  /** Override the route policy for a genuine unavailable or private state. */
  indexable?: boolean;
}

const SITE_NAME = "Tradibu";
const SITE_URL = "https://www.tradibu.com";
const DEFAULT_DESCRIPTION = "Connecting buyers with independent sellers on Tradibu. Shop with secure Paystack payments and clear seller delivery and return terms.";
const DEFAULT_IMAGE = "/placeholder.svg";

/** Exported for reconciliation tests and other head writers. */
export { PAGE_STRUCTURED_DATA_ID } from "@/lib/htmlHead";

/**
 * The path currently being rendered.
 *
 * `window.location` rather than `useLocation()` so the hook keeps working
 * outside a router (the head tests render it bare) and so the value is read at
 * effect time, after React Router has already pushed the new history entry.
 */
function currentPath(): string {
  if (typeof window === "undefined") return "/";
  return window.location.pathname || "/";
}

export function useSEO({
  title,
  description = DEFAULT_DESCRIPTION,
  image = DEFAULT_IMAGE,
  imagePreload,
  url,
  type = "website",
  publishedTime,
  modifiedTime,
  structuredData,
  indexable,
}: SEOProps = {}) {
  useEffect(() => {
    const fullTitle = buildPageTitle(title);
    // An omitted `url` used to fall back to SITE_URL - the site ROOT - so any
    // page that forgot to pass one declared itself a duplicate of the homepage.
    // That single default is how a site with 27 URLs in its sitemap ended up
    // with a crawlable surface of one: every route handed Google the same
    // canonical, and Google believed it.
    //
    // Falling back to the path being rendered removes the whole failure mode.
    // Forgetting `url` now produces a SELF-referential canonical, which is at
    // worst a no-op and never a false duplicate claim.
    const absoluteUrl = new URL(url || currentPath(), SITE_URL).toString();
    const robots = indexable === undefined
      ? robotsForPath(new URL(absoluteUrl).pathname)
      : indexable ? INDEXABLE_ROBOTS : NOINDEX_ROBOTS;
    const absoluteImage = image.startsWith("http") ? image : new URL(image, SITE_URL).toString();
    const absolutePreload = imagePreload
      ? imagePreload.startsWith("http") ? imagePreload : new URL(imagePreload, SITE_URL).toString()
      : null;

    // Update document title
    document.title = fullTitle;

    // Update or create meta tags
    const setMeta = (name: string, content: string) => {
      let tag = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
      if (!tag) {
        tag = document.createElement("meta");
        tag.name = name;
        document.head.appendChild(tag);
      }
      tag.content = content;
    };

    const setProperty = (property: string, content: string) => {
      let tag = document.querySelector(`meta[property="${property}"]`) as HTMLMetaElement | null;
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute("property", property);
        document.head.appendChild(tag);
      }
      tag.content = content;
    };

    const setLink = (rel: string, href: string) => {
      let link = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement("link");
        link.rel = rel;
        document.head.appendChild(link);
      }
      link.href = href;
    };

    // Basic meta tags
    setMeta("description", description);
    setMeta("keywords", "marketplace, ecommerce, buy online, independent merchants, Paystack payments, buyer protection");
    setMeta("author", SITE_NAME);
    setMeta("robots", robots);

    // Open Graph
    setProperty("og:title", fullTitle);
    setProperty("og:description", description);
    setProperty("og:image", absoluteImage);
    setProperty("og:url", absoluteUrl);
    setProperty("og:type", type);
    setProperty("og:site_name", SITE_NAME);

    // Twitter Card
    setMeta("twitter:card", "summary_large_image");
    setMeta("twitter:title", fullTitle);
    setMeta("twitter:description", description);
    setMeta("twitter:image", absoluteImage);

    // Canonical URL
    setLink("canonical", absoluteUrl);

    const preloadId = "product-image-preload";
    let imagePreloadLink = document.getElementById(preloadId) as HTMLLinkElement | null;
    if (type === "product" && absolutePreload) {
      if (!imagePreloadLink) {
        imagePreloadLink = document.createElement("link");
        imagePreloadLink.id = preloadId;
        imagePreloadLink.rel = "preload";
        imagePreloadLink.as = "image";
        imagePreloadLink.fetchPriority = "high";
        imagePreloadLink.href = absolutePreload;
        document.head.appendChild(imagePreloadLink);
      } else {
        imagePreloadLink.href = absolutePreload;
      }
    } else {
      imagePreloadLink?.remove();
    }

    // Structured data
    // Two scripts are cleared, not one:
    //  - `page-structured-data` is ours from the previous render; removing it
    //    keeps repeated navigations from stacking.
    //  - `product-structured-data` is the node `injectProductHead` baked into
    //    prerendered product HTML. It is cleared on EVERY route, so a direct
    //    load of /product/<id> is replaced rather than doubled, and so leaving
    //    a product page does not strand a Product block beside the WebSite one
    //    written below.
    for (const id of [PAGE_STRUCTURED_DATA_ID, PRODUCT_STRUCTURED_DATA_ID]) {
      document.getElementById(id)?.remove();
    }

    // A graph is already a complete JSON-LD document. Do not add the generic
    // WebSite/Product fields beside it: that would leave a Product page with a
    // top-level `@type` and a second, unrelated `@graph`, which is harder for
    // validators and crawlers to interpret. Non-graph callers keep the legacy
    // single-node behavior.
    const schemaData: Record<string, unknown> = structuredData?.["@graph"]
      ? {
        "@context": structuredData["@context"] || "https://schema.org",
        ...structuredData,
      }
      : {
        "@context": "https://schema.org",
        "@type": type === "organization" ? "Organization" : "WebSite",
        name: title || SITE_NAME,
        description,
        ...(type === "product" && image ? { image: absoluteImage } : {}),
        ...(type === "organization" ? {
          url: absoluteUrl,
          logo: absoluteImage,
          sameAs: [
            "https://twitter.com/tradibu",
            "https://linkedin.com/company/tradibu",
          ],
        } : {}),
        ...(publishedTime ? { datePublished: publishedTime } : {}),
        ...(modifiedTime ? { dateModified: modifiedTime } : {}),
        ...structuredData,
      };

    const script = document.createElement("script");
    script.id = PAGE_STRUCTURED_DATA_ID;
    script.type = "application/ld+json";
    script.text = JSON.stringify(schemaData);
    document.head.appendChild(script);

    // Cleanup function
    return () => {
      document.title = SITE_NAME;
    };
  }, [title, description, image, imagePreload, url, type, publishedTime, modifiedTime, structuredData, indexable]);
}

/**
 * Convenience hook for product pages
 */
export function useProductSEO({
  productName,
  price,
  currency = "NGN",
  image,
  description,
  metaDescription,
  id,
  availability,
  rating,
  reviewCount,
  brand,
  gtin,
  mpn,
  condition,
  slug,
  indexable,
}: {
  productName: string;
  price: number;
  currency?: string;
  image?: string;
  description?: string;
  metaDescription?: string | null;
  id: string;
  availability?: "InStock" | "OutOfStock";
  rating?: number;
  reviewCount?: number;
  brand?: string | null;
  gtin?: string | null;
  mpn?: string | null;
  condition?: string | null;
  slug?: string | null;
  indexable?: boolean;
}) {
  // Price in the visitor's currency for the human-readable description is no
  // longer used here: `formatPrice` converts into whatever currency the visitor
  // selected, so a crawler would have been quoted an amount that contradicts
  // `offers.priceCurrency`. The shared builder prices in the listing currency.
  const seoInput: ProductSeoInput = {
    id,
    url: getProductUrl({ id, seo_slug: slug }, SITE_URL),
    productName,
    price,
    currency,
    image,
    imagePreload: image ?? null,
    description,
    metaDescription,
    availability,
    rating,
    reviewCount,
    brand,
    gtin,
    mpn,
    condition,
  };

  // Every value below comes from the shared builders, which
  // scripts/prerenderProductPages.ts also calls at build time. The HTML a
  // crawler fetches and the HTML it sees after running JavaScript are therefore
  // produced by one implementation instead of two that can drift.
  return useSEO({
    title: productName,
    description: buildProductDescription(seoInput),
    image: image || DEFAULT_IMAGE,
    imagePreload: seoInput.imagePreload,
    url: getProductPath({ id, seo_slug: slug }),
    type: "product",
    structuredData: buildProductJsonLd(seoInput),
    indexable,
  });
}
