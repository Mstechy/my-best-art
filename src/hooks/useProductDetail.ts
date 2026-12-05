import { supabase } from "@/integrations/supabase/client";
import { useSupabaseQuery, supabaseKeys } from "./useSupabaseQuery";

// ── Types ────────────────────────────────────────────────────────────────
export interface Product {
  id: string;
  title: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  currency: string;
  stock_quantity: number;
  seller_id: string;
  category_id: string | null;
  brand: string | null;
  gtin: string | null;
  mpn: string | null;
  weight: string | null;
  dimensions: string | null;
  material: string | null;
  color: string | null;
  condition: string | null;
  warranty: string | null;
  warranty_period: string | null;
  shipping_info: string | null;
  ships_to: string[] | null;
  ship_from_location: string | null;
  processing_days_min: number | null;
  processing_days_max: number | null;
  delivery_days_min: number | null;
  delivery_days_max: number | null;
  key_features: string[] | null;
  tags: string[] | null;
  average_rating: number;
  review_count: number;
  show_sold_count: boolean | null;
  seo_slug: string | null;
  meta_description: string | null;
  low_stock_threshold: number | null;
  description_images: { url: string; alt: string | null; order: number }[] | null;
  variants: { sizes?: string[]; colors?: string[]; categoryAttributes?: Record<string, string> } | null;
  product_images: { id: string; image_url: string; is_primary: boolean; alt?: string | null }[];
}

export interface ProductDoc { id: string; url: string; label: string | null; }
export interface ProductVariant { id: string; option_values: Record<string, string>; price: number | null; stock_quantity: number; is_active: boolean; image_url: string | null; }
export interface SellerInfo { user_id: string; full_name: string | null; is_verified: boolean; avatar_url: string | null; }
export interface CategoryInfo { name: string; slug?: string | null; }
export interface ReviewData {
  id: string;
  buyer_id: string;
  reviewer_name: string;
  buyer_country: string | null;
  rating: number;
  title: string | null;
  comment: string | null;
  is_verified_purchase: boolean;
  created_at: string;
  photos: { url: string }[];
  seller_reply: string | null;
  pinned: boolean;
}
export interface KeywordItem { keyword: string; count: number; }
export interface SellerMarketplaceStats { avg_rating: number; total_reviews: number; total_sold: number; }

/**
 * A missing product and a failed product request are different buyer states.
 * Keep the distinction at the data boundary so the page never tells a buyer
 * that an existing listing was deleted just because Supabase was unavailable.
 */
export function isProductNotFoundError(error: unknown): boolean {
  const candidate = error as { code?: string; message?: string } | null | undefined;
  return candidate?.code === "PGRST116" || /no rows|not found/i.test(candidate?.message ?? "");
}

export const PRODUCT_DETAIL_COLUMNS = [
  "id", "title", "description", "price", "compare_at_price", "currency", "stock_quantity",
  "seller_id", "category_id", "brand", "gtin", "mpn", "weight", "dimensions", "material",
  "color", "condition", "warranty", "warranty_period", "shipping_info", "ships_to",
  "key_features", "tags", "average_rating", "review_count", "show_sold_count", "seo_slug",
  "meta_description", "variants",
  "description_images", "product_images(id,image_url,is_primary,sort_order,alt)",
].join(",");

/**
 * Coerce a raw Supabase products row into the Product shape.
 * DB rows can be missing/NULL for fields the generated types claim are
 * required (e.g. drafts or imported test data). Normalizing here keeps
 * every consumer of useProductDetailData safe from runtime crashes like
 * `undefined.toFixed()` / `undefined.length`.
 */
export function normalizeProduct(row: Record<string, unknown>): Product {
  const asArray = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
  const asNumber = (value: unknown, fallback = 0): number =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const asString = (value: unknown, fallback = ""): string =>
    typeof value === "string" ? value : fallback;

  const seenImageKeys = new Set<string>();
  const images = asArray<{ id: string; image_url: string; is_primary: boolean; alt?: string | null; sort_order?: number }>(row.product_images)
    .filter(img => img && typeof img.image_url === "string")
    .filter((img) => {
      const key = img.id || img.image_url.trim();
      if (seenImageKeys.has(key)) return false;
      seenImageKeys.add(key);
      return true;
    })
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  return {
    ...(row as unknown as Product),
    title: asString(row.title, "Untitled product"),
    description: (row.description as string | null) ?? null,
    price: asNumber(row.price),
    currency: asString(row.currency, "NGN"),
    stock_quantity: asNumber(row.stock_quantity),
    ships_to: row.ships_to == null ? null : asArray<string>(row.ships_to),
    ship_from_location: (row.ship_from_location as string | null) ?? null,
    processing_days_min: typeof row.processing_days_min === "number" ? row.processing_days_min : null,
    processing_days_max: typeof row.processing_days_max === "number" ? row.processing_days_max : null,
    delivery_days_min: typeof row.delivery_days_min === "number" ? row.delivery_days_min : null,
    delivery_days_max: typeof row.delivery_days_max === "number" ? row.delivery_days_max : null,
    average_rating: asNumber(row.average_rating),
    review_count: asNumber(row.review_count),
    key_features: row.key_features == null ? null : asArray<string>(row.key_features),
    tags: row.tags == null ? null : asArray<string>(row.tags),
    description_images: row.description_images == null ? null : asArray<Product["description_images"][number]>(row.description_images),
    variants: (row.variants as Product["variants"]) ?? null,
    product_images: images,
  };
}

