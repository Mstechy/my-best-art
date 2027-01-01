import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Search, Package, Pencil, Copy, Trash2, ImagePlus, Eye, EyeOff, Archive, Clock, CheckCircle2, AlertCircle, X, Heart, ShoppingCart, GripVertical, Play, Upload, RotateCcw, Star, Globe, Minus, ChevronLeft, ChevronRight } from "lucide-react";
import AnimatedSection from "@/components/AnimatedSection";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { COUNTRIES, countryName } from "@/lib/countries";
import { findCategoryConfig, findProductTypeConfig, getCategoryAttributes, getProductType, getProductVideos, getProductTypesForCategory, getRequiredFields, mergeCategoryAttributes } from "@/lib/categoryConfig";
import { loadProductTypeSchemas, mergeProductTypeConfigs, validateProductAttributeValues, type ProductTypeSchema } from "@/lib/productAttributeSchema";
import { getCategorySchemaSummary } from "@/lib/categorySchemaRegistry";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { uploadProductImagePair, IMAGE_CACHE_CONTROL } from "@/lib/productImages";
import { checkImageUpload, readImageDimensionsFromFile } from "@/lib/imageDimensions";
import ProductImage from "@/components/product/ProductImage";
import ProductVideoPlayer from "@/components/product/ProductVideoPlayer";
import { generateSku } from "@/lib/sku";
import { createVisualHash } from "@/lib/visualHash";
import { clearDraftMedia, loadDraftMedia, saveDraftMedia, type RestoredMedia } from "@/lib/listingDraftMedia";
import { buildListingQualityWarnings, buildListingReadiness } from "@/lib/listingReadiness";
import { getCategoryPathLabel } from "@/lib/cataloguePresentation";
import { getLaptopTitleQuality, getPhoneTitleQuality } from "@/lib/productListingPresentation";
import { googleFeedIssues, isValidGtin } from "@/lib/googleFeed";
import { normalizeSellerListingDescription, normalizeSellerListingTitle, normalizeSellerListingValue } from "@/lib/sellerProductCsv";
import { buildSellerListingSuggestions } from "@/lib/sellerListingAssistant";
import { getSellerListingGuidance } from "@/lib/sellerListing/listingGuidance";
import { filterSellerCategories, getSellerCategoryPolicy } from "@/lib/sellerListing/categoryPolicy";
import { useCurrency } from "@/hooks/useCurrency";
import SellerProductCsvImporter from "@/components/seller/SellerProductCsvImporter";

import { MAX_PRODUCT_IMAGES, MAX_IMAGE_SIZE_BYTES, MAX_VIDEO_SIZE_BYTES, MAX_DOCUMENT_SIZE_BYTES, ACCEPTED_IMAGE_TYPES, LISTING_CURRENCIES, VARIATION_TYPES, variationTypeDetails, splitVariantValues, variantValueKey, optionColorVariantKey, deriveVariantAttributes, type UploadState, type ImageMediaItem, type DescriptionImageItem, type VideoMediaItem, type VariantDraft, type ProductFormDraft } from "@/lib/sellerListing/listingForm";
import { getListingHealth, getListingOfferSummary, getSellerStatusAction, normalizeProductRow, type Category, type ProductVariant, type Product, type ProductRow } from "@/lib/sellerListing/listingEntities";
import { formatModerationAge } from "@/lib/moderationQueue";
import { clearListingCloudDraft, loadListingCloudDraft, saveListingCloudDraft } from "@/lib/listingCloudDraft";

const LISTING_STEPS = [
  { value: "basic", label: "Basics", nextLabel: "Options" },
  { value: "variants", label: "Options", nextLabel: "Details" },
  { value: "specs", label: "Details", nextLabel: "Photos" },
  { value: "media", label: "Photos", nextLabel: "Review" },
  { value: "preview", label: "Review", nextLabel: "Submit" },
] as const;

const SELLER_PRODUCTS_QUERY_TIMEOUT_MS = 20_000;

function withSellerProductsTimeout<T>(promiseLike: PromiseLike<T>, timeoutMs = SELLER_PRODUCTS_QUERY_TIMEOUT_MS): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("The product list took too long to respond.")), timeoutMs);
  });
  return Promise.race([Promise.resolve(promiseLike), timeout]).finally(() => {
    if (timeoutId) clearTimeout(timeoutId);
  });
}

/**
 * Apply the vendor upload rules to picked files.
 *
 * Module scope rather than component scope for two reasons: draft recovery and the
 * picker must judge a file IDENTICALLY - otherwise the way to publish a 600px photo
 * would be to save the draft and reopen it - and a module-level function cannot go
 * stale inside a `useCallback`.
 *
 * The rules themselves live in `checkImageUpload`, which is pure and unit-tested.
 * This function only does the file I/O around them and splits the outcome into
 * "publish" and "tell the seller why not".
 */
async function reviewImageFiles(
  files: File[],
  options: { measure?: boolean } = {},
) {
  const accepted: File[] = [];
  const errors: string[] = [];
  const warnings = new Set<string>();

  for (const file of files) {
    // Measuring is skipped when the file has already been measured once (a draft
    // restore): the bytes are unchanged, so the answer is the same, and waiting on a
    // decode would delay reopening a half-finished listing by a round trip through
    // the image decoder. A file that cannot be decoded is allowed through either
    // way - it is published with a 1:1 reserved box rather than refused for a
    // metadata quirk.
    const dimensions = options.measure === false
      ? null
      : await readImageDimensionsFromFile(file).catch(() => null);
    const result = checkImageUpload({
      width: dimensions?.width,
      height: dimensions?.height,
      bytes: file.size,
      type: file.type,
      name: file.name,
      maxBytes: MAX_IMAGE_SIZE_BYTES,
    });
    if (result.errors.length > 0) errors.push(`${file.name}: ${result.errors.join(" ")}`);
    else accepted.push(file);
    result.warnings.forEach((warning) => warnings.add(warning));
  }

  return { accepted, errors, warnings: [...warnings] };
}

/** Restored draft files were already measured when first selected. Keep this
 * path synchronous so reopening a draft does not briefly show an empty gallery
 * while a needless promise round-trip runs. The same format and size rules are
 * still applied before the file is rendered. */
function reviewRestoredImageFiles(files: File[]) {
  const accepted: File[] = [];
  const errors: string[] = [];
  for (const file of files) {
    const result = checkImageUpload({
      bytes: file.size,
      type: file.type,
      name: file.name,
      maxBytes: MAX_IMAGE_SIZE_BYTES,
    });
    if (result.errors.length > 0) errors.push(`${file.name}: ${result.errors.join(" ")}`);
    else accepted.push(file);
  }
  return { accepted, errors };
}

