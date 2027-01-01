import { getCategorySchemaSummary } from "@/lib/categorySchemaRegistry";

export type SellerCategoryPolicyRecord = {
  id: string;
  name?: string | null;
  slug?: string | null;
  is_active?: boolean | null;
  schema_ready?: boolean | null;
};

/**
 * Sellers may create listings only in active categories. An archived category
 * remains selectable while editing an existing listing so the seller can move
 * it to a supported category instead of losing access to the draft.
 */
export function isSellerCategoryAvailable(
  category: SellerCategoryPolicyRecord,
  currentCategoryId?: string | null,
): boolean {
  return category.is_active !== false || category.id === currentCategoryId;
}

export function filterSellerCategories<T extends SellerCategoryPolicyRecord>(
  categories: T[],
  currentCategoryId?: string | null,
): T[] {
  return categories.filter((category) => isSellerCategoryAvailable(category, currentCategoryId));
}

export function getSellerCategoryPolicy(
  category: SellerCategoryPolicyRecord | null | undefined,
  currentCategoryId?: string | null,
  options: { schemaReady?: boolean } = {},
) {
  const available = Boolean(category) && isSellerCategoryAvailable(category!, currentCategoryId);
  const schemaReady = Boolean(category) && (
    options.schemaReady === true
    || category?.schema_ready === true
    || getCategorySchemaSummary(category).status !== "unmapped"
  );

  return {
    available,
    schemaReady,
    canSubmit: available && schemaReady,
    reason: !category
      ? "Choose a category before submitting this product."
      : !available
        ? "This category is archived. Move the listing to an active category before submitting it."
        : !schemaReady
          ? "This category needs an administrator-approved product schema before seller listings can be submitted."
          : null,
  } as const;
}