// ── Individual hooks ─────────────────────────────────────────────────────

/** Fetch a public product by either its immutable ID or SEO slug. */
export function useProduct(idOrSlug: string | undefined) {
  return useSupabaseQuery(
    supabaseKeys.row("products", idOrSlug ?? ""),
    async () => {
      if (!idOrSlug) throw new Error("No product ID or slug");
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idOrSlug);
      const column = isUuid ? "id" : "seo_slug";
      const { data, error } = await supabase
        .from("products")
        .select(PRODUCT_DETAIL_COLUMNS)
        .eq(column, idOrSlug)
        .single();
      if (error) throw error;
      return normalizeProduct(data as unknown as Record<string, unknown>);
    },
    // A product route must fail into a recoverable state within the browser
    // smoke window. Do not spend a second full network timeout retrying the
    // blocking first-viewport request; the page already exposes an explicit
    // retry action and optional seller/variant queries remain independent.
    { enabled: !!idOrSlug, staleTime: 5 * 60 * 1000, retry: false },
  );
}

/** Fetch seller profile */
export function useProductSeller(sellerId: string | undefined) {
  return useSupabaseQuery(
    supabaseKeys.row("seller_profiles_public", sellerId ?? ""),
    async () => {
      if (!sellerId) throw new Error("No seller ID");
      const { data } = await supabase
        .from("seller_profiles_public")
        .select("user_id, full_name, is_verified, avatar_url")
        .eq("user_id", sellerId)
        .maybeSingle();

      // A public seller profile can be missing while the product remains a
      // valid approved listing (for example during seller onboarding or after
      // a profile cleanup). Product detail must not disappear because an
      // optional trust surface has no row.
      return (data as SellerInfo | null) ?? {
        user_id: sellerId,
        full_name: null,
        is_verified: false,
        avatar_url: null,
      };
    },
    { enabled: !!sellerId, staleTime: 10 * 60 * 1000 },
  );
}

/** Fetch category for a product */
export function useProductCategory(categoryId: string | undefined | null) {
  return useSupabaseQuery(
    supabaseKeys.row("categories", categoryId ?? ""),
    async () => {
      if (!categoryId) return null;
      const { data } = await supabase
        .from("categories")
        .select("name, slug")
        .eq("id", categoryId)
        .single();
      return data as CategoryInfo | null;
    },
    { enabled: !!categoryId, staleTime: 10 * 60 * 1000 },
  );
}

/** Fetch sold count for a product */
export function useProductSoldCount(productId: string | undefined) {
  return useSupabaseQuery(
    supabaseKeys.rpcWithArgs("product_sold_count", { id: productId ?? "" }),
    async () => {
      if (!productId) return 0;
      const { data } = await supabase.rpc("product_sold_count", { _product_id: productId });
      return Number(data ?? 0);
    },
    { enabled: !!productId, staleTime: 3 * 60 * 1000 },
  );
}

/** Fetch product documents (specs, manuals) */
export function useProductDocs(productId: string | undefined) {
  return useSupabaseQuery(
    [...supabaseKeys.table("product_documents"), productId ?? ""],
    async () => {
      if (!productId) return [] as ProductDoc[];
      const { data } = await supabase.from("product_documents").select("*").eq("product_id", productId);
      return (data ?? []) as ProductDoc[];
    },
    { enabled: !!productId, staleTime: 10 * 60 * 1000 },
  );
}

