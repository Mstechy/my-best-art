import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CircleAlert, Download, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { getProductTypesForCategory, getRequiredFields } from "@/lib/categoryConfig";
import { mergeProductTypeConfigs } from "@/lib/productAttributeSchema";
import { buildSellerProductCsvErrorReport, buildSellerProductCsvTemplate, CSV_IGNORE_COLUMN, CSV_MAPPABLE_HEADERS, CSV_UNMAPPED_COLUMN, getSellerProductCsvHeaders, isSellerProductSpreadsheetFileName, readSellerProductSpreadsheet, suggestSellerProductCsvMapping, SELLER_PRODUCT_CSV_GUIDE, SELLER_PRODUCT_CSV_TEMPLATE, validateSellerProductCsv, type CsvCategory, type CsvColumnMapping, type CsvProduct, type CsvRowError } from "@/lib/sellerProductCsv";

type ImportStatus = "ready" | "imported" | "error";
type ImportRow = { product: CsvProduct; status: ImportStatus; error?: string; sku?: string };

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const BATCH_SIZE = 20;
const toAttributeColumn = (key: string) => `attr_${key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`;

function productSkuIdentity(product: CsvProduct): string {
  return [
    product.title.toLowerCase().trim(),
    product.description.toLowerCase().trim(),
    product.categorySlug.toLowerCase(),
    product.productType.key.toLowerCase(),
    (product.brand ?? "").toLowerCase().trim(),
    product.gtin ?? "",
    product.imageUrls[0] ?? "",
  ].join("\u001f");
}

