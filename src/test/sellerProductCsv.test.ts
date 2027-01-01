import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { buildSellerProductCsvErrorReport, CSV_IGNORE_COLUMN, buildSellerProductCsvTemplate, getSellerProductCsvHeaders, isSellerProductSpreadsheetFileName, normalizeSellerListingDescription, normalizeSellerListingTitle, parseSellerProductCsvMoney, parseSellerProductCsvWholeNumber, readSellerProductSpreadsheet, suggestSellerProductCsvMapping, validateSellerProductCsv } from "@/lib/sellerProductCsv";
import { getProductTypesForCategory } from "@/lib/categoryConfig";

const fashion = { id: "fashion-id", name: "Fashion", slug: "fashion" };
const electronics = { id: "electronics-id", name: "Electronics", slug: "electronics" };
const unmappedCategory = { id: "new-department-id", name: "New Department", slug: "new-department", is_active: true };
const archivedCategory = { id: "archived-id", name: "Archived", slug: "archived", is_active: false };
const headers = [
  "title", "description", "price", "currency", "stock_quantity", "category_slug", "product_type",
  "image_urls", "sku", "brand", "gtin", "mpn", "condition", "compare_at_price",
  "attr_brand", "attr_gender", "attr_size", "attr_color", "attr_material",
];

const row = (overrides: Record<string, string> = {}): Record<string, string> => ({
  title: "Everyday cotton shirt",
  description: "A comfortable cotton shirt with a relaxed fit, carefully finished seams, and an easy-care fabric for daily wear.",
  price: "25000",
  currency: "NGN",
  stock_quantity: "5",
  category_slug: "fashion",
  product_type: "t-shirts",
  image_urls: "https://cdn.example.com/shirt.jpg",
  sku: "SHIRT-001",
  brand: "Tradibu Basics",
  gtin: "",
  mpn: "",
  condition: "new",
  compare_at_price: "",
  attr_brand: "Tradibu Basics",
  attr_gender: "Unisex",
  attr_size: "M",
  attr_color: "Blue",
  attr_material: "Cotton",
  ...overrides,
});

const csvFor = (product: Record<string, string>) => {
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  return `${headers.join(",")}\r\n${headers.map((header) => escape(product[header] ?? "")).join(",")}`;
};
const csvForMany = (...products: Record<string, string>[]) => [
  headers.join(","),
  ...products.map((product) => headers.map((header) => `"${(product[header] ?? "").replace(/"/g, '""')}"`).join(",")),
].join("\r\n");

