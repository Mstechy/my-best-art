/**
 * Seller listing entity types, plus the row mapper and derived listing health.
 *
 * Lifted unchanged out of SellerProducts.tsx so the page file holds behaviour
 * instead of declarations. Both the page and the health helper share these
 * shapes, so they live together rather than being duplicated per call site.
 */
import { findProductTypeConfig, getCategoryAttributes, getProductType, getRequiredFields, type ProductTypeConfig } from "@/lib/categoryConfig";
import { getProductTitleQuality } from "@/lib/productListingPresentation";

interface Category {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
  is_active?: boolean | null;
  schema_ready?: boolean | null;
  productTypes?: ProductTypeConfig[];
}

interface ProductImage {
  id: string;
  image_url: string;
  card_small_url?: string | null;
  is_primary: boolean;
  sort_order?: number;
  alt?: string | null;
}

interface ProductVariant {
  id: string;
  option_values: Record<string, string> | null;
  sku: string | null;
  price: number | null;
  stock_quantity: number;
  image_url: string | null;
  is_active?: boolean;
  sort_order?: number;
}

interface Product {
  id: string;
  title: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  currency: string;
  category_id: string | null;
  status: "draft" | "active" | "archived";
  is_approved: boolean;
  stock_quantity: number;
  sku: string | null;
  brand: string | null;
  gtin: string | null;
  mpn: string | null;
  weight: string | null;
  dimensions: string | null;
  material: string | null;
  color: string | null;
  condition: string;
  warranty: string | null;
  warranty_period: string | null;
  shipping_info: string | null;
  key_features: string[] | null;
  tags: string[] | null;
  ships_to: string[] | null;
  variants: Record<string, unknown> | null;
  show_sold_count: boolean | null;
  flash_deal_discount_percent: number | null;
  flash_deal_start_at: string | null;
  flash_deal_end_at: string | null;
  seo_slug: string | null;
  meta_description: string | null;
  low_stock_threshold: number | null;
  description_images: { url: string; alt: string | null; order: number }[] | null;
  product_variants?: ProductVariant[] | null;
  created_at: string;
  updated_at?: string | null;
  moderation_reason?: string | null;
  moderation_next_action?: string | null;
  moderation_owner_id?: string | null;
  moderation_updated_at?: string | null;
  product_images: ProductImage[];
}

// Raw row type from Supabase products table (snake_case fields)
interface ProductRow {
  id: string;
  title: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  currency: string;
  category_id: string | null;
  status: "draft" | "active" | "archived";
  is_approved: boolean | null;
  stock_quantity: number;
  sku: string | null;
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
  key_features: string[] | null;
  tags: string[] | null;
  ships_to: string[] | null;
  variants: Record<string, unknown> | null;
  show_sold_count: boolean | null;
  flash_deal_discount_percent: number | null;
  flash_deal_start_at: string | null;
  flash_deal_end_at: string | null;
  seo_slug: string | null;
  meta_description: string | null;
  low_stock_threshold: number | null;
  description_images: { url: string; alt: string | null; order: number }[] | null;
  product_variants?: ProductVariant[] | null;
  created_at: string;
  updated_at?: string | null;
  moderation_reason?: string | null;
  moderation_next_action?: string | null;
  moderation_owner_id?: string | null;
  moderation_updated_at?: string | null;
  product_images: ProductImage[] | null;
}

export type SellerListingStatus = "draft" | "active" | "archived";

/**
 * Status actions exposed by the seller catalogue.
 *
 * Only an active listing can be withdrawn with a one-click status change.
 * Drafts must return to the reviewed edit/submit flow, while archived listings
 * have no activation shortcut.
 */
export function getSellerStatusAction(status: SellerListingStatus) {
  if (status === "active") return "move-to-draft" as const;
  if (status === "draft") return "review-draft" as const;
  return "archived-no-action" as const;
}

type ListingHealthIssue = { message: string; tone: "warning" | "critical" };

type ListingOfferSummary = {
  variantCount: number;
  optionGroupCount: number;
  availableStock: number;
  lowestPrice: number | null;
};

