import { describe, expect, it } from "vitest";
import { getProductTypesForCategory } from "@/lib/categoryConfig";

describe("wrist-watch listing taxonomy", () => {
  it("requires the buyer-facing comparison fields before publishing", () => {
    const watches = getProductTypesForCategory({ slug: "watches", name: "Watches" })
      .find((type) => type.key === "watches");

    expect(watches?.requiredFields).toEqual(expect.arrayContaining([
      "brand", "gender", "movement", "color", "condition",
    ]));
    expect(watches?.fields.find((field) => field.key === "movement")?.required).toBe(true);
  });

  it("exposes a dedicated Apple Watch schema under electronic smartwatches", () => {
    const appleWatch = getProductTypesForCategory({ slug: "electronics", name: "Electronics" })
      .find((type) => type.key === "apple-watch");

    expect(appleWatch?.label).toBe("Apple Watch");
    expect(appleWatch?.requiredFields).toEqual(expect.arrayContaining([
      "brand", "model", "generation", "caseSize", "caseMaterial", "connectivity",
      "waterResistance", "batteryLifeNormal", "activationLockStatus", "condition",
    ]));
    expect(appleWatch?.fields.find((field) => field.key === "sensors")?.type).toBe("multiselect");
    expect(appleWatch?.fields.find((field) => field.key === "modelNumber")?.helpText).toMatch(/serial number/i);
  });
});
