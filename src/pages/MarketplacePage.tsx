import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useParams, useSearchParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertCircle, Menu, Package } from "lucide-react";
import FlashDealCountdown from "@/components/FlashDealCountdown";
import AnimatedSection from "@/components/AnimatedSection";
import MarketplaceNavbar from "@/components/MarketplaceNavbar";
import CartDrawer from "@/components/CartDrawer";
import SiteFooter from "@/components/SiteFooter";
import CategorySidebar, { CategoryIcon } from "@/components/CategorySidebar";
import RegionalPreferences from "@/components/RegionalPreferences";
import { BottomTabBar } from "@/components/ui/BottomTabBar";
import { Container } from "@/components/ui/Container";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useCart } from "@/hooks/useCart";
import { useWishlist } from "@/hooks/useWishlist";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/hooks/useCurrency";
import { useCachedFetch, cacheKeyFor } from "@/hooks/useCachedFetch";
import { useSEO } from "@/hooks/useSEO";
import { useMarketplaceCategories } from "@/hooks/useHomepage";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { countryName } from "@/lib/countries";
import { findCategoryConfig, getCategoryAttributes, getProductType, getProductVideos } from "@/lib/categoryConfig";
import MarketplaceFilters, { MarketplaceFiltersPanel } from "@/components/MarketplaceFilters";
import { countActive, defaultFilters, type MarketplaceFiltersState } from "@/components/marketplaceFiltersState";
import { ProductCard } from "@/components/product/ProductCard";
import { trackProductDiscovery } from "@/lib/productDiscovery";
import { trackGA4Event } from "@/lib/marketingAnalytics";
import { dedupeProducts, filterProductsByCategory, getCategoryTreeIds, isMarketplaceSort, shouldShowInitialCatalogueSkeleton } from "@/lib/marketplaceContracts";
import { getProductListingMeta } from "@/lib/productListingPresentation";
import { buildMarketplaceDiscoveryHref, buildMarketplaceDiscoveryShortcuts } from "@/lib/marketplaceDiscovery";
import { toast } from "sonner";
import { getProductPath } from "@/lib/productUrls";
import { getCategoryPath, normalizeCategorySlug } from "@/lib/categoryUrls";
import { buildDepartmentSeo } from "@/lib/pageSeo";
import { hydrateProductSeoSlugs } from "@/lib/productSeoSlugHydration";
import { loadProductTypeSchemas, type ProductAttributeSchema } from "@/lib/productAttributeSchema";

type SellerProfilePublic = Database["public"]["Views"]["seller_profiles_public"]["Row"];

interface Product {
  id: string;
  seo_slug?: string | null;
  title: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  currency: string;
  category_id: string | null;
  stock_quantity: number;
  seller_id: string;
  brand: string | null;
  color: string | null;
  condition: string | null;
  material: string | null;
  weight: string | null;
  dimensions: string | null;
  ships_to: string[] | null;
  created_at: string;
  average_rating: number;
  review_count: number;
  variants: { sizes?: string[]; colors?: string[]; categoryAttributes?: Record<string, string>; productVideos?: string[]; productType?: { key?: string; label?: string } } | null;
  product_images: { image_url: string; is_primary: boolean; card_small_url?: string | null }[];
  flash_deal_discount_percent: number | null;
  flash_deal_start_at: string | null;
  flash_deal_end_at: string | null;
  flash_deal_status: string | null;
  sold_count?: number;
  relevance?: number;
}

interface Category { id: string; name: string; slug: string; icon?: string; parent_id?: string | null; image_url?: string | null; description?: string | null; is_active?: boolean | null; }
interface CatalogueCursor { relevance: number; createdAt: string; id: string; }
const CATALOGUE_PAGE_SIZE = 24;

interface CatalogueRequest {
  query: string | null;
  categoryId: string | null;
  country: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  minRating: number | null;
  inStockOnly: boolean;
  condition: string | null;
  attributeFilters: Record<string, string>;
  productType: string | null;
  sort: string;
  limit: number;
  cursorRelevance: number | null;
  cursorCreatedAt: string | null;
  cursorId: string | null;
  seed: string | null;
}

interface DiscoveryShortcutCardProps {
  category: Category;
  to: string;
}

function DiscoveryShortcutCard({ category, to }: DiscoveryShortcutCardProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <Link
      to={to}
      className="group flex w-[92px] shrink-0 flex-col items-center gap-2 rounded-xl px-1 py-1 text-center transition hover:bg-[#F7F4EC] dark:hover:bg-[#222222] sm:w-[104px]"
    >
      <div className="relative h-20 w-20 overflow-hidden rounded-xl border border-[#E8E8E8] bg-[#F7F7F5] p-2 shadow-[0_1px_2px_rgba(17,17,17,0.04)] transition group-hover:border-[#F6C75D] group-hover:shadow-[0_8px_20px_rgba(17,17,17,0.08)] dark:border-[#333333] dark:bg-[#2A2A2D] sm:h-24 sm:w-24">
        <div className="absolute inset-0 flex items-center justify-center text-[#6E6C64] dark:text-[#A0A0A0]" aria-hidden="true">
          <CategoryIcon icon={category.icon} className="h-7 w-7" />
        </div>
        {category.image_url && !imageFailed && (
          <img
            src={category.image_url}
            alt=""
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="relative z-10 h-full w-full object-contain transition duration-300 group-hover:scale-[1.04]"
          />
        )}
      </div>
      <span className="line-clamp-2 text-xs font-semibold leading-tight text-[#111111] dark:text-[#FAF5F2]">{category.name}</span>
    </Link>
  );
}

const legacyCatalogueSort = (products: Product[], sort: string) => {
  const sorted = [...products];
  sorted.sort((a, b) => {
    if (sort === "price_low") return a.price - b.price;
    if (sort === "price_high") return b.price - a.price;
    if (sort === "rating") return (b.average_rating || 0) - (a.average_rating || 0);
    if (sort === "newest") return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    return 0;
  });
  return sorted;
};

/**
 * The newest catalogue RPC is the authoritative path. The legacy function is
 * kept as a compatibility bridge for projects where the migration has not yet
 * reached the remote PostgREST schema cache. Both paths still return only IDs
 * and rows visible through Supabase policies; this never invents catalogue
 * records or reads an unapproved product directly.
 */
