import { describe, expect, it } from "vitest";
import {
  formatVariantAttributeLabel,
  getProductDescriptionImageAlt,
  getProductDetailFactKeys,
  getProductStockLabel,
  getProductSurface,
  sortProductDescriptionImages,
  getVariantAttributeOrder,
  getVariantSelectionDescription,
} from "@/lib/productDetailPresentation";

describe("product detail presentation", () => {
  it("uses the saved product type before the broad department", () => {
    expect(getProductSurface("electronics", "mobile-phones")).toBe("phone");
    expect(getProductSurface("electronics", "laptops")).toBe("laptop");
    expect(getProductSurface("electronics", "smart-watches")).toBe("smart-watch");
    expect(getProductSurface("electronics", "apple-watch")).toBe("smart-watch");
  });

  it("does not give watches or laptops phone-only facts", () => {
    expect(getProductDetailFactKeys("watch")).toEqual([
      "brand", "gender", "movement", "caseMaterial", "strapMaterial", "waterResistance", "color", "condition",
    ]);
    expect(getProductDetailFactKeys("laptop")).toContain("processor");
    expect(getProductDetailFactKeys("laptop")).not.toContain("network");
  });

  it("puts the comparison dimension first for each catalogue surface", () => {
    expect(getVariantAttributeOrder("phone")[0]).toBe("storage");
    expect(getVariantAttributeOrder("laptop")[0]).toBe("processor");
    expect(getVariantAttributeOrder("watch")[0]).toBe("movement");
    expect(getVariantSelectionDescription("phone")).toMatch(/storage/i);
  });

  it("uses buyer-facing labels for saved attribute keys", () => {
    expect(formatVariantAttributeLabel("storageType")).toBe("Storage type");
    expect(formatVariantAttributeLabel("simType")).toBe("SIM / cellular support");
    expect(formatVariantAttributeLabel("batteryHealth")).toBe("Battery health");
    expect(formatVariantAttributeLabel("R A M")).toBe("RAM");
  });

  it("uses the saved low-stock threshold without calling zero stock low stock", () => {
    expect(getProductStockLabel(0, 2)).toBe("Out of stock");
    expect(getProductStockLabel(2, 2)).toBe("Only 2 left");
    expect(getProductStockLabel(3, 2)).toBe("In stock");
    expect(getProductStockLabel(4, null)).toBe("Only 4 left");
    expect(getProductStockLabel(4, 0)).toBe("In stock");
  });

  it("orders valid description images and gives missing alt text a product-specific fallback", () => {
    expect(sortProductDescriptionImages([
      { url: " /second.jpg ", order: 2 },
      { url: "", order: 1 },
      { url: "/first.jpg", order: 1 },
    ])).toEqual([
      { url: "/first.jpg", order: 1 },
      { url: " /second.jpg ", order: 2 },
    ]);
    expect(getProductDescriptionImageAlt("ThinkPad T14", null, 0)).toBe("ThinkPad T14 product detail image 1");
    expect(getProductDescriptionImageAlt("ThinkPad T14", "Keyboard close-up", 0)).toBe("Keyboard close-up");
  });
});