/** Derive the compact, authoritative offer facts for seller/admin listing rows. */
function getListingOfferSummary(product: Pick<Product, "price" | "stock_quantity" | "product_variants">): ListingOfferSummary | null {
  const variants = (product.product_variants ?? []).filter((variant) => variant.is_active !== false);
  if (variants.length === 0) return null;

  const optionGroups = new Set<string>();
  const prices = variants
    .map((variant) => variant.price)
    .filter((price): price is number => typeof price === "number" && Number.isFinite(price) && price > 0);

  variants.forEach((variant) => {
    Object.keys(variant.option_values ?? {}).forEach((key) => {
      if (variant.option_values?.[key]?.trim()) optionGroups.add(key);
    });
  });

  return {
    variantCount: variants.length,
    optionGroupCount: optionGroups.size,
    availableStock: variants.reduce((total, variant) => total + Math.max(0, Number(variant.stock_quantity) || 0), 0),
    lowestPrice: prices.length > 0 ? Math.min(...prices) : product.price,
  };
}

function getListingHealth(product: Product, category?: Category): ListingHealthIssue[] {
  const issues: ListingHealthIssue[] = [];
  if (product.product_images.length === 0) issues.push({ message: "Add a main product image", tone: "critical" });
  else if (product.product_images.length < 3) issues.push({ message: "Add more product views", tone: "warning" });
  if (!product.description || product.description.trim().length < 80) issues.push({ message: "Add a fuller description (80+ characters)", tone: "warning" });
  // No key-feature check: the field is no longer collected in the form and the
  // description carries that content instead.
  if (product.stock_quantity <= 0) issues.push({ message: "Restock this listing", tone: "critical" });
  else if (product.stock_quantity <= (product.low_stock_threshold ?? 5)) issues.push({ message: "Low stock", tone: "warning" });
  if (product.status === "active" && !product.is_approved) issues.push({ message: "Waiting for approval", tone: "warning" });
  const savedProductType = getProductType(product.variants);
  const productType = findProductTypeConfig(category, savedProductType?.key);
  const attributes = getCategoryAttributes(product.variants);
  if (Object.keys(attributes).length < 3) issues.push({ message: "Add relevant specifications", tone: "warning" });
  const missingSpecifications = getRequiredFields(productType)
    .filter((key) => !attributes[key]?.trim())
    .map((key) => productType.fields.find((field) => field.key === key)?.label || key);
  if (missingSpecifications.length > 0) {
    issues.push({ message: `Missing required details: ${missingSpecifications.slice(0, 2).join(", ")}${missingSpecifications.length > 2 ? ` +${missingSpecifications.length - 2}` : ""}`, tone: "warning" });
  }
  const titleQuality = getProductTitleQuality({
    title: product.title,
    brand: product.brand,
    categorySlug: category?.slug,
    variants: product.variants,
  });
  if (titleQuality) issues.push({ message: titleQuality, tone: "warning" });
  if (["clothes", "shirt", "iphone", "apron", "nuckles"].includes(product.title.trim().toLowerCase())) issues.push({ message: "Use a specific searchable title", tone: "warning" });
  return issues;
}

/**
 * Maps a raw `products` row onto the `Product` shape the UI consumes, defaulting
 * the nullable columns and ordering images by sort_order.
 */
function normalizeProductRow(row: ProductRow): Product {
  const images = (row.product_images || []).sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );
  return {
    ...row,
    product_images: images,
    is_approved: row.is_approved ?? false,
    brand: row.brand ?? null,
    weight: row.weight ?? null,
    dimensions: row.dimensions ?? null,
    material: row.material ?? null,
    color: row.color ?? null,
    condition: row.condition ?? "new",
    warranty: row.warranty ?? null,
    shipping_info: row.shipping_info ?? null,
    key_features: row.key_features ?? null,
    tags: row.tags ?? null,
    ships_to: row.ships_to ?? null,
    variants: row.variants ?? null,
  };
}

export type { Category, ProductImage, ProductVariant, Product, ProductRow, ListingHealthIssue, ListingOfferSummary };
export { getListingHealth, getListingOfferSummary, normalizeProductRow };
