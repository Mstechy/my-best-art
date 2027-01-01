import { supabase } from "@/integrations/supabase/client";
import type { CategoryAttribute, ProductTypeConfig } from "@/lib/categoryConfig";

export const PRODUCT_ATTRIBUTE_FIELD_TYPES = [
  "text",
  "textarea",
  "number",
  "boolean",
  "select",
  "multiselect",
  "date",
  "url",
] as const;

export type ProductAttributeFieldType = (typeof PRODUCT_ATTRIBUTE_FIELD_TYPES)[number];
export type ProductTypeSchemaStatus = "draft" | "active" | "archived";

export type ProductAttributeSchema = CategoryAttribute & {
  id?: string;
  filterable?: boolean;
  searchable?: boolean;
  isActive?: boolean;
  sortOrder?: number;
};

export type ProductTypeSchema = Omit<ProductTypeConfig, "fields"> & {
  id: string;
  categoryId: string;
  description: string | null;
  status: ProductTypeSchemaStatus;
  sortOrder: number;
  fields: ProductAttributeSchema[];
};

type ProductTypeDefinitionRow = {
  id: string;
  category_id: string;
  key: string;
  label: string;
  description?: string | null;
  status: ProductTypeSchemaStatus;
  sort_order?: number | null;
};

type ProductAttributeDefinitionRow = {
  id: string;
  product_type_id: string;
  key: string;
  label: string;
  field_type: ProductAttributeFieldType;
  required?: boolean | null;
  filterable?: boolean | null;
  searchable?: boolean | null;
  options?: unknown;
  unit?: string | null;
  placeholder?: string | null;
  help_text?: string | null;
  validation?: unknown;
  is_active?: boolean | null;
  sort_order?: number | null;
};

export type ProductTypeSchemaLoadResult = {
  schemas: ProductTypeSchema[];
  error: Error | null;
  unavailable: boolean;
};

const isFieldType = (value: unknown): value is ProductAttributeFieldType =>
  typeof value === "string" && (PRODUCT_ATTRIBUTE_FIELD_TYPES as readonly string[]).includes(value);

const asNumber = (value: unknown): number | undefined => {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : undefined;
};

const normalizeOptions = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value.filter((option): option is string => typeof option === "string" && option.trim().length > 0)
    .map((option) => option.trim())
    .filter((option, index, options) => options.findIndex((candidate) => candidate.toLowerCase() === option.toLowerCase()) === index)
    .slice(0, 200);
};

const toAttributeSchema = (row: ProductAttributeDefinitionRow): ProductAttributeSchema => {
  const validation = row.validation && typeof row.validation === "object"
    ? row.validation as Record<string, unknown>
    : {};
  const type = isFieldType(row.field_type) ? row.field_type : "text";
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    type,
    required: row.required === true,
    options: normalizeOptions(row.options),
    unit: row.unit ?? undefined,
    placeholder: row.placeholder ?? undefined,
    helpText: row.help_text ?? undefined,
    filterable: row.filterable === true,
    searchable: row.searchable === true,
    isActive: row.is_active !== false,
    sortOrder: row.sort_order ?? 0,
    validation: {
      minLength: asNumber(validation.min_length ?? validation.minLength),
      maxLength: asNumber(validation.max_length ?? validation.maxLength),
      minValue: asNumber(validation.min_value ?? validation.minValue),
      maxValue: asNumber(validation.max_value ?? validation.maxValue),
    },
  };
};

export function mapProductTypeSchemaRows(
  typeRows: ProductTypeDefinitionRow[],
  attributeRows: ProductAttributeDefinitionRow[],
  options: { includeInactive?: boolean } = {},
): ProductTypeSchema[] {
  const attributesByType = new Map<string, ProductAttributeSchema[]>();
  attributeRows.forEach((row) => {
    if (!options.includeInactive && row.is_active === false) return;
    const fields = attributesByType.get(row.product_type_id) ?? [];
    fields.push(toAttributeSchema(row));
    attributesByType.set(row.product_type_id, fields);
  });

  return typeRows
    .filter((row) => row.status === "active" || row.status === "draft" || row.status === "archived")
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.label.localeCompare(b.label))
    .map((row) => ({
      id: row.id,
      categoryId: row.category_id,
      key: row.key,
      label: row.label,
      description: row.description ?? null,
      status: row.status,
      sortOrder: row.sort_order ?? 0,
      fields: (attributesByType.get(row.id) ?? []).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.label.localeCompare(b.label)),
    }));
}

/**
 * Persistent schemas extend the reviewed code registry. A database definition
 * with the same key intentionally overrides the code fields; a new key is
 * appended. Existing categories therefore remain usable if the schema tables
 * are unavailable or have not yet been populated.
 */
