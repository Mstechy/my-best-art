import { describe, expect, it } from "vitest";
import { INDEXABLE_ROBOTS, NOINDEX_ROBOTS, isIndexablePublicPath, robotsForPath } from "@/lib/seoRobots";

describe("SEO robots route policy", () => {
  it("keeps real public commerce pages indexable", () => {
    for (const path of ["/", "/marketplace", "/categories/shoes", "/collections/featured", "/product/phone-slug", "/seller/seller-id", "/contact"]) {
      expect(isIndexablePublicPath(path), path).toBe(true);
      expect(robotsForPath(path)).toBe(INDEXABLE_ROBOTS);
    }
  });

  it("noindexes private, user-generated and unknown routes", () => {
    for (const path of ["/auth/login", "/checkout", "/order-success/order-id", "/buyer/orders", "/admin/products", "/seller/dashboard", "/wishlist/user-id", "/not-a-real-route"]) {
      expect(isIndexablePublicPath(path), path).toBe(false);
      expect(robotsForPath(path)).toBe(NOINDEX_ROBOTS);
    }
  });
});
