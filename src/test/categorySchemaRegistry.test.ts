import { describe, expect, it } from "vitest";

import { getCategorySchemaSummary } from "@/lib/categorySchemaRegistry";

describe("category schema registry", () => {
  it("keeps Computers on a dedicated technology schema", () => {
    const summary = getCategorySchemaSummary({ slug: "computers" });

    expect(summary.status).toBe("dedicated");
    expect(summary.productTypes.map((type) => type.key)).toContain("laptops");
  });

  it("keeps watches on their own comparison schema", () => {
    const summary = getCategorySchemaSummary({ slug: "watches" });

    expect(summary.status).toBe("dedicated");
    expect(summary.productTypes.map((type) => type.key)).toContain("watches");
  });

  it("recognizes configured shared catalog categories", () => {
    const summary = getCategorySchemaSummary({ slug: "books" });

    expect(summary.status).toBe("general_catalog");
    expect(summary.productTypes.map((type) => type.key)).toContain("books");
  });

  it("does not treat an unknown category as evidence of a schema", () => {
    const summary = getCategorySchemaSummary({ slug: "new-department" });

    expect(summary.status).toBe("unmapped");
    expect(summary.statusLabel).toBe("Schema review needed");
  });

  it("recognizes an administrator-defined schema for a new department", () => {
    const summary = getCategorySchemaSummary(
      { slug: "home-studio" },
      { productTypes: [{ key: "acoustic-panels", label: "Acoustic panels", fields: [{ key: "material", label: "Material" }] }] },
    );

    expect(summary.status).toBe("dedicated");
    expect(summary.productTypes[0]?.key).toBe("acoustic-panels");
  });
});