describe("validateSellerProductCsv", () => {
  it("accepts a valid listing and category-specific required specifications", () => {
    const result = validateSellerProductCsv(csvFor(row()), [fashion]);
    expect(result.errors).toEqual([]);
    expect(result.products).toHaveLength(1);
    expect(result.products[0]).toMatchObject({
      rowNumber: 2,
      categoryId: "fashion-id",
      productType: { key: "t-shirts" },
      attributes: { brand: "Tradibu Basics", gender: "Unisex", size: "M", color: "Blue", material: "Cotton" },
      imageUrls: ["https://cdn.example.com/shirt.jpg"],
    });
  });

  it("does not import products into an unmapped or archived category", () => {
    const unmapped = validateSellerProductCsv(csvFor(row({ category_slug: "new-department", product_type: "general" })), [unmappedCategory]);
    expect(unmapped.products).toHaveLength(0);
    expect(unmapped.errors[0]?.errors.join(" ")).toContain("administrator-approved product schema");

    const archived = validateSellerProductCsv(csvFor(row({ category_slug: "archived", product_type: "general" })), [archivedCategory]);
    expect(archived.products).toHaveLength(0);
    expect(archived.errors[0]?.errors.join(" ")).toContain("archived");
  });

  it("parses commas, escaped quotes, and line breaks inside quoted descriptions", () => {
    const description = 'A soft shirt, with a "comfortable" fit and durable cotton fabric.\nIt is suitable for everyday wear.';
    const result = validateSellerProductCsv(csvFor(row({ description })), [fashion]);
    expect(result.products[0]?.description).toBe(description);
  });

  it("reports missing category-required attributes against the exact row", () => {
    const phoneHeaders = [
      ...headers,
      "attr_model", "attr_storage", "attr_battery_health", "attr_operating_system", "attr_connectivity",
      "attr_network", "attr_sim_type", "attr_cosmetic_condition",
    ];
    const phoneRow = row({
      title: "Quality smartphone",
      category_slug: "electronics",
      product_type: "mobile-phones",
      attr_model: "Model A",
      attr_storage: "128GB",
      attr_color: "Black",
      attr_battery_health: "",
      attr_operating_system: "Android",
      attr_connectivity: "Wi-Fi + cellular mobile data",
      attr_network: "4G LTE",
      attr_sim_type: "Single physical SIM",
      attr_cosmetic_condition: "New / sealed",
    });
    const csv = `${phoneHeaders.join(",")}\r\n${phoneHeaders.map((header) => `"${phoneRow[header] ?? ""}"`).join(",")}`;
    const result = validateSellerProductCsv(csv, [electronics]);
    expect(result.products).toHaveLength(0);
    expect(result.errors[0]).toMatchObject({ rowNumber: 2 });
    expect(result.errors[0]?.errors.join(" ")).toContain("attr_size");
    expect(result.errors[0]?.errors.join(" ")).toContain("attr_material");
  });

  it("rejects invalid images, non-positive prices, and fractional stock", () => {
    const result = validateSellerProductCsv(csvFor(row({
      price: "0",
      stock_quantity: "1.5",
      image_urls: "http://cdn.example.com/shirt.jpg",
    })), [fashion]);
    expect(result.errors[0]?.errors.join(" ")).toContain("greater than zero");
    expect(result.errors[0]?.errors.join(" ")).toContain("whole number");
    expect(result.errors[0]?.errors.join(" ")).toContain("HTTPS");
  });

  it("does not silently treat blank stock as zero", () => {
    const result = validateSellerProductCsv(csvFor(row({ stock_quantity: "" })), [fashion]);
    expect(result.products).toHaveLength(0);
    expect(result.errors[0]?.errors.join(" ")).toContain("Stock quantity");
  });

  it("rejects unsupported and repeated CSV columns before processing rows", () => {
    const productRow = row();
    const validData = headers.map((header) => productRow[header] ?? "").join(",");
    expect(() => validateSellerProductCsv(`${headers.join(",")},price\r\n${validData},25000`, [fashion]))
      .toThrow("duplicate column headings");
    expect(() => validateSellerProductCsv(`${headers.join(",")},unexpected\r\n${validData},value`, [fashion]))
      .toThrow("Unknown columns");
  });

  it("requires valid headers, well-formed quotes, and no more than 1,000 product rows", () => {
    expect(() => validateSellerProductCsv("title,price\r\n", [fashion])).toThrow("Missing required columns");
    expect(() => validateSellerProductCsv(`${headers.join(",")}\r\n"unfinished`, [fashion]))
      .toThrow("matching closing quote");
    expect(() => validateSellerProductCsv(`${headers.join(",")}\r\n${headers.map((header) => header === "title" ? '"Quoted"extra' : "x").join(",")}`, [fashion]))
      .toThrow("unexpected characters after a closing quote");
    const dataRow = headers.map(() => "x").join(",");
    expect(() => validateSellerProductCsv(`${headers.join(",")}\n${Array.from({ length: 1001 }, () => dataRow).join("\n")}`, [fashion]))
      .toThrow("up to 1000");
  });

  it("rejects repeated SKUs within an upload but allows rows without an SKU", () => {
    const result = validateSellerProductCsv(csvForMany(row(), row({ title: "A second shirt" })), [fashion]);
    expect(result.products).toHaveLength(1);
    expect(result.errors[0]?.errors.join(" ")).toContain('SKU "SHIRT-001" is repeated');

    const noSku = validateSellerProductCsv(csvFor(row({ sku: "" })), [fashion]);
    expect(noSku.products).toHaveLength(1);
    expect(noSku.products[0]?.sku).toBeNull();
  });

  it("maps common spreadsheet headers without changing the existing template", () => {
    const sourceHeaders = ["product_name", "product_description", "selling_price", "stock", "category", "type", "images", "barcode", "notes"];
    const sourceValues = [
      row().title,
      row().description,
      row().price,
      row().stock_quantity,
      row().category_slug,
      row().product_type,
      row().image_urls,
      row().gtin,
      "internal note",
    ];
    const csv = `${sourceHeaders.join(",")}\r\n${sourceValues.map((value) => `"${value}"`).join(",")}`;
    const headers = getSellerProductCsvHeaders(csv);
    const mapping = suggestSellerProductCsvMapping(headers);
    mapping.notes = CSV_IGNORE_COLUMN;

    const result = validateSellerProductCsv(csv, [fashion], mapping);
    expect(result.errors).toEqual([]);
    expect(result.products[0]).toMatchObject({ title: row().title, price: 25000, stockQuantity: 5, gtin: null });
  });

  it("normalizes seller formatting without changing the product facts", () => {
    expect(normalizeSellerListingTitle("  Apple   iPhone\n17  ")).toBe("Apple iPhone 17");
    expect(normalizeSellerListingDescription(" One line  with spaces.\n\n\n Second line. ")).toBe("One line with spaces.\n\nSecond line.");
    expect(parseSellerProductCsvMoney("₦1,089,000")).toBe(1089000);
    expect(parseSellerProductCsvMoney("NGN 1 089 000")).toBe(1089000);
    expect(parseSellerProductCsvWholeNumber("1,000")).toBe(1000);
  });

  it("maps common category specification columns to safe attribute fields", () => {
    const mapping = suggestSellerProductCsvMapping(["model", "storage_capacity", "colour", "battery_health", "brand", "condition"]);
    expect(mapping).toMatchObject({
      model: "attr_model",
      storage_capacity: "attr_storage",
      colour: "attr_color",
      battery_health: "attr_batteryHealth",
      brand: "brand",
      condition: "condition",
    });
  });

  it("maps footwear and bag spreadsheet columns to the dynamic listing attributes", () => {
    const mapping = suggestSellerProductCsvMapping([
      "shoe_size", "sole_material", "bag_type", "strap_type", "laptop_size",
      "compartment_count", "slide_style", "heel_height", "uniform_color",
    ]);
    expect(mapping).toMatchObject({
      shoe_size: "attr_shoeSize",
      sole_material: "attr_soleMaterial",
      bag_type: "attr_bagType",
      strap_type: "attr_strapType",
      laptop_size: "attr_laptopSize",
      compartment_count: "attr_compartmentCount",
      slide_style: "attr_slideStyle",
      heel_height: "attr_heelHeight",
      uniform_color: "attr_uniformColor",
    });
  });

  it("builds a tailored template without duplicating standard brand and condition columns", () => {
    const phone = getProductTypesForCategory(electronics).find((type) => type.key === "mobile-phones");
    expect(phone).toBeDefined();
    const template = buildSellerProductCsvTemplate(electronics, phone!);
    expect(template).toContain("attr_model");
    expect(template).toContain("attr_storage");
    expect(template).not.toContain("attr_brand");
    expect(template).not.toContain("attr_condition");
  });

  it("builds a downloadable error report without changing row facts", () => {
    const report = buildSellerProductCsvErrorReport([
      { rowNumber: 7, title: "Apple, iPhone", errors: ["Add a product title.", "Price must be greater than zero."] },
    ]);

    expect(report).toBe([
      '"row_number","product_title","errors"',
      '"7","Apple, iPhone","Add a product title. Price must be greater than zero."',
      "",
    ].join("\r\n"));
  });

  it("reads the first non-empty worksheet from Excel through the CSV contract", async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([]), "Cover");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ["title", "description"],
      ["Apple iPhone", "A phone with a long enough description for the seller listing validator."],
    ]), "Products");
    const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" }) as ArrayBuffer;

    expect(isSellerProductSpreadsheetFileName("catalog.xlsx")).toBe(true);
    expect(isSellerProductSpreadsheetFileName("catalog.xls")).toBe(true);
    expect(isSellerProductSpreadsheetFileName("catalog.csv")).toBe(true);
    expect(isSellerProductSpreadsheetFileName("catalog.pdf")).toBe(false);

    const csv = await readSellerProductSpreadsheet({
      name: "catalog.xlsx",
      text: async () => "",
      arrayBuffer: async () => buffer,
    });
    expect(csv).toContain("title,description");
    expect(csv).toContain("Apple iPhone");
  });
});
