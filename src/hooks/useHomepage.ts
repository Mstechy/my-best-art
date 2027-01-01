import { useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSupabaseQuery, supabaseKeys } from "./useSupabaseQuery";
import { fetchHeroCollections } from "@/lib/collectionResolver";
import type { EnhancedCollection } from "@/lib/collectionResolver";
import { hydrateProductSeoSlugs } from "@/lib/productSeoSlugHydration";
import {
  HERO_COLLECTIONS_CHANGED_EVENT,
  HERO_COLLECTIONS_CHANGED_STORAGE_KEY,
} from "@/lib/heroRefresh";

// ── Types ────────────────────────────────────────────────────────────────
export type ProductImageRow = {
  image_url: string;
  is_primary: boolean;
  /** 320px WebP derivative; NULL for images uploaded before responsive cards. */
  card_small_url?: string | null;
  /**
   * Intrinsic size of the original upload, used to reserve a masonry tile's height
   * before the file loads. NULL for rows written before the dimensions were
   * captured, which the card renders as 1:1 rather than as a guess.
   */
  image_width?: number | null;
  image_height?: number | null;
};

export type Product = { id: string; seo_slug?: string | null; title: string; price: number; compare_at_price: number | null; currency: string; seller_id: string; stock_quantity: number; average_rating: number; review_count: number; ships_to: string[] | null; flash_deal_end_at: string | null; created_at: string; product_images: ProductImageRow[] };
export type Category = { id: string; name: string; slug: string; icon?: string; parent_id?: string | null; image_url?: string | null; description?: string | null; is_active?: boolean | null };
export type Seller = { full_name: string | null; is_verified: boolean };
export type FeedItem = Product & { sold_count: number; trend_score: number };
export type FeedName = "flash_deals" | "best_sellers" | "new_arrivals" | "trending" | "recommended";
const SNAPSHOT_FEED_NAMES: FeedName[] = ["flash_deals", "best_sellers", "new_arrivals", "trending"];

// Homepage sections, defined by translation key rather than by literal text so a French
// visitor sees French headings. Only evidence-based sections are listed first: Best
// Sellers needs delivered units, Trending needs real visits, Flash Deals needs a live
// deal. The final "All products" entry is the catch-all - it lists every approved
// product that no section claimed, newest first and uncapped, so nothing is ever
// hidden from a shopper. A "Discover More" section was removed because with a young
// catalogue every rating is 0, so it was only ever the leftovers under a heading that
// told a shopper nothing.
export const FEEDS: { key: FeedName; titleKey: string; subtitleKey: string; href: string; emptyKey: string }[] = [
  { key: "best_sellers", titleKey: "home.bestSellers", subtitleKey: "home.bestSellersSubtitle", href: "/marketplace?sort=best_sellers", emptyKey: "home.bestSellersEmpty" },
  { key: "trending", titleKey: "home.trending", subtitleKey: "home.trendingSubtitle", href: "/marketplace?sort=trending", emptyKey: "home.trendingEmpty" },
  { key: "new_arrivals", titleKey: "home.exploreMarket", subtitleKey: "home.exploreMarketSubtitle", href: "/marketplace?sort=newest", emptyKey: "home.allProductsEmpty" },
];

// ── Individual hooks (each is independently cached by React Query) ───────

/** Hero collections (campaign slides) */
export function useHeroCollections() {
  const queryClient = useQueryClient();
  const query = useSupabaseQuery(
    supabaseKeys.rpc("hero_collections"),
    async () => {
      const result = await fetchHeroCollections();
      return result as EnhancedCollection[];
    },
    { staleTime: 60 * 1000, refetchOnWindowFocus: true, refetchOnMount: true, retry: 1 },
  );

  useEffect(() => {
    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: supabaseKeys.rpc("hero_collections") });
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === HERO_COLLECTIONS_CHANGED_STORAGE_KEY) invalidate();
    };

    window.addEventListener(HERO_COLLECTIONS_CHANGED_EVENT, invalidate);
    window.addEventListener("storage", onStorage);
    const refreshTimer = window.setInterval(invalidate, 60 * 1000);
    return () => {
      window.removeEventListener(HERO_COLLECTIONS_CHANGED_EVENT, invalidate);
      window.removeEventListener("storage", onStorage);
      window.clearInterval(refreshTimer);
    };
  }, [queryClient]);

  return query;
}