/** Fetch product variants */
export function useProductVariants(productId: string | undefined) {
  return useSupabaseQuery(
    [...supabaseKeys.table("product_variants"), productId ?? ""],
    async () => {
      if (!productId) return [] as ProductVariant[];
      const { data } = await supabase
        .from("product_variants")
        .select("id, option_values, price, stock_quantity, is_active, image_url")
        .eq("product_id", productId)
        .eq("is_active", true)
        .order("sort_order");
      return (data ?? []) as unknown as ProductVariant[];
    },
    { enabled: !!productId, staleTime: 5 * 60 * 1000 },
  );
}

/** Fetch seller follower count */
export function useSellerFollowerCount(sellerId: string | undefined) {
  return useSupabaseQuery(
    [...supabaseKeys.rpc("seller_follower_count"), sellerId ?? ""],
    async () => {
      if (!sellerId) return 0;
      const { count } = await supabase
        .from("store_follows")
        .select("id", { count: "exact", head: true })
        .eq("seller_id", sellerId);
      return count ?? 0;
    },
    { enabled: !!sellerId, staleTime: 5 * 60 * 1000 },
  );
}

/** Fetch all products by a seller (for avg rating + total sold) */
export function useSellerProducts(sellerId: string | undefined) {
  return useSupabaseQuery(
    [...supabaseKeys.table("products"), "seller", sellerId ?? ""],
    async () => {
      if (!sellerId) return [] as { id: string; average_rating: number; review_count: number }[];
      const { data } = await supabase
        .from("products")
        .select("id, average_rating, review_count")
        .eq("seller_id", sellerId);
      return (data ?? []) as { id: string; average_rating: number; review_count: number }[];
    },
    { enabled: !!sellerId, staleTime: 5 * 60 * 1000 },
  );
}

/** Aggregate seller total sold from order_items */
export function useSellerTotalSold(productIds: string[]) {
  return useSupabaseQuery(
    [...supabaseKeys.rpc("seller_total_sold"), ...productIds.sort()],
    async () => {
      if (productIds.length === 0) return 0;
      const { data } = await supabase
        .from("order_items")
        .select("quantity, orders!inner(status)")
        .in("product_id", productIds)
        .eq("orders.status", "delivered");
      return ((data ?? []) as { quantity: number }[]).reduce((s, r) => s + (r.quantity || 0), 0);
    },
    { enabled: productIds.length > 0, staleTime: 3 * 60 * 1000 },
  );
}

/** Fetch reviews for a product */
export function useProductReviews(productId: string | undefined) {
  return useSupabaseQuery(
    [...supabaseKeys.table("reviews"), productId ?? ""],
    async () => {
      if (!productId) return [] as ReviewData[];
      const { data } = await supabase
        .from("reviews")
        .select("id,buyer_id,rating,title,comment,created_at,is_verified_purchase")
        .eq("product_id", productId)
        .eq("is_approved", true)
        .order("created_at", { ascending: false })
        .range(0, 49);
      if (!data) return [];

      const list = data as unknown as { id: string; buyer_id: string; rating: number; title: string | null; comment: string | null; created_at: string; is_verified_purchase: boolean; subrating_communication: number | null; subrating_description: number | null; subrating_shipping: number | null }[];
      const buyerIds = [...new Set(list.map(r => r.buyer_id))];
      const reviewIds = list.map(r => r.id);

      const [{ data: profiles }, { data: photos }, { data: replies }, { data: pins }] = await Promise.all([
        buyerIds.length ? (supabase as any).from("buyer_profiles_public").select("user_id, full_name, country").in("user_id", buyerIds) : Promise.resolve({ data: [] }),
        supabase.from("review_photos").select("*").in("review_id", reviewIds),
        supabase.from("review_replies").select("*").in("review_id", reviewIds),
        supabase.from("review_pins").select("review_id").in("review_id", reviewIds),
      ]);

      const nameMap: Record<string, { name: string; country: string | null }> = {};
      (profiles || []).forEach((p: { user_id: string; full_name: string | null; country: string | null }) => { nameMap[p.user_id] = { name: p.full_name || "Buyer", country: p.country || null }; });
      const photoMap: Record<string, { url: string }[]> = {};
      (photos || []).forEach((p: { review_id: string; url: string }) => { (photoMap[p.review_id] ||= []).push({ url: p.url }); });
      const replyMap: Record<string, string> = {};
      (replies || []).forEach((r: { review_id: string; body: string }) => { replyMap[r.review_id] = r.body; });
      const pinSet = new Set((pins || []).map((p: { review_id: string }) => p.review_id));

      const mapped: ReviewData[] = list.map(r => ({
        id: r.id,
        buyer_id: r.buyer_id,
        reviewer_name: nameMap[r.buyer_id]?.name || "Buyer",
        buyer_country: nameMap[r.buyer_id]?.country || null,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        is_verified_purchase: r.is_verified_purchase,
        created_at: r.created_at,
        photos: photoMap[r.id] || [],
        seller_reply: replyMap[r.id] || null,
        pinned: pinSet.has(r.id),
      }));
      mapped.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
      return mapped;
    },
    { enabled: !!productId, staleTime: 2 * 60 * 1000 },
  );
}

