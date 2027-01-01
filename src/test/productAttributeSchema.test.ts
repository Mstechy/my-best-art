import { describe, expect, it } from "vitest";

import type { ProductTypeConfig } from "@/lib/categoryConfig";
import { mapProductTypeSchemaRows, mergeProductTypeConfigs, validateProductAttributeValues } from "@/lib/productAttributeSchema";
import { validateSellerProductCsv } from "@/lib/sellerProductCsv";

describe("persistent product attribute schemas", () => {
  it("maps active database definitions into seller field configs", () => {
    const [schema] = mapProductTypeSchemaRows([
      { id: "type-1", category_id: "category-1", key: "formal-shoes", label: "Formal shoes", status: "active", sort_order: 1 },
    ], [
      { id: "field-1", product_type_id: "type-1", key: "heel_height", label: "Heel height", field_type: "number", required: true, validation: { min_value: 0, max_value: 20 }, is_active: true },
    ]);

    expect(schema).toMatchObject({ id: "type-1", categoryId: "category-1", key: "formal-shoes", status: "active" });
    expect(schema?.fields[0]).toMatchObject({ key: "heel_height", type: "number", required: true });
  });

  it("extends rather than erases the reviewed code catalogue", () => {
    const codeType: ProductTypeConfig = { key: "phones", label: "Phones", fields: [{ key: "brand", label: "Brand" }] };
    const persistentType = { id: "type-1", categoryId: "category-1", key: "laptops", label: "Laptops", fields: [{ key: "ram", label: "RAM" }], status: "active" as const, description: null, sortOrder: 2 };

    expect(mergeProductTypeConfigs([codeType], [persistentType]).map((type) => type.key)).toEqual(["phones", "laptops"]);
  });

  it("validates required, option, numeric and URL fields before a write", () => {
    const productType: ProductTypeConfig = {
      key: "custom",
      label: "Custom",
      fields: [
        { key: "size", label: "Size", type: "select", options: ["Small", "Large"], required: true },
        { key: "weight", label: "Weight", type: "number", validation: { minValue: 1, maxValue: 10 } },
        { key: "manual", label: "Manual", type: "url" },
      ],
    };

    expect(validateProductAttributeValues(productType, { size: "Medium", weight: "12", manual: "not-a-url" })).toHaveLength(3);
    expect(validateProductAttributeValues(productType, { size: "Large", weight: "5", manual: "https://example.com/manual" })).toEqual([]);
  });

  it("accepts a seller CSV for a new admin-defined product type", () => {
    const category = {
      id: "new-category",
      name: "Home Studio",
      slug: "home-studio",
      is_active: true,
      productTypes: [{
        key: "acoustic-panels",
        label: "Acoustic panels",
        fields: [
          { key: "material", label: "Material", required: true },
          { key: "panel_count", label: "Panel count", type: "number", required: true },
        ],
      }],
    };
    const csv = [
      "title,description,price,stock_quantity,category_slug,product_type,image_urls,condition,attr_material,attr_panel_count",
      'Studio wall panels,"Sound absorbing panels with a finished surface for home recording rooms and small studios.",25000,4,home-studio,acoustic-panels,https://cdn.example.com/panels.jpg,new,Felt,12',
    ].join("\n");

    const result = validateSellerProductCsv(csv, [category]);
    expect(result.errors).toEqual([]);
    expect(result.products[0]?.productType.key).toBe("acoustic-panels");
  });
});