export default function SellerProducts() {
  const { formatPrice } = useCurrency();
  const { user, profile, role } = useAuth();
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [productCount, setProductCount] = useState(0);
  const [productPage, setProductPage] = useState(0);
  const [stats, setStats] = useState<Record<string, { views: number; saves: number; orders: number }>>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statsWarning, setStatsWarning] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkStock, setBulkStock] = useState("");
  const [needsAttentionOnly, setNeedsAttentionOnly] = useState(false);
  const [deleteProductId, setDeleteProductId] = useState<string | null>(null);
  const productPageSize = 24;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [listingMinimized, setListingMinimized] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formTab, setFormTab] = useState("basic");

  // Form state — basic
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [compareAtPrice, setCompareAtPrice] = useState("");
  const [currency, setCurrency] = useState("NGN");
  const [categoryId, setCategoryId] = useState("");
  const [stockQuantity, setStockQuantity] = useState("");
  const [sku, setSku] = useState(() => generateSku());
  const [imageItems, setImageItems] = useState<ImageMediaItem[]>([]);
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([]);
  const [videoItems, setVideoItems] = useState<VideoMediaItem[]>([]);
  const [removedVideoUrls, setRemovedVideoUrls] = useState<string[]>([]);
  const [draggedImageId, setDraggedImageId] = useState<string | null>(null);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [showSoldCount, setShowSoldCount] = useState(true);
  const [flashDealEnabled, setFlashDealEnabled] = useState(false);
  const [flashDealDiscount, setFlashDealDiscount] = useState("");
  const [flashDealStart, setFlashDealStart] = useState("");
  const [flashDealEnd, setFlashDealEnd] = useState("");
  const [seoSlug, setSeoSlug] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [descriptionImageItems, setDescriptionImageItems] = useState<DescriptionImageItem[]>([]);
  const [removedDescriptionImageUrls, setRemovedDescriptionImageUrls] = useState<string[]>([]);
  const [draggedDescriptionImageId, setDraggedDescriptionImageId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [compareAtError, setCompareAtError] = useState("");
  const [descriptionError, setDescriptionError] = useState("");
  const [altWarning, setAltWarning] = useState(false);

  // Form state — specifications
  const [brand, setBrand] = useState("");
  const [gtin, setGtin] = useState("");
  const [mpn, setMpn] = useState("");
  const [weight, setWeight] = useState("");
  const [dimensions, setDimensions] = useState("");
  const [material, setMaterial] = useState("");
  const [color, setColor] = useState("");
  const [condition, setCondition] = useState("new");
  const [warrantyPeriod, setWarrantyPeriod] = useState("none");
  const [shippingInfo, setShippingInfo] = useState("");
  const [keyFeatures, setKeyFeatures] = useState<string[]>([""]);
  const [tagsInput, setTagsInput] = useState("");
  const [shipsTo, setShipsTo] = useState<string[]>([]);
  const [categoryAttributes, setCategoryAttributes] = useState<Record<string, string>>({});
  const [productTypeKey, setProductTypeKey] = useState("");
  const [existingProductVideos, setExistingProductVideos] = useState<string[]>([]);
  const [variantRows, setVariantRows] = useState<VariantDraft[]>([]);
  const [variantColorValues, setVariantColorValues] = useState("");
  const [variantStorageValues, setVariantStorageValues] = useState("");
  const [variantPrimaryOption, setVariantPrimaryOption] = useState("storage");

  const [saving, setSaving] = useState(false);
  const [savedProductId, setSavedProductId] = useState<string | null>(null);
  const draftKey = user ? `tradibu:product-listing-draft:${user.id}` : "";
  const sellerId = user?.id;
  const [cloudDraftStatus, setCloudDraftStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  // Auto-generate slug from title until the seller edits it manually
  useEffect(() => {
    if (slugTouched) return;
    const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    setSeoSlug(slug);
  }, [title, slugTouched]);

  const fetchProducts = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    let query = supabase
      .from("products")
      .select("*, product_images(*), product_variants(id, option_values, sku, price, stock_quantity, image_url, is_active, sort_order)", { count: "exact" })
      .eq("seller_id", user.id)
      .order("created_at", { ascending: false })
      .range(productPage * productPageSize, (productPage + 1) * productPageSize - 1);
    if (search.trim()) query = query.ilike("title", `%${search.trim()}%`);
    let response: {
      data: ProductRow[] | null;
      error: { message: string } | null;
      count: number | null;
    };
    try {
      response = await withSellerProductsTimeout<{
        data: ProductRow[] | null;
        error: { message: string } | null;
        count: number | null;
      }>(query as unknown as PromiseLike<{
        data: ProductRow[] | null;
        error: { message: string } | null;
        count: number | null;
      }>);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "The product list could not be loaded.";
      setLoadError(message);
      toast({ title: "Could not load products", description: message, variant: "destructive" });
      setLoading(false);
      return;
    }
    const { data, error, count } = response;
    if (error) {
      setLoadError(error.message || "The product list could not be loaded.");
      toast({ title: "Could not load products", description: error.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    setLoadError(null);
    setProductCount(count ?? 0);
    const normalizedProducts = (data as unknown as ProductRow[] ?? []).map(normalizeProductRow);
    // A listing is one catalogue entity. Deduplicate by immutable id at the
    // view boundary so a repeated relation row can never render duplicate cards.
    setProducts([...new Map(normalizedProducts.map((product) => [product.id, product])).values()]);
    setLoading(false);

    // fetch per-product stats
    const ids = (data || []).map((p) => (p as unknown as ProductRow).id);
    if (ids.length) {
      const s: Record<string, { views: number; saves: number; orders: number }> = {};
      ids.forEach((id) => { s[id] = { views: 0, saves: 0, orders: 0 }; });
      let productStats: { product_id: string; views: number; saves: number; orders: number }[] | null = null;
      let productStatsError: { message: string } | null = null;
      try {
        const statsResponse = await withSellerProductsTimeout<{
          data: { product_id: string; views: number; saves: number; orders: number }[] | null;
          error: { message: string } | null;
        }>((supabase as any).rpc("seller_product_stats", {
          p_seller_id: user.id,
          p_product_ids: ids,
        }));
        productStats = statsResponse.data;
        productStatsError = statsResponse.error;
      } catch (caught) {
        productStatsError = { message: caught instanceof Error ? caught.message : "Performance stats unavailable." };
      }
      setStatsWarning(Boolean(productStatsError));
      if (productStatsError) console.warn("[SellerProducts] product stats unavailable", productStatsError);
      (productStats || []).forEach((row: { product_id: string; views: number; saves: number; orders: number }) => {
        if (s[row.product_id]) s[row.product_id] = { views: Number(row.views) || 0, saves: Number(row.saves) || 0, orders: Number(row.orders) || 0 };
      });
      setStats(s);
    }
  }, [user, productPage, productPageSize, search, toast]);

  const fetchCategories = useCallback(async () => {
    const [{ data, error }, schemaResult] = await Promise.all([
      supabase.from("categories").select("*").order("sort_order"),
      loadProductTypeSchemas(),
    ]);
    if (error) {
      toast({ title: "Could not load product categories", description: error.message, variant: "destructive" });
    } else {
      const schemasByCategory = new Map<string, ProductTypeSchema[]>();
      schemaResult.schemas.forEach((schema) => {
        const current = schemasByCategory.get(schema.categoryId) ?? [];
        current.push(schema);
        schemasByCategory.set(schema.categoryId, current);
      });
      setCategories((data ?? []).map((category) => {
        const productTypes = schemasByCategory.get(category.id) ?? [];
        return {
          ...(category as Category),
          productTypes,
          schema_ready: productTypes.length > 0 || getCategorySchemaSummary(category).status !== "unmapped",
        };
      }));
    }
    setCategoriesLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, [fetchProducts, fetchCategories]);

  useEffect(() => {
    if (loading || productPage === 0 || productPage * productPageSize < productCount) return;
    setProductPage(Math.max(0, Math.ceil(productCount / productPageSize) - 1));
  }, [loading, productCount, productPage, productPageSize]);

  useEffect(() => {
    if (!dialogOpen || editingProduct || !draftKey) return;
    const draft: ProductFormDraft = { title, description, price, compareAtPrice, currency, categoryId, stockQuantity, sku, brand, gtin, mpn, weight, dimensions, material, color, condition, warrantyPeriod, shippingInfo, keyFeatures, tagsInput, shipsTo, categoryAttributes, productTypeKey, variantRows, variantColorValues, variantStorageValues, variantPrimaryOption, showSoldCount, formTab, seoSlug, metaDescription, lowStockThreshold };
    localStorage.setItem(draftKey, JSON.stringify(draft));
  }, [dialogOpen, editingProduct, draftKey, title, description, price, compareAtPrice, currency, categoryId, stockQuantity, sku, brand, gtin, mpn, weight, dimensions, material, color, condition, warrantyPeriod, shippingInfo, keyFeatures, tagsInput, shipsTo, categoryAttributes, productTypeKey, variantRows, variantColorValues, variantStorageValues, variantPrimaryOption, showSoldCount, formTab, seoSlug, metaDescription, lowStockThreshold]);

  const draftPayload = useMemo<ProductFormDraft>(() => ({
    title, description, price, compareAtPrice, currency, categoryId, stockQuantity, sku, brand, gtin, mpn,
    weight, dimensions, material, color, condition, warrantyPeriod, shippingInfo, keyFeatures, tagsInput,
    shipsTo, categoryAttributes, productTypeKey, variantRows, variantColorValues, variantStorageValues,
    variantPrimaryOption, showSoldCount, formTab, seoSlug, metaDescription, lowStockThreshold,
  }), [title, description, price, compareAtPrice, currency, categoryId, stockQuantity, sku, brand, gtin, mpn,
    weight, dimensions, material, color, condition, warrantyPeriod, shippingInfo, keyFeatures, tagsInput,
    shipsTo, categoryAttributes, productTypeKey, variantRows, variantColorValues, variantStorageValues,
    variantPrimaryOption, showSoldCount, formTab, seoSlug, metaDescription, lowStockThreshold]);

  useEffect(() => {
    if (!dialogOpen || editingProduct || !sellerId) return;
    setCloudDraftStatus("saving");
    const timer = window.setTimeout(() => {
      void saveListingCloudDraft(sellerId, draftPayload)
        .then(() => setCloudDraftStatus("saved"))
        .catch(() => setCloudDraftStatus("error"));
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [dialogOpen, editingProduct, sellerId, draftPayload]);

  // Persist the attached files alongside the text draft.
  //
  // localStorage cannot hold a File, so photos used to be lost on every reload
  // and the seller had to re-pick them. The blobs live in IndexedDB instead (see
  // `@/lib/listingDraftMedia`).
  //
  // Debounced for two reasons: `saveDraftMedia` replaces the whole set for the
  // draft, so writing on every keystroke-adjacent state change would re-blob
  // megabytes of images continuously; and an alt-text keystroke re-renders the
  // media lists. The trailing edge means the final set is always written.
  const mediaSignature = useMemo(
    () => [imageItems, descriptionImageItems, videoItems, docFile].map((group) => {
      if (Array.isArray(group)) return group.map((item) => `${item.id}:${item.file?.name ?? ""}:${item.file?.size ?? 0}`).join(",");
      return group ? `${group.name}:${group.size}` : "";
    }).join("|"),
    [imageItems, descriptionImageItems, videoItems, docFile],
  );

  useEffect(() => {
    if (editingProduct || !draftKey) return;
    const files = [
      ...imageItems.filter((item) => item.file).map((item) => ({ kind: "image" as const, itemId: item.id, file: item.file as File })),
      ...descriptionImageItems.filter((item) => item.file).map((item) => ({ kind: "descriptionImage" as const, itemId: item.id, file: item.file as File })),
      ...videoItems.filter((item) => item.file).map((item) => ({ kind: "video" as const, itemId: item.id, file: item.file as File })),
      ...(docFile ? [{ kind: "doc" as const, itemId: "doc", file: docFile }] : []),
    ];
    if (files.length === 0) return;
    const timer = window.setTimeout(() => {
      void saveDraftMedia(draftKey, files);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [mediaSignature, draftKey, editingProduct, imageItems, descriptionImageItems, videoItems, docFile]);

  /**
   * Turn restored Files back into the shape the form renders.
   *
   * The object URLs must be minted fresh on every restore: the ones in the saved
   * draft died with the page that created them, and a URL that 404s would show
   * the seller a broken image for a photo they can plainly see in their
   * picker. The first image stays primary so a saved ordering survives.
   */
  const applyRestoredMedia = useCallback((media: RestoredMedia) => {
    if (media.images.length > 0) {
      // Restored photos are held to the same rules as freshly picked ones. A draft
      // saved before these rules existed must not become the way around them. The
      // measurement is skipped: these files were measured when they were first
      // picked, the bytes have not changed, and a decode here would only delay
      // reopening a half-finished listing.
      const { accepted, errors } = reviewRestoredImageFiles(media.images);
      if (errors.length > 0) {
        toast({
          title: "Some restored images were skipped",
          description: errors.slice(0, 3).join(" "),
          variant: "destructive",
        });
      }
      if (accepted.length === 0) return;
      setImageItems((prev) => [
        ...prev,
        ...accepted.map((file, index) => ({
          id: `restored-${Date.now()}-${index}`,
          file,
          url: URL.createObjectURL(file),
          name: file.name,
          isPrimary: prev.length === 0 && index === 0,
          alt: "",
          status: "pending" as UploadState,
          progress: 0,
        })),
      ]);
    }
    if (media.descriptionImages.length > 0) {
      setDescriptionImageItems((prev) => [
        ...prev,
        ...media.descriptionImages.map((file, index) => ({
          id: `restored-desc-${Date.now()}-${index}`,
          file,
          url: URL.createObjectURL(file),
          name: file.name,
          alt: "",
          status: "pending" as UploadState,
          progress: 0,
        })),
      ]);
    }
    if (media.videos.length > 0) {
      setVideoItems((prev) => [
        ...prev,
        ...media.videos.map((file, index) => ({
          id: `restored-video-${Date.now()}-${index}`,
          file,
          url: URL.createObjectURL(file),
          name: file.name,
          status: "pending" as UploadState,
          progress: 0,
        })),
      ]);
    }
    if (media.doc) setDocFile(media.doc);
  }, [toast]);

  const applyDraftValues = useCallback((draft: ProductFormDraft) => {
    setTitle(draft.title || ""); setDescription(draft.description || ""); setPrice(draft.price || "");
    setCompareAtPrice(draft.compareAtPrice || ""); setCurrency(draft.currency || "NGN");
    setCategoryId(draft.categoryId || ""); setStockQuantity(draft.stockQuantity || "");
    setSku(draft.sku || generateSku()); setBrand(draft.brand || ""); setGtin(draft.gtin || "");
    setMpn(draft.mpn || ""); setWeight(draft.weight || ""); setDimensions(draft.dimensions || "");
    setMaterial(draft.material || ""); setColor(draft.color || ""); setCondition(draft.condition || "new");
    setWarrantyPeriod(draft.warrantyPeriod || "none"); setShippingInfo(draft.shippingInfo || "");
    setKeyFeatures(draft.keyFeatures?.length ? draft.keyFeatures : [""]);
    setTagsInput(draft.tagsInput || ""); setShipsTo(draft.shipsTo || []);
    setCategoryAttributes(draft.categoryAttributes || {}); setProductTypeKey(draft.productTypeKey || "");
    setVariantRows(draft.variantRows || []); setVariantColorValues(draft.variantColorValues || "");
    setVariantStorageValues(draft.variantStorageValues || ""); setVariantPrimaryOption(draft.variantPrimaryOption || "storage");
    setShowSoldCount(draft.showSoldCount ?? true); setFormTab(draft.formTab || "basic");
    setSeoSlug(draft.seoSlug || ""); setMetaDescription(draft.metaDescription || "");
    setLowStockThreshold(draft.lowStockThreshold || "5");
  }, []);

  // When a seller returns from another tab or route, reopen the unfinished
  // listing automatically. They should never need to press Add Product again
  // just to recover work already entered.
  //
  // This recovery must run only when the signed-in seller changes (draftKey),
  // never when the dialog opens or closes: reacting to dialogOpen would undo
  // "Minimize" and immediately reopen the form the seller just put away. The
  // live dialog state is mirrored into a ref so the effect can read the latest
  // values without listing them as dependencies.
  const recoveryStateRef = useRef({ dialogOpen, editingProduct });
  recoveryStateRef.current = { dialogOpen, editingProduct };

  useEffect(() => {
    const { dialogOpen: isDialogOpen, editingProduct: productBeingEdited } = recoveryStateRef.current;
    if (!draftKey || isDialogOpen || productBeingEdited) return;
    const saved = localStorage.getItem(draftKey);
    if (!saved && sellerId) {
      void loadListingCloudDraft(sellerId).then((cloudDraft) => {
        if (!cloudDraft || recoveryStateRef.current.dialogOpen || recoveryStateRef.current.editingProduct) return;
        const draft = cloudDraft.payload;
        const hasContent = Boolean(draft.title || draft.description || draft.price || draft.categoryId || draft.productTypeKey);
        if (!hasContent) return;
        applyDraftValues(draft);
        setDialogOpen(true);
        setCloudDraftStatus("saved");
        toast({ title: "Cloud draft restored", description: "Your text, settings, and workflow position were recovered. Photos from the original device are not available here yet." });
      }).catch(() => {
        // A missing migration or an offline session should never block local use.
      });
      return;
    }
    if (!saved) return;
    try {
      const draft = JSON.parse(saved) as ProductFormDraft;
      const hasContent = Boolean(draft.title || draft.description || draft.price || draft.categoryId || draft.productTypeKey);
      if (!hasContent) return;
      applyDraftValues(draft);
      setDialogOpen(true);
      // Restore the files too. The draft is only worth reopening once the
      // blobs are back, so the dialog is opened first and the media applied as
      // soon as the read resolves. A failed read leaves the text draft intact
      // and simply reports that photos must be re-picked.
      void loadDraftMedia(draftKey)
        .then((media) => {
          const restoredCount = media.images.length + media.descriptionImages.length + media.videos.length + (media.doc ? 1 : 0);
          if (restoredCount === 0) {
            toast({ title: "Unfinished listing reopened", description: "Continue exactly where you left off. Your photos could not be restored; please re-select them." });
            return;
          }
          applyRestoredMedia(media);
          toast({ title: "Unfinished listing reopened", description: `Continue exactly where you left off. ${restoredCount} file${restoredCount === 1 ? "" : "s"} restored.` });
        })
        .catch(() => {
          toast({ title: "Unfinished listing reopened", description: "Continue where you left off. Your photos could not be restored; please re-select them." });
        });
    } catch {
      localStorage.removeItem(draftKey);
    }
    // Both entries are stable - `toast` is memoised by use-toast and
    // `applyRestoredMedia` depends only on it - so this effect still runs once per
    // signed-in seller rather than on every render.
  }, [draftKey, toast, applyRestoredMedia, applyDraftValues, sellerId]);

  const revokeLocalMediaUrls = () => {
    imageItems.forEach((item) => {
      if (item.file) URL.revokeObjectURL(item.url);
    });
    videoItems.forEach((item) => {
      if (item.file) URL.revokeObjectURL(item.url);
    });
    descriptionImageItems.forEach((item) => {
      if (item.file) URL.revokeObjectURL(item.url);
    });
  };

  const addImageFiles = async (files: File[]) => {
    const remaining = MAX_PRODUCT_IMAGES - imageItems.length;
    const eligible = files.filter((file) => ACCEPTED_IMAGE_TYPES.has(file.type) && file.size <= MAX_IMAGE_SIZE_BYTES);
    if (eligible.length === 0) {
      toast({ title: "Images not added", description: `Use JPG, PNG, or WebP files up to 10 MB and at least 800px on the short side. A product can have up to ${MAX_PRODUCT_IMAGES} images.`, variant: "destructive" });
      return;
    }
    if (remaining <= 0) {
      toast({ title: "Image limit reached", description: `A product can have up to ${MAX_PRODUCT_IMAGES} images. Remove one to add another.`, variant: "destructive" });
      return;
    }

    // Measured here rather than at publish time so the seller learns about an
    // unusable photo while they are still choosing them, not after filling in the
    // whole form.
    const { accepted, errors, warnings } = await reviewImageFiles(eligible.slice(0, remaining));
    if (errors.length > 0) {
      toast({ title: "Some images skipped", description: errors.slice(0, 3).join(" "), variant: "destructive" });
    }
    if (warnings.length > 0) {
      toast({ title: "Image tip", description: warnings.join(" ") });
    }
    if (accepted.length === 0) return;

    setImageItems((prev) => {
      const next = [
        ...prev,
        ...accepted.map((file, index): ImageMediaItem => ({
          id: `local-image-${Date.now()}-${index}-${file.name}`,
          file,
          url: URL.createObjectURL(file),
          name: file.name,
          isPrimary: prev.length === 0 && index === 0,
          alt: "",
          status: "local",
          progress: 0,
        })),
      ];
      return next.some((item) => item.isPrimary) ? next : next.map((item, index) => ({ ...item, isPrimary: index === 0 }));
    });
  };

  const addVideoFiles = (files: File[]) => {
    const accepted = files.filter((file) => (/video\/(mp4|quicktime|webm)/i.test(file.type) || /\.(mp4|mov|webm)$/i.test(file.name)) && file.size <= MAX_VIDEO_SIZE_BYTES).slice(0, Math.max(0, 3 - videoItems.length));
    if (accepted.length === 0) {
      toast({ title: "Videos not added", description: "Use MP4, MOV, or WebM files up to 100 MB. A product can have up to 3 videos.", variant: "destructive" });
      return;
    }
    if (accepted.length < files.length) toast({ title: "Some videos skipped", description: "Videos must be MP4, MOV, or WebM and no larger than 100 MB." });
    setVideoItems((prev) => [
      ...prev,
      ...accepted.map((file, index): VideoMediaItem => ({
        id: `local-video-${Date.now()}-${index}-${file.name}`,
        file,
        url: URL.createObjectURL(file),
        name: file.name,
        status: "local",
        progress: 0,
      })),
    ].slice(0, 3));
  };

  const removeImageItem = (id: string) => {
    setImageItems((prev) => {
      const removed = prev.find((item) => item.id === id);
      if (removed?.file) URL.revokeObjectURL(removed.url);
      if (removed?.dbId) setRemovedImageIds((ids) => [...ids, removed.dbId!]);
      const next = prev.filter((item) => item.id !== id);
      return next.some((item) => item.isPrimary) ? next : next.map((item, index) => ({ ...item, isPrimary: index === 0 }));
    });
  };

  const removeVideoItem = (id: string) => {
    setVideoItems((prev) => {
      const removed = prev.find((item) => item.id === id);
      if (removed?.file) URL.revokeObjectURL(removed.url);
      else if (removed) setRemovedVideoUrls((urls) => [...urls, removed.url]);
      return prev.filter((item) => item.id !== id);
    });
  };

  const setPrimaryImage = (id: string) => {
    setImageItems((prev) => prev.map((item) => ({ ...item, isPrimary: item.id === id })));
  };

  const moveImageItem = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setImageItems((prev) => {
      const fromIndex = prev.findIndex((item) => item.id === fromId);
      const toIndex = prev.findIndex((item) => item.id === toId);
      if (fromIndex < 0 || toIndex < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const updateImageUploadState = (id: string, patch: Partial<ImageMediaItem>) => {
    setImageItems((prev) => prev.map((item) => item.id === id ? { ...item, ...patch } : item));
  };

  const updateVideoUploadState = (id: string, patch: Partial<VideoMediaItem>) => {
    setVideoItems((prev) => prev.map((item) => item.id === id ? { ...item, ...patch } : item));
  };

  const addDescriptionImageFiles = (files: File[]) => {
    const remaining = 20 - descriptionImageItems.length;
    const imageFiles = files.filter((file) => ACCEPTED_IMAGE_TYPES.has(file.type) && file.size <= MAX_IMAGE_SIZE_BYTES).slice(0, Math.max(0, remaining));
    if (imageFiles.length === 0) {
      toast({ title: "Description photos not added", description: "Use JPG, PNG, or WebP files up to 10 MB. A product can have up to 20 description photos.", variant: "destructive" });
      return;
    }
    if (imageFiles.length < files.length) toast({ title: "Some photos skipped", description: "Use JPG, PNG, or WebP files up to 10 MB; maximum 20 description photos." });
    setDescriptionImageItems((prev) => [
      ...prev,
      ...imageFiles.map((file, index): DescriptionImageItem => ({
        id: `local-desc-image-${Date.now()}-${index}-${file.name}`,
        file,
        url: URL.createObjectURL(file),
        name: file.name,
        alt: "",
        status: "local",
        progress: 0,
      })),
    ].slice(0, 20));
  };

  const removeDescriptionImageItem = (id: string) => {
    setDescriptionImageItems((prev) => {
      const removed = prev.find((item) => item.id === id);
      if (removed?.file) URL.revokeObjectURL(removed.url);
      else if (removed) setRemovedDescriptionImageUrls((urls) => [...urls, removed.url]);
      return prev.filter((item) => item.id !== id);
    });
  };

  const moveDescriptionImageItem = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setDescriptionImageItems((prev) => {
      const fromIndex = prev.findIndex((item) => item.id === fromId);
      const toIndex = prev.findIndex((item) => item.id === toId);
      if (fromIndex < 0 || toIndex < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const updateDescriptionImageState = (id: string, patch: Partial<DescriptionImageItem>) => {
    setDescriptionImageItems((prev) => prev.map((item) => item.id === id ? { ...item, ...patch } : item));
  };

  const resetForm = () => {
    revokeLocalMediaUrls();
    setTitle(""); setDescription(""); setPrice(""); setCompareAtPrice(""); setCurrency("NGN");
    setCategoryId(""); setStockQuantity(""); setSku(generateSku()); setImageItems([]); setVideoItems([]);
    setRemovedImageIds([]); setRemovedVideoUrls([]); setDraggedImageId(null); setSavedProductId(null);
    setDocFile(null); setShowSoldCount(true);
    setBrand(""); setGtin(""); setMpn(""); setWeight(""); setDimensions(""); setMaterial("");
    setColor(""); setCondition("new"); setWarrantyPeriod("none"); setShippingInfo("");
    setKeyFeatures([""]); setTagsInput(""); setShipsTo([]); setCategoryAttributes({});
    setProductTypeKey(""); setExistingProductVideos([]); setVariantRows([]); setVariantColorValues(""); setVariantStorageValues(""); setVariantPrimaryOption("storage");
    setSlugTouched(false); setSeoSlug(""); setMetaDescription(""); setLowStockThreshold("5");
    setDescriptionImageItems([]); setRemovedDescriptionImageUrls([]); setDraggedDescriptionImageId(null);
    setFlashDealEnabled(false); setFlashDealDiscount(""); setFlashDealStart(""); setFlashDealEnd("");
    setEditingProduct(null); setFormTab("basic");
  };

  const openNewProduct = () => {
    // A minimized form stays fully mounted in this page state, including files.
    // Reopening it must not rebuild the form from localStorage.
    if (listingMinimized) {
      setListingMinimized(false);
      setDialogOpen(true);
      return;
    }
    resetForm();
    const saved = draftKey ? localStorage.getItem(draftKey) : null;
    // A draft can hold photos with no text at all, so the files are checked
    // independently of the localStorage entry. `resetForm` already cleared the
    // in-memory lists, so nothing gets duplicated on the way back in.
    void loadDraftMedia(draftKey || "").then((media) => {
      const restoredCount = media.images.length + media.descriptionImages.length + media.videos.length + (media.doc ? 1 : 0);
      if (restoredCount > 0) applyRestoredMedia(media);
      if (saved) {
        try {
          const draft = JSON.parse(saved) as ProductFormDraft;
          applyDraftValues(draft);
          toast({
            title: "Unfinished listing restored",
            description: restoredCount > 0
              ? `Your text, settings and ${restoredCount} file${restoredCount === 1 ? "" : "s"} were recovered.`
              : "Your text and settings were recovered. Please reselect any files before submitting.",
          });
        } catch {
          if (draftKey) localStorage.removeItem(draftKey);
        }
      } else if (restoredCount > 0) {
        toast({ title: "Unfinished photos restored", description: `${restoredCount} file${restoredCount === 1 ? "" : "s"} from your last session were recovered.` });
      } else if (user) {
        void loadListingCloudDraft(user.id).then((cloudDraft) => {
          if (!cloudDraft) return;
          applyDraftValues(cloudDraft.payload);
          setCloudDraftStatus("saved");
          toast({ title: "Cloud draft restored", description: "Your text and settings were recovered. Please select photos on this device before submitting." });
        }).catch(() => undefined);
      }
    });
    setDialogOpen(true);
  };

  const minimizeNewListing = () => {
    setDialogOpen(false);
    setListingMinimized(true);
    toast({ title: "Listing minimized", description: "Your form and selected files are kept. Come back any time on this device." });
  };

  const handleListingDialogChange = (open: boolean) => {
    if (open) {
      setDialogOpen(true);
      return;
    }
    if (editingProduct) {
      setDialogOpen(false);
      setListingMinimized(false);
      resetForm();
      return;
    }
    minimizeNewListing();
  };

  const discardNewDraft = () => {
    if (draftKey) {
      localStorage.removeItem(draftKey);
      // The photos live outside localStorage, so they must be deleted explicitly
      // or the next "Add Product" would resurrect the discarded images.
      void clearDraftMedia(draftKey);
    }
    if (user) void clearListingCloudDraft(user.id).catch(() => undefined);
    resetForm();
    setDialogOpen(false);
    setListingMinimized(false);
    toast({ title: "Unfinished listing discarded" });
  };

  const openEdit = async (product: Product) => {
    setListingMinimized(false);
    setEditingProduct(product);
    setCurrency(product.currency || "NGN");
    setTitle(product.title);
    setDescription(product.description || "");
    setPrice(String(product.price));
    setCompareAtPrice(product.compare_at_price ? String(product.compare_at_price) : "");
    setCategoryId(product.category_id || "");
    setStockQuantity(String(product.stock_quantity));
    setSku(product.sku || "");
    setBrand(product.brand || "");
    setGtin(product.gtin || "");
    setMpn(product.mpn || "");
    setWeight(product.weight || "");
    setDimensions(product.dimensions || "");
    setMaterial(product.material || "");
    setColor(product.color || "");
    setCondition(product.condition || "new");
    setWarrantyPeriod(product.warranty_period || "none");
    setShippingInfo(product.shipping_info || "");
    setSeoSlug(product.seo_slug || "");
    setMetaDescription(product.meta_description || "");
    setLowStockThreshold(String(product.low_stock_threshold ?? 5));
    setSlugTouched(Boolean(product.seo_slug));
    setKeyFeatures(product.key_features?.length ? product.key_features : [""]);
    setTagsInput(product.tags?.join(", ") || "");
    setShipsTo(product.ships_to || []);
    setShowSoldCount(product.show_sold_count ?? true);
    setProductTypeKey(getProductType(product.variants)?.key || "");
    const savedVideos = getProductVideos(product.variants);
    setExistingProductVideos(savedVideos);
    setFlashDealEnabled(!!product.flash_deal_discount_percent);
    setFlashDealDiscount((product.flash_deal_discount_percent ?? 0).toString());
    setFlashDealStart((product.flash_deal_start_at || "").slice(0, 16));
    setFlashDealEnd((product.flash_deal_end_at || "").slice(0, 16));
    setImageItems(
      [...(product.product_images || [])]
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((image, index) => ({
          id: `existing-image-${image.id}`,
          dbId: image.id,
          url: image.image_url,
          name: `Image ${index + 1}`,
          isPrimary: image.is_primary,
          alt: image.alt || "",
          status: "uploaded" as const,
          progress: 100,
        }))
    );
    setVideoItems(savedVideos.map((url, index) => ({
      id: `existing-video-${index}-${url}`,
      url,
      name: `Product video ${index + 1}`,
      status: "uploaded" as const,
      progress: 100,
    })));
    setDescriptionImageItems(
      (product.description_images || [])
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((image, index) => ({
          id: `existing-desc-image-${index}-${image.url}`,
          url: image.url,
          name: `Description photo ${index + 1}`,
          alt: image.alt || "",
          status: "uploaded" as const,
          progress: 100,
        }))
    );
    setRemovedImageIds([]);
    setRemovedVideoUrls([]);
    setRemovedDescriptionImageUrls([]);
    setSavedProductId(product.id);
    setCategoryAttributes({
      brand: product.brand || "",
      weight: product.weight || "",
      dimensions: product.dimensions || "",
      material: product.material || "",
      color: product.color || "",
      condition: product.condition || "",
      warranty: product.warranty || "",
      ...getCategoryAttributes(product.variants),
    });
    setDocFile(null);
    const { data: variants } = await supabase.from("product_variants").select("id, option_values, sku, price, stock_quantity, image_url").eq("product_id", product.id).order("sort_order");
    const loadedVariantRows = (variants ?? []).map((variant: ProductVariant) => {
      const imageUrl = variant.image_url || "";
      const sourceImage = (product.product_images || []).find((image) => image.image_url === imageUrl);
      const extraOption = Object.entries(variant.option_values || {}).find(([key, value]) => key !== "size" && key !== "color" && Boolean(value));
      return { key: variant.id, size: variant.option_values?.size || "", color: variant.option_values?.color || "", optionName: extraOption?.[0] || "", optionValue: extraOption?.[1] || "", sku: variant.sku || "", price: variant.price == null ? "" : String(variant.price), stock: String(variant.stock_quantity), imageUrl, imageSourceId: sourceImage ? `existing-image-${sourceImage.id}` : undefined };
    });
    setVariantRows(loadedVariantRows);
    setVariantColorValues([...new Set(loadedVariantRows.map((row) => row.color).filter(Boolean))].join(", "));
    const primaryOption = loadedVariantRows.find((row) => row.optionName.trim())?.optionName.toLowerCase() || "storage";
    setVariantPrimaryOption(primaryOption);
    setVariantStorageValues([...new Set(loadedVariantRows.filter((row) => row.optionName.toLowerCase() === primaryOption).map((row) => row.optionValue).filter(Boolean))].join(", "));
    setFormTab("basic");
    setDialogOpen(true);
  };

  const openDuplicate = async (product: Product) => {
    await openEdit(product);

    // Reuse only seller-owned listing content. A duplicate must enter the normal
    // draft/approval path as a new product, so it must not retain the source id,
    // source image row ids, promotion window, moderation state, or sales history.
    setEditingProduct(null);
    setSavedProductId(null);
    setTitle(`Copy of ${product.title}`);
    setSku(generateSku());
    setStockQuantity("0");
    setFlashDealEnabled(false);
    setFlashDealDiscount("");
    setFlashDealStart("");
    setFlashDealEnd("");
    setSeoSlug("");
    setSlugTouched(false);
    setImageItems((items) => items.map(({ dbId: _dbId, ...item }) => item));
    setRemovedImageIds([]);
    setRemovedVideoUrls([]);
    setRemovedDescriptionImageUrls([]);
    setFormTab("basic");
    setDialogOpen(true);
    toast({
      title: "Listing copied into a new draft",
      description: "Review the title, price, stock and photos before submitting it for approval.",
    });
  };

  const generateStorageColorMatrix = () => {
    const colors = splitVariantValues(variantColorValues);
    const primaryValues = splitVariantValues(variantStorageValues);
    const primaryOptionDetails = variationTypeDetails(variantPrimaryOption);
    if (colors.length === 0 && primaryValues.length === 0) {
      toast({ title: "Add option values", description: `Enter at least one ${primaryOptionDetails.label.toLowerCase()} or colour before generating SKU rows.`, variant: "destructive" });
      return;
    }

    const colorValues = colors.length > 0 ? colors : [""];
    const optionValues = primaryValues.length > 0 ? primaryValues : [""];
    const combinationCount = colorValues.length * optionValues.length;
    if (combinationCount > 100) {
      toast({ title: "Too many SKU combinations", description: "Use up to 100 colour and option combinations in one listing.", variant: "destructive" });
      return;
    }

    const existingRows = new Map(variantRows.map((row) => [optionColorVariantKey(row.color, row.optionName, row.optionValue), row]));
    const baseSku = sku.trim() || generateSku();
    const generatedAt = Date.now();
    const nextRows = colorValues.flatMap((variantColor) => optionValues.map((optionValue, index) => {
      const existing = existingRows.get(optionColorVariantKey(variantColor, variantPrimaryOption, optionValue));
      const suffix = [variantValueKey(variantColor), variantValueKey(optionValue)].filter(Boolean).join("-").toUpperCase();
      return existing ?? {
        key: `matrix-${generatedAt}-${index}-${variantValueKey(variantColor)}-${variantValueKey(optionValue)}`,
        size: "",
        color: variantColor,
        optionName: optionValue ? variantPrimaryOption : "",
        optionValue,
        sku: suffix ? `${baseSku}-${suffix}` : `${baseSku}-${index + 1}`,
        // A variant must carry its own price. Leaving this blank makes the
        // seller deliberately price the exact Storage/Colour SKU below,
        // instead of accidentally selling every size at the base price.
        price: "",
        stock: "0",
        imageUrl: "",
      };
    }));

    setVariantRows(nextRows);
    toast({ title: "SKU matrix ready", description: `${nextRows.length} SKU row${nextRows.length === 1 ? "" : "s"} generated. Enter the price and stock for each exact option before publishing.` });
  };

  const handleSave = async () => {
    if (!user) return;
    if (gtin.trim() && !isValidGtin(gtin)) {
      toast({ title: "Check the GTIN", description: "Enter a valid 8, 12, 13, or 14-digit GTIN, or leave this optional field blank.", variant: "destructive" });
      setFormTab("basic");
      return;
    }
    if (!title.trim()) {
      toast({ title: "Add a product title", description: "Every listing needs a title before it can be submitted.", variant: "destructive" });
      setFormTab("basic");
      return;
    }
    if (!categoryId) {
      toast({ title: "Choose a category", description: "Select a category before submitting this product.", variant: "destructive" });
      setFormTab("basic");
      return;
    }
    const categoryForSubmission = categories.find(c => c.id === categoryId) ?? null;
    const categoryPolicy = getSellerCategoryPolicy(categoryForSubmission, categoryId, {
      schemaReady: Boolean(categoryForSubmission?.productTypes?.length),
    });
    if (!categoryPolicy.canSubmit) {
      toast({ title: "Category is not ready for seller listings", description: categoryPolicy.reason ?? "Choose a supported category before submitting this product.", variant: "destructive" });
      setFormTab("basic");
      return;
    }
    if (!productTypeKey) {
      toast({ title: "Choose a product type", description: "Select a product type so buyers see the right details.", variant: "destructive" });
      setFormTab("basic");
      return;
    }
    if (!imageItems.length) {
      toast({ title: "Add a product image", description: "Listings need at least one clear product image before they can be submitted.", variant: "destructive" });
      setFormTab("media");
      return;
    }
    const hasVariantRows = variantRows.length > 0;
    const invalidVariant = variantRows.some(row => (
      (!row.size.trim() && !row.color.trim() && !(row.optionValue || "").trim()) ||
      Boolean((row.optionName || "").trim()) !== Boolean((row.optionValue || "").trim()) ||
      !Number.isFinite(Number(row.price)) || Number(row.price) <= 0 ||
      !Number.isInteger(Number(row.stock)) || Number(row.stock) < 0
    ));
    const variantKeys = variantRows.map(row => `${row.size.trim().toLowerCase()}|${row.color.trim().toLowerCase()}|${(row.optionName || "").trim().toLowerCase()}|${(row.optionValue || "").trim().toLowerCase()}`);
    if (invalidVariant || new Set(variantKeys).size !== variantKeys.length) {
      toast({ title: "Complete SKU prices and stock", description: "Every SKU needs an option, its own price above zero, a whole stock quantity, and a unique combination.", variant: "destructive" }); setFormTab("variants"); return;
    }

    // The parent listing uses the lowest purchasable SKU price and total SKU
    // stock. Buyers still pay and reserve stock from their selected SKU.
    const numericPrice = hasVariantRows
      ? Math.min(...variantRows.map((row) => Number(row.price)))
      : Number(price);
    const numericCompareAtPrice = compareAtPrice ? Number(compareAtPrice) : null;
    const numericStock = hasVariantRows
      ? variantRows.reduce((total, row) => total + Number(row.stock), 0)
      : Number(stockQuantity || 0);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      toast({ title: "Enter a valid price", description: "For a single-price product, enter the price in Basic info. For options, enter a price on every SKU row.", variant: "destructive" });
      setFormTab("basic");
      return;
    }
    if (numericCompareAtPrice !== null && (!Number.isFinite(numericCompareAtPrice) || numericCompareAtPrice <= numericPrice)) {
      setCompareAtError("Compare-at price must be higher than the sale price.");
      toast({ title: "Check compare-at price", description: "Compare-at price must be higher than the sale price.", variant: "destructive" });
      setFormTab("basic");
      return;
    }
    if (!Number.isInteger(numericStock) || numericStock < 0) {
      toast({ title: "Check stock quantity", description: "Stock must be a whole number of zero or more.", variant: "destructive" });
      setFormTab("basic");
      return;
    }
    if (description.trim().length < 80) {
      setDescriptionError("Description must be at least 80 characters.");
      toast({ title: "Add a product description", description: "Write at least 80 characters so buyers know exactly what they are getting.", variant: "destructive" });
      setFormTab("basic");
      return;
    }
    // Alt-text warning (non-blocking, per PRD)
    const missingAlt = [...imageItems, ...descriptionImageItems].some(item => !item.alt.trim());
    setAltWarning(missingAlt);
    // Key features are no longer collected in the form, so the gate is gone.
    // The description below is the required buyer-facing content and is checked
    // separately. `keyFeatures` is still initialised from any stored value and
    // written back unchanged, so editing an older listing never wipes it.
    const cleanFeatures = keyFeatures.map(f => f.trim()).filter(Boolean).slice(0, 5);
    const cleanTags = tagsInput.split(",").map(t => t.trim()).filter(Boolean);
    const derivedDeviceAttributes = isDeviceListing ? deriveVariantAttributes(variantRows) : {};
    const baseListingAttributes = {
      brand,
      condition,
      weight,
      dimensions,
      material,
      color,
    };
    const cleanCategoryAttributes = Object.fromEntries(
      Object.entries({ ...categoryAttributes, ...baseListingAttributes, ...derivedDeviceAttributes })
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value)
    );
    const warrantyText = warrantyPeriod === "none" ? null :
      warrantyPeriod === "lifetime" ? "Lifetime Warranty" :
      warrantyPeriod;
    const selectedCategory = categories.find(c => c.id === categoryId);
    const selectedConfig = findCategoryConfig(selectedCategory);
    const selectedProductType = mergeProductTypeConfigs(
      getProductTypesForCategory(selectedCategory),
      selectedCategory?.productTypes ?? [],
    ).find((type) => type.key === productTypeKey) ?? findProductTypeConfig(selectedCategory, productTypeKey);

    // A device SKU matrix must describe one consistent primary option. This
    // keeps storage/RAM/processor values authoritative instead of allowing one
    // row to silently mean something different from the rest of the matrix.
    if (isDeviceListing && variantRows.length > 0) {
      const deviceOptionNames = [...new Set(variantRows.map((row) => row.optionName.trim().toLowerCase()).filter(Boolean))];
      const hasColourVariants = variantRows.some((row) => row.color.trim());
      const inconsistentDeviceOption = deviceOptionNames.length > 1 || (
        deviceOptionNames.length === 1 && variantRows.some((row) => (
          row.optionName.trim().toLowerCase() !== deviceOptionNames[0] || !row.optionValue.trim()
        ))
      );
      const incompleteColour = hasColourVariants && variantRows.some((row) => !row.color.trim());
      if (inconsistentDeviceOption || incompleteColour) {
        toast({
          title: `Complete ${isPhoneListing ? "phone" : "laptop"} options`,
          description: `Every ${isPhoneListing ? "phone" : "laptop"} SKU must use the same primary option and include a colour when colour variants are used.`,
          variant: "destructive",
        });
        setFormTab("variants");
        return;
      }
    }
    // The old "at least 3 specifications" gate was an arbitrary count that sat in
    // front of the real one and hard-blocked publishing with a toast, even for a
    // product type that only defines two fields. The required-field check below
    // is the meaningful gate, because it knows which fields the chosen product
    // type actually demands.
    //
    // Extra specifications still help buyers compare listings, so a thin set is
    // now a non-blocking warning rather than a wall. Publishing is only refused
    // for a genuinely missing required field.
    const minimumSpecificationCount = 3;
    if (Object.keys(cleanCategoryAttributes).length < minimumSpecificationCount) {
      toast({
        title: "Fewer specifications than recommended",
        description: `This listing has ${Object.keys(cleanCategoryAttributes).length} of ${minimumSpecificationCount} recommended specifications. More detail helps buyers compare it, but you can publish now.`,
      });
    }
    const missingRequiredFields = getRequiredFields(selectedProductType)
      .filter(key => !cleanCategoryAttributes[key]?.trim())
      .map(key => selectedProductType.fields.find(field => field.key === key)?.label || key);
    if (missingRequiredFields.length > 0) {
      toast({
        title: "Complete the required specifications",
        description: `Add: ${missingRequiredFields.join(", ")}.`,
        variant: "destructive",
      });
      setFormTab("specs");
      return;
    }
    const attributeValidationErrors = validateProductAttributeValues(selectedProductType, cleanCategoryAttributes);
    if (attributeValidationErrors.length > 0) {
      toast({
        title: "Check the product specifications",
        description: attributeValidationErrors.slice(0, 3).join(" "),
        variant: "destructive",
      });
      setFormTab("specs");
      return;
    }

    setSaving(true);

    const attr = (key: string) => cleanCategoryAttributes[key] || "";

    const flashDealFields = flashDealEnabled && flashDealDiscount && flashDealStart && flashDealEnd
      ? {
          flash_deal_discount_percent: Math.round(Number(flashDealDiscount)),
          flash_deal_start_at: new Date(flashDealStart).toISOString(),
          flash_deal_end_at: new Date(flashDealEnd).toISOString(),
        }
      : {
          flash_deal_discount_percent: null,
          flash_deal_start_at: null,
          flash_deal_end_at: null,
        };

    const productData: Record<string, unknown> = {
      seller_id: user.id,
      title: title.trim(),
      description: description.trim() || null,
      price: numericPrice,
      compare_at_price: compareAtPrice ? parseFloat(compareAtPrice) : null,
      currency,
      category_id: categoryId || null,
      stock_quantity: numericStock,
      seo_slug: seoSlug.trim() || null,
      meta_description: metaDescription.trim() || null,
      low_stock_threshold: parseInt(lowStockThreshold) || 5,
      sku: sku.trim() || null,
      brand: (brand || attr("brand")).trim() || null,
      gtin: gtin.trim() || null,
      mpn: mpn.trim() || null,
      weight: (attr("weight") || weight).trim() || null,
      dimensions: (attr("dimensions") || dimensions).trim() || null,
      material: (attr("material") || material).trim() || null,
      color: (attr("color") || color).trim() || null,
      condition: condition.toLowerCase(),
      warranty: attr("warranty") || warrantyText,
      warranty_period: warrantyPeriod === "none" ? null : warrantyPeriod,
      // Preserve legacy product shipping text on edits; new listings rely on the
      // platform policy and do not ask sellers to enter shipping terms.
      shipping_info: editingProduct?.shipping_info ?? null,
      key_features: cleanFeatures,
      tags: cleanTags.length > 0 ? cleanTags : null,
      ships_to: shipsTo,
      show_sold_count: showSoldCount,
      // Moderation metadata belongs to administrators. Keep it out of the
      // seller-owned update payload; the database trigger intentionally rejects
      // seller changes to these fields. Admins can review the seller's updated
      // listing and clear or replace the moderation request through the admin
      // approval workflow.
      ...flashDealFields,
      variants: { ...mergeCategoryAttributes(editingProduct?.variants, {
        categoryGroup: selectedConfig.title,
        ...cleanCategoryAttributes,
      }, { key: selectedProductType.key, label: selectedProductType.label }, existingProductVideos),
        sizes: [...new Set(variantRows.map(row => row.size.trim()).filter(Boolean))],
        colors: [...new Set(variantRows.map(row => row.color.trim()).filter(Boolean))],
      },
    };

    let productId = editingProduct?.id || savedProductId;

    if (productId) {
      const { error } = await supabase.from("products").update(productData as never).eq("id", productId);
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); setSaving(false); return; }
    } else {
      // New listings stay private drafts until variants and media finish. This
      // prevents a partial upload from becoming an active moderation item.
      const { data, error } = await supabase.from("products").insert({ ...productData, status: "draft" } as never).select("id").single();
      if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); setSaving(false); return; }
      productId = (data as { id: string }).id;
      setSavedProductId((data as { id: string }).id);
    }

    let mediaHadError = false;
    // Gallery images are uploaded first. This lets a colour/SKU reuse a gallery
    // photo without making the seller upload the same file twice.
    const galleryImageUrls = new Map(imageItems.filter((item) => !item.file).map((item) => [item.id, item.url]));

    if (removedImageIds.length > 0) {
      const { error } = await supabase.from("product_images").delete().in("id", removedImageIds);
      if (error) mediaHadError = true;
    }

    if (productId) {
      for (let i = 0; i < imageItems.length; i++) {
        const item = imageItems[i];
        if (item.dbId) {
          const { error } = await supabase.from("product_images").update({
            sort_order: i,
            is_primary: item.isPrimary,
            alt: item.alt.trim() || null,
          } as never).eq("id", item.dbId);
          if (error) {
            mediaHadError = true;
            updateImageUploadState(item.id, { status: "error", error: error.message });
          }
          continue;
        }
        if (!item.file && item.url) {
          // A duplicated listing reuses the source listing's public media URL.
          // Create a new product_images row so the source listing remains
          // independent; orders, reviews and analytics are never copied.
          const { data: inserted, error: insertError } = await supabase.from("product_images").insert({
            product_id: productId,
            image_url: item.url,
            is_primary: item.isPrimary,
            sort_order: i,
            alt: item.alt.trim() || null,
          } as never).select("id").single();
          if (insertError) {
            mediaHadError = true;
            updateImageUploadState(item.id, { status: "error", error: insertError.message });
          } else {
            updateImageUploadState(item.id, { dbId: (inserted as { id: string }).id, status: "uploaded", progress: 100 });
          }
          continue;
        }
        if (!item.file) continue;
        try {
          updateImageUploadState(item.id, { status: "uploading", progress: 20, error: undefined });
          const visualHash = await createVisualHash(item.file);
          const { originalUrl, cardSmallUrl, dimensions, bytes, format } = await uploadProductImagePair(item.file, `${user.id}/${productId}`);
          updateImageUploadState(item.id, { progress: 80 });
          const { data: inserted, error: insertError } = await supabase.from("product_images").insert({
            product_id: productId,
            image_url: originalUrl,
            card_small_url: cardSmallUrl,
            is_primary: item.isPrimary,
            sort_order: i,
            alt: item.alt.trim() || null,
            visual_hash: visualHash.hash,
            visual_hash_buckets: visualHash.buckets,
            // The intrinsic size, so every card can reserve its exact box before the
            // file loads (the whole point of the waterfall feed's stability). NULL
            // when the image could not be decoded - the card then reserves 1:1.
            image_width: dimensions?.width ?? null,
            image_height: dimensions?.height ?? null,
            image_bytes: bytes,
            image_format: format,
          } as never).select("id").single();
          if (insertError) throw insertError;
          galleryImageUrls.set(item.id, originalUrl);
          updateImageUploadState(item.id, { dbId: (inserted as { id: string }).id, file: undefined, url: originalUrl, status: "uploaded", progress: 100 });
        } catch (error) {
          mediaHadError = true;
          const message = error instanceof Error ? error.message : "Upload failed";
          console.error("[SellerProducts] image upload error", error);
          updateImageUploadState(item.id, {
            status: "error",
            progress: 0,
            error: message,
          });
          toast({
            title: "Image upload failed",
            description: message,
            variant: "destructive",
          });
        }
      }
    }

    if (productId) {
      const unavailableSource = variantRows.find((row) => row.imageSourceId && !galleryImageUrls.get(row.imageSourceId));
      if (unavailableSource) {
        toast({ title: "Variant image unavailable", description: "The selected gallery image could not be uploaded. Please try again.", variant: "destructive" });
        setSaving(false);
        return;
      }
      const variantRowsWithImages: VariantDraft[] = [];
      for (const row of variantRows) {
        let imageUrl = row.imageSourceId ? (galleryImageUrls.get(row.imageSourceId) || "") : row.imageUrl.trim();
        if (row.imageFile) {
          try {
            const ext = row.imageFile.name.split(".").pop();
            const filePath = `${user.id}/${productId}/variant_${row.key}_${Date.now()}.${ext}`;
            const { error: uploadError } = await supabase.storage.from("product-images").upload(filePath, row.imageFile, { contentType: row.imageFile.type || "image/jpeg", cacheControl: IMAGE_CACHE_CONTROL });
            if (uploadError) throw uploadError;
            const { data: urlData } = supabase.storage.from("product-images").getPublicUrl(filePath);
            imageUrl = urlData.publicUrl;
          } catch (error) {
            const message = error instanceof Error ? error.message : "Variant image upload failed";
            toast({ title: "Variant image upload failed", description: message, variant: "destructive" });
            setSaving(false);
            return;
          }
        }
        variantRowsWithImages.push({ ...row, imageUrl });
      }
      const variantPayload = variantRowsWithImages.map((row, sort_order) => ({
        option_values: {
          ...(row.size.trim() ? { size: row.size.trim() } : {}),
          ...(row.color.trim() ? { color: row.color.trim() } : {}),
          ...((row.optionName || "").trim() && (row.optionValue || "").trim()
            ? { [(row.optionName || "").trim().toLowerCase().replace(/\s+/g, "_")]: (row.optionValue || "").trim() }
            : {}),
        },
        sku: row.sku.trim() || null,
        price: row.price ? Number(row.price) : null,
        stock_quantity: Number(row.stock),
        image_url: row.imageUrl || null,
        sort_order,
      }));
      const { error: variantsError } = await (supabase as any).rpc("replace_product_variants", {
        p_product_id: productId,
        p_variants: variantPayload,
      });
      if (variantsError) { toast({ title: "Could not save variants", description: variantsError.message, variant: "destructive" }); setSaving(false); return; }
    }

    // Upload description photos and save as JSONB in products.description_images
    if (productId && (descriptionImageItems.length > 0 || removedDescriptionImageUrls.length > 0)) {
      const finalDescriptionImages: { url: string; alt: string | null; order: number }[] = [];
      for (let i = 0; i < descriptionImageItems.length; i++) {
        const item = descriptionImageItems[i];
        if (!item.url) {
          continue;
        }
        if (!item.file) {
          if (!removedDescriptionImageUrls.includes(item.url)) {
            finalDescriptionImages.push({ url: item.url, alt: item.alt.trim() || null, order: i });
          }
          continue;
        }
        try {
          updateDescriptionImageState(item.id, { status: "uploading", progress: 20, error: undefined });
          const ext = item.file.name.split(".").pop();
          const filePath = `${user.id}/${productId}/desc_${Date.now()}_${i}.${ext}`;
          const { error: uploadError } = await supabase.storage.from("product-images").upload(filePath, item.file, {
            contentType: item.file.type || "image/jpeg",
            cacheControl: IMAGE_CACHE_CONTROL,
          });
          if (uploadError) throw uploadError;
          updateDescriptionImageState(item.id, { progress: 85 });
          const { data: urlData } = supabase.storage.from("product-images").getPublicUrl(filePath);
          finalDescriptionImages.push({ url: urlData.publicUrl, alt: item.alt.trim() || null, order: i });
          updateDescriptionImageState(item.id, { file: undefined, url: urlData.publicUrl, status: "uploaded", progress: 100 });
        } catch (error) {
          mediaHadError = true;
          const message = error instanceof Error ? error.message : "Upload failed";
          updateDescriptionImageState(item.id, { status: "error", progress: 0, error: message });
          toast({ title: "Description photo upload failed", description: message, variant: "destructive" });
        }
      }
      const { error: descUpdateError } = await supabase
        .from("products")
        .update({ description_images: finalDescriptionImages } as never)
        .eq("id", productId);
      if (descUpdateError) {
        console.error("[SellerProducts] description images update failed", descUpdateError);
        mediaHadError = true;
      }
    }

    // Upload optional PDF document
    if (docFile && productId) {
      try {
        const ext = docFile.name.split(".").pop();
        const path = `${user.id}/${productId}/doc_${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("product-images").upload(path, docFile);
        if (upErr) throw upErr;
        const { data: urlData } = supabase.storage.from("product-images").getPublicUrl(path);
        await supabase.from("product_documents").insert({
          product_id: productId,
          url: urlData.publicUrl,
          label: docFile.name,
        });
      } catch (error) {
        mediaHadError = true;
        const message = error instanceof Error ? error.message : "Document upload failed";
        toast({
          title: "Document upload failed",
          description: message,
          variant: "destructive",
        });
      }
    }

    // Upload optional product videos and save URLs in variants JSON.
    if (productId && (videoItems.length > 0 || removedVideoUrls.length > 0 || existingProductVideos.length > 0)) {
      const finalVideos: string[] = [];
      for (let i = 0; i < videoItems.slice(0, 3).length; i++) {
        const item = videoItems[i];
        if (!item.file) {
          if (!removedVideoUrls.includes(item.url)) finalVideos.push(item.url);
          continue;
        }
        try {
          updateVideoUploadState(item.id, { status: "uploading", progress: 20, error: undefined });
          const ext = item.file.name.split(".").pop();
          const filePath = `${user.id}/${productId}/video_${Date.now()}_${i}.${ext}`;
          const { error: uploadError } = await supabase.storage.from("product-images").upload(filePath, item.file, {
            contentType: item.file.type || "video/mp4",
            cacheControl: IMAGE_CACHE_CONTROL,
          });
          if (uploadError) throw uploadError;
          updateVideoUploadState(item.id, { progress: 85 });
          const { data: urlData } = supabase.storage.from("product-images").getPublicUrl(filePath);
          finalVideos.push(urlData.publicUrl);
          updateVideoUploadState(item.id, { file: undefined, url: urlData.publicUrl, status: "uploaded", progress: 100 });
        } catch (error) {
          mediaHadError = true;
          const message = error instanceof Error ? error.message : "Upload failed";
          updateVideoUploadState(item.id, {
            status: "error",
            progress: 0,
            error: message,
          });
          toast({
            title: "Video upload failed",
            description: message,
            variant: "destructive",
          });
        }
      }

      const mergedVariants = mergeCategoryAttributes(
        productData.variants as Record<string, unknown>,
        cleanCategoryAttributes,
        { key: selectedProductType.key, label: selectedProductType.label },
        finalVideos
      );
      const { error: videoUpdateError } = await supabase
        .from("products")
        .update({ variants: mergedVariants })
        .eq("id", productId);

      if (videoUpdateError) {
        console.error("[SellerProducts] video metadata update failed", videoUpdateError);
        mediaHadError = true;
      }

      setExistingProductVideos(finalVideos);
    }

    if (mediaHadError) {
      setSaving(false);
      setFormTab("media");
      toast({
        title: "Some media did not upload",
        description: "The product details were saved. Review failed media and retry.",
        variant: "destructive",
      });
      fetchProducts();
      return;
    }

    if (isDeviceListing && (condition === "used" || condition === "refurbished")) {
      const evidenceFields = (isPhoneListing
        ? ["carrierStatus", "activationLockStatus"]
        : ["batteryHealth", "cosmeticCondition"])
        .filter((key) => !cleanCategoryAttributes[key]?.trim());
      if (evidenceFields.length > 0 || imageItems.length < 3) {
        toast({
          title: `Add used-${isPhoneListing ? "phone" : "laptop"} evidence`,
          description: `${evidenceFields.length > 0 ? (isPhoneListing ? "State the carrier/network lock and account-lock status. " : "State the battery health and cosmetic condition. ") : ""}${imageItems.length < 3 ? "Add at least three photos showing the device, screen, and condition." : ""}`,
          variant: "destructive",
        });
        setFormTab(evidenceFields.length > 0 ? "specs" : "media");
        return;
      }
    }

    // A listing becomes active only after all required media and variant writes
    // have completed. Approval still controls public visibility. Drafts that
    // are reopened from the catalogue use this same reviewed path; the card
    // eye action never bypasses these checks.
    if (productId && (!editingProduct || editingProduct.status === "draft")) {
      const { error: activateError } = await supabase.from("products").update({ status: "active" } as never).eq("id", productId);
      if (activateError) {
        setSaving(false);
        toast({ title: "Could not submit listing", description: activateError.message, variant: "destructive" });
        return;
      }
    }

    toast({
      title: editingProduct ? "Product updated" : "Product submitted for approval",
      description: editingProduct ? undefined : "Your product will be visible on the marketplace once approved by admin.",
    });
    if (draftKey) {
      localStorage.removeItem(draftKey);
      // The listing is live now, so the stored blobs are dead weight. Clearing
      // them also keeps the next "Add Product" from recovering this listing's
      // photos into a fresh draft.
      void clearDraftMedia(draftKey);
    }
    if (user) void clearListingCloudDraft(user.id).catch(() => undefined);
    resetForm();
    setDialogOpen(false);
    setListingMinimized(false);
    setSaving(false);
    fetchProducts();
  };

  const handleNextStep = () => {
    const stepIndex = LISTING_STEPS.findIndex((step) => step.value === formTab);
    if (stepIndex < 0 || stepIndex >= LISTING_STEPS.length - 1) return;

    if (formTab === "basic") {
      if (!categoryId || !productTypeKey || !title.trim()) {
        toast({ title: "Complete the product identity", description: "Choose a category, product type, and title before moving on.", variant: "destructive" });
        return;
      }
      if (description.trim().length < 80) {
        setDescriptionError("Description must be at least 80 characters.");
        toast({ title: "Add product details", description: "Write at least 80 characters so buyers understand the product.", variant: "destructive" });
        return;
      }
      if (variantRows.length === 0 && (!Number.isFinite(Number(price)) || Number(price) <= 0)) {
        toast({ title: "Add a valid price", description: "Use a base price now, or continue to Options and create SKU prices.", variant: "destructive" });
        return;
      }
    }

    if (formTab === "variants" && variantRows.length > 0) {
      const invalid = variantRows.some((row) => (
        (!row.size.trim() && !row.color.trim() && !row.optionValue.trim())
        || Boolean(row.optionName.trim()) !== Boolean(row.optionValue.trim())
        || !Number.isFinite(Number(row.price)) || Number(row.price) <= 0
        || !Number.isInteger(Number(row.stock)) || Number(row.stock) < 0
      ));
      if (invalid) {
        toast({ title: "Complete the SKU rows", description: "Every option needs a value, price above zero, and whole-number stock before continuing.", variant: "destructive" });
        return;
      }
    }

    if (formTab === "specs") {
      const effective = { ...categoryAttributes, ...deviceOptionAttributes };
      const missing = [...requiredSpecificationKeys].filter((key) => !effective[key]?.trim());
      if (missing.length > 0) {
        toast({ title: "Complete the required details", description: "Finish the fields marked * before adding photos.", variant: "destructive" });
        return;
      }
      const specificationErrors = validateProductAttributeValues(selectedProductTypeConfig, effective);
      if (specificationErrors.length > 0) {
        toast({ title: "Check the product details", description: specificationErrors.slice(0, 3).join(" "), variant: "destructive" });
        return;
      }
    }

    if (formTab === "media" && imageItems.length === 0) {
      toast({ title: "Add a main product photo", description: "At least one clear product image is required before review.", variant: "destructive" });
      return;
    }

    setFormTab(LISTING_STEPS[stepIndex + 1].value);
  };

  const handleTabChange = (value: string) => {
    const targetIndex = LISTING_STEPS.findIndex((step) => step.value === value);
    const currentIndex = LISTING_STEPS.findIndex((step) => step.value === formTab);
    if (targetIndex < 0 || currentIndex < 0) return;
    if (targetIndex <= currentIndex) {
      setFormTab(value);
      return;
    }
    if (targetIndex === currentIndex + 1) handleNextStep();
  };

  const toggleStatus = async (product: Product) => {
    const statusAction = getSellerStatusAction(product.status);
    if (statusAction !== "move-to-draft") {
      // Drafts must pass the full form/media/SKU validation in handleSave.
      // Archived listings have no status shortcut at all.
      if (statusAction === "review-draft") {
        toast({ title: "Review this draft before publishing", description: "Open the listing, check its required details and photos, then submit it for approval." });
        await openEdit(product);
      } else {
        toast({ title: "Archived listings cannot be activated here", description: "Edit the listing if you need to review its content, or leave it archived." });
      }
      return;
    }
    const newStatus = "draft";
    const { error } = await supabase.from("products").update({ status: newStatus }).eq("id", product.id);
    if (error) {
      toast({ title: "Could not update product status", description: error.message, variant: "destructive" });
      return;
    }
    fetchProducts();
  };

  const archiveProduct = async (id: string) => {
    const { error } = await supabase.from("products").update({ status: "archived" }).eq("id", id);
    if (error) {
      toast({ title: "Could not archive product", description: error.message, variant: "destructive" });
      return;
    }
    fetchProducts();
  };

  const updateSelectedProductStatus = async (status: "draft" | "archived") => {
    if (selectedProductIds.length === 0) return;
    setBulkSaving(true);
    const { error } = await supabase.from("products").update({ status }).in("id", selectedProductIds);
    setBulkSaving(false);
    if (error) {
      toast({ title: "Could not update selected products", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: `${selectedProductIds.length} product${selectedProductIds.length === 1 ? "" : "s"} ${status === "archived" ? "archived" : "moved to drafts"}` });
    setSelectedProductIds([]);
    fetchProducts();
  };

  const applyBulkPriceAndStock = async () => {
    if (selectedProductIds.length === 0) return;
    const updates: { price?: number; stock_quantity?: number } = {};
    if (bulkPrice.trim()) {
      const value = Number(bulkPrice);
      if (!Number.isFinite(value) || value <= 0) {
        toast({ title: "Check the price", description: "Enter a price greater than zero, or leave it blank.", variant: "destructive" });
        return;
      }
      updates.price = value;
    }
    if (bulkStock.trim()) {
      const value = Number(bulkStock);
      if (!Number.isInteger(value) || value < 0) {
        toast({ title: "Check the stock", description: "Enter a whole number of zero or more, or leave it blank.", variant: "destructive" });
        return;
      }
      updates.stock_quantity = value;
    }
    if (Object.keys(updates).length === 0) {
      toast({ title: "Nothing to update", description: "Enter a base price or stock quantity first.", variant: "destructive" });
      return;
    }

    setBulkSaving(true);
    const { error } = await supabase.from("products").update(updates).in("id", selectedProductIds);
    setBulkSaving(false);
    if (error) {
      toast({ title: "Could not update selected products", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Selected listings updated", description: `${selectedProductIds.length} base listing${selectedProductIds.length === 1 ? "" : "s"} updated.` });
    setBulkEditOpen(false);
    setBulkPrice("");
    setBulkStock("");
    setSelectedProductIds([]);
    fetchProducts();
  };

  const deleteProduct = async (id: string) => {
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) {
      toast({ title: "Could not delete product", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Product deleted" });
    fetchProducts();
  };

  // addFeature / removeFeature / updateFeature were removed with the Key Features
  // input. The `keyFeatures` state stays because it still carries any previously
  // stored values through an edit so they are written back unchanged.

  const filtered = products.filter((product) => {
    const category = categories.find((item) => item.id === product.category_id);
    return product.title.toLowerCase().includes(search.toLowerCase()) &&
      (!needsAttentionOnly || getListingHealth(product, category).length > 0);
  });

  const selectedCategory = categories.find(c => c.id === categoryId) || null;
  const sellerSelectableCategories = useMemo(
    () => filterSellerCategories(categories, categoryId),
    [categories, categoryId],
  );
  const selectedCategoryConfig = findCategoryConfig(selectedCategory);
  const selectedCategorySchema = getCategorySchemaSummary(selectedCategory, { productTypes: selectedCategory?.productTypes });
  const selectableProductTypes = useMemo(
    () => mergeProductTypeConfigs(getProductTypesForCategory(selectedCategory), selectedCategory?.productTypes ?? []),
    [selectedCategory],
  );
  const selectedProductTypeConfig = selectableProductTypes.find((type) => type.key === productTypeKey)
    ?? findProductTypeConfig(selectedCategory, productTypeKey);
  const requiredSpecificationKeys = useMemo(
    () => productTypeKey ? new Set(getRequiredFields(selectedProductTypeConfig)) : new Set<string>(),
    [productTypeKey, selectedProductTypeConfig],
  );
  const isPhoneListing = Boolean(productTypeKey) && (selectedProductTypeConfig.key === "mobile-phones" || selectedProductTypeConfig.key === "phones");
  const isLaptopListing = Boolean(productTypeKey) && selectedProductTypeConfig.key === "laptops";
  const isDeviceListing = isPhoneListing || isLaptopListing;
  const primaryVariationDetails = variationTypeDetails(variantPrimaryOption);
  const hasVariantRows = variantRows.length > 0;
  const deviceOptionAttributes = useMemo(
    () => isDeviceListing ? deriveVariantAttributes(variantRows) : {},
    [isDeviceListing, variantRows],
  );
  const baseCategoryAttributes = useMemo(() => ({
    brand: brand.trim(),
    condition: condition ? `${condition[0].toUpperCase()}${condition.slice(1)}` : "",
    weight: weight.trim(),
    dimensions: dimensions.trim(),
    material: material.trim(),
    color: color.trim(),
  }), [brand, condition, weight, dimensions, material, color]);
  const effectiveCategoryAttributes = useMemo(
    () => ({ ...categoryAttributes, ...baseCategoryAttributes, ...deviceOptionAttributes }),
    [categoryAttributes, baseCategoryAttributes, deviceOptionAttributes],
  );
  const listingSuggestions = useMemo(
    () => buildSellerListingSuggestions({
      productTypeLabel: selectedProductTypeConfig.label,
      currentTitle: title,
      fields: selectedProductTypeConfig.fields,
      categoryAttributes: effectiveCategoryAttributes,
      requiredKeys: [...requiredSpecificationKeys],
    }),
    [selectedProductTypeConfig, title, effectiveCategoryAttributes, requiredSpecificationKeys],
  );
  const listingGuidance = useMemo(
    () => getSellerListingGuidance(selectedCategory?.slug, productTypeKey, selectedProductTypeConfig.label),
    [productTypeKey, selectedCategory?.slug, selectedProductTypeConfig.label],
  );
  const blankSuggestionLabels = useMemo(() => [
    !title.trim() && listingSuggestions.title ? "title" : null,
    !description.trim() && listingSuggestions.description ? "product details" : null,
    !metaDescription.trim() && listingSuggestions.metaDescription ? "search description" : null,
    !tagsInput.trim() && listingSuggestions.tags.length > 0 ? "tags" : null,
  ].filter((value): value is string => Boolean(value)), [
    title,
    description,
    metaDescription,
    tagsInput,
    listingSuggestions,
  ]);
  const showLegacySizeColumn = variantRows.some((row) => Boolean(row.size.trim()));
  const showColourColumn = variantRows.some((row) => Boolean(row.color.trim())) || Boolean(variantColorValues.trim());
  const variantRowsWithPrices = variantRows.filter((row) => Number.isFinite(Number(row.price)) && Number(row.price) > 0);
  const lowestVariantPrice = variantRowsWithPrices.length > 0 ? Math.min(...variantRowsWithPrices.map((row) => Number(row.price))) : null;
  const totalVariantStock = variantRows.reduce((total, row) => total + (Number.isInteger(Number(row.stock)) && Number(row.stock) > 0 ? Number(row.stock) : 0), 0);
  // Single source of truth for "can this be submitted?" and "what is missing?".
  // Each entry carries the tab it belongs to, so the submit button can send the
  // seller straight to whatever is missing instead of just refusing to submit.
  // handleSave re-checks all of it before writing, so this list can only ever be
  // more forgiving than the real validation, never less.
  const listingReadiness = buildListingReadiness({
    categoryId,
    productTypeKey,
    title,
    description,
    metaDescription,
    shippingInfo,
    price,
    stockQuantity,
    categoryAttributes: effectiveCategoryAttributes,
    requiredSpecificationKeys: [...requiredSpecificationKeys],
    imageCount: imageItems.length,
    variantRows,
  });
  const outstandingRequirements = listingReadiness.filter((item) => !item.complete);
  const currentStepIndex = Math.max(0, LISTING_STEPS.findIndex((step) => step.value === formTab));
  const listingQualityWarnings = buildListingQualityWarnings({
    categoryId,
    productTypeKey,
    title,
    description,
    metaDescription,
    shippingInfo,
    price,
    stockQuantity,
    categoryAttributes: effectiveCategoryAttributes,
    requiredSpecificationKeys: [...requiredSpecificationKeys],
    imageCount: imageItems.length,
    variantRows,
  });
  const updateCategoryAttribute = (key: string, value: string) => {
    setCategoryAttributes(prev => ({ ...prev, [key]: value }));
    if (key === "brand") setBrand(value);
    if (key === "weight") setWeight(value);
    if (key === "dimensions") setDimensions(value);
    if (key === "material") setMaterial(value);
    if (key === "color") setColor(value);
    if (key === "condition") setCondition(value.toLowerCase());
  };
  const applyBlankListingSuggestions = () => {
    const applied: string[] = [];
    if (!title.trim() && listingSuggestions.title) {
      setTitle(listingSuggestions.title);
      applied.push("title");
    }
    if (!description.trim() && listingSuggestions.description) {
      setDescription(listingSuggestions.description);
      setDescriptionError("");
      applied.push("product details");
    }
    if (!metaDescription.trim() && listingSuggestions.metaDescription) {
      setMetaDescription(listingSuggestions.metaDescription);
      applied.push("search description");
    }
    if (!tagsInput.trim() && listingSuggestions.tags.length > 0) {
      setTagsInput(listingSuggestions.tags.join(", "));
      applied.push("tags");
    }
    if (applied.length === 0) {
      toast({ title: "Nothing to apply", description: "Your existing listing fields were left unchanged." });
      return;
    }
    toast({ title: "Safe suggestions applied", description: `${applied.join(", ")} added to blank fields. Review the values before submitting.` });
  };
  const handleCategoryChange = (value: string) => {
    const nextCategory = categories.find((category) => category.id === value);
    const nextTypes = mergeProductTypeConfigs(getProductTypesForCategory(nextCategory), nextCategory?.productTypes ?? []);
    setCategoryId(value);
    setProductTypeKey(nextTypes.length === 1 ? nextTypes[0].key : "");
    setCategoryAttributes({});
  };
  const handleProductTypeChange = (value: string) => {
    const nextType = selectableProductTypes.find((type) => type.key === value) ?? findProductTypeConfig(selectedCategory, value);
    const allowedFields = new Set(nextType.fields.map((field) => field.key));
    setProductTypeKey(value);
    setCategoryAttributes((current) => Object.fromEntries(Object.entries(current).filter(([key]) => allowedFields.has(key))));
  };
  const handleCategoryAttributeBlur = (field: { key: string; type?: string }, value: string) => {
    const cleaned = field.type === "textarea"
      ? normalizeSellerListingDescription(value)
      : normalizeSellerListingValue(value);
    updateCategoryAttribute(field.key, cleaned);
  };
  const phoneTitleWarning = isPhoneListing
    ? getPhoneTitleQuality({
      title,
      brand,
      variants: { categoryAttributes: effectiveCategoryAttributes, productType: { key: selectedProductTypeConfig.key } },
    })
    : null;
  const laptopTitleWarning = isLaptopListing
    ? getLaptopTitleQuality({
      title,
      brand,
      variants: { categoryAttributes: effectiveCategoryAttributes, productType: { key: selectedProductTypeConfig.key } },
    })
    : null;

  const getApprovalBadge = (product: Product) => {
    if (product.status !== "active") return null;
    if (product.is_approved) {
      return <Badge className="bg-success/10 text-success border-success/20 gap-1 text-xs"><CheckCircle2 className="h-3 w-3" /> Approved</Badge>;
    }
    return <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20 gap-1 text-xs"><Clock className="h-3 w-3" /> Pending Approval</Badge>;
  };

  const getGoogleIssues = (product: Product) => googleFeedIssues({
    status: product.status,
    is_approved: product.is_approved,
    sellerEligible: role === "seller"
      ? Boolean(profile?.is_approved) && !profile?.is_banned && !profile?.is_frozen
      : undefined,
    price: product.price,
    imageCount: product.product_images.filter((image) => image.image_url.startsWith("https://")).length,
    title: product.title,
    brand: product.brand,
    gtin: product.gtin,
    mpn: product.mpn,
    product_type: categories.find((category) => category.id === product.category_id)?.name,
  });

  const statusColors: Record<string, string> = {
    active: "bg-success/10 text-success border-success/20",
    draft: "bg-muted text-muted-foreground border-border",
    archived: "bg-destructive/10 text-destructive border-destructive/20",
  };

  return (
    <div className="space-y-6">
      <AnimatedSection variant="fade-up">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">My Products</h1>
            <p className="mt-1 text-muted-foreground">
              Manage your product listings ({productCount}{search.trim() ? " matching" : " total"})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SellerProductCsvImporter categories={sellerSelectableCategories} categoriesLoading={categoriesLoading} onImported={() => { void fetchProducts(); }} />
            <Button onClick={openNewProduct} className="gap-2 gradient-seller text-primary-foreground shadow-glow-seller">
              {listingMinimized ? <><Play className="h-4 w-4" /> Continue listing</> : <><Plus className="h-4 w-4" /> Add Product</>}
            </Button>
          </div>
          <Dialog open={dialogOpen} onOpenChange={handleListingDialogChange}>
            <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <div className="flex items-center justify-between gap-3 pr-7">
                  <DialogTitle className="font-display">{editingProduct ? "Edit Product" : "Add New Product"}</DialogTitle>
                  {!editingProduct && <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={minimizeNewListing}><Minus className="h-3.5 w-3.5" /> Minimize</Button>}
                </div>
                {!editingProduct && (
                  <div className="mt-1 flex items-start justify-between gap-3"><div className="flex-1"><DialogDescription className="text-left text-sm text-muted-foreground">Your progress is saved automatically. Text, settings, and workflow position are backed up across devices; photos remain available on this device until upload.</DialogDescription><p className="mt-1 text-[11px] text-muted-foreground">Cloud backup: {cloudDraftStatus === "saved" ? "Saved" : cloudDraftStatus === "saving" ? "Saving..." : cloudDraftStatus === "error" ? "Offline; local draft still safe" : "Ready"}</p></div><Button type="button" variant="ghost" size="sm" className="shrink-0 text-xs text-muted-foreground" onClick={discardNewDraft}>Discard draft</Button></div>
                )}
                {editingProduct && (
                  // Radix requires every DialogContent to have a Description.
                  // The new-listing case above already renders one, so this
                  // covers the edit case without duplicating text on screen.
                  <DialogDescription className="sr-only">Update the details, options and photos for this listing. Changes go live when you save.</DialogDescription>
                )}
              </DialogHeader>

              <Tabs value={formTab} onValueChange={handleTabChange} className="mt-4">
                <div className="mb-3 rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Simple listing path:</span> 1. Describe the product &rarr; 2. Add options and exact SKU prices &rarr; 3. Fill the requested details &rarr; 4. Add photos &rarr; 5. Review and publish. Fields marked <span className="font-semibold text-foreground">*</span> are required.
                </div>
                {/* Five numbered steps. The triggers are `whitespace-nowrap` and
                    their natural sum is wider than a phone-width dialog, which
                    pushed steps 4 and 5 past the viewport edge and made the user
                    scroll sideways to reach them.

                    Two changes fix it without a scroll wrapper:
                    1. `grid-cols-5` on a `w-full` list, so the columns share the
                       available width instead of sizing to content.
                    2. `whitespace-normal` plus a tighter horizontal padding on the
                       triggers, so each label wraps onto two lines within its
                       column rather than forcing the row wider.

                    The single-digit step numbers are kept on their own line so the
                    sequence still reads 1 to 5 at a glance. */}
                <TabsList className="grid h-auto w-full grid-cols-5 gap-1">
                  <TabsTrigger value="basic" className="h-full flex-col gap-0.5 whitespace-normal px-1 py-1.5 text-[11px] leading-tight sm:flex-row sm:gap-1.5 sm:whitespace-nowrap sm:text-sm sm:px-3">
                    <span className="font-semibold">1.</span> Basics
                  </TabsTrigger>
                  <TabsTrigger value="variants" className="h-full flex-col gap-0.5 whitespace-normal px-1 py-1.5 text-[11px] leading-tight sm:flex-row sm:gap-1.5 sm:whitespace-nowrap sm:text-sm sm:px-3">
                    <span className="font-semibold">2.</span> Options
                  </TabsTrigger>
                  <TabsTrigger value="specs" className="h-full flex-col gap-0.5 whitespace-normal px-1 py-1.5 text-[11px] leading-tight sm:flex-row sm:gap-1.5 sm:whitespace-nowrap sm:text-sm sm:px-3">
                    <span className="font-semibold">3.</span> Details
                  </TabsTrigger>
                  <TabsTrigger value="media" className="h-full flex-col gap-0.5 whitespace-normal px-1 py-1.5 text-[11px] leading-tight sm:flex-row sm:gap-1.5 sm:whitespace-nowrap sm:text-sm sm:px-3">
                    <span className="font-semibold">4.</span> Photos
                  </TabsTrigger>
                  <TabsTrigger value="preview" className="h-full flex-col gap-0.5 whitespace-normal px-1 py-1.5 text-[11px] leading-tight sm:flex-row sm:gap-1.5 sm:whitespace-nowrap sm:text-sm sm:px-3">
                    <span className="font-semibold">5.</span> Review
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="basic" className="space-y-4 mt-4">
                  <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">
                    Start with what every buyer needs to recognise this product. If storage, colour, or another option changes the price, set those exact prices in <span className="font-semibold">2. Options</span> - do not create separate product listings.
                  </div>
                  <div>
                    <label htmlFor="product-category" className="text-sm font-medium text-foreground">Category *</label>
                    <Select value={categoryId} onValueChange={handleCategoryChange}>
                      <SelectTrigger id="product-category" className="mt-1"><SelectValue placeholder="Select category" /></SelectTrigger>
                      <SelectContent>
                        {sellerSelectableCategories.map(c => <SelectItem key={c.id} value={c.id}>{getCategoryPathLabel(c, categories)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <p className="mt-1 text-xs text-muted-foreground">Choose a category first so the listing can show the right product details.</p>
                    {categoryId && selectedCategorySchema.status === "unmapped" && (
                      <p className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
                        This category is not ready for seller listings yet. An administrator must approve its product schema before products can be submitted here.
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="product-type" className="text-sm font-medium text-foreground">Product Type *</label>
                    <Select value={productTypeKey} onValueChange={handleProductTypeChange} disabled={!categoryId}>
                      <SelectTrigger id="product-type" className="mt-1"><SelectValue placeholder={categoryId ? "Select product type" : "Choose category first"} /></SelectTrigger>
                      <SelectContent>
                        {selectableProductTypes.map(type => <SelectItem key={type.key} value={type.key}>{type.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <p className="mt-1 text-xs text-muted-foreground">Only product types that belong to this category are shown. Product type controls the exact fields buyers and admins will see.</p>
                  </div>
                  {categoryId && productTypeKey && (
                    <div className="rounded-lg border border-[#F3D36A] bg-[#FFF9E6] p-3 text-xs text-[#5F4A00] dark:border-[#6E5A17] dark:bg-[#2B250F] dark:text-[#F9E7A7]" aria-label="Listing assistant">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">Listing assistant: {selectedProductTypeConfig.label}</p>
                          <p className="mt-1 leading-relaxed">Enter only product facts you can verify. This is a checklist, not generated claims, and the same values are used in the buyer listing and import validation.</p>
                        </div>
                        <Button type="button" variant="outline" size="sm" className="h-8 shrink-0 border-[#D6B52D] bg-transparent text-xs text-inherit hover:bg-[#F7E7A8]/50" onClick={() => setFormTab("specs")}>Open details</Button>
                      </div>
                      <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                        {selectedProductTypeConfig.fields.filter((field) => requiredSpecificationKeys.has(field.key)).map((field) => {
                          const complete = Boolean(effectiveCategoryAttributes[field.key]?.trim());
                          return <span key={field.key} className="flex items-center gap-1.5"><CheckCircle2 className={`h-3.5 w-3.5 ${complete ? "text-emerald-600" : "text-muted-foreground"}`} />{field.label}{complete ? " added" : ` — ${field.placeholder || "add verified value"}`}</span>;
                        })}
                      </div>
                      <div className="mt-3 rounded-md border border-[#E8CF6A]/70 bg-background/60 p-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <p className="text-xs font-semibold text-foreground">Safe listing suggestions</p>
                            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                              {blankSuggestionLabels.length > 0
                                ? `Can fill blank fields only: ${blankSuggestionLabels.join(", ")}.`
                                : "Nothing will be changed automatically; your listing fields are already filled."}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-8 shrink-0 text-xs"
                            onClick={applyBlankListingSuggestions}
                            disabled={blankSuggestionLabels.length === 0}
                          >
                            Apply blank fields
                          </Button>
                        </div>
                        {listingSuggestions.metaDescription && (
                          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                            Search description preview: <span className="text-foreground">{listingSuggestions.metaDescription}</span>
                          </p>
                        )}
                        {listingSuggestions.tags.length > 0 && (
                          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                            Tags preview: <span className="text-foreground">{listingSuggestions.tags.join(", ")}</span>
                          </p>
                        )}
                        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">Review every suggestion before submission. No ratings, compatibility claims, shipping promises, or product facts are invented.</p>
                      </div>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div>
                          <p className="text-xs font-semibold text-foreground">{listingGuidance.title}</p>
                          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{listingGuidance.summary}</p>
                          <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
                            {listingGuidance.buyerChecklist.map((item) => <li key={item} className="flex gap-1.5"><span aria-hidden="true">•</span><span>{item}</span></li>)}
                          </ul>
                        </div>
                        <div className="rounded-md border border-border bg-muted/30 p-2.5">
                          <p className="text-xs font-semibold text-foreground">Photo plan</p>
                          <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
                            {listingGuidance.photoChecklist.map((item) => <li key={item} className="flex gap-1.5"><span aria-hidden="true">•</span><span>{item}</span></li>)}
                          </ul>
                        </div>
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground"><span className="font-semibold text-foreground">Options:</span> {listingGuidance.optionHint}</p>
                    </div>
                  )}
                  <div>
                    <label htmlFor="product-title" className="text-sm font-medium text-foreground">Product Title *</label>
                    <Input id="product-title" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => setTitle(normalizeSellerListingTitle(title))} placeholder={isPhoneListing ? "e.g. Apple iPhone 15 Pro, 256GB, Factory Unlocked" : isLaptopListing ? "e.g. Lenovo ThinkPad T14 Gen 5, 16GB RAM, 512GB SSD" : "e.g. Wireless Bluetooth Headphones"} className="mt-1" />
                    <p className="mt-1 text-xs text-muted-foreground">{isPhoneListing ? "Keep this short: brand, model, key configuration, and carrier status. Example: Apple iPhone 16, 128GB, Unlocked. Put screen, RAM, chip, connectivity, and other full details below." : isLaptopListing ? "Use brand, model, RAM, storage, processor family, and a meaningful configuration. Keep claims consistent with the specifications below." : "Keep this short: brand, product type, and main differentiator. Put full features, uses, and package contents in Product details below."}</p>
                    {listingSuggestions.title && (
                      <div className="mt-2 rounded-md border border-border bg-muted/30 p-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground">Suggested from entered facts</p>
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{listingSuggestions.title}</p>
                          </div>
                          <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 px-2 text-xs" onClick={() => setTitle(listingSuggestions.title)}>
                            {title.trim() ? "Use title" : "Use suggestion"}
                          </Button>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">Uses only the verified values entered in Details. It does not add claims or replace your title automatically.</p>
                      </div>
                    )}
                    {isPhoneListing && (
                      <div className="mt-3 rounded-xl border border-[#F3D36A] bg-[#FFF9E6] p-3 text-xs text-[#5F4A00] dark:border-[#6E5A17] dark:bg-[#2B250F] dark:text-[#F9E7A7]">
                        <p className="font-semibold">Phone listing checklist</p>
                        <p className="mt-1">Use one listing for the iPhone model. Put storage and colour price differences in Options, then complete the comparison details in the Details step.</p>
                        {phoneTitleWarning && <p role="alert" className="mt-2 font-semibold">{phoneTitleWarning}</p>}
                      </div>
                    )}
                    {isLaptopListing && (
                      <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">
                        <p className="font-semibold">Laptop listing checklist</p>
                        <p className="mt-1">Use one listing for the model family. Put RAM, storage, processor and colour price differences in Options, then complete the comparison details in Details.</p>
                        {laptopTitleWarning && <p role="alert" className="mt-2 font-semibold">{laptopTitleWarning}</p>}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="text-sm font-medium text-foreground">Product Details <span className="text-xs text-muted-foreground font-normal">(min 80 characters)</span></label>
                    <Textarea value={description} onChange={(e) => { setDescription(e.target.value); setDescriptionError(""); }} onBlur={() => setDescription(normalizeSellerListingDescription(description))} placeholder="Detailed product description — features, use cases, what's in the box..." className="mt-1" rows={5} />
                    {listingSuggestions.description && (
                      <div className="mt-2 rounded-md border border-border bg-muted/30 p-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground">Verified details draft</p>
                            <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted-foreground">{listingSuggestions.description}</p>
                          </div>
                          <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 px-2 text-xs" onClick={() => { setDescription(listingSuggestions.description); setDescriptionError(""); }}>
                            {description.trim() ? "Use details" : "Use draft"}
                          </Button>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">This is a factual starting point. Add real usage, package, compatibility, or care information only when you can verify it.</p>
                        {listingSuggestions.description.length < 80 && <p className="mt-1 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">This starter is {listingSuggestions.description.length}/80 characters. Add more verified detail before submitting.</p>}
                      </div>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">Add the long information here, not in the title. Example: "Original iPhone 16 with 6.1-inch Super Retina XDR OLED display, 128GB storage, 6GB RAM, Face ID, NFC, A18 chip, 5G support, unlocked US/CN version."</p>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">{description.length}/5000</span>
                      {description.length > 0 && description.length < 80 && (
                        <span className="text-xs text-destructive">Must be at least 80 characters</span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="product-price" className="text-sm font-medium text-foreground">{hasVariantRows ? "Starting price (from SKU prices)" : "Price for a single-price product *"}</label>
                      {hasVariantRows ? (
                        <Input id="product-price" value={lowestVariantPrice === null ? "Add a price for each SKU in Options" : `${currency} ${lowestVariantPrice.toFixed(2)}`} readOnly className="mt-1 bg-muted" aria-label="Starting price calculated from SKU prices" />
                      ) : (
                        <Input id="product-price" type="number" min="0.01" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 250000" className="mt-1" />
                      )}
                      <p className="mt-1 text-xs text-muted-foreground">{hasVariantRows ? "Calculated from the lowest exact SKU price. Buyers pay the price for the storage and colour they choose." : "Use this only when every unit has the same price. Options with different prices are set in the next tab."}</p>
                    </div>
                    <div>
                      <label htmlFor="product-compare-price" className="text-sm font-medium text-foreground">Compare at price</label>
                      <Input id="product-compare-price" type="number" step="0.01" value={compareAtPrice} onChange={(e) => { setCompareAtPrice(e.target.value); setCompareAtError(""); }} placeholder="Original price" className="mt-1" />
                      {compareAtError && <p className="mt-1 text-xs text-destructive">{compareAtError}</p>}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="product-currency" className="text-sm font-medium text-foreground">Listing currency *</label>
                    <Select value={currency} onValueChange={setCurrency}>
                      <SelectTrigger id="product-currency" className="mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>{LISTING_CURRENCIES.map((code) => <SelectItem key={code} value={code}>{code}</SelectItem>)}</SelectContent>
                    </Select>
                    <p className="mt-1 text-xs text-muted-foreground">Enter the real amount you charge in this currency. Buyers see an estimated conversion in their selected currency.</p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/20 p-4">
                    <h3 className="text-sm font-semibold text-foreground">Google product details</h3>
                    <p className="mt-1 text-xs text-muted-foreground">For phones and laptops, use the real manufacturer brand and MPN, plus the GTIN printed on the product or packaging when one exists. Never invent an identifier.</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="product-brand" className="text-sm font-medium text-foreground">Brand</label>
                        <Input id="product-brand" value={brand} onChange={(event) => updateCategoryAttribute("brand", event.target.value)} onBlur={() => updateCategoryAttribute("brand", normalizeSellerListingValue(brand))} placeholder="Manufacturer brand" className="mt-1" />
                      </div>
                      <div>
                        <label htmlFor="product-condition" className="text-sm font-medium text-foreground">Condition</label>
                        <Select value={condition} onValueChange={(value) => updateCategoryAttribute("condition", value)}>
                          <SelectTrigger id="product-condition" className="mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="new">New</SelectItem>
                            <SelectItem value="used">Used</SelectItem>
                            <SelectItem value="refurbished">Refurbished</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <label htmlFor="product-gtin" className="text-sm font-medium text-foreground">GTIN (optional)</label>
                        <Input id="product-gtin" inputMode="numeric" value={gtin} onChange={(event) => setGtin(event.target.value.replace(/\s/g, ""))} placeholder="8, 12, 13, or 14 digits" className="mt-1" />
                      </div>
                      <div>
                        <label htmlFor="product-mpn" className="text-sm font-medium text-foreground">Manufacturer part number (optional)</label>
                        <Input id="product-mpn" value={mpn} onChange={(event) => setMpn(event.target.value)} placeholder="Manufacturer's MPN" className="mt-1" />
                      </div>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="product-slug" className="text-sm font-medium text-foreground">URL Slug</label>
                    <Input id="product-slug" value={seoSlug} onChange={(e) => { setSeoSlug(e.target.value); setSlugTouched(true); }} placeholder="product-url-slug" className="mt-1" />
                    <p className="mt-1 text-xs text-muted-foreground">Preferred public URL: /product/{seoSlug || "your-slug"}. Existing ID links remain supported.</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-foreground">Meta Description <span className="text-xs text-muted-foreground font-normal">(optional, max 160 chars)</span></label>
                    <Textarea value={metaDescription} onChange={(e) => setMetaDescription(e.target.value.slice(0, 160))} placeholder="Short search snippet for this product" className="mt-1" rows={2} />
                    <p className="mt-1 text-xs text-muted-foreground">{metaDescription.length}/160</p>
                    {listingQualityWarnings
                      .filter((warning) => warning.message.startsWith("Search description"))
                      .map((warning) => (
                        <p key={warning.message} className="mt-2 text-xs text-amber-700 dark:text-amber-300" role="status">
                          {warning.message}
                        </p>
                      ))}
                  </div>
                  <div>
                    <label htmlFor="product-low-stock-threshold" className="text-sm font-medium text-foreground">Low Stock Threshold</label>
                    <Input id="product-low-stock-threshold" type="number" min="0" value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} placeholder="5" className="mt-1" />
                    <p className="mt-1 text-xs text-muted-foreground">Shows "Only X left" when stock drops to this number.</p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="product-stock" className="text-sm font-medium text-foreground">{hasVariantRows ? "Total SKU stock" : "Stock quantity"}</label>
                      {hasVariantRows ? (
                        <Input id="product-stock" value={String(totalVariantStock)} readOnly className="mt-1 bg-muted" aria-label="Total stock calculated from SKU rows" />
                      ) : (
                        <Input id="product-stock" type="number" min="0" step="1" value={stockQuantity} onChange={(e) => setStockQuantity(e.target.value)} placeholder="e.g. 12" className="mt-1" />
                      )}
                      <p className="mt-1 text-xs text-muted-foreground">{hasVariantRows ? "Calculated from the stock entered for each SKU in Options." : "How many units are ready to sell now."}</p>
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2"><label htmlFor="product-sku" className="text-sm font-medium text-foreground">SKU</label><Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSku(generateSku())}>Generate new</Button></div>
                      <Input id="product-sku" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Optional" className="mt-1" />
                    </div>
                  </div>
                  {/* Flash Deal */}
                  <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Checkbox checked={flashDealEnabled} onCheckedChange={(v) => setFlashDealEnabled(!!v)} id="flash-deal" />
                      <label htmlFor="flash-deal" className="text-sm font-medium text-foreground cursor-pointer">Enable Flash Deal</label>
                    </div>
                    {flashDealEnabled && (
                      <>
                        <div>
                          <label className="text-sm font-medium text-foreground">Discount %</label>
                          <Input type="number" min="1" max="99" value={flashDealDiscount} onChange={(e) => setFlashDealDiscount(e.target.value)} placeholder="e.g. 20" className="mt-1" />
                        </div>
                        {/* Two-up only from `sm`: at phone widths two
                            datetime-local inputs side by side clip their
                            own date/time segments. */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label className="text-sm font-medium text-foreground">Start Date & Time</label>
                            <Input type="datetime-local" value={flashDealStart} onChange={(e) => setFlashDealStart(e.target.value)} className="mt-1" />
                          </div>
                          <div>
                            <label className="text-sm font-medium text-foreground">End Date & Time</label>
                            <Input type="datetime-local" value={flashDealEnd} onChange={(e) => setFlashDealEnd(e.target.value)} className="mt-1" />
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="variants" className="space-y-4 mt-4">
                  <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">
                    <p className="font-semibold">Use options when a buyer can choose a different version of the same product.</p>
                    <p className="mt-1 text-xs leading-relaxed">For example, create one iPhone listing and add 128GB, 256GB, and 512GB here. Each row below is a real SKU: give it its own price and stock. The buyer pays the price for the storage and colour selected.</p>
                  </div>
                  <div className="rounded-xl border border-border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-foreground">Step 1: Add the options you sell</p>
                        <p className="mt-1 text-xs text-muted-foreground">Choose the recognised variation type first, then enter its values separated by commas or new lines. For a phone, select Storage capacity and enter values such as 128GB and 256GB.</p>
                      </div>
                      <Button type="button" variant="secondary" className="gap-2" onClick={generateStorageColorMatrix}>
                        <Plus className="h-4 w-4" /> Create price & stock rows
                      </Button>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="text-xs font-semibold text-foreground">Variation type</label>
                        <Select value={variantPrimaryOption} onValueChange={setVariantPrimaryOption}>
                          <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {!VARIATION_TYPES.some((type) => type.value === variantPrimaryOption) && <SelectItem value={variantPrimaryOption}>{primaryVariationDetails.label}</SelectItem>}
                            {VARIATION_TYPES.map((type) => <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-foreground">{primaryVariationDetails.label} values (optional)</label>
                        <Input value={variantStorageValues} onChange={(event) => setVariantStorageValues(event.target.value)} placeholder={primaryVariationDetails.placeholder} className="mt-1" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-foreground">Colour values (optional)</label>
                        <Input value={variantColorValues} onChange={(event) => setVariantColorValues(event.target.value)} placeholder="Black, Blue, Silver" className="mt-1" />
                      </div>
                    </div>
                  </div>
                  {variantRows.length > 0 && <div className="rounded-lg border border-border bg-muted/20 p-3"><p className="text-sm font-semibold text-foreground">Step 2: Price and stock every exact SKU</p><p className="mt-1 text-xs text-muted-foreground">{variantRows.length} SKU row{variantRows.length === 1 ? "" : "s"}. Price is required for every row - this is how 128GB can cost less than 256GB or 512GB. The lowest price becomes the listing's "From" price.</p></div>}
                  <div className="space-y-3">
                    {variantRows.map((row, index) => (
                      <div key={row.key} className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3 [&>label]:min-w-0 sm:grid-cols-4 xl:grid-cols-7">
                        {showLegacySizeColumn && <label className="space-y-1"><span className="text-xs font-semibold text-muted-foreground">Size</span><Input value={row.size} onChange={e => setVariantRows(rows => rows.map((item, i) => i === index ? { ...item, size: e.target.value } : item))} placeholder="e.g. Large" /></label>}
                        {showColourColumn && <label className="space-y-1"><span className="text-xs font-semibold text-muted-foreground">Colour</span><Input value={row.color} onChange={e => setVariantRows(rows => rows.map((item, i) => i === index ? { ...item, color: e.target.value } : item))} placeholder="e.g. Black" /></label>}
                        {row.optionName && <label className="space-y-1"><span className="text-xs font-semibold text-muted-foreground">{variationTypeDetails(row.optionName).label}</span><Input value={row.optionValue || ""} onChange={e => setVariantRows(rows => rows.map((item, i) => i === index ? { ...item, optionValue: e.target.value } : item))} placeholder={variationTypeDetails(row.optionName).placeholder} /></label>}
                        <label className="space-y-1"><span className="text-xs font-semibold text-muted-foreground">Your SKU / code</span><Input value={row.sku} onChange={e => setVariantRows(rows => rows.map((item, i) => i === index ? { ...item, sku: e.target.value } : item))} placeholder="Optional" /></label>
                        <label className="space-y-1"><span className="text-xs font-bold text-primary">Price for this exact SKU *</span><Input type="number" min="0.01" step="0.01" value={row.price} onChange={e => setVariantRows(rows => rows.map((item, i) => i === index ? { ...item, price: e.target.value } : item))} placeholder={`e.g. ${currency === "NGN" ? "250000" : "250"}`} className="border-primary/50" aria-label={`Price for variant ${index + 1}`} /></label>
                        <label className="space-y-1"><span className="text-xs font-semibold text-muted-foreground">Stock for this SKU *</span><Input type="number" min="0" step="1" value={row.stock} onChange={e => setVariantRows(rows => rows.map((item, i) => i === index ? { ...item, stock: e.target.value } : item))} placeholder="0" aria-label={`Stock for variant ${index + 1}`} /></label>
                        <div className="col-span-2 space-y-1.5 sm:col-span-1">
                          <Select
                            value={row.imageSourceId || "__none"}
                            onValueChange={(value) => {
                              const source = imageItems.find((item) => item.id === value);
                              setVariantRows(rows => rows.map((item, i) => i === index ? { ...item, imageSourceId: value === "__none" ? undefined : value, imageFile: undefined, imageUrl: source?.url || "" } : item));
                            }}
                          >
                            <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Gallery image" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none">No gallery image</SelectItem>
                              {imageItems.map((image, imageIndex) => <SelectItem key={image.id} value={image.id}>Gallery image {imageIndex + 1}{image.isPrimary ? " (main)" : ""}</SelectItem>)}
                            </SelectContent>
                          </Select>
                          <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted/50 transition-colors">
                            <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{row.imageFile ? row.imageFile.name : row.imageUrl && !row.imageSourceId ? "Change separate image" : "Upload separate image"}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="hidden"
                              onChange={e => {
                                const file = e.target.files?.[0];
                                if (file) setVariantRows(rows => rows.map((item, i) => i === index ? { ...item, imageFile: file, imageSourceId: undefined, imageUrl: "" } : item));
                                e.target.value = "";
                              }}
                            />
                          </label>
                          {(row.imageSourceId || row.imageFile || row.imageUrl) && <button type="button" className="text-xs text-muted-foreground underline hover:text-destructive" onClick={() => setVariantRows(rows => rows.map((item, i) => i === index ? { ...item, imageSourceId: undefined, imageFile: undefined, imageUrl: "" } : item))}>Remove image</button>}
                        </div>
                        <Button type="button" variant="outline" className="text-destructive" onClick={() => setVariantRows(rows => rows.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    ))}
                  </div>
                  <Button type="button" variant="outline" className="gap-2" onClick={() => setVariantRows(rows => [...rows, { key: `variant-${Date.now()}`, size: "", color: "", optionName: variantPrimaryOption, optionValue: "", sku: `${sku || generateSku()}-${rows.length + 1}`, price: "", stock: "0", imageUrl: "" }])}><Plus className="h-4 w-4" /> Add another {primaryVariationDetails.label} SKU</Button>
                </TabsContent>

                <TabsContent value="specs" className="space-y-4 mt-4">
                  {!categoryId || !productTypeKey ? (
                    <div className="rounded-lg border border-dashed border-border p-6 text-center">
                      <Package className="mx-auto h-8 w-8 text-muted-foreground/50" />
                      <p className="mt-2 text-sm font-medium text-foreground">Select category and product type to continue</p>
                      <p className="mt-1 text-xs text-muted-foreground">Only relevant product fields will appear here.</p>
                    </div>
                  ) : (
                    <>
                      <div className="rounded-lg border border-border bg-muted/30 p-3">
                        <p className="text-sm font-medium text-foreground">{selectedProductTypeConfig.label} Details</p>
                        <p className="mt-1 text-xs text-muted-foreground">Fields marked * are required before submission. These details help buyers compare products in {selectedCategory?.name || "this category"}.</p>
                        {isPhoneListing && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">For Wi-Fi-only devices, choose "Wi-Fi only" and "No SIM or eSIM support"; carrier and account-lock fields are optional. For used or refurbished phones, show the actual device, all sides, screen on, packaging/accessories, and visible flaws. Never enter an IMEI or serial number in a public listing.</p>}
                        {isLaptopListing && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Use the exact processor, RAM, storage type/capacity, display resolution, GPU, and operating system. For used or refurbished laptops, report battery health honestly and show the screen, keyboard, ports, charger, and visible wear.</p>}
                        {(selectedCategory?.slug === "shoes" || selectedCategory?.slug === "bags" || selectedCategory?.slug === "fashion") && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{listingGuidance.summary} Do not put variant-only values into one long description; use Options when price, stock, size, or colour changes.</p>}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {selectedProductTypeConfig.fields.map((field) => {
                          const fieldValue = effectiveCategoryAttributes[field.key] || "";
                          const selectValue = field.type === "select"
                            ? field.options?.find((option) => option.toLowerCase() === fieldValue.toLowerCase()) || ""
                            : fieldValue;
                          const multiValues = fieldValue.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
                          return <div key={field.key}>
                            <label htmlFor={`product-spec-${field.key}`} className="text-sm font-medium text-foreground">{field.label}{requiredSpecificationKeys.has(field.key) ? " *" : ""}{field.unit ? ` (${field.unit})` : ""}</label>
                            {field.type === "select" || field.type === "boolean" ? (
                              <Select value={selectValue} onValueChange={(value) => updateCategoryAttribute(field.key, value)}>
                                <SelectTrigger id={`product-spec-${field.key}`} className="mt-1"><SelectValue placeholder={`Select ${field.label.toLowerCase()}`} /></SelectTrigger>
                                <SelectContent>
                                  {(field.type === "boolean" ? ["Yes", "No"] : (field.options || [])).map(option => <SelectItem key={option} value={option}>{option}</SelectItem>)}
                                </SelectContent>
                              </Select>
                            ) : field.type === "multiselect" ? (
                              <div id={`product-spec-${field.key}`} className="mt-2 grid gap-2 rounded-md border border-input p-3">
                                {(field.options || []).map((option) => {
                                  const checked = multiValues.includes(option.toLowerCase());
                                  return <label key={option} className="flex items-center gap-2 text-sm font-normal text-foreground">
                                    <Checkbox
                                      checked={checked}
                                      onCheckedChange={(next) => {
                                        const nextValues = next
                                          ? [...multiValues, option.toLowerCase()]
                                          : multiValues.filter((value) => value !== option.toLowerCase());
                                        const canonical = nextValues.map((value) => field.options?.find((candidate) => candidate.toLowerCase() === value) || value).join(", ");
                                        updateCategoryAttribute(field.key, canonical);
                                      }}
                                    />
                                    <span>{option}</span>
                                  </label>;
                                })}
                                {(field.options || []).length === 0 && <p className="text-xs text-muted-foreground">No options configured yet. Ask an administrator to add options for this field.</p>}
                              </div>
                            ) : field.type === "textarea" ? (
                              <Textarea
                                value={fieldValue}
                                onChange={(e) => updateCategoryAttribute(field.key, e.target.value)}
                                onBlur={(e) => handleCategoryAttributeBlur(field, e.target.value)}
                                id={`product-spec-${field.key}`}
                                placeholder={field.placeholder}
                                className="mt-1"
                                rows={3}
                              />
                            ) : (
                              <Input
                                type={field.type === "date" || field.type === "number" || field.type === "url" ? field.type : "text"}
                                value={fieldValue}
                                onChange={(e) => updateCategoryAttribute(field.key, e.target.value)}
                                onBlur={(e) => handleCategoryAttributeBlur(field, e.target.value)}
                                id={`product-spec-${field.key}`}
                                placeholder={field.placeholder}
                                min={field.validation?.minValue}
                                max={field.validation?.maxValue}
                                className="mt-1"
                              />
                            )}
                            {field.helpText && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{field.helpText}</p>}
                          </div>;
                        })}
                      </div>
                    </>
                  )}
                  <div>
                    <label className="text-sm font-medium text-foreground">Warranty duration</label>
                    <Select value={warrantyPeriod} onValueChange={setWarrantyPeriod}>
                      <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        <SelectItem value="1 Month">1 Month</SelectItem>
                        <SelectItem value="3 Months">3 Months</SelectItem>
                        <SelectItem value="6 Months">6 Months</SelectItem>
                        <SelectItem value="1 Year">1 Year</SelectItem>
                        <SelectItem value="2 Years">2 Years</SelectItem>
                        <SelectItem value="lifetime">Lifetime</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-foreground">User Manual / Guide (optional PDF)</label>
                    <input type="file" accept="application/pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file && file.size > MAX_DOCUMENT_SIZE_BYTES) {
                          toast({ title: "Document too large", description: "PDF guides must be 10 MB or smaller.", variant: "destructive" });
                          e.currentTarget.value = "";
                          return;
                        }
                        setDocFile(file || null);
                      }}
                      className="mt-1 block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted/80" />
                    {docFile && <p className="mt-1 text-xs text-muted-foreground">Selected: {docFile.name}</p>}
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border border-border p-3">
                    <Checkbox checked={showSoldCount} onCheckedChange={(v) => setShowSoldCount(!!v)} id="show-sold" />
                    <label htmlFor="show-sold" className="text-sm text-foreground cursor-pointer">Display sold count on product page</label>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-foreground">Ships To</label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button type="button" variant="outline" className="mt-1 w-full justify-start gap-2 font-normal">
                          <Globe className="h-4 w-4 text-muted-foreground" />
                          {shipsTo.length === 0 ? "Worldwide (all countries)" : `${shipsTo.length} ${shipsTo.length === 1 ? "country" : "countries"} selected`}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-72 p-3" align="start">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-semibold text-foreground">Select countries</span>
                          <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setShipsTo([])}>Worldwide</Button>
                        </div>
                        <div className="max-h-64 overflow-y-auto space-y-1">
                          {COUNTRIES.map((c) => {
                            const checked = shipsTo.includes(c.code);
                            return (
                              <label key={c.code} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted cursor-pointer text-sm">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={(v) => {
                                    setShipsTo((prev) => v ? [...prev, c.code] : prev.filter((x) => x !== c.code));
                                  }}
                                />
                                <span className="text-foreground">{c.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                    {shipsTo.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {shipsTo.map((code) => (
                          <Badge key={code} variant="outline" className="gap-1 text-xs">
                            {countryName(code)}
                            <button type="button" onClick={() => setShipsTo((p) => p.filter((x) => x !== code))} className="ml-0.5 text-muted-foreground hover:text-destructive">
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">Leave empty to ship worldwide.</p>
                  </div>
                  <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">
                    <p className="font-semibold">Shipping preview</p>
                    <p className="mt-1 text-xs leading-relaxed">
                      Checkout uses your seller shipping policy for the fee and delivery estimate. This listing controls the countries it can ship to; it does not accept a made-up delivery promise.
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span>Destinations: {shipsTo.length === 0 ? "Worldwide" : `${shipsTo.length} selected`}</span>
                      <Link
                        to="/seller/store"
                        onClick={() => setDialogOpen(false)}
                        className="font-semibold underline underline-offset-2 hover:no-underline"
                      >
                        Configure store shipping policy
                      </Link>
                    </div>
                  </div>
                  {/* Key features are no longer collected in the form. The seller can
                      put the same highlights in the description above, which is
                      always required and always rendered on the product page.

                      The `key_features` column is left intact: existing products
                      keep whatever they already had (it is loaded into state on
                      edit and written back unchanged), and ProductDetailPage
                      still renders it when present. New products simply store an
                      empty list, and the health check and the submit-time gate
                      below were both relaxed so an empty value is not an error. */}
                </TabsContent>

                <TabsContent value="media" className="space-y-4 mt-4">
                  {productTypeKey && (selectedCategory?.slug === "shoes" || selectedCategory?.slug === "bags" || selectedCategory?.slug === "fashion") && (
                    <div className="rounded-lg border border-border bg-muted/30 p-3" aria-label="Photo guidance">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-foreground">{listingGuidance.title}</p>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">The first image becomes the buyer-facing card image. Use the remaining images to answer the questions buyers cannot answer from one photo.</p>
                        </div>
                        <Badge variant="outline" className="shrink-0">{imageItems.length}/{MAX_PRODUCT_IMAGES}</Badge>
                      </div>
                      <ul className="mt-2 grid gap-1.5 text-xs text-muted-foreground sm:grid-cols-2">
                        {listingGuidance.photoChecklist.map((item) => <li key={item} className="flex gap-1.5"><span aria-hidden="true">•</span><span>{item}</span></li>)}
                      </ul>
                    </div>
                  )}
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-sm font-medium text-foreground">Product Images</label>
                      <span className="text-xs text-muted-foreground">{imageItems.length}/{MAX_PRODUCT_IMAGES} images</span>
                    </div>
                    <div className="mt-2">
                      <label
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          addImageFiles(Array.from(e.dataTransfer.files || []));
                        }}
                        className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-muted/20 px-6 py-7 cursor-pointer hover:bg-muted/40 transition-colors"
                      >
                        <ImagePlus className="h-8 w-8 text-muted-foreground" />
                        <div className="text-center">
                          <span className="text-sm font-medium text-foreground">Drop images here or browse files</span>
                          <p className="text-xs text-muted-foreground mt-1">Add up to {MAX_PRODUCT_IMAGES} JPG, PNG, or WebP photos. The main photo appears on product cards, cart, and checkout.</p>
                        </div>
                        <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => addImageFiles(Array.from(e.target.files || []))} />
                      </label>
                    </div>
                    {imageItems.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {imageItems.map((item) => (
                          <div
                            key={item.id}
                            draggable
                            onDragStart={() => setDraggedImageId(item.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (draggedImageId) moveImageItem(draggedImageId, item.id);
                              setDraggedImageId(null);
                            }}
                            className="group rounded-xl border border-border bg-card p-2 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                          >
                            <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
                              <ProductImage src={item.url} alt={item.name} className="group-hover:scale-105" loading="lazy" />
                              <div className="absolute left-2 top-2 flex gap-1">
                                <button type="button" className="rounded-md bg-white/90 p-1 text-foreground shadow-sm" title="Drag to reorder">
                                  <GripVertical className="h-3.5 w-3.5" />
                                </button>
                                {item.isPrimary && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-1 text-[10px] font-semibold text-foreground shadow-sm">
                                    <Star className="h-3 w-3 fill-yellow-500 text-yellow-500" /> Primary
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => removeImageItem(item.id)}
                                className="absolute right-2 top-2 rounded-full bg-white/90 p-1 text-foreground shadow-sm hover:text-destructive"
                                aria-label="Remove image"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                              {item.status === "uploading" && (
                                <div className="absolute inset-x-2 bottom-2 rounded-full bg-white/90 p-1 shadow-sm">
                                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                    <div className="h-full bg-primary transition-all" style={{ width: `${item.progress}%` }} />
                                  </div>
                                </div>
                              )}
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-foreground">{item.name}</p>
                                <p className={`text-[11px] ${item.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
                                  {item.status === "uploaded" ? "Uploaded" : item.status === "uploading" ? `Uploading ${item.progress}%` : item.status === "error" ? item.error || "Upload failed" : "Ready"}
                                </p>
                              </div>
                              {item.status === "uploaded" ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                              ) : item.status === "error" ? (
                                <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={handleSave} disabled={saving}>
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </Button>
                              ) : null}
                            </div>
                            {!item.isPrimary && (
                              <Button type="button" variant="outline" size="sm" className="mt-2 h-8 w-full text-xs" onClick={() => setPrimaryImage(item.id)}>
                                Set primary
                              </Button>
                            )}
                            <Input
                              value={item.alt}
                              onChange={(e) => updateImageUploadState(item.id, { alt: e.target.value })}
                              placeholder="Alt text (optional)"
                              className="mt-2 h-8 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="mt-3 rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
                      <p className="font-medium text-foreground">Photo quality checklist</p>
                      <p className="mt-1">Use a clean, well-lit main image that shows the full product. Add close-ups, back/side views, packaging, dimensions, and any flaws. Keep the same framing for colour options and use descriptive alt text, such as "Navy backpack, front view".</p>
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-sm font-medium text-foreground">Description Photos <span className="text-xs text-muted-foreground font-normal">(optional)</span></label>
                      <span className="text-xs text-muted-foreground">{descriptionImageItems.length}/20</span>
                    </div>
                    <label
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        addDescriptionImageFiles(Array.from(e.dataTransfer.files || []));
                      }}
                      className="mt-2 flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-muted/20 px-6 py-5 cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <ImagePlus className="h-7 w-7 text-muted-foreground" />
                      <div className="text-center">
                        <span className="text-sm font-medium text-foreground">Drop description photos here or browse files</span>
                        <p className="text-xs text-muted-foreground mt-1">These build a visual story below the written description — use them for size charts, installation steps, packaging, comparison details, or proof of condition. They are optional and do not replace main gallery photos.</p>
                      </div>
                      <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => addDescriptionImageFiles(Array.from(e.target.files || []))} />
                    </label>
                    {descriptionImageItems.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {descriptionImageItems.map((item) => (
                          <div
                            key={item.id}
                            draggable
                            onDragStart={() => setDraggedDescriptionImageId(item.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (draggedDescriptionImageId) moveDescriptionImageItem(draggedDescriptionImageId, item.id);
                              setDraggedDescriptionImageId(null);
                            }}
                            className="group rounded-xl border border-border bg-card p-2 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                          >
                            <div className="relative aspect-square overflow-hidden rounded-lg bg-muted">
                              <ProductImage src={item.url} alt={item.alt || item.name} className="group-hover:scale-105" loading="lazy" />
                              <button
                                type="button"
                                onClick={() => removeDescriptionImageItem(item.id)}
                                className="absolute right-2 top-2 rounded-full bg-white/90 p-1 text-foreground shadow-sm hover:text-destructive"
                                aria-label="Remove description photo"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                              {item.status === "uploading" && (
                                <div className="absolute inset-x-2 bottom-2 rounded-full bg-white/90 p-1 shadow-sm">
                                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                    <div className="h-full bg-primary transition-all" style={{ width: `${item.progress}%` }} />
                                  </div>
                                </div>
                              )}
                            </div>
                            <div className="mt-2">
                              <p className="truncate text-xs font-medium text-foreground">{item.name}</p>
                              <p className={`text-[11px] ${item.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
                                {item.status === "uploaded" ? "Uploaded" : item.status === "uploading" ? `Uploading ${item.progress}%` : item.status === "error" ? item.error || "Upload failed" : "Ready"}
                              </p>
                              <Input
                                value={item.alt}
                                onChange={(e) => updateDescriptionImageState(item.id, { alt: e.target.value })}
                                placeholder="Alt text (optional)"
                                className="mt-2 h-8 text-xs"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-sm font-medium text-foreground">Product Videos <span className="text-xs text-muted-foreground font-normal">(optional)</span></label>
                      <span className="text-xs text-muted-foreground">MP4, MOV, WebM</span>
                    </div>
                    <label
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        addVideoFiles(Array.from(e.dataTransfer.files || []));
                      }}
                      className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-4 cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-background border border-border">
                          <Upload className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">Upload product demonstration video</p>
                          <p className="text-xs text-muted-foreground">Buyers can play it in the product gallery.</p>
                        </div>
                      </div>
                      <input type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" multiple className="hidden" onChange={(e) => addVideoFiles(Array.from(e.target.files || []))} />
                    </label>
                    {videoItems.length > 0 && (
                      <div className="mt-3 grid gap-3">
                        {videoItems.map((item) => (
                          <div key={item.id} className="rounded-xl border border-border bg-card p-3 shadow-sm">
                            <div className="flex gap-3">
                              <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-black">
                                <ProductVideoPlayer src={item.url} compact alt={item.name} className="h-20 w-28" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
                                    <p className={`text-xs ${item.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
                                      {item.status === "uploaded" ? "Uploaded" : item.status === "uploading" ? `Uploading ${item.progress}%` : item.status === "error" ? item.error || "Upload failed" : "Ready"}
                                    </p>
                                  </div>
                                  <button type="button" onClick={() => removeVideoItem(item.id)} className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label="Remove video">
                                    <X className="h-4 w-4" />
                                  </button>
                                </div>
                                {item.status === "uploading" && (
                                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                                    <div className="h-full bg-primary transition-all" style={{ width: `${item.progress}%` }} />
                                  </div>
                                )}
                                {item.status === "error" && (
                                  <Button type="button" size="sm" variant="outline" className="mt-2 h-8 gap-1 text-xs" onClick={handleSave} disabled={saving}>
                                    <RotateCcw className="h-3.5 w-3.5" /> Retry
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="text-sm font-medium text-foreground">Tags</label>
                    <Input value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="electronics, wireless, bluetooth (comma-separated)" className="mt-1" />
                    <p className="text-xs text-muted-foreground mt-1">Separate tags with commas. Tags help buyers find your product.</p>
                  </div>
                </TabsContent>

                <TabsContent value="preview" className="space-y-4 mt-4">
                  <div className="rounded-lg border border-border bg-card p-4">
                    <p className="text-sm font-semibold text-foreground">Listing readiness</p>
                    <p className="mt-1 text-xs text-muted-foreground">Review this before submitting. Required items are enforced; additional photos improve buyer confidence.</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {listingReadiness.map((item) => (
                        <div key={item.label} className={`rounded-md border px-3 py-2 text-xs ${item.complete ? "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100" : "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"}`}>
                          <p className="font-semibold">{item.complete ? "Ready" : "Needs attention"}: {item.label}</p>
                          <p className="mt-0.5 opacity-80">{item.detail}</p>
                        </div>
                      ))}
                    </div>
                    {listingQualityWarnings.length > 0 && (
                      <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100" role="status">
                        <p className="text-xs font-semibold">Review before publishing</p>
                        <ul className="mt-2 list-disc space-y-1 pl-4 text-xs">
                          {listingQualityWarnings.map((warning) => (
                            <li key={warning.message}>{warning.message}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-muted-foreground">{selectedCategory?.name || "Category"} {productTypeKey ? ` / ${selectedProductTypeConfig.label}` : ""}</p>
                        <h3 className="mt-1 font-display text-lg font-semibold text-foreground">{title || "Product name"}</h3>
                      </div>
                      <div className="text-right">
                        <p className="font-display text-base font-semibold text-foreground">{hasVariantRows ? (lowestVariantPrice === null ? "Add SKU prices" : `From ${formatPrice(lowestVariantPrice)}`) : price ? formatPrice(Number(price)) : formatPrice(0)}</p>
                        {compareAtPrice && <p className="text-xs text-muted-foreground line-through">{formatPrice(Number(compareAtPrice))}</p>}
                      </div>
                    </div>
                    {description && <p className="mt-3 text-sm text-muted-foreground line-clamp-3">{description}</p>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Badge variant="outline">Stock: {hasVariantRows ? totalVariantStock : stockQuantity || 0}</Badge>
                      {hasVariantRows && <Badge variant="outline">{variantRows.length} SKU{variantRows.length === 1 ? "" : "s"}</Badge>}
                      {shippingInfo && <Badge variant="outline">Shipping added</Badge>}
                      {tagsInput.split(",").filter(t => t.trim()).slice(0, 3).map(tag => (
                        <Badge key={tag.trim()} variant="secondary">{tag.trim()}</Badge>
                      ))}
                    </div>
                  </div>
                  {productTypeKey && (
                    <div className="rounded-lg border border-border p-4">
                      <p className="text-sm font-medium text-foreground mb-3">{selectedProductTypeConfig.label} Specifications</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {selectedProductTypeConfig.fields
                          .filter(field => effectiveCategoryAttributes[field.key])
                          .map(field => (
                            <div key={field.key} className="rounded-md bg-muted/40 px-3 py-2 text-sm">
                              <span className="text-muted-foreground">{field.label}: </span>
                              <span className="font-medium text-foreground">{effectiveCategoryAttributes[field.key]}</span>
                            </div>
                          ))}
                      </div>
                      {selectedProductTypeConfig.fields.every(field => !effectiveCategoryAttributes[field.key]) && (
                        <p className="text-xs text-muted-foreground">Add specifications to make the listing easier to compare.</p>
                      )}
                    </div>
                  )}
                </TabsContent>
              </Tabs>

              {/* The button used to be disabled with no explanation, which left
                  sellers staring at a dead control - and because the price field
                  is read-only once SKU rows exist, `!price` locked out every
                  option-based listing entirely. The missing items are now listed
                  and each one jumps to the tab that fixes it. */}
              {outstandingRequirements.length > 0 && !saving && (
                <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                  <p className="text-sm font-semibold">
                    {outstandingRequirements.length === 1
                      ? "One more thing before this can be submitted"
                      : `${outstandingRequirements.length} more things before this can be submitted`}
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {outstandingRequirements.map((item) => (
                      <li key={item.label}>
                        <button
                          type="button"
                          onClick={() => setFormTab(item.tab)}
                          className="flex w-full items-start gap-2 rounded text-left text-xs hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span><span className="font-semibold">{item.label}:</span> {item.detail}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="sticky bottom-0 z-10 -mx-6 -mb-6 mt-4 flex flex-col gap-2 border-t border-border bg-background/95 p-4 backdrop-blur sm:flex-row sm:justify-end">
                {currentStepIndex > 0 && (
                  <Button type="button" variant="outline" onClick={() => setFormTab(LISTING_STEPS[currentStepIndex - 1].value)} disabled={saving} className="w-full sm:w-auto">
                    Back
                  </Button>
                )}
                {!editingProduct && <Button type="button" variant="outline" onClick={minimizeNewListing} disabled={saving} className="w-full sm:w-auto">Save draft and exit</Button>}
                {formTab === "preview" ? (
                  <Button onClick={handleSave} disabled={saving || outstandingRequirements.length > 0} className="w-full gradient-seller text-primary-foreground sm:w-auto">
                    {saving ? "Saving..." : editingProduct ? "Update Product" : "Submit for Approval"}
                  </Button>
                ) : (
                  <Button type="button" onClick={handleNextStep} disabled={saving} className="w-full gradient-seller text-primary-foreground sm:w-auto">
                    Next: {LISTING_STEPS[currentStepIndex]?.nextLabel}
                  </Button>
                )}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </AnimatedSection>

      <AnimatedSection variant="fade-up" delay={50}>
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <label htmlFor="seller-product-search" className="sr-only">Search your products</label>
            <Input id="seller-product-search" value={search} onChange={(e) => { setSearch(e.target.value); setProductPage(0); }} placeholder="Search products..." className="pl-10 h-11" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant={needsAttentionOnly ? "secondary" : "outline"} onClick={() => { setNeedsAttentionOnly((value) => !value); setProductPage(0); }}>
              {needsAttentionOnly ? "Showing listing health issues on this page" : "Show listing health issues on this page"}
            </Button>
          </div>
          {loadError && (
            <div role="alert" className="flex flex-col gap-3 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-foreground">Your product list is temporarily unavailable.</p>
                <p className="mt-1 text-muted-foreground">Your listings were not changed. Try again when the connection is ready.</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => void fetchProducts()} disabled={loading} className="shrink-0">Try again</Button>
            </div>
          )}
          {statsWarning && !loadError && (
            <p role="status" className="text-xs text-muted-foreground">Listing performance numbers are temporarily unavailable; catalogue data is still current.</p>
          )}
          {selectedProductIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/30 p-2.5">
              <span className="mr-1 text-sm font-medium text-foreground">{selectedProductIds.length} selected</span>
              <Button type="button" size="sm" variant="outline" disabled={bulkSaving} onClick={() => setBulkEditOpen(true)}>Edit base price / stock</Button>
              <Button type="button" size="sm" variant="outline" disabled={bulkSaving} onClick={() => updateSelectedProductStatus("draft")}>Move to drafts</Button>
              <Button type="button" size="sm" variant="outline" className="text-destructive" disabled={bulkSaving} onClick={() => updateSelectedProductStatus("archived")}>Archive selected</Button>
              <Button type="button" size="sm" variant="ghost" disabled={bulkSaving} onClick={() => setSelectedProductIds([])}>Clear</Button>
            </div>
          )}
          <Dialog open={bulkEditOpen} onOpenChange={setBulkEditOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Review bulk listing changes</DialogTitle>
                <DialogDescription>
                  Apply the same base price or base stock quantity to {selectedProductIds.length} selected listing{selectedProductIds.length === 1 ? "" : "s"}. Leave either field empty to keep its current value.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-2 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium">Base price
                  <Input inputMode="decimal" value={bulkPrice} onChange={(event) => setBulkPrice(event.target.value)} placeholder="Keep current" />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">Base stock
                  <Input inputMode="numeric" value={bulkStock} onChange={(event) => setBulkStock(event.target.value)} placeholder="Keep current" />
                </label>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                This changes only the base listing. Variant SKU prices and inventory remain unchanged; edit a product's Variants tab when each SKU needs a different value.
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setBulkEditOpen(false)} disabled={bulkSaving}>Cancel</Button>
                <Button type="button" onClick={applyBulkPriceAndStock} disabled={bulkSaving}>{bulkSaving ? "Updating..." : "Apply changes"}</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </AnimatedSection>

      <AnimatedSection variant="fade-up" delay={100}>
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...Array(3)].map((_, i) => (
              <Card key={i} className="border-border/60 overflow-hidden animate-pulse">
                <div className="aspect-video bg-muted" />
                <CardContent className="p-4 space-y-2">
                  <div className="h-4 bg-muted rounded w-3/4" />
                  <div className="h-3 bg-muted rounded w-1/2" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : loadError && products.length === 0 ? (
          <Card className="border-destructive/25">
            <CardContent className="py-16">
              <div className="flex flex-col items-center justify-center text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-destructive/10 mb-5">
                  <RotateCcw className="h-9 w-9 text-destructive" />
                </div>
                <h3 className="font-display text-xl font-semibold text-foreground">Products are temporarily unavailable</h3>
                <p className="mt-2 max-w-sm text-sm text-muted-foreground">Your catalogue is safe. Retry the request to load your listings.</p>
                <Button type="button" variant="outline" className="mt-5" onClick={() => void fetchProducts()} disabled={loading}>Try again</Button>
              </div>
            </CardContent>
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="border-border/60">
            <CardContent className="py-16">
              <div className="flex flex-col items-center justify-center text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-muted mb-5">
                  <Package className="h-9 w-9 text-muted-foreground" />
                </div>
                <h3 className="font-display text-xl font-semibold text-foreground">
                  {search ? "No products match your search" : "No products yet"}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground max-w-sm">
                  {search ? "Try a different search term" : "Start listing products to reach buyers on Tradibu. Products will be reviewed by admin before going live."}
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {filtered.map((product) => {
              const primaryImage = product.product_images?.find(i => i.is_primary) || product.product_images?.[0];
              const healthIssues = getListingHealth(product, categories.find((category) => category.id === product.category_id));
              const offerSummary = getListingOfferSummary(product);
              return (
                <Card key={product.id} className="group overflow-hidden border-border/60 md:flex">
                  <div className="relative aspect-video bg-muted md:h-40 md:w-48 md:shrink-0 md:aspect-auto">
                    {primaryImage ? (
                      <ProductImage src={primaryImage.image_url} cardSmallUrl={primaryImage.card_small_url} alt={product.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex items-center justify-center h-full">
                        <Package className="h-10 w-10 text-muted-foreground/40" />
                      </div>
                    )}
                    <div className="absolute top-3 right-3 flex gap-1">
                      <Badge className={statusColors[product.status]}>
                        {product.status}
                      </Badge>
                    </div>
                    <div className="absolute left-3 top-3 rounded-md bg-background/90 p-1 shadow-sm">
                      <Checkbox
                        checked={selectedProductIds.includes(product.id)}
                        onCheckedChange={(checked) => setSelectedProductIds((ids) => checked ? [...new Set([...ids, product.id])] : ids.filter((id) => id !== product.id))}
                        aria-label={`Select ${product.title}`}
                      />
                    </div>
                  </div>
                  <CardContent className="min-w-0 flex-1 p-3">
                    <h3 className="font-display font-semibold text-foreground truncate">{product.title}</h3>
                    {(() => {
                      const googleIssues = getGoogleIssues(product);
                      return googleIssues.length === 0
                        ? <p className="mt-1 text-[10px] font-medium text-success">Google eligible</p>
                        : <p className="mt-1 truncate text-[10px] font-medium text-amber-700 dark:text-amber-300" title={googleIssues.join("; ")}>Google needs attention</p>;
                    })()}
                    <div className="flex items-center gap-2 mt-1">
                      <span className="font-display text-base font-semibold text-foreground">{offerSummary ? `From ${formatPrice(offerSummary.lowestPrice ?? product.price)}` : formatPrice(product.price)}</span>
                      {product.compare_at_price && (
                        <span className="text-sm text-muted-foreground line-through">{formatPrice(product.compare_at_price)}</span>
                      )}
                    </div>
                    {product.brand && (
                      <p className="text-xs text-muted-foreground mt-1">{product.brand} / {product.condition}</p>
                    )}
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <p className="text-xs text-muted-foreground">Stock: {offerSummary ? offerSummary.availableStock : product.stock_quantity}</p>
                      {offerSummary && <Badge variant="outline" className="text-[10px]">{offerSummary.variantCount} SKUs · {offerSummary.optionGroupCount} options</Badge>}
                      {getApprovalBadge(product)}
                      <Badge variant="outline" className="gap-1 text-[10px]">
                        <Globe className="h-3 w-3" />
                        {!product.ships_to || product.ships_to.length === 0
                          ? "Worldwide"
                          : product.ships_to.length <= 2
                            ? product.ships_to.map(countryName).join(", ")
                            : `${product.ships_to.length} countries`}
                      </Badge>
                    </div>
                    {product.moderation_reason && !product.is_approved && (
                      <div className="mt-2 rounded-md border border-destructive/20 bg-destructive/5 px-2.5 py-2 text-xs text-foreground">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-destructive">Changes requested</p>
                          <span className="text-muted-foreground">
                            {formatModerationAge(product.moderation_updated_at || product.updated_at || product.created_at)}
                          </span>
                        </div>
                        <p className="mt-1">{product.moderation_reason}</p>
                        <p className="mt-1 font-medium">Next: {product.moderation_next_action || "Update the listing and submit it again for review."}</p>
                      </div>
                    )}
                    {healthIssues.length > 0 && (
                      <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                        <p className="font-semibold">Listing health: needs attention</p>
                        <p className="mt-0.5">{healthIssues.slice(0, 2).map((issue) => issue.message).join(" / ")}{healthIssues.length > 2 ? ` / +${healthIssues.length - 2} more` : ""}</p>
                      </div>
                    )}
                    <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg border border-border/60 bg-muted/30 px-2 py-1.5 text-center">
                      <div className="flex flex-col items-center" title="Views">
                        <div className="flex items-center gap-1 text-[10px] text-muted-foreground"><Eye className="h-3 w-3" /> Views</div>
                        <span className="text-sm font-semibold text-foreground">{stats[product.id]?.views ?? 0}</span>
                      </div>
                      <div className="flex flex-col items-center" title="Saves">
                        <div className="flex items-center gap-1 text-[10px] text-muted-foreground"><Heart className="h-3 w-3" /> Saves</div>
                        <span className="text-sm font-semibold text-foreground">{stats[product.id]?.saves ?? 0}</span>
                      </div>
                      <div className="flex flex-col items-center" title="Orders">
                        <div className="flex items-center gap-1 text-[10px] text-muted-foreground"><ShoppingCart className="h-3 w-3" /> Orders</div>
                        <span className="text-sm font-semibold text-foreground">{stats[product.id]?.orders ?? 0}</span>
                      </div>
                    </div>
                    <div className="flex gap-1 mt-3">
                      <Button variant="outline" size="sm" onClick={() => openEdit(product)} className="flex-1 gap-1">
                        <Pencil className="h-3 w-3" /> Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void openDuplicate(product)}
                        aria-label={`Duplicate ${product.title}`}
                        title="Duplicate listing"
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                      {product.status !== "archived" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => getSellerStatusAction(product.status) === "move-to-draft" ? void toggleStatus(product) : void openEdit(product)}
                          aria-label={getSellerStatusAction(product.status) === "move-to-draft" ? `Move ${product.title} to drafts` : `Review ${product.title} before submitting`}
                          title={getSellerStatusAction(product.status) === "move-to-draft" ? "Move to drafts" : "Review draft"}
                        >
                          {product.status === "active" ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        </Button>
                      )}
                      <Button variant="outline" size="sm" onClick={() => archiveProduct(product.id)} aria-label={`Archive ${product.title}`} title="Archive product">
                        <Archive className="h-3 w-3" />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setDeleteProductId(product.id)} aria-label={`Delete ${product.title}`} title="Delete product" className="text-destructive hover:text-destructive">
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </AnimatedSection>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {productCount === 0
            ? "No products"
            : `Showing ${productPage * productPageSize + 1}-${productPage * productPageSize + products.length} of ${productCount}`}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setProductPage((value) => Math.max(0, value - 1))} disabled={productPage === 0 || loading}>
            <ChevronLeft className="mr-1 h-4 w-4" /> Previous
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setProductPage((value) => value + 1)} disabled={(productPage + 1) * productPageSize >= productCount || loading}>
            Next <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </div>
      <AlertDialog open={!!deleteProductId} onOpenChange={(open) => { if (!open) setDeleteProductId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this product?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the listing and its related product records. Existing orders remain intact. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleteProductId) return;
                const id = deleteProductId;
                setDeleteProductId(null);
                await deleteProduct(id);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
