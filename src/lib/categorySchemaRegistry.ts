import {
  CATEGORY_CONFIGS,
  findCategoryConfig,
  getProductTypesForCategory,
  getRequiredFields,
  normalizeCategoryKey,
  type CategoryConfig,
} from "@/lib/categoryConfig";

export type CategorySchemaStatus = "dedicated" | "general_catalog" | "unmapped";

export type CategorySchemaProductType = {
  key: string;
  label: string;
  fieldCount: number;
  requiredFieldCount: number;
};

export type CategorySchemaSummary = {
  categoryKey: string;
  configKey: string;
  title: string;
  status: CategorySchemaStatus;
  statusLabel: string;
  filters: string[];
  productTypes: CategorySchemaProductType[];
};

const getConfigKey = (config: CategoryConfig) =>
  Object.entries(CATEGORY_CONFIGS).find(([, candidate]) => candidate === config)?.[0] ?? "general";

/**
 * Describes the current code-level listing schema without touching the
 * database. An unknown category is not treated as evidence that a schema or
 * migration exists for it.
 */
export const getCategorySchemaSummary = (
  category?: { name?: string | null; slug?: string | null } | null,
): CategorySchemaSummary => {
  const categoryKey = normalizeCategoryKey(category);
  const config = findCategoryConfig(category);
  const configKey = getConfigKey(config);
  const isKnownAlias = Boolean(categoryKey) && config.aliases.includes(categoryKey);
  const status: CategorySchemaStatus = configKey !== "general"
    ? "dedicated"
    : isKnownAlias
      ? "general_catalog"
      : "unmapped";

  const productTypes = getProductTypesForCategory(category).map((productType) => ({
    key: productType.key,
    label: productType.label,
    fieldCount: productType.fields.length,
    requiredFieldCount: getRequiredFields(productType).length,
  }));

  return {
    categoryKey,
    configKey,
    title: config.title,
    status,
    statusLabel: status === "dedicated"
      ? "Schema ready"
      : status === "general_catalog"
        ? "Shared catalog schema"
        : "Schema review needed",
    filters: config.filters,
    productTypes,
  };
};
