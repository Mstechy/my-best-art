import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const dialog = readFileSync("src/components/ShipOrderDialog.tsx", "utf8");
const orders = readFileSync("src/pages/seller/SellerOrders.tsx", "utf8");
const detail = readFileSync("src/pages/seller/SellerOrderDetail.tsx", "utf8");

describe("seller shipment feedback contract", () => {
  it("keeps the shipment dialog open when the fulfillment callback fails", () => {
    expect(dialog).toContain("const succeeded = await onConfirm");
    expect(dialog).toContain("if (succeeded) onOpenChange(false)");
  });

  it("checks buyer notification delivery in both seller shipment surfaces", () => {
    expect(orders).toContain("error: notificationError");
    expect(detail).toContain("error: notificationError");
    expect(orders).toContain("Order shipped; buyer notification pending");
    expect(detail).toContain("Order shipped; buyer notification pending");
  });
});