function downloadFile(name: string, contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatCsvHeader(header: string) {
  return header.replace(/^attr_/, "Attribute: ").replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function categoryReferenceCsv(categories: CsvCategory[]) {
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const records = [
    ["category_slug", "category_name", "product_type_key", "product_type_label", "required_attribute_columns", "all_attribute_columns"],
    ...categories.flatMap((category) => mergeProductTypeConfigs(getProductTypesForCategory(category), category.productTypes ?? []).map((type) => [
      category.slug,
      category.name,
      type.key,
      type.label,
      getRequiredFields(type).map(toAttributeColumn).join("|"),
      type.fields.map((field) => toAttributeColumn(field.key)).join("|"),
    ])),
  ];
  return records.map((record) => record.map(escape).join(",")).join("\r\n");
}

async function generatedSku(product: CsvProduct, identicalProductNumber: number): Promise<string> {
  const identity = `${productSkuIdentity(product)}\u001f${identicalProductNumber}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
  const suffix = Array.from(new Uint8Array(digest).slice(0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `TRB-${suffix.toUpperCase()}`;
}

function toImportPayload(product: CsvProduct, sku: string) {
  const attr = product.attributes;
  return {
    row_number: product.rowNumber,
    sku,
    title: product.title,
    description: product.description,
    price: product.price,
    compare_at_price: product.compareAtPrice,
    currency: product.currency,
    category_id: product.categoryId,
    stock_quantity: product.stockQuantity,
    brand: product.brand,
    gtin: product.gtin,
    mpn: product.mpn,
    condition: product.condition,
    color: attr.color || null,
    material: attr.material || null,
    dimensions: attr.dimensions || null,
    weight: attr.weight || null,
    seo_slug: product.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || null,
    meta_description: product.description.slice(0, 160),
    image_urls: product.imageUrls,
    variants: {
      categoryGroup: product.categoryName,
      categoryAttributes: attr,
      productType: {
        key: product.productType.key,
        label: product.productType.label,
        ...(product.productType.subcategory ? { subcategory: product.productType.subcategory } : {}),
      },
      productVideos: [],
    },
  };
}

export default function SellerProductCsvImporter({
  categories,
  categoriesLoading,
  onImported,
}: {
  categories: CsvCategory[];
  categoriesLoading: boolean;
  onImported: () => void;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [csvText, setCsvText] = useState("");
  const [sourceHeaders, setSourceHeaders] = useState<string[]>([]);
  const [columnMapping, setColumnMapping] = useState<CsvColumnMapping>({});
  const [fileErrors, setFileErrors] = useState<CsvRowError[]>([]);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [fileError, setFileError] = useState("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [templateCategorySlug, setTemplateCategorySlug] = useState("");
  const [templateProductTypeKey, setTemplateProductTypeKey] = useState("");

  const templateCategory = categories.find((category) => category.slug === templateCategorySlug);
  const templateProductTypes = useMemo(
    () => mergeProductTypeConfigs(
      getProductTypesForCategory(templateCategory),
      (templateCategory?.productTypes ?? []) as never,
    ),
    [templateCategory],
  );
  const templateProductType = templateProductTypes.find((type) => type.key === templateProductTypeKey);
  const templateAttributeHeaders = useMemo(
    () => [...new Set(templateProductTypes.flatMap((type) => type.fields.map((field) => toAttributeColumn(field.key))))],
    [templateProductTypes],
  );
  const mappingOptions = useMemo(
    () => [...new Set([...CSV_MAPPABLE_HEADERS, ...templateAttributeHeaders])],
    [templateAttributeHeaders],
  );

  useEffect(() => {
    if (!templateCategorySlug && categories.length === 1) setTemplateCategorySlug(categories[0].slug);
  }, [categories, templateCategorySlug]);

  useEffect(() => {
    if (!templateProductTypes.some((type) => type.key === templateProductTypeKey)) {
      setTemplateProductTypeKey(templateProductTypes.length === 1 ? templateProductTypes[0].key : "");
    }
  }, [templateProductTypeKey, templateProductTypes]);

  const counts = useMemo(() => rows.reduce((result, row) => {
    result[row.status] += 1;
    return result;
  }, { ready: 0, imported: 0, error: 0 }), [rows]);

  const applyValidation = (contents: string, mapping: CsvColumnMapping) => {
    const result = validateSellerProductCsv(contents, categories, mapping);
    setRows(result.products.map((product) => ({ product, status: "ready" })));
    setFileErrors(result.errors);
    if (result.products.length === 0) setFileError("No rows passed validation. Fix the row errors and preview the CSV again.");
    else setFileError("");
  };

  const previewMappedFile = () => {
    const unresolved = sourceHeaders.filter((header) => (columnMapping[header] || CSV_UNMAPPED_COLUMN) === CSV_UNMAPPED_COLUMN);
    if (unresolved.length > 0) {
      setFileError(`Choose a destination or Ignore for: ${unresolved.slice(0, 5).map(formatCsvHeader).join(", ")}${unresolved.length > 5 ? "…" : ""}.`);
      return;
    }
    try {
      applyValidation(csvText, columnMapping);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "Could not validate this CSV file.");
    }
  };

  const chooseFile = async (file?: File) => {
    setFileError("");
    setRows([]);
    setFileErrors([]);
    setProgress(0);
    setFileName("");
    setCsvText("");
    setSourceHeaders([]);
    setColumnMapping({});
    if (!file) return;
    if (!isSellerProductSpreadsheetFileName(file.name)) {
      setFileError("Choose a CSV or Excel workbook (.xlsx or .xls) exported from your spreadsheet app.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setFileError("CSV files must be 5 MB or smaller.");
      return;
    }
    try {
      const contents = await readSellerProductSpreadsheet(file);
      const headers = getSellerProductCsvHeaders(contents);
      const mapping = suggestSellerProductCsvMapping(headers);
      setFileName(file.name);
      setCsvText(contents);
      setSourceHeaders(headers);
      setColumnMapping(mapping);
      if (headers.some((header) => mapping[header] === CSV_UNMAPPED_COLUMN)) {
        setFileError("Map unfamiliar columns before previewing products.");
      } else {
        applyValidation(contents, mapping);
      }
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "Could not read this CSV file.");
    }
  };

  const importRows = async (retryFailures = false) => {
    if (!user) {
      setFileError("Sign in to your seller account before importing products.");
      return;
    }
    const candidates = rows.filter((row) => retryFailures ? row.status === "error" : row.status === "ready");
    if (candidates.length === 0) return;

    const previouslyImported = rows.filter((row) => row.status === "imported").length;
    setImporting(true);
    setFileError("");
    setProgress(0);
    const working = [...rows];
    const setStateFor = (rowNumber: number, update: Partial<ImportRow>) => {
      const index = working.findIndex((row) => row.product.rowNumber === rowNumber);
      if (index >= 0) working[index] = { ...working[index], ...update };
      setRows([...working]);
    };

    try {
      for (const row of candidates) {
        if (!row.sku) {
          const identity = productSkuIdentity(row.product);
          const identicalProductNumber = rows
            .filter((candidate) => !candidate.product.sku && productSkuIdentity(candidate.product) === identity)
            .findIndex((candidate) => candidate.product.rowNumber === row.product.rowNumber) + 1;
          const sku = await generatedSku(row.product, identicalProductNumber);
          setStateFor(row.product.rowNumber, { sku });
          row.sku = sku;
        }
      }

      let completed = 0;
      for (let offset = 0; offset < candidates.length; offset += BATCH_SIZE) {
        const batch = candidates.slice(offset, offset + BATCH_SIZE);
        const payload = batch.map((row) => toImportPayload(row.product, row.sku!));
        setProgressLabel(`Importing products ${Math.min(offset + batch.length, candidates.length)} of ${candidates.length}`);
        const result = await supabase.rpc("seller_import_product_batch", { p_products: payload as Json });

        if (result.error) {
          if (!["P0001", "23502", "23503", "23505", "23514", "22P02", "22003"].includes(result.error.code)) {
            throw new Error(`The import service could not process this batch: ${result.error.message}`);
          }
          for (const row of batch) {
            const retry = await supabase.rpc("seller_import_product_batch", {
              p_products: [toImportPayload(row.product, row.sku!)] as Json,
            });
            if (retry.error) {
              setStateFor(row.product.rowNumber, { status: "error", error: retry.error.message });
            } else if (retry.data?.some((saved) => saved.row_number === row.product.rowNumber)) {
              setStateFor(row.product.rowNumber, { status: "imported", error: undefined });
            } else {
              setStateFor(row.product.rowNumber, { status: "error", error: "The server did not confirm this product. Retry this row." });
            }
            completed += 1;
            setProgress(Math.round((completed / candidates.length) * 100));
          }
        } else {
          const savedRows = new Set((result.data ?? []).map((saved) => saved.row_number));
          for (const row of batch) {
            if (savedRows.has(row.product.rowNumber)) {
              setStateFor(row.product.rowNumber, { status: "imported", error: undefined });
            } else {
              setStateFor(row.product.rowNumber, { status: "error", error: "The server did not confirm this product. Retry this row." });
            }
          }
          completed += batch.length;
          setProgress(Math.round((completed / candidates.length) * 100));
        }
      }

      const importedCount = working.filter((row) => row.status === "imported").length - previouslyImported;
      if (importedCount > 0) {
        onImported();
        toast({ title: `${importedCount} product${importedCount === 1 ? "" : "s"} submitted`, description: "They are now in the usual admin approval process." });
      }
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "The import stopped because of an unexpected error.");
    } finally {
      setImporting(false);
      setProgressLabel("");
    }
  };

  const previewRows = rows.slice(0, 10);
  const failedRows = counts.error;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="gap-2">
          <Upload className="h-4 w-4" /> Import CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Import products from a spreadsheet</DialogTitle>
          <DialogDescription>
            Add up to 1,000 listings in one CSV or Excel workbook. We validate the entire file before creating products; new listings still go through the normal approval process.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Start with the template</p>
              <p className="mt-1 text-xs text-muted-foreground">Use a tailored template to get only the fields valid for that product type. This prevents avoidable unknown-attribute errors.</p>
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <Button type="button" variant="outline" size="sm" disabled={categoriesLoading || categories.length === 0} onClick={() => downloadFile("tradibu-category-attribute-reference.csv", categoryReferenceCsv(categories))}>
                <Download className="mr-2 h-4 w-4" /> Category reference
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => downloadFile("tradibu-product-import-template.csv", SELLER_PRODUCT_CSV_TEMPLATE)}>
                <Download className="mr-2 h-4 w-4" /> Universal template
              </Button>
            </div>
            <div className="grid w-full gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="seller-template-category" className="text-xs font-medium">Template category</label>
                <Select value={templateCategorySlug || "__none"} onValueChange={(value) => { setTemplateCategorySlug(value === "__none" ? "" : value); setTemplateProductTypeKey(""); }} disabled={categoriesLoading || categories.length === 0}>
                  <SelectTrigger id="seller-template-category" className="mt-1 h-9 text-xs"><SelectValue placeholder="Choose category" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">Choose category</SelectItem>
                    {categories.map((category) => <SelectItem key={category.slug} value={category.slug}>{category.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label htmlFor="seller-template-product-type" className="text-xs font-medium">Product type</label>
                <Select value={templateProductTypeKey || "__none"} onValueChange={(value) => setTemplateProductTypeKey(value === "__none" ? "" : value)} disabled={!templateCategory}>
                  <SelectTrigger id="seller-template-product-type" className="mt-1 h-9 text-xs"><SelectValue placeholder="Choose product type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">Choose product type</SelectItem>
                    {templateProductTypes.map((type) => <SelectItem key={type.key} value={type.key}>{type.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="sm:col-span-2 sm:w-fit"
                disabled={!templateCategory || !templateProductType}
                onClick={() => {
                  if (!templateCategory || !templateProductType) return;
                  downloadFile(`tradibu-${templateCategory.slug}-${templateProductType.key}-template.csv`, buildSellerProductCsvTemplate(templateCategory, templateProductType));
                }}
              >
                <Download className="mr-2 h-4 w-4" /> Download tailored template
              </Button>
              {templateProductType && (
                <div className="sm:col-span-2 rounded-md border border-sky-200 bg-sky-50 p-2.5 text-xs text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">
                  <p className="font-semibold">This template accepts {templateProductType.label} fields only.</p>
                  <p className="mt-1 leading-relaxed">
                    Required specification columns: {getRequiredFields(templateProductType).map(toAttributeColumn).join(", ") || "none beyond the standard columns"}.
                  </p>
                  <p className="mt-1 leading-relaxed text-sky-800 dark:text-sky-200">Brand and condition use the standard columns. Do not rename the generated headers or add attributes from another product type.</p>
                </div>
              )}
            </div>
          </div>

          <details className="rounded-lg border border-border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">CSV instructions and category values</summary>
            <pre className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{SELLER_PRODUCT_CSV_GUIDE}</pre>
            <p className="mt-2 text-xs font-medium">Categories: {categories.map((category) => `${category.name} (${category.slug})`).join(", ") || "Loading…"}</p>
            <p className="mt-1 text-xs text-muted-foreground">For each category, product type keys and labels match the seller listing form. The tailored template adds the required attribute columns for you.</p>
          </details>

          {sourceHeaders.length > 0 && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3" aria-label="CSV column mapping">
              <div>
                <p className="text-sm font-semibold">Column mapping</p>
                <p className="mt-1 text-xs text-muted-foreground">Recognized columns are mapped automatically. Map unfamiliar columns or explicitly ignore them before previewing.</p>
              </div>
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {sourceHeaders.map((header) => {
                  const selected = columnMapping[header] || CSV_UNMAPPED_COLUMN;
                  return (
                    <div key={header} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center">
                      <span className="truncate text-xs font-medium" title={header}>{formatCsvHeader(header)}</span>
                      <Select value={selected} onValueChange={(value) => setColumnMapping((current) => ({ ...current, [header]: value }))}>
                        <SelectTrigger aria-label={`Map ${formatCsvHeader(header)}`} className="h-9 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={CSV_UNMAPPED_COLUMN}>Choose mapping</SelectItem>
                          <SelectItem value={CSV_IGNORE_COLUMN}>Ignore column</SelectItem>
                          {mappingOptions.map((option) => <SelectItem key={option} value={option}>{formatCsvHeader(option)}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
              </div>
              <Button type="button" variant="secondary" onClick={previewMappedFile} disabled={importing}>Preview mapped products</Button>
            </div>
          )}

          <div>
            <label htmlFor="seller-product-csv" className="mb-1 block text-sm font-medium">Choose a CSV or Excel file</label>
            <input
              id="seller-product-csv"
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              disabled={importing || categoriesLoading || categories.length === 0}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.currentTarget.value = "";
                void chooseFile(file);
              }}
              className="block w-full rounded-md border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-sm"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {categoriesLoading ? "Loading product categories…" : categories.length === 0 ? "No product categories are available. Refresh or contact support before importing." : "CSV or Excel, up to 5 MB. Excel imports use the first non-empty worksheet and the importer accepts a maximum of 1,000 product rows."}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Each row imports one single-price listing. SKU variant matrices are not imported; use the product form for listings with selectable variants.</p>
          </div>

          {fileName && <p className="text-sm font-medium">{fileName}: {rows.length} valid row{rows.length === 1 ? "" : "s"}, {fileErrors.length} row{fileErrors.length === 1 ? "" : "s"} need correction.</p>}
          {fileError && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{fileError}</p>}

          {fileErrors.length > 0 && (
            <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold"><CircleAlert className="h-4 w-4" /> Fix these rows in the spreadsheet, then upload it again</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 shrink-0 bg-background"
                  onClick={() => downloadFile(`${fileName.replace(/\.(csv|xlsx|xls)$/i, "") || "tradibu-product-import"}-errors.csv`, buildSellerProductCsvErrorReport(fileErrors))}
                >
                  <Download className="mr-2 h-4 w-4" /> Download error report
                </Button>
              </div>
              {fileErrors.slice(0, 30).map((item) => (
                <p key={`${item.rowNumber}-${item.title}`} className="text-xs">
                  <strong>Row {item.rowNumber} ({item.title}):</strong> {item.errors.join(" ")}
                </p>
              ))}
              {fileErrors.length > 30 && <p className="text-xs">Showing the first 30 row errors.</p>}
            </div>
          )}

          {rows.length > 0 && (
            <>
              <div className="max-h-72 overflow-auto rounded-md border border-border">
                <table className="w-full min-w-[700px] text-left text-xs">
                  <thead className="sticky top-0 bg-muted">
                    <tr><th className="p-2">Row</th><th className="p-2">Product</th><th className="p-2">Category / type</th><th className="p-2">Price</th><th className="p-2">Images</th><th className="p-2">Result</th></tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row) => (
                      <tr key={row.product.rowNumber} className="border-t border-border">
                        <td className="p-2">{row.product.rowNumber}</td>
                        <td className="max-w-48 truncate p-2">{row.product.title}</td>
                        <td className="p-2">{row.product.categoryName} / {row.product.productType.label}</td>
                        <td className="p-2">{row.product.currency} {row.product.price.toLocaleString()}</td>
                        <td className="p-2">{row.product.imageUrls.length}</td>
                        <td className="p-2">
                          {row.status === "imported" ? "Submitted" : row.status === "error" ? row.error : "Ready"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rows.length > previewRows.length && <p className="p-2 text-xs text-muted-foreground">Showing the first {previewRows.length} of {rows.length} valid products.</p>}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span>{counts.ready} ready</span><span>{counts.imported} submitted</span><span>{counts.error} failed</span>
              </div>
            </>
          )}

          {importing && (
            <div className="space-y-2" aria-live="polite">
              <div className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />{progressLabel}</div>
              <Progress value={progress} />
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            {failedRows > 0 && (
              <Button type="button" variant="outline" onClick={() => void importRows(true)} disabled={importing}>
                Retry {failedRows} failed row{failedRows === 1 ? "" : "s"}
              </Button>
            )}
            <Button type="button" onClick={() => void importRows()} disabled={importing || counts.ready === 0}>
              {importing ? "Importing…" : <><CheckCircle2 className="mr-2 h-4 w-4" /> Import {counts.ready} valid product{counts.ready === 1 ? "" : "s"}</>}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