export function mergeProductTypeConfigs(
  codeTypes: ProductTypeConfig[],
  persistentTypes: Array<ProductTypeConfig & { status?: ProductTypeSchemaStatus }>,
): ProductTypeConfig[] {
  const byKey = new Map(codeTypes.map((type) => [type.key, type]));
  const order = codeTypes.map((type) => type.key);
  persistentTypes
    .filter((type) => type.status === undefined || type.status === "active")
    .forEach((type) => {
      byKey.set(type.key, type);
      if (!order.includes(type.key)) order.push(type.key);
    });
  return order.map((key) => byKey.get(key)).filter((type): type is ProductTypeConfig => Boolean(type));
}

export function validateProductAttributeValues(
  productType: Pick<ProductTypeConfig, "label" | "fields">,
  values: Record<string, string>,
): string[] {
  const errors: string[] = [];
  for (const field of productType.fields) {
    const value = String(values[field.key] ?? "").trim();
    if (field.required && !value) {
      errors.push(`${field.label} is required.`);
      continue;
    }
    if (!value) continue;

    if (field.validation?.maxLength && value.length > field.validation.maxLength) {
      errors.push(`${field.label} must be ${field.validation.maxLength} characters or fewer.`);
    }
    if (field.validation?.minLength && value.length < field.validation.minLength) {
      errors.push(`${field.label} must be at least ${field.validation.minLength} characters.`);
    }
    if (field.type === "number") {
      const number = Number(value);
      if (!Number.isFinite(number)) errors.push(`${field.label} must be a number.`);
      if (field.validation?.minValue !== undefined && number < field.validation.minValue) errors.push(`${field.label} must be at least ${field.validation.minValue}.`);
      if (field.validation?.maxValue !== undefined && number > field.validation.maxValue) errors.push(`${field.label} must be no more than ${field.validation.maxValue}.`);
    }
    if (field.type === "boolean" && !["true", "false", "yes", "no"].includes(value.toLowerCase())) {
      errors.push(`${field.label} must be Yes or No.`);
    }
    if ((field.type === "select" || field.type === "multiselect") && field.options?.length) {
      const supplied = field.type === "multiselect" ? value.split(",").map((item) => item.trim()).filter(Boolean) : [value];
      const allowed = new Set(field.options.map((option) => option.toLowerCase()));
      if (supplied.some((item) => !allowed.has(item.toLowerCase()))) {
        errors.push(`${field.label} contains a value outside the configured options.`);
      }
    }
    if (field.type === "date" && Number.isNaN(Date.parse(value))) errors.push(`${field.label} must be a valid date.`);
    if (field.type === "url") {
      try {
        const url = new URL(value);
        if (!["http:", "https:"].includes(url.protocol)) errors.push(`${field.label} must use an HTTP or HTTPS URL.`);
      } catch {
        errors.push(`${field.label} must be a valid URL.`);
      }
    }
  }
  return errors;
}

export async function loadProductTypeSchemas(options: { includeDrafts?: boolean; categoryId?: string } = {}): Promise<ProductTypeSchemaLoadResult> {
  const client = supabase as any;
  let typeQuery = client
    .from("product_type_definitions")
    .select("id,category_id,key,label,description,status,sort_order")
    .order("sort_order", { ascending: true })
    .order("label", { ascending: true });
  if (!options.includeDrafts) typeQuery = typeQuery.eq("status", "active");
  if (options.categoryId) typeQuery = typeQuery.eq("category_id", options.categoryId);
  const typeResult = await typeQuery;
  if (typeResult.error) {
    const unavailable = /does not exist|relation .* not found|schema cache/i.test(typeResult.error.message);
    return { schemas: [], error: unavailable ? null : new Error(typeResult.error.message), unavailable };
  }
  const typeRows = (typeResult.data ?? []) as ProductTypeDefinitionRow[];
  if (typeRows.length === 0) return { schemas: [], error: null, unavailable: false };

  let attributeQuery = client
    .from("product_attribute_definitions")
    .select("id,product_type_id,key,label,field_type,required,filterable,searchable,options,unit,placeholder,help_text,validation,is_active,sort_order")
    .in("product_type_id", typeRows.map((row) => row.id))
    .order("sort_order", { ascending: true })
    .order("label", { ascending: true });
  if (!options.includeDrafts) attributeQuery = attributeQuery.eq("is_active", true);
  const attributeResult = await attributeQuery;
  if (attributeResult.error) {
    const unavailable = /does not exist|relation .* not found|schema cache/i.test(attributeResult.error.message);
    return { schemas: [], error: unavailable ? null : new Error(attributeResult.error.message), unavailable };
  }
  return {
    schemas: mapProductTypeSchemaRows(typeRows, (attributeResult.data ?? []) as ProductAttributeDefinitionRow[], { includeInactive: options.includeDrafts }),
    error: null,
    unavailable: false,
  };
}
