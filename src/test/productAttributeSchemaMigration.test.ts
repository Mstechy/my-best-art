import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const MIGRATION = "supabase/migrations/20270101010000_product_attribute_schema_registry.sql";

describe("product attribute schema migration", () => {
  it("is additive, admin-controlled, and validates persistent seller attributes", () => {
    const migration = readFileSync(MIGRATION, "utf8");

    expect(migration).toContain("CREATE TABLE public.product_type_definitions");
    expect(migration).toContain("CREATE TABLE public.product_attribute_definitions");
    expect(migration).toContain("CREATE POLICY \"Admins manage product type schemas\"");
    expect(migration).toContain("CREATE POLICY \"Admins manage product attributes\"");
    expect(migration).toContain("CREATE TRIGGER trg_validate_persistent_product_attributes");
    expect(migration).toContain("status = 'active'");
    expect(migration).toContain("Choose an active administrator-approved product type for this category");
    expect(migration).toContain("This product type is not active for seller listings");
    expect(migration).toContain("min_length");
    expect(migration).toContain("field_type = 'date'");
    expect(migration).not.toMatch(/\bDELETE\s+FROM\s+public\.(products|categories)/i);
    expect(migration).not.toMatch(/\bUPDATE\s+public\.(products|categories)/i);
  });
});
