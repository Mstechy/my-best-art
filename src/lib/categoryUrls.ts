/** Canonical public department URLs. */
export function normalizeCategorySlug(value: string | null | undefined): string | null {
  const slug = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || null;
}

export function getCategoryPath(slug: string | null | undefined): string {
  const normalized = normalizeCategorySlug(slug);
  return normalized ? `/categories/${encodeURIComponent(normalized)}` : "/marketplace";
}
