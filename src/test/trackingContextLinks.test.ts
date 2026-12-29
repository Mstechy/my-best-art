import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const orders = readFileSync("src/pages/buyer/BuyerOrders.tsx", "utf8");
const dashboard = readFileSync("src/pages/buyer/BuyerDashboard.tsx", "utf8");
const reference = readFileSync("src/components/ProductRefCard.tsx", "utf8");

describe("buyer tracking context links", () => {
  it("preserves the known order when opening tracking from order history", () => {
    expect(orders).toContain("/buyer/tracking?order=${encodeURIComponent(order.id)}");
  });

  it("preserves the known order from dashboard shipment and chat references", () => {
    expect(dashboard).toContain("/buyer/tracking?order=${encodeURIComponent(activeTrackingOrder.id)}");
    expect(reference).toContain("/buyer/tracking?order=${encodeURIComponent(orderId)}");
  });
});