async function requestCatalogue(request: CatalogueRequest): Promise<{ products: Product[]; hasMore: boolean }> {
  const attributeFilters = {
    ...request.attributeFilters,
    ...(request.productType ? { productType: request.productType } : {}),
  };
  const { data, error } = await supabase.rpc("search_products_combined" as "search_marketplace_product_ids", {
    p_query: request.query,
    p_category_id: request.categoryId,
    p_country: request.country,
    p_min_price: request.minPrice,
    p_max_price: request.maxPrice,
    p_min_rating: request.minRating,
    p_in_stock_only: request.inStockOnly,
    p_condition: request.condition,
    p_attribute_filters: attributeFilters,
    p_sort: request.sort,
    p_limit: request.limit,
    p_cursor_relevance: request.cursorRelevance,
    p_cursor_created_at: request.cursorCreatedAt,
    p_cursor_id: request.cursorId,
    p_seed: request.seed,
  });

  if (!error) {
    const parsed = typeof data === "string" ? JSON.parse(data) : data;
    return {
      products: await hydrateProductSeoSlugs((parsed?.products || []) as Product[]),
      hasMore: !!parsed?.has_more,
    };
  }

  console.warn("search_products_combined unavailable; using legacy catalogue search", error);
  const { data: legacyIds, error: legacyError } = await supabase.rpc("search_marketplace_product_ids", {
    p_query: request.query,
    p_category_id: request.categoryId,
    p_country: request.country,
    p_min_price: request.minPrice,
    p_max_price: request.maxPrice,
    p_min_rating: request.minRating,
    p_in_stock_only: request.inStockOnly,
    p_condition: request.condition,
    p_limit: request.limit,
    p_cursor_relevance: request.cursorRelevance,
    p_cursor_created_at: request.cursorCreatedAt,
    p_cursor_id: request.cursorId,
  });
  if (legacyError) throw error;

  const orderedIds = ((legacyIds || []) as Array<{ product_id: string; relevance?: number; created_at?: string }>).map(row => row.product_id);
  if (orderedIds.length === 0) return { products: [], hasMore: false };

  const { data: productRows, error: productError } = await (supabase.from("products") as any)
    .select("*, product_images(*)")
    .in("id", orderedIds);
  if (productError) throw productError;

  const relevanceById = new Map(((legacyIds || []) as Array<{ product_id: string; relevance?: number }>).map(row => [row.product_id, Number(row.relevance || 0)]));
  const products = ((productRows || []) as Product[])
    .map(product => ({ ...product, relevance: relevanceById.get(product.id) ?? 0 }))
    .filter(product => Object.entries(request.attributeFilters).every(([key, value]) => getCategoryAttributes(product.variants)[key] === value))
    .filter(product => !request.productType || getProductType(product.variants)?.key === request.productType);

  return {
    products: await hydrateProductSeoSlugs(legacyCatalogueSort(products, request.sort)),
    hasMore: orderedIds.length >= request.limit,
  };
}

async function hydrateVariantMetadata(products: Product[]): Promise<Product[]> {
  const productIds = products.map(product => product.id);
  if (productIds.length === 0) return products;
  const { data } = await supabase.from("product_variants").select("product_id, option_values, is_active").in("product_id", productIds).eq("is_active", true);
  const byProduct = new Map<string, { sizes: string[]; colors: string[] }>();
  (data || []).forEach((variant: any) => {
    const current = byProduct.get(variant.product_id) || { sizes: [], colors: [] };
    const size = variant.option_values?.size;
    const color = variant.option_values?.color;
    if (size && !current.sizes.includes(size)) current.sizes.push(size);
    if (color && !current.colors.includes(color)) current.colors.push(color);
    byProduct.set(variant.product_id, current);
  });
  return products.map(product => {
    const metadata = byProduct.get(product.id);
    if (!metadata) return product;
    return { ...product, variants: { ...(product.variants || {}), sizes: metadata.sizes, colors: metadata.colors } };
  });
}

