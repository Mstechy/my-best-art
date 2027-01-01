import { describe, expect, it } from "vitest";

import { getProductPath } from "@/lib/productUrls";

describe("product SEO slug compatibility", () => {
  it("uses the hydrated slug for public card URLs", () => {
    expect(getProductPath({ id: "product-uuid", seo_slug: "Apple iPhone 17 256GB" }))
      .toBe("/product/apple-iphone-17-256gb");
  });

  it("keeps the immutable ID fallback when no slug exists", () => {
    expect(getProductPath({ id: "product-uuid", seo_slug: null }))
      .toBe("/product/product-uuid");
  });
});