/** Categories with their product counts */
export function useHomepageCategories() {
  return useSupabaseQuery(
    supabaseKeys.rpc("homepage_categories"),
    async () => {
      const [categoriesRes, countsRes] = await Promise.all([
        (supabase as any).from("categories").select("id,name,slug,icon,parent_id,image_url,description,is_active").order("sort_order"),
        (supabase as any).rpc("homepage_category_counts"),
      ]);
      if (categoriesRes.error) throw categoriesRes.error;
      if (countsRes.error) throw countsRes.error;
      const categories = ((categoriesRes.data ?? []) as Category[]).filter((category) => category.is_active !== false);
      const counts = Object.fromEntries(
        ((countsRes.data ?? []) as any[]).map((row: any) => [row.category_id, Number(row.product_count)])
      );

      // Use a category's managed artwork first. Seeded departments may not have an
      // image yet, so the homepage falls back to a real approved product image.
      // Only the first visible department shortcuts need artwork; querying a few
      // products per shortcut avoids a global catalogue scan and still guarantees
      // that a later department (for example Watches) cannot lose its image merely
      // because an earlier department has many products.
      const populatedIds = categories.filter((category) => (counts[category.id] ?? 0) > 0).map((category) => category.id);
      const shortcutIds = populatedIds.slice(0, 6);
      const imageByCategory: Record<string, string> = Object.fromEntries(
        categories
          .filter((category) => shortcutIds.includes(category.id) && typeof category.image_url === "string" && category.image_url.trim())
          .map((category) => [category.id, category.image_url!.trim()]),
      );

      const missingShortcutIds = shortcutIds.filter((categoryId) => !imageByCategory[categoryId]);
      if (missingShortcutIds.length > 0) {
        const productResults = await Promise.all(
          missingShortcutIds.map(async (categoryId) => {
            const { data: products } = await supabase
              .from("products")
              .select("category_id, product_images(image_url, card_small_url, is_primary, sort_order)")
              .eq("category_id", categoryId)
              .eq("status", "active")
              .eq("is_approved", true)
              .order("created_at", { ascending: false })
              .limit(4);
            return products ?? [];
          }),
        );

        for (const products of productResults) {
          for (const product of products as any[]) {
            const image = product?.product_images
              ?.slice()
              .sort((a: any, b: any) => Number(b.is_primary) - Number(a.is_primary) || Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
              .find((item: any) => typeof item?.image_url === "string" && item.image_url.trim());
            const imageUrl = image?.card_small_url || image?.image_url;
            if (product?.category_id && imageUrl) {
              imageByCategory[product.category_id] = imageUrl;
              break;
            }
          }
        }
      }

      return { categories, counts, imageByCategory };
    },
    { staleTime: 5 * 60 * 1000 },
  );
}

/**
 * Departments that actually have approved stock. The catalogue is pre-seeded with 26
 * departments so it can grow, which means most of them are empty until sellers list
 * in them. Navigation (header dropdown, category sidebar) must only offer departments a
 * shopper can actually buy from; the bare categories entry opens marketplace discovery,
 * while live department routes remain available at /categories/:slug.
 */
export function usePopulatedCategories() {
  const { data } = useHomepageCategories();
  return useMemo(
    () => (data?.categories ?? []).filter((category) => (data?.counts?.[category.id] ?? 0) > 0),
    [data],
  );
}

/** Lightweight category read model for catalogue navigation. */
export function useMarketplaceCategories() {
  return useSupabaseQuery(
    supabaseKeys.rpc("marketplace_categories"),
    async () => {
      const [categoriesRes, countsRes] = await Promise.all([
        (supabase as any).from("categories").select("id,name,slug,icon,parent_id,image_url,description,is_active").order("sort_order"),
        (supabase as any).rpc("homepage_category_counts"),
      ]);
      if (categoriesRes.error) throw categoriesRes.error;
      if (countsRes.error) throw countsRes.error;
      const counts = Object.fromEntries(
        ((countsRes.data ?? []) as any[]).map((row: any) => [row.category_id, Number(row.product_count)]),
      ) as Record<string, number>;
      const categories = ((categoriesRes.data ?? []) as Category[]).filter((category) => category.is_active !== false);
      const populatedIds = categories
        .filter((category) => (counts[category.id] ?? 0) > 0)
        .map((category) => category.id);
      const imageByCategory: Record<string, string> = Object.fromEntries(
        categories
          .filter((category) => populatedIds.includes(category.id) && typeof category.image_url === "string" && category.image_url.trim())
          .map((category) => [category.id, category.image_url!.trim()]),
      );

      // A department tile should show the catalogue, not a generic icon. When
      // admins have not uploaded category artwork yet, use one real approved
      // listing image for each populated department. The per-category limit
      // prevents a large department from starving smaller ones such as Watches.
      const missingImageIds = populatedIds.filter((categoryId) => !imageByCategory[categoryId]);
      if (missingImageIds.length > 0) {
        const productResults = await Promise.all(
          missingImageIds.map(async (categoryId) => {
            const { data: products } = await supabase
              .from("products")
              .select("category_id, product_images(image_url, card_small_url, is_primary, sort_order)")
              .eq("category_id", categoryId)
              .eq("status", "active")
              .eq("is_approved", true)
              .order("created_at", { ascending: false })
              .limit(4);
            return products ?? [];
          }),
        );

        productResults.forEach((products) => {
          for (const product of products as any[]) {
            const image = product?.product_images
              ?.slice()
              .sort((a: any, b: any) => Number(b.is_primary) - Number(a.is_primary) || Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
              .find((item: any) => typeof item?.image_url === "string" && item.image_url.trim());
            const imageUrl = image?.card_small_url || image?.image_url;
            if (product?.category_id && imageUrl) {
              imageByCategory[product.category_id] = imageUrl;
              break;
            }
          }
        });
      }

      return { categories, counts, imageByCategory };
    },
    { staleTime: 5 * 60 * 1000 },
  );
}


/** Hydrated homepage read model for future high-traffic deployments. */
export function useHomepageSnapshot() {
  return useSupabaseQuery(
    supabaseKeys.rpcWithArgs("homepage_snapshot", { limit: 24 }),
    async () => {
      const { data, error } = await (supabase as any).rpc("homepage_snapshot", { p_limit: 24 });
      if (error) throw error;
      const snapshot = (data ?? {}) as Record<string, any[]>;
      const allProducts = Object.values(snapshot).flat().filter((item) => item?.id) as Product[];
      const hydrated = await hydrateProductSeoSlugs(allProducts);
      const byId = new Map(hydrated.map((product) => [product.id, product]));
      return Object.fromEntries(
        Object.entries(snapshot).map(([section, items]) => [
          section,
          items.map((item) => byId.get(item?.id) ?? item),
        ]),
      ) as Record<string, any[]>;
    },
    { staleTime: 3 * 60 * 1000 },
  );
}

/** Homepage composition backed by the hydrated snapshot. */
export function useHomepageSnapshotData() {
  const hero = useHeroCollections();
  const categories = useHomepageCategories();
  const snapshot = useHomepageSnapshot();
  const { feeds, sellers } = useMemo(() => {
    const seen = new Set<string>();
    const sellerMap = new Map<string, Seller>();
    const result = Object.fromEntries(SNAPSHOT_FEED_NAMES.map((name) => {
      const items = (snapshot.data && Array.isArray(snapshot.data[name]) ? snapshot.data[name] : [])
        // Keep the UI truthful if an older snapshot function is still deployed
        // while migrations are rolling out. The database is authoritative, but a
        // client-side guard prevents a legacy response from labeling zero-signal
        // products as Best Sellers, Trending, or Flash Deals.
        .filter((item: any) => {
          if (name === "best_sellers") return Number(item?.sold_count ?? 0) > 0;
          if (name === "trending") return Number(item?.trend_score ?? 0) > 0;
          if (name === "flash_deals") {
            return item?.flash_deal_status === "active"
              && Boolean(item?.flash_deal_start_at)
              && Boolean(item?.flash_deal_end_at)
              && Date.now() >= new Date(item.flash_deal_start_at).getTime()
              && Date.now() <= new Date(item.flash_deal_end_at).getTime();
          }
          return true;
        })
        .filter((item: any) => item?.id && !seen.has(item.id))
        .map((item: any) => {
          seen.add(item.id);
          if (item.seller_id && item.seller) sellerMap.set(item.seller_id, { full_name: item.seller.full_name ?? null, is_verified: !!item.seller.is_verified });
          return item as FeedItem;
        });
      return [name, items.slice(0, name === "new_arrivals" ? 24 : 10)];
    })) as Record<FeedName, FeedItem[]>;
    return { feeds: result, sellers: sellerMap };
  }, [snapshot.data]);

  const retrySnapshot = async () => {
    await Promise.all([hero.refetch(), snapshot.refetch(), categories.refetch()]);
  };

  return {
    heroSlides: hero.data ?? [],
    heroLoading: hero.isLoading,
    // The launch shell should stay in place until the hero request has either
    // produced slides or settled with an error. This prevents a bundled hero
    // from flashing briefly before CMS content replaces it.
    heroReady: !hero.isLoading,
    heroFetching: hero.isFetching,
    heroError: hero.error,
    categories: categories.data?.categories ?? [],
    counts: categories.data?.counts ?? {},
    categoryImages: categories.data?.imageByCategory ?? {},
    feeds,
    sellers,
    snapshotError: snapshot.error ?? categories.error,
    retrySnapshot,
    snapshotFetching: snapshot.isFetching || categories.isFetching,
    loading: categories.isLoading || snapshot.isLoading,
  };
}