export default function MarketplacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { slug: categoryRouteSlug } = useParams<{ slug?: string }>();
  const categoryParam = categoryRouteSlug ?? searchParams.get("category");
  const productTypeParam = searchParams.get("type");
  const searchParam = searchParams.get("search");
  const visualParam = searchParams.get("visual");
  const visualHashParam = searchParams.get("visualHash");
  const sortParam = searchParams.get("sort");
  const isVisualSearch = visualParam === "1";

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState(searchParam ?? "");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [shipsTo, setShipsTo] = useState<string>("all");
  const [filters, setFilters] = useState<MarketplaceFiltersState>(defaultFilters);
  const [sortBy, setSortBy] = useState(() => isMarketplaceSort(sortParam) ? sortParam : "relevance");
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageCursor, setPageCursor] = useState<CatalogueCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [sellerProfiles, setSellerProfiles] = useState<Record<string, { full_name: string | null; is_verified: boolean }>>({});
  const [pageSeed] = useState(() => crypto.randomUUID());
  const { t } = useTranslation();
  const { addItem, beginDirectCheckout } = useCart();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { country: preferredCountry, formatPrice } = useCurrency();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);


  useEffect(() => { setShipsTo(preferredCountry || "all"); }, [preferredCountry]);

  const { data: categoryData, isLoading: categoriesLoading } = useMarketplaceCategories();
  const categories = useMemo(() => (categoryData?.categories ?? []) as Category[], [categoryData?.categories]);
  const normalizedCategoryParam = normalizeCategorySlug(categoryParam);
  const categoryFromRoute = useMemo(
    () => categoryParam ? categories.find((category) =>
      category.slug === categoryParam ||
      category.id === categoryParam ||
      normalizeCategorySlug(category.slug) === normalizedCategoryParam,
    ) ?? null : null,
    [categoryParam, categories, normalizedCategoryParam],
  );
  const categoryRouteNotFound = Boolean(
    categoryRouteSlug && !categoriesLoading && categories.length > 0 && !categoryFromRoute,
  );
  const categoryRouteNeedsCanonicalRedirect = Boolean(
    categoryRouteSlug && categoryFromRoute && categoryRouteSlug !== categoryFromRoute.slug,
  );

  useEffect(() => {
    if (!categoryParam || categories.length === 0) return;
    const cat = categories.find(c => c.slug === categoryParam || c.id === categoryParam);
    if (cat) {
      setSelectedCategory(cat.id);
      setFilters(f => ({ ...f, categoryAttributes: {} }));
    }
  }, [categoryParam, categories]);

  // The same page component stays mounted when a buyer navigates between
  // departments. Clear the previous department before the next route can
  // write a catalogue query; otherwise a stale Electronics result can paint
  // briefly (or remain cached) on /categories/watches.
  useEffect(() => {
    if (categoryParam) return;
    setSelectedCategory(current => current === null ? current : null);
  }, [categoryParam]);

  useEffect(() => { if (searchParam !== null) setSearch(searchParam); }, [searchParam]);
  useEffect(() => {
    const nextSort = isMarketplaceSort(sortParam) ? sortParam : "relevance";
    setSortBy(current => current === nextSort ? current : nextSort);
  }, [sortParam]);

  useEffect(() => {
    if (categoryRouteSlug) {
      const next = new URLSearchParams(searchParams);
      if (search.trim()) next.set("search", search.trim()); else next.delete("search");
      next.delete("category");
      if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true });
      return;
    }
    const next = new URLSearchParams(searchParams);
    const normalizedSearch = search.trim();
    const categoryRecord = categories.find(category => category.id === selectedCategory) || null;
    const normalizedCategory = categoryRecord?.slug || selectedCategory || null;
    if (normalizedSearch) next.set("search", normalizedSearch); else next.delete("search");
    if (normalizedCategory) next.set("category", normalizedCategory); else next.delete("category");
    if (sortBy !== "relevance") next.set("sort", sortBy); else next.delete("sort");
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true });
  }, [search, selectedCategory, categories, searchParams, setSearchParams, categoryRouteSlug, sortBy]);

  const categoryFilterPending = Boolean(categoryParam) && (
    categoriesLoading || Boolean(categoryFromRoute && selectedCategory !== categoryFromRoute.id)
  );

  const catalogueCacheKey = useMemo(() => categoryFilterPending || categoryRouteNotFound ? null : cacheKeyFor("marketplace_catalogue:v2", {
    search: search.trim() || null,
    category: selectedCategory || null,
    productType: productTypeParam || null,
    shipsTo: shipsTo === "all" ? null : shipsTo,
    minPrice: filters.minPrice ?? null,
    maxPrice: filters.maxPrice,
    minRating: filters.minRating ?? null,
    inStockOnly: filters.inStockOnly ? 1 : 0,
    condition: filters.condition === "any" ? null : filters.condition,
    categoryAttributes: JSON.stringify(filters.categoryAttributes || {}),
    sort: sortBy,
    seed: sortBy === "random" ? pageSeed : null,
    visualHash: visualHashParam || null,
    pageSize: CATALOGUE_PAGE_SIZE,
  }), [categoryFilterPending, categoryRouteNotFound, productTypeParam, search, selectedCategory, shipsTo, filters, sortBy, pageSeed, visualHashParam]);

  const {
    data: catalogueData,
    loading: catalogueLoading,
    error: catalogueError,
    refetch: refetchCatalogue,
  } = useCachedFetch<{ products: Product[]; hasMore: boolean }>(
    catalogueCacheKey,
    async () => {
      if (visualHashParam) {
        const { data: matches, error } = await supabase.rpc("search_marketplace_product_ids_by_visual_hash", {
          p_hash: visualHashParam,
          p_category_id: selectedCategory,
          p_limit: CATALOGUE_PAGE_SIZE,
        });
        if (error) throw error;
        const ids = (matches || []).map((m: any) => m.product_id);
        let visuallyMatchedProducts: Product[] = [];
        if (ids.length) {
          const { data: productsData } = await supabase.from("products").select("*, product_images(*)").in("id", ids);
          const byId = new Map((productsData || []).map((p: any) => [p.id, p as unknown as Product]));
          visuallyMatchedProducts = ids.map((id: string) => byId.get(id)).filter(Boolean) as Product[];
        }

        // Vision-generated terms are a recall path for a different photo,
        // angle, crop, lighting, or background. Direct image matches stay
        // first; semantic visual matches fill the remaining slots.
        let semanticProducts: Product[] = [];
        if (search.trim()) {
          const semanticResult = await requestCatalogue({
            query: search.trim(),
            categoryId: selectedCategory || null,
            country: shipsTo === "all" ? null : shipsTo,
            minPrice: filters.minPrice || null,
            maxPrice: filters.maxPrice,
            minRating: filters.minRating || null,
            inStockOnly: Boolean(filters.inStockOnly),
            condition: filters.condition === "any" ? null : filters.condition,
            attributeFilters: filters.categoryAttributes || {},
            productType: productTypeParam,
            sort: "relevance",
            limit: CATALOGUE_PAGE_SIZE,
            cursorRelevance: null,
            cursorCreatedAt: null,
            cursorId: null,
            seed: null,
          });
          semanticProducts = await hydrateVariantMetadata(semanticResult.products);
        }

        const typeMatchedVisualProducts = productTypeParam
          ? visuallyMatchedProducts.filter((product) => getProductType(product.variants)?.key === productTypeParam)
          : visuallyMatchedProducts;
        const seen = new Set(typeMatchedVisualProducts.map(product => product.id));
        const merged = [...typeMatchedVisualProducts, ...semanticProducts.filter(product => !seen.has(product.id))];
        return { products: merged.slice(0, CATALOGUE_PAGE_SIZE), hasMore: false };
      }

      return requestCatalogue({
        query: search.trim() || null,
        categoryId: selectedCategory || null,
        country: shipsTo === "all" ? null : shipsTo,
        minPrice: filters.minPrice || null,
        maxPrice: filters.maxPrice,
        minRating: filters.minRating || null,
        inStockOnly: Boolean(filters.inStockOnly),
        condition: filters.condition === "any" ? null : filters.condition,
        attributeFilters: filters.categoryAttributes || {},
        productType: productTypeParam,
        sort: sortBy,
        limit: CATALOGUE_PAGE_SIZE,
        cursorRelevance: null,
        cursorCreatedAt: null,
        cursorId: null,
        seed: sortBy === "random" ? pageSeed : null,
      });
    },
    {
      staleWhileRevalidate: true,
      ttlMs: 3 * 60 * 1000,
    },
  );

  useEffect(() => {
    // Keep the current result grid mounted while a new query/category is
    // loading. Clearing it here caused a skeleton -> empty state -> grid
    // swap, which looked like the page was shaking when a search had no hit.
    // The incoming catalogue response replaces these rows atomically below.
    setPageCursor(null);
    setHasMore(false);
  }, [catalogueCacheKey]);

  useEffect(() => {
    if (!catalogueData) return;
    const visibleProducts = productTypeParam
      ? catalogueData.products.filter((product) => getProductType(product.variants)?.key === productTypeParam)
      : catalogueData.products;
    setProducts(visibleProducts);
    const last = visibleProducts[visibleProducts.length - 1];
    setPageCursor(last ? { relevance: last.relevance ?? 0, createdAt: last.created_at, id: last.id } : null);
    setHasMore(catalogueData.hasMore);

    // Enrich after the first product rows are visible. This removes the
    // catalogue -> variants request waterfall while keeping size/color
    // metadata available shortly afterwards for cards and filters.
    void hydrateVariantMetadata(visibleProducts).then((enriched) => {
      const byId = new Map(enriched.map((product) => [product.id, product]));
      setProducts((current) => current.map((product) => byId.get(product.id) || product));
    });
  }, [catalogueData, productTypeParam]);

  const fetchCatalogue = useCallback(async (reset = false) => {
    if (reset) {
      await refetchCatalogue(true);
      return;
    }

    if (!pageCursor) return;

    setLoadingMore(true);
    try {
      const result = await requestCatalogue({
        query: search.trim() || null,
        categoryId: selectedCategory || null,
        country: shipsTo === "all" ? null : shipsTo,
        minPrice: filters.minPrice || null,
        maxPrice: filters.maxPrice,
        minRating: filters.minRating || null,
        inStockOnly: Boolean(filters.inStockOnly),
        condition: filters.condition === "any" ? null : filters.condition,
        attributeFilters: filters.categoryAttributes || {},
        productType: productTypeParam,
        sort: sortBy,
        limit: CATALOGUE_PAGE_SIZE,
        cursorRelevance: pageCursor.relevance,
        cursorCreatedAt: pageCursor.createdAt,
        cursorId: pageCursor.id,
        seed: sortBy === "random" ? pageSeed : null,
      });
      setProducts(prev => [...prev, ...dedupeProducts(result.products, prev)]);
      void hydrateVariantMetadata(result.products).then((enriched) => {
        const byId = new Map(enriched.map((product) => [product.id, product]));
        setProducts((current) => current.map((product) => byId.get(product.id) || product));
      });
      const last = result.products[result.products.length - 1];
      setPageCursor(last ? { relevance: last.relevance ?? 0, createdAt: last.created_at, id: last.id } : null);
      setHasMore(result.hasMore);
    } catch (error) {
      console.error("Search failed", error);
    } finally {
      setLoadingMore(false);
    }
  }, [filters, pageCursor, pageSeed, productTypeParam, refetchCatalogue, search, selectedCategory, shipsTo, sortBy]);

  useEffect(() => {
    const fetchSellerProfiles = async () => {
      const sellerIds = [...new Set(products.map((p: Product) => p.seller_id).filter(Boolean))];
      if (sellerIds.length === 0) {
        setSellerProfiles({});
        return;
      }
      const { data: profiles } = await supabase.from("seller_profiles_public").select("user_id, full_name, is_verified").in("user_id", sellerIds);
      if (profiles) {
        const map: Record<string, { full_name: string | null; is_verified: boolean }> = {};
        profiles.forEach((p: SellerProfilePublic) => {
          if (p.user_id) map[p.user_id] = { full_name: p.full_name, is_verified: !!p.is_verified };
        });
        setSellerProfiles(map);
      }
    };
    void fetchSellerProfiles();
  }, [products]);

  // Category metadata is useful for filters, but it must not block the main
  // product feed. Buyers should see catalogue results as soon as that query
  // settles, even if the optional department tree is slower.
  const pageLoading = catalogueLoading;
  const resultsTransitioning = catalogueLoading && products.length > 0;
  const showInitialProductSkeleton = shouldShowInitialCatalogueSkeleton({
    loading: catalogueLoading,
    hasData: Boolean(catalogueData),
    resultCount: catalogueData?.products.length ?? 0,
    existingCount: products.length,
    hasError: Boolean(catalogueError),
    categoryRouteNotFound,
  });

  const attributeValue = (product: Product, key: string) => {
    const categoryAttributes = getCategoryAttributes(product.variants);
    const fallback: Record<string, string | null> = {
      brand: product.brand, color: product.color, condition: product.condition,
      material: product.material, weight: product.weight, dimensions: product.dimensions,
    };
    return (categoryAttributes[key] || fallback[key] || "").trim();
  };

  const selectedCategoryRecord = categories.find(c => c.id === selectedCategory) || categoryFromRoute;
  const [dynamicFilterFields, setDynamicFilterFields] = useState<ProductAttributeSchema[]>([]);
  useEffect(() => {
    let alive = true;
    if (!selectedCategoryRecord?.id) {
      setDynamicFilterFields([]);
      return () => { alive = false; };
    }
    void loadProductTypeSchemas({ categoryId: selectedCategoryRecord.id }).then((result) => {
      if (alive) setDynamicFilterFields(result.schemas.flatMap((schema) => schema.fields).filter((field) => field.filterable && field.isActive !== false));
    });
    return () => { alive = false; };
  }, [selectedCategoryRecord?.id]);
  const selectedCategoryIds = useMemo(
    () => getCategoryTreeIds(categories, selectedCategory),
    [categories, selectedCategory],
  );
  const filtered = useMemo(
    () => filterProductsByCategory(products, selectedCategory, selectedCategoryIds),
    [products, selectedCategory, selectedCategoryIds],
  );

  const visualFallbackProducts = useMemo(() => {
    if (!isVisualSearch || filtered.length > 0) return [];
    return products.filter(product => !selectedCategory || Boolean(selectedCategoryIds?.has(product.category_id ?? ""))).slice(0, 12);
  }, [isVisualSearch, filtered.length, products, selectedCategory, selectedCategoryIds]);

  const displayedProducts = useMemo(() => {
    const baseProducts = filtered.length > 0 ? filtered : visualFallbackProducts;
    return baseProducts;
  }, [filtered, visualFallbackProducts]);

  const selectedCategoryConfig = findCategoryConfig(selectedCategoryRecord);

  // Departments with stock only. The catalogue holds 26 categories so it can grow, and
  // offering a department with nothing in it just leads to an empty grid.
  const populatedCategories = useMemo(
    () => (categoryData?.categories ?? []).filter((category) => (categoryData?.counts?.[category.id] ?? 0) > 0),
    [categoryData],
  );
  const categoryContextPending = Boolean(
    categoryRouteSlug && (categoriesLoading || !categoryFromRoute || selectedCategory !== categoryFromRoute.id),
  );
  const departmentShortcuts = useMemo(
    () => buildMarketplaceDiscoveryShortcuts({
      products,
      categories,
      counts: categoryData?.counts,
      imageByCategory: categoryData?.imageByCategory,
      selectedCategoryId: selectedCategoryRecord?.id,
      selectedProductTypeKey: productTypeParam,
      categoryContextPending,
    }),
    [categories, categoryContextPending, categoryData?.counts, categoryData?.imageByCategory, productTypeParam, products, selectedCategoryRecord?.id],
  );
  const selectedCategoryHasProducts = Boolean(
    Array.from(selectedCategoryIds ?? []).some((categoryId) => (categoryData?.counts?.[categoryId] ?? 0) > 0),
  );
  const discoveryShortcutsPending = Boolean(
    categoryRouteSlug &&
    !categoryRouteNotFound &&
    departmentShortcuts.length === 0 &&
    !catalogueError &&
    (
      categoriesLoading ||
      categoryContextPending ||
      !catalogueData ||
      catalogueLoading ||
      (selectedCategoryHasProducts && catalogueData.products.length > 0 && products.length === 0)
    ),
  );
  const parentCategory = useMemo(
    () => selectedCategoryRecord?.parent_id
      ? categories.find((category) => category.id === selectedCategoryRecord.parent_id) ?? null
      : null,
    [categories, selectedCategoryRecord],
  );

  // The catalogue rendered no SEO at all, so every /categories/<slug> URL shared the
  // static title from index.html and Google could not tell 26 departments apart. A
  // department now gets its own title, description, canonical URL and breadcrumb
  // schema. The structured payload is memoised because it is an effect dependency and
  // this page re-renders on every keystroke and scroll.
  const departmentSeo = useMemo(
    () => selectedCategoryRecord ? buildDepartmentSeo({
      slug: selectedCategoryRecord.slug,
      name: selectedCategoryRecord.name,
      description: selectedCategoryRecord.description,
      image: selectedCategoryRecord.image_url,
    }) : null,
    [selectedCategoryRecord],
  );
  const departmentUrl = departmentSeo?.url || "/marketplace";
  const categoryDescription = selectedCategoryRecord?.description?.trim() || t("marketplace.categoryDescription", { category: selectedCategoryRecord?.name || "" });
  const hasManagedCategoryLandingContent = Boolean(selectedCategoryRecord?.description?.trim() || selectedCategoryRecord?.image_url);
  useSEO({
    title: selectedCategoryRecord ? selectedCategoryRecord.name : t("marketplace.title"),
    description: selectedCategoryRecord
      ? categoryDescription
      : t("marketplace.defaultDescription"),
    url: departmentUrl,
    type: "website",
    structuredData: departmentSeo?.structuredData,
    indexable: !categoryRouteNotFound,
  });
  const selectedCategoryProducts = useMemo(
    () => products.filter(product => !selectedCategory || Boolean(selectedCategoryIds?.has(product.category_id ?? ""))),
    [products, selectedCategory, selectedCategoryIds]
  );
  const categoryFilterKeys = useMemo(
    () => [...new Set([...selectedCategoryConfig.filters, ...dynamicFilterFields.map((field) => field.key)])],
    [dynamicFilterFields, selectedCategoryConfig],
  );
  const categoryFilterOptions = useMemo(() => {
    const options: Record<string, string[]> = {};
    categoryFilterKeys.forEach(filter => {
      const values = new Set<string>();
      selectedCategoryProducts.forEach(product => {
        const value = attributeValue(product, filter);
        if (value) values.add(value);
      });
      options[filter] = Array.from(values).sort((a, b) => a.localeCompare(b)).slice(0, 12);
    });
    return options;
  }, [categoryFilterKeys, selectedCategoryProducts]);
  const activeFilterCount = countActive(filters);
  // The route already tells us a category and its sort control will render;
  // include it before category metadata arrives so the mobile controls do not
  // wrap one row later and move the catalogue downward.
  const showSortControl = Boolean(selectedCategoryRecord || categoryRouteSlug || search.trim() || isVisualSearch);

  const handleAddToCart = (product: Product) => {
    if (product.variants && (product.variants.sizes?.length || product.variants.colors?.length || product.variants.categoryAttributes)) {
      toast.info("Choose your options on the product page first.");
      navigate(getProductPath(product));
      return;
    }
    trackProductDiscovery(product.id, "add_to_cart");
    trackGA4Event("add_to_cart", {
      currency: product.currency || "NGN",
      value: product.price,
      items: [{
        item_id: product.id,
        item_name: product.title,
        price: product.price,
        quantity: 1,
        ...(product.brand ? { item_brand: product.brand } : {}),
      }],
    });
    const primaryImage = product.product_images?.find(i => i.is_primary) || product.product_images?.[0];
    const seller = sellerProfiles[product.seller_id];
    addItem({
      id: product.id, product_id: product.id, title: product.title, price: product.price,
      image_url: primaryImage?.image_url || null, seller_id: product.seller_id,
      seller_name: seller?.full_name || "Seller", stock_quantity: product.stock_quantity,
    });
  };

  const handleBuyNow = (product: Product) => {
    if (product.variants && (product.variants.sizes?.length || product.variants.colors?.length || product.variants.categoryAttributes)) {
      toast.info("Choose your options on the product page first.");
      navigate(getProductPath(product));
      return;
    }
    // The discovery-event schema records purchase intent as a click. Its
    // allowed event types deliberately exclude a separate buy_now value.
    trackProductDiscovery(product.id, "click");
    trackGA4Event("select_item", {
      currency: product.currency || "NGN",
      item_list_id: "marketplace",
      item_list_name: "Tradibu marketplace",
      items: [{
        item_id: product.id,
        item_name: product.title,
        price: product.price,
        quantity: 1,
        ...(product.brand ? { item_brand: product.brand } : {}),
      }],
    });
    const primaryImage = product.product_images?.find(i => i.is_primary) || product.product_images?.[0];
    const seller = sellerProfiles[product.seller_id];
    beginDirectCheckout({
      id: product.id, product_id: product.id, title: product.title, price: product.price,
      image_url: primaryImage?.image_url || null, seller_id: product.seller_id,
      seller_name: seller?.full_name || "Seller", stock_quantity: product.stock_quantity,
    });
    navigate("/checkout");
  };

  useEffect(() => {
    // Product impressions are tracked at the tile level via IntersectionObserver.
    // Avoid sending a page-level mass impression event that could duplicate product views.
  }, [displayedProducts, pageLoading]);

  if (categoryRouteNeedsCanonicalRedirect && categoryFromRoute) {
    const search = searchParams.toString();
    return <Navigate replace to={`${getCategoryPath(categoryFromRoute.slug)}${search ? `?${search}` : ""}`} />;
  }

  if (categoryRouteNotFound) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] text-[#111111] dark:bg-[#121212] dark:text-[#FAF5F2]">
        <MarketplaceNavbar
          categories={populatedCategories.map((category) => ({ label: category.name, value: category.id }))}
          showRegionalPreferences={false}
        />
        <CartDrawer />
        <main className="min-h-[60vh] pb-[calc(4rem_+_env(safe-area-inset-bottom,0px))] md:pb-16">
          <Container className="flex min-h-[55vh] flex-col items-center justify-center py-16 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#7A5200] dark:text-[#F6C75D]">Marketplace department</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight">Department not found</h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#6E6C64] dark:text-[#A0A0A0]">
              This department is not available. Browse the live departments or search the full marketplace instead.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/marketplace" className="inline-flex min-h-11 items-center rounded-full bg-[#F6C75D] px-5 text-sm font-bold text-[#111111] hover:bg-[#E8A93D]">Browse products</Link>
              <Link to="/marketplace" className="inline-flex min-h-11 items-center rounded-full border border-[#D9D9D9] bg-white px-5 text-sm font-semibold hover:bg-[#F2F3F5] dark:border-[#444444] dark:bg-[#1E1E1E]">Search products</Link>
            </div>
          </Container>
        </main>
        <SiteFooter />
        <BottomTabBar />
      </div>
    );
  }

  // A real <main> landmark, not a div: axe's landmark-one-main audit and the
  // skip link's fragment target both resolve to it, and without one the page
  // failed both ("Document does not have a main landmark" and "No skip link
  // target"), costing accessibility and Agentic Browsing points on every scan
  // of /marketplace.
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] dark:bg-[#121212] dark:text-[#FAF5F2]">
      <MarketplaceNavbar
        search={search}
        onSearchChange={setSearch}
        categories={populatedCategories.map(category => ({ label: category.name, value: category.id }))}
        selectedCategory={selectedCategory}
        onCategoryChange={(value) => {
          setSelectedCategory(value);
          setFilters(f => ({ ...f, categoryAttributes: {} }));
        }}
        showRegionalPreferences={false}
        showTrending={!categoryRouteSlug && !selectedCategoryRecord}
      />
      <CartDrawer />
      <main className="min-h-screen pb-[calc(4rem_+_env(safe-area-inset-bottom,0px))] md:pb-16">
      <Container className="py-8">
        <div className="flex gap-6">
          <div className="hidden w-64 shrink-0 lg:block xl:w-72">
            <div className="sticky top-24">
              <CategorySidebar
                selectedCategory={selectedCategory}
                onSelect={(slugOrId) => {
                  const match = categories.find(c => c.slug === slugOrId || c.id === slugOrId);
                  setSelectedCategory(match?.id || null);
                  setFilters(f => ({ ...f, categoryAttributes: {} }));
                }}
                categories={categories.filter(category => populatedCategories.some(populated => populated.id === category.id || populated.parent_id === category.id)).map(category => ({ id: category.id, name: category.name, slug: category.slug, icon: category.icon, parent_id: category.parent_id }))}
              />
              <div className="mt-4">
                <MarketplaceFiltersPanel
                  value={filters}
                  onChange={setFilters}
                  activeCount={activeFilterCount}
                  categoryName={selectedCategoryRecord?.name}
                  categoryFilters={selectedCategoryRecord ? categoryFilterKeys : []}
                  categoryFilterOptions={selectedCategoryRecord ? categoryFilterOptions : {}}
                />
              </div>
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <AnimatedSection variant="fade-up">
              {(selectedCategoryRecord || categoryRouteSlug) && (
                <nav
                  aria-label={t("marketplace.breadcrumbAria") || "Breadcrumb"}
                  aria-hidden={!selectedCategoryRecord}
                  className="mb-2 min-h-4 text-xs text-[#6E6C64]"
                >
                  {selectedCategoryRecord && (
                    <>
                      <Link to="/" className="hover:underline">{t("marketplace.breadcrumbHome")}</Link>
                      <span className="mx-2">/</span>
                      {parentCategory ? (
                        <>
                          <Link to={getCategoryPath(parentCategory.slug)} className="hover:underline">{parentCategory.name}</Link>
                          <span className="mx-2">/</span>
                        </>
                      ) : <Link to="/marketplace" className="hover:underline">{t("marketplace.breadcrumbCategories")}</Link>}
                      <span className="mx-2">/</span>
                      <span>{selectedCategoryRecord.name}</span>
                    </>
                  )}
                </nav>
              )}
              <h1 className="text-2xl font-black tracking-tight text-[#111111] dark:text-[#FAF5F2] leading-[1.1] font-sans mb-2 sm:text-3xl">
                {selectedCategoryRecord?.name || t("marketplace.title")}
              </h1>
              {selectedCategoryRecord && hasManagedCategoryLandingContent && !isVisualSearch ? (
                <section className="mb-5 flex items-center gap-4 rounded-2xl border border-[#E8E1D7] bg-[#FFFDF8] p-3.5 dark:border-[#3A352B] dark:bg-[#211F1A]" aria-label={`${selectedCategoryRecord.name} category introduction`}>
                  {selectedCategoryRecord.image_url && (
                    <img
                      src={selectedCategoryRecord.image_url}
                      alt=""
                      width="112"
                      height="80"
                      loading="eager"
                      decoding="async"
                      className="h-20 w-28 shrink-0 rounded-xl object-cover"
                    />
                  )}
                  <p className="text-[13px] leading-relaxed text-[#6E6C64] dark:text-[#A0A0A0]">{categoryDescription}</p>
                </section>
              ) : (
                <p className="mb-4 max-w-2xl text-[13px] text-[#6E6C64] dark:text-[#A0A0A0]">
                  {isVisualSearch
                    ? (filtered.length > 0 ? t("marketplace.imageSearchActive") : t("marketplace.imageSearchFallback"))
                    : selectedCategoryRecord ? categoryDescription : t("marketplace.defaultDescription")}
                </p>
              )}
              {(departmentShortcuts.length > 0 || discoveryShortcutsPending) && (
                <section
                  className="mb-6 min-h-[174px]"
                  aria-labelledby="department-types"
                  aria-busy={discoveryShortcutsPending}
                >
                  <div className="mb-3 flex items-end justify-between gap-3">
                    <div>
                      <h2 id="department-types" className="text-lg font-black tracking-tight text-[#111111] dark:text-[#FAF5F2]">
                        {selectedCategoryRecord ? `Explore ${selectedCategoryRecord.name} by type` : t("marketplace.popularCategories")}
                      </h2>
                    </div>
                    {!selectedCategoryRecord && (
                      <Link to="/marketplace" className="shrink-0 text-xs font-semibold text-[#7A5200] underline underline-offset-4 hover:text-[#111111] dark:text-[#F6C75D]">{t("marketplace.viewAll")}</Link>
                    )}
                  </div>
                  {departmentShortcuts.length > 0 ? (
                    <div className="flex flex-wrap gap-3 pb-2">
                      {departmentShortcuts.map((category) => (
                        <DiscoveryShortcutCard
                          key={category.id}
                          category={category}
                          to={buildMarketplaceDiscoveryHref(category)}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-3 pb-2" aria-hidden="true">
                      {[...Array(3)].map((_, index) => (
                        <div key={index} className="h-[126px] w-[92px] shrink-0 animate-pulse rounded-xl bg-[#F1F1EE] dark:bg-[#2A2A2D] sm:w-[104px]" />
                      ))}
                    </div>
                  )}
                </section>
              )}
            </AnimatedSection>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E8E8] bg-white px-3 py-2 dark:border-[#222222] dark:bg-[#1E1E1E]">
              <RegionalPreferences showLabel className="justify-start px-1 py-1" />
              <p className="text-[11px] text-[#6E6C64] dark:text-[#A0A0A0]">{t("marketplace.catalogueRegionDescription")}</p>
            </div>
            <AnimatedSection variant="fade-up" delay={60}>
              <div className="flex flex-wrap items-center gap-3 mb-6 select-none">
                <Sheet open={isCategoriesOpen} onOpenChange={setIsCategoriesOpen}>
                  <SheetTrigger asChild>
                    <Button variant="outline" className="h-10 gap-2 rounded-full lg:hidden">
                      <Menu className="h-4 w-4" />
                      {t("nav.allCategories")}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-[min(22rem,90vw)] overflow-y-auto bg-white p-4 text-[#111111] dark:bg-[#111111] dark:text-[#FAF5F2]">
                    <SheetHeader className="mb-4 text-left">
                      <SheetTitle className="text-left text-base">{t("nav.allCategories")}</SheetTitle>
                      <SheetDescription className="text-left text-xs">{t("marketplace.browseCategoriesDescription")}</SheetDescription>
                    </SheetHeader>
                    <CategorySidebar
                      selectedCategory={selectedCategory}
                      onSelect={(slugOrId) => {
                        const match = categories.find(c => c.slug === slugOrId || c.id === slugOrId);
                        setSelectedCategory(match?.id || null);
                        setFilters(f => ({ ...f, categoryAttributes: {} }));
                        setIsCategoriesOpen(false);
                      }}
                      categories={categories.filter(category => populatedCategories.some(populated => populated.id === category.id || populated.parent_id === category.id)).map(category => ({ id: category.id, name: category.name, slug: category.slug, icon: category.icon, parent_id: category.parent_id }))}
                    />
                  </SheetContent>
                </Sheet>
                <div className="lg:hidden">
                  <MarketplaceFilters
                    value={filters} onChange={setFilters} activeCount={activeFilterCount}
                    categoryName={selectedCategoryRecord?.name}
                    categoryFilters={selectedCategoryRecord ? categoryFilterKeys : []}
                    categoryFilterOptions={selectedCategoryRecord ? categoryFilterOptions : {}}
                  />
                </div>
                {showSortControl && <Select value={sortBy} onValueChange={(value) => { if (isMarketplaceSort(value)) setSortBy(value); }}>
                  {/* The visible SelectValue supplies the combobox name. An
                       aria-label that only says "Sort by" would override the
                       visible option text and fail axe's label-content-name
                       consistency rule. */}
                  <SelectTrigger aria-labelledby="marketplace-sort-value" className="h-10 w-[150px] rounded-full border-[#E8E8E8] bg-white text-xs font-semibold dark:border-[#222222] dark:bg-[#1E1E1E]"><SelectValue id="marketplace-sort-value" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="relevance">{t("marketplace.sortOptions.bestMatch")}</SelectItem>
                    <SelectItem value="newest">{t("marketplace.sortOptions.newest")}</SelectItem>
                    <SelectItem value="rating">{t("marketplace.sortOptions.rating")}</SelectItem>
                    <SelectItem value="best_sellers">{t("marketplace.sortOptions.bestSellers")}</SelectItem>
                    <SelectItem value="trending">{t("marketplace.sortOptions.trending")}</SelectItem>
                    <SelectItem value="recommended">{t("marketplace.sortOptions.recommended")}</SelectItem>
                    <SelectItem value="flash_deals">{t("home.flashDeals")}</SelectItem>
                    <SelectItem value="random">{t("marketplace.sortOptions.discover")}</SelectItem>
                    <SelectItem value="price_low">{t("marketplace.sortOptions.priceLow")}</SelectItem>
                    <SelectItem value="price_high">{t("marketplace.sortOptions.priceHigh")}</SelectItem>
                  </SelectContent>
                </Select>}
              </div>
            </AnimatedSection>
            <div className="mb-4 flex min-h-5 items-center" aria-live="polite">
              <p className="text-xs font-medium text-[#6E6C64] dark:text-[#A0A0A0]">
                {catalogueLoading
                  ? t("marketplace.loadingProducts")
                  : catalogueError
                    ? t("marketplace.loadErrorTitle")
                    : t(displayedProducts.length === 1 ? "marketplace.showingProduct" : "marketplace.showingProducts", { count: displayedProducts.length })}
              </p>
            </div>
            {/* Keep catalogue geometry predictable while data settles. */}
            <div className="relative">
              {resultsTransitioning && (
                <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 overflow-hidden rounded-full bg-[#F6C75D]/20" aria-hidden="true">
                  <div className="h-full w-1/3 animate-[catalogue-progress_1.2s_ease-in-out_infinite] rounded-full bg-[#F6C75D]" />
                </div>
              )}
              {showInitialProductSkeleton ? (
                <div role="list" aria-label="Product results" aria-busy="true" className="grid gap-2.5 sm:gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4">
                  {[...Array(10)].map((_, i) => (
                    <div key={i} role="listitem" className="rounded-2xl border border-[#E8E8E8]/40 dark:border-[#222222] bg-white dark:bg-[#1E1E1E] overflow-hidden animate-pulse">
                      <div className="aspect-square bg-[#F5F5F5] dark:bg-[#1E1E1E]" />
                      <div className="p-4 space-y-1.5">
                        <div className="h-3 bg-[#E8E8E8] dark:bg-[#2A2A2D] rounded w-3/4" />
                        <div className="h-4 bg-[#E8E8E8] dark:bg-[#2A2A2D] rounded w-1/3" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : catalogueError ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-destructive/20 bg-destructive/5 px-6 py-16 text-center" role="alert">
                  <AlertCircle className="mb-4 h-12 w-12 text-destructive/70" aria-hidden="true" />
                  <h2 className="text-lg font-bold text-[#111111] dark:text-[#FAF5F2]">{t("marketplace.loadErrorTitle")}</h2>
                  <p className="mt-2 max-w-sm text-xs text-[#6E6C64] dark:text-[#A0A0A0]">{t("marketplace.loadErrorDescription")}</p>
                  <Button type="button" variant="outline" className="mt-5 rounded-full" onClick={() => void refetchCatalogue(true)}>
                    {t("common.retry")}
                  </Button>
                </div>
              ) : displayedProducts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center select-none">
                  <Package className="h-16 w-16 text-[#6E6C64]/30 dark:text-[#A0A0A0]/30 mb-4" />
                  <h2 className="text-lg font-bold text-[#111111] dark:text-[#FAF5F2]">
                    {search || selectedCategory ? t("marketplace.noProductsMatch") : t("marketplace.noProductsListed")}
                  </h2>
                  <p className="mt-2 text-xs text-[#6E6C64] dark:text-[#A0A0A0] max-w-sm">
                    {search || selectedCategory ? t("marketplace.tryDifferentSearchTerms") : t("marketplace.productsWillAppear")}
                  </p>
                </div>
              ) : (
                <div role="list" aria-label="Product results" aria-busy={catalogueLoading} className={`grid gap-2.5 sm:gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 transition-opacity duration-200 ${resultsTransitioning ? "opacity-60" : "opacity-100"}`}>
                  {displayedProducts.map((product, index) => {
                    const primaryImage = product.product_images?.find(i => i.is_primary) || product.product_images?.[0];
                    const baseDiscount = product.compare_at_price && product.compare_at_price > product.price
                      ? Math.round((1 - product.price / product.compare_at_price) * 100) : null;
                    const flashActive = product.flash_deal_status === "active" && product.flash_deal_discount_percent && product.flash_deal_discount_percent > 0;
                    const discount = flashActive ? product.flash_deal_discount_percent : baseDiscount;
                    return (
                      <ProductCard
                        key={product.id}
                        product={{ id: product.id, seo_slug: product.seo_slug, title: product.title, price: product.price, compareAtPrice: flashActive ? null : product.compare_at_price, stockQuantity: product.stock_quantity, brand: product.brand, meta: getProductListingMeta({ title: product.title, brand: product.brand, categorySlug: selectedCategoryRecord?.slug, condition: product.condition, variants: product.variants }), averageRating: product.average_rating, reviewCount: product.review_count, soldCount: product.sold_count, imageUrl: primaryImage?.image_url,
                        imageSmallUrl: primaryImage?.card_small_url ?? null, flashDealEndAt: flashActive ? product.flash_deal_end_at : null, videoUrl: getProductVideos(product.variants)[0], badge: flashActive && product.flash_deal_end_at ? { label: t("marketplace.flash"), tone: "destructive" } : discount ? { label: `-${discount}%`, tone: "destructive" } : product.stock_quantity <= 5 && product.stock_quantity > 0 ? { label: t("marketplace.labelHot"), tone: "seller" } : (Date.now() - new Date(product.created_at).getTime()) < 1000 * 60 * 60 * 24 * 14 ? { label: t("marketplace.labelNew"), tone: "brand" } : null }}
                        formatPrice={formatPrice}
                        density="marketplace"
                        headingLevel="h2"
                        listItem
                        priority={index < 5}
                        shippingLabel={shipsTo === "all" ? t("marketplace.shipsWorldwide") : t("marketplace.shipsToDestination", { destination: countryName(shipsTo) })}
                        hasVariants={Boolean(product.variants?.sizes?.length || product.variants?.colors?.length)}
                        onProductClick={() => {
                          trackProductDiscovery(product.id, "click");
                          trackGA4Event("select_item", {
                            item_list_id: "marketplace",
                            item_list_name: "Tradibu marketplace",
                            items: [{
                              item_id: product.id,
                              item_name: product.title,
                              price: product.price,
                              quantity: 1,
                              ...(product.brand ? { item_brand: product.brand } : {}),
                            }],
                          });
                        }}
                        onProductImpression={() => trackGA4Event("view_item_list", {
                          currency: product.currency || "NGN",
                          item_list_id: "marketplace",
                          item_list_name: "Tradibu marketplace",
                          items: [{
                            item_id: product.id,
                            item_name: product.title,
                            price: product.price,
                            quantity: 1,
                            ...(product.brand ? { item_brand: product.brand } : {}),
                          }],
                        })}
                        onBuyNow={() => handleBuyNow(product)}
                        onAddToCart={() => handleAddToCart(product)}
                        showWishlist={!!user}
                        isWishlisted={isWishlisted(product.id)}
                        onToggleWishlist={() => { trackProductDiscovery(product.id, "wishlist"); toggleWishlist(product.id); }}
                        buyNowLabel={t("product.buyNow")}
                        addToCartLabel={t("product.addToCart")}
                        addToWishlistLabel={t("marketplace.addToWishlist")}
                        removeFromWishlistLabel={t("marketplace.removeFromWishlist")}
                      />
                    );
                  })}
                </div>
              )}
              {hasMore && displayedProducts.length > 0 && !pageLoading && (
                <div className="mt-8 flex justify-center">
                  <Button type="button" variant="outline" onClick={() => fetchCatalogue(false)} disabled={loadingMore} className="rounded-full px-6">
                    {loadingMore ? t("marketplace.loadingProducts") : t("marketplace.loadMoreProducts")}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </Container>
      {/* Legacy currency modal removed from the rendered marketplace. RegionalPreferences owns this flow.
      <ModalWrapper isOpen={isCurrencyOpen} onClose={() => setIsCurrencyOpen(false)} title={t("marketplace.preferredCurrency")}>
        <div className="space-y-4 select-none">
          <p className="text-xs text-[#6E6C64] dark:text-[#A0A0A0]">{t("marketplace.chooseYourPreferredCurrency")}</p>
          <div className="grid grid-cols-2 gap-2 max-h-[250px] overflow-y-auto pr-1">
            {Object.entries(currencies).map(([code, info]) => {
              const isActive = currency.code === code;
              const FLAGS: Record<string, string> = { USD: "ðŸ‡ºðŸ‡¸", GBP: "ðŸ‡¬ðŸ‡§", EUR: "ðŸ‡ªðŸ‡º", CAD: "ðŸ‡¨ðŸ‡¦", AUD: "ðŸ‡¦ðŸ‡º", NGN: "ðŸ‡³ðŸ‡¬", ZAR: "ðŸ‡¿ðŸ‡¦", KES: "ðŸ‡°ðŸ‡ª", GHS: "ðŸ‡¬ðŸ‡­" };
              return (
                <button key={code} onClick={() => { setCurrencyCode(code); setIsCurrencyOpen(false); }} className={`p-3 rounded-xl border text-left transition-all duration-200 flex flex-col justify-between h-[76px] ${isActive ? "bg-[#111111] dark:bg-[#FAF5F2] border-transparent text-white dark:text-[#111111] shadow-md" : "bg-[#FAFAFA] dark:bg-[#151515] border-[#E8E8E8] dark:border-[#222222] text-[#111111] dark:text-[#FAF5F2] hover:bg-[#F2F3F5] dark:hover:bg-[#2A2A2D] hover:border-[#C8C8C0] dark:hover:border-[#333333]"}`}>
                  <div className="flex items-center justify-between w-full"><span className="text-sm">{FLAGS[code] || info.symbol}</span><span className="text-[10px] font-bold tracking-wider opacity-70">{code}</span></div>
                  <span className="text-[11px] font-semibold truncate mt-1.5">{info.symbol} - {code}</span>
                </button>
              );
            })}
          </div>
        </div>
      </ModalWrapper>
      */}
      </main>
      <SiteFooter />
      <BottomTabBar />
    </div>
  );
}
