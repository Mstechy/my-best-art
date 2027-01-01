import { supabase } from "@/integrations/supabase/client";
import type { ProductUrlInput } from "@/lib/productUrls";

type SlugRow = { id: string; seo_slug: string | null };

// This cache is deliberately process-local. It avoids repeating the fallback
// read while a shopper moves between catalogue pages, but never becomes a
// source of truth for product identity or permissions.
const seoSlugCache = new Map<string, string | null>();

/**
 * Hydrate only the slugs missing from a public read-model response.
 *
 * The current RPCs already include `seo_slug` after the forward-only read-model
 * migration. Older linked projects can still return the same approved products
 * without that field, which made cards fall back to UUID URLs. This read-only
 * compatibility path keeps those cards crawlable without changing the database
 * or duplicating the full product query.
 */
export async function hydrateProductSeoSlugs<T extends ProductUrlInput>(products: T[]): Promise<T[]> {
  const missingIds = [...new Set(
    products
      .filter((product) => !product.seo_slug && !product.seoSlug && !seoSlugCache.has(product.id))
      .map((product) => product.id),
  )];

  if (missingIds.length > 0) {
    const { data, error } = await supabase
      .from("products")
      .select("id,seo_slug")
      .in("id", missingIds);

    if (!error) {
      const rows = (data ?? []) as unknown as SlugRow[];
      const returned = new Set<string>();
      rows.forEach((row) => {
        seoSlugCache.set(row.id, row.seo_slug || null);
        returned.add(row.id);
      });
      // Cache absent rows as null for this session so a stale RPC does not
      // trigger the same read on every catalogue render.
      missingIds.forEach((id) => {
        if (!returned.has(id)) seoSlugCache.set(id, null);
      });
    }
  }

  return products.map((product) => {
    if (product.seo_slug || product.seoSlug || !seoSlugCache.has(product.id)) return product;
    return { ...product, seo_slug: seoSlugCache.get(product.id) };
  });
}
