import { describe, expect, it } from "vitest";

import {
  filterSellerCategories,
  getSellerCategoryPolicy,
  isSellerCategoryAvailable,
} from "@/lib/sellerListing/categoryPolicy";

const categories = [
  { id: "electronics-id", name: "Electronics", slug: "electronics", is_active: true },
  { id: "fashion-id", name: "Fashion", slug: "fashion", is_active: false },
  { id: "new-department-id", name: "New Department", slug: "new-department", is_active: true },
];

describe("seller category policy", () => {
  it("keeps active categories available for a new listing", () => {
    expect(filterSellerCategories(categories).map((category) => category.id)).toEqual([
      "electronics-id",
      "new-department-id",
    ]);
  });

  it("keeps an archived category visible only while editing that category", () => {
    expect(isSellerCategoryAvailable(categories[1])).toBe(false);
    expect(isSellerCategoryAvailable(categories[1], "fashion-id")).toBe(true);
    expect(filterSellerCategories(categories, "fashion-id").map((category) => category.id)).toEqual([
      "electronics-id",
      "fashion-id",
      "new-department-id",
    ]);
  });

  it("blocks an active category whose schema has not been reviewed", () => {
    const policy = getSellerCategoryPolicy(categories[2]);

    expect(policy.available).toBe(true);
    expect(policy.schemaReady).toBe(false);
    expect(policy.canSubmit).toBe(false);
    expect(policy.reason).toContain("administrator-approved product schema");
  });

  it("allows a configured category with a dedicated schema", () => {
    expect(getSellerCategoryPolicy(categories[0]).canSubmit).toBe(true);
  });
});
