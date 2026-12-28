import { describe, expect, it } from "vitest";
import { getCategoryPath, normalizeCategorySlug } from "@/lib/categoryUrls";

describe("category URLs", () => {
  it("normalizes category names into stable public slugs", () => {
    expect(normalizeCategorySlug("  Phones & Accessories  ")).toBe("phones-accessories");
    expect(getCategoryPath("Phones & Accessories")).toBe("/categories/phones-accessories");
  });

  it("does not create a UUID category URL when a slug is unavailable", () => {
    expect(getCategoryPath(null)).toBe("/marketplace");
    expect(getCategoryPath("")).toBe("/marketplace");
  });
});
