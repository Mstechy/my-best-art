import { describe, expect, it } from "vitest";
import { getSellerStatusAction } from "@/lib/sellerListing/listingEntities";

describe("seller listing status actions", () => {
  it("only exposes the one-click withdrawal for active listings", () => {
    expect(getSellerStatusAction("active")).toBe("move-to-draft");
  });

  it("routes drafts back through review instead of activating them directly", () => {
    expect(getSellerStatusAction("draft")).toBe("review-draft");
  });

  it("does not provide an activation shortcut for archived listings", () => {
    expect(getSellerStatusAction("archived")).toBe("archived-no-action");
  });
});
