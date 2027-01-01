import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const MIGRATION = "supabase/migrations/20270101000000_propagate_product_seo_slugs.sql";

describe("product SEO slug read-model migration", () => {
  it("propagates seo_slug without changing tables, rows, or permissions", () => {
    const migration = readFileSync(MIGRATION, "utf8");

    expect(migration).toContain("p.seo_slug");
    expect(migration).toContain("'seo_slug', r.seo_slug");
    expect(migration).toContain("s.seo_slug");
    expect(migration).toContain("GRANT EXECUTE ON FUNCTION public.homepage_snapshot");
    expect(migration).toContain("GRANT EXECUTE ON FUNCTION public.search_products_combined");
    expect(migration).not.toMatch(/\bALTER\s+TABLE\b/i);
    expect(migration).not.toMatch(/\b(INSERT|UPDATE|DELETE)\s+INTO\s+public\.(products|product_images)\b/i);
  });
});
