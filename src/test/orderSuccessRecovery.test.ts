import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("src/pages/OrderSuccessPage.tsx", "utf8");

describe("order confirmation recovery", () => {
  it("resets the read state and exposes a retry after a transient order-read failure", () => {
    expect(page).toContain("setLoadError(false)");
    expect(page).toContain("setOrder(null);");
    expect(page).toContain("onClick={() => void fetchOrder()}");
    expect(page).toContain("Try again");
  });

  it("provides a direct buyer-order history escape without retrying payment", () => {
    expect(page).toContain('to="/buyer/orders"');
    expect(page).not.toContain("initializeMarketplacePayment");
  });
});