/** Fetch review keywords */
export function useProductKeywords(productId: string | undefined) {
  return useSupabaseQuery(
    supabaseKeys.rpcWithArgs("product_review_keywords", { id: productId ?? "" }),
    async () => {
      if (!productId) return [] as KeywordItem[];
      const { data } = await supabase.rpc("product_review_keywords", { _product_id: productId });
      return (data ?? []) as KeywordItem[];
    },
    { enabled: !!productId, staleTime: 10 * 60 * 1000 },
  );
}

/** Check if current user can review this product */
export function useCanReview(productId: string | undefined, userId: string | undefined) {
  return useSupabaseQuery(
    [...supabaseKeys.rpc("can_review"), productId ?? "", userId ?? ""],
    async () => {
      if (!productId || !userId) return { canReview: false, alreadyReviewed: false };
      const { data: items } = await supabase.from("order_items").select("order_id").eq("product_id", productId);
      const oids = [...new Set((items || []).map((i: { order_id: string | null }) => i.order_id).filter(Boolean))];
      if (oids.length === 0) return { canReview: false, alreadyReviewed: false };
      const { data: delivered } = await supabase
        .from("orders").select("id").eq("buyer_id", userId).eq("status", "delivered").in("id", oids).limit(1).maybeSingle();
      const { data: existing } = await supabase
        .from("reviews").select("id").eq("product_id", productId).eq("buyer_id", userId).limit(1).maybeSingle();
      return { canReview: !!delivered, alreadyReviewed: !!existing };
    },
    { enabled: !!productId && !!userId, staleTime: 30 * 1000 }, // short TTL — state changes after user submits review
  );
}

// ── Composed hook ────────────────────────────────────────────────────────

export function useProductDetailData(productId: string | undefined) {
  const product = useProduct(productId);
  const sellerId = product.data?.seller_id;
  const categoryId = product.data?.category_id;

  const seller = useProductSeller(sellerId);
  const category = useProductCategory(categoryId);
  const soldCount = useProductSoldCount(productId);
  const docs = useProductDocs(productId);
  const variants = useProductVariants(productId);
  const sellerFollowerCount = useSellerFollowerCount(sellerId);
  const sellerStats = useSellerMarketplaceStats(sellerId);
  const reviews = useProductReviews(productId);
  const keywords = useProductKeywords(productId);

  const sellerAvgRating = sellerStats.data?.avg_rating ?? 0;

  // The first viewport only needs the product, seller identity and active SKU
  // data. Reviews, documents, keywords, seller metrics and category context are
  // secondary sections; keeping them out of this gate lets the buy surface
  // render while those sections resolve independently.
  // The product record is the blocking dependency for the first viewport.
  // Seller identity and SKU metadata are valuable secondary surfaces, but a
  // slow/failed optional query must not make a valid product look unavailable.
  const loading = product.isLoading;
  const error = product.error ?? null;
  const secondaryError = seller.error ?? variants.error ?? null;

  const retry = async () => {
    await Promise.all([product.refetch(), seller.refetch(), variants.refetch()]);
  };

  return {
    product,
    seller,
    category,
    soldCount,
    docs,
    variants,
    reviews,
    keywords,
    sellerFollowerCount,
    sellerAvgRating,
    sellerTotalSold: sellerStats.data?.total_sold ?? 0,
    error,
    secondaryError,
    retry,
    loading,
  };
}

/** Fetch seller trust totals from one server-side aggregate instead of loading every product and delivered order item into the browser. */
export function useSellerMarketplaceStats(sellerId: string | undefined) {
  return useSupabaseQuery(
    [...supabaseKeys.rpc("seller_marketplace_stats"), sellerId ?? ""],
    async () => {
      if (!sellerId) return { avg_rating: 0, total_reviews: 0, total_sold: 0 } as SellerMarketplaceStats;
      const { data, error } = await (supabase as any).rpc("seller_marketplace_stats", { p_seller_id: sellerId });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return { avg_rating: Number(row?.avg_rating ?? 0), total_reviews: Number(row?.total_reviews ?? 0), total_sold: Number(row?.total_sold ?? 0) } as SellerMarketplaceStats;
    },
    { enabled: !!sellerId, staleTime: 3 * 60 * 1000 },
  );
}
