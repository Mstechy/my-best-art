import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Archive, CheckCircle2, Database, Edit3, Plus, RefreshCw, Save, SlidersHorizontal } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { PRODUCT_ATTRIBUTE_FIELD_TYPES, loadProductTypeSchemas, type ProductAttributeFieldType, type ProductAttributeSchema, type ProductTypeSchema } from "@/lib/productAttributeSchema";

type Category = { id: string; name: string; slug: string; is_active?: boolean | null };

type TypeForm = {
  categoryId: string;
  key: string;
  label: string;
  description: string;
  status: "draft" | "active" | "archived";
  sortOrder: string;
};

type FieldForm = {
  key: string;
  label: string;
  fieldType: ProductAttributeFieldType;
  required: boolean;
  filterable: boolean;
  searchable: boolean;
  options: string;
  unit: string;
  placeholder: string;
  helpText: string;
  minLength: string;
  maxLength: string;
  minValue: string;
  maxValue: string;
  sortOrder: string;
};

const EMPTY_TYPE: TypeForm = { categoryId: "", key: "", label: "", description: "", status: "draft", sortOrder: "0" };
const EMPTY_FIELD: FieldForm = {
  key: "", label: "", fieldType: "text", required: false, filterable: false, searchable: false,
  options: "", unit: "", placeholder: "", helpText: "", minLength: "", maxLength: "", minValue: "", maxValue: "", sortOrder: "0",
};

const toKey = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^[^a-z]+/, "").slice(0, 80);
const splitOptions = (value: string) => [...new Set(value.split(/[|,\n]/).map((option) => option.trim()).filter(Boolean))].slice(0, 200);
const numericOrNull = (value: string) => {
  if (!value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export default function AdminProductSchemas() {
  const { toast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [schemas, setSchemas] = useState<ProductTypeSchema[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [typeForm, setTypeForm] = useState<TypeForm>(EMPTY_TYPE);
  const [fieldForm, setFieldForm] = useState<FieldForm>(EMPTY_FIELD);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [migrationUnavailable, setMigrationUnavailable] = useState(false);
  const [loadError, setLoadError] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    const [{ data: categoryRows, error: categoryError }, schemaResult] = await Promise.all([
      (supabase as any).from("categories").select("id,name,slug,is_active").order("sort_order").order("name"),
      loadProductTypeSchemas({ includeDrafts: true }),
    ]);
    if (categoryError) setLoadError(categoryError.message);
    if (schemaResult.error) setLoadError(schemaResult.error.message);
    setMigrationUnavailable(schemaResult.unavailable);
    setCategories((categoryRows ?? []) as Category[]);
    setSchemas(schemaResult.schemas);
    setSelectedId((current) => current && schemaResult.schemas.some((schema) => schema.id === current)
      ? current
      : schemaResult.schemas[0]?.id ?? null);
    setLoading(false);
  }, []);

  useEffect(() => { void fetchData(); }, [fetchData]);

  const selectedSchema = useMemo(() => schemas.find((schema) => schema.id === selectedId) ?? null, [schemas, selectedId]);

  useEffect(() => {
    if (!selectedSchema) {
      setTypeForm((current) => current.categoryId ? current : { ...EMPTY_TYPE, categoryId: categories[0]?.id ?? "" });
      return;
    }
    setTypeForm({
      categoryId: selectedSchema.categoryId,
      key: selectedSchema.key,
      label: selectedSchema.label,
      description: selectedSchema.description ?? "",
      status: selectedSchema.status,
      sortOrder: String(selectedSchema.sortOrder),
    });
    setEditingFieldId(null);
    setFieldForm(EMPTY_FIELD);
  }, [selectedSchema, categories]);

  const startNewType = () => {
    setSelectedId(null);
    setTypeForm({ ...EMPTY_TYPE, categoryId: categories.find((category) => category.is_active !== false)?.id ?? categories[0]?.id ?? "" });
    setFieldForm(EMPTY_FIELD);
    setEditingFieldId(null);
  };

  const saveType = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const categoryId = typeForm.categoryId;
    const key = toKey(typeForm.key || typeForm.label);
    const label = typeForm.label.trim();
    if (!categoryId || !key || label.length < 2) {
      toast({ title: "Complete the product type", description: "Choose a category and provide a readable label and key.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const payload = {
      category_id: categoryId,
      key,
      label,
      description: typeForm.description.trim() || null,
      status: typeForm.status,
      sort_order: Number(typeForm.sortOrder) || 0,
    };
    const query = (supabase as any).from("product_type_definitions");
    const result = selectedId
      ? await query.update(payload).eq("id", selectedId).select("id").single()
      : await query.insert(payload).select("id").single();
    setSaving(false);
    if (result.error) {
      toast({ title: "Could not save product type", description: result.error.message, variant: "destructive" });
      return;
    }
    const nextId = (result.data as { id: string }).id;
    setSelectedId(nextId);
    toast({ title: selectedId ? "Product type updated" : "Product type created", description: "Add the exact buyer-facing fields below before activating it." });
    await fetchData();
  };

  const editField = (field: ProductAttributeSchema) => {
    setEditingFieldId(field.id ?? null);
    setFieldForm({
      key: field.key,
      label: field.label,
      fieldType: field.type ?? "text",
      required: field.required === true,
      filterable: field.filterable === true,
      searchable: field.searchable === true,
      options: (field.options ?? []).join(", "),
      unit: field.unit ?? "",
      placeholder: field.placeholder ?? "",
      helpText: field.helpText ?? "",
      minLength: field.validation?.minLength?.toString() ?? "",
      maxLength: field.validation?.maxLength?.toString() ?? "",
      minValue: field.validation?.minValue?.toString() ?? "",
      maxValue: field.validation?.maxValue?.toString() ?? "",
      sortOrder: String(field.sortOrder ?? 0),
    });
  };

  const saveField = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSchema) {
      toast({ title: "Save the product type first", description: "Fields belong to a product type.", variant: "destructive" });
      return;
    }
    const key = toKey(fieldForm.key || fieldForm.label);
    const label = fieldForm.label.trim();
    if (!key || label.length < 2) {
      toast({ title: "Complete the field", description: "Provide a readable field label and key.", variant: "destructive" });
      return;
    }
    if ((fieldForm.fieldType === "select" || fieldForm.fieldType === "multiselect") && splitOptions(fieldForm.options).length === 0) {
      toast({ title: "Add field options", description: "Select and multi-select fields need at least one option.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const validation = Object.fromEntries([
      ["min_length", numericOrNull(fieldForm.minLength)],
      ["max_length", numericOrNull(fieldForm.maxLength)],
      ["min_value", numericOrNull(fieldForm.minValue)],
      ["max_value", numericOrNull(fieldForm.maxValue)],
    ].filter(([, value]) => value !== null));
    const payload = {
      product_type_id: selectedSchema.id,
      key,
      label,
      field_type: fieldForm.fieldType,
      required: fieldForm.required,
      filterable: fieldForm.filterable,
      searchable: fieldForm.searchable,
      options: splitOptions(fieldForm.options),
      unit: fieldForm.unit.trim() || null,
      placeholder: fieldForm.placeholder.trim() || null,
      help_text: fieldForm.helpText.trim() || null,
      validation,
      is_active: true,
      sort_order: Number(fieldForm.sortOrder) || 0,
    };
    const query = (supabase as any).from("product_attribute_definitions");
    const result = editingFieldId
      ? await query.update(payload).eq("id", editingFieldId)
      : await query.insert(payload);
    setSaving(false);
    if (result.error) {
      toast({ title: "Could not save product field", description: result.error.message, variant: "destructive" });
      return;
    }
    setFieldForm(EMPTY_FIELD);
    setEditingFieldId(null);
    toast({ title: editingFieldId ? "Product field updated" : "Product field added" });
    await fetchData();
  };

  const archiveField = async (fieldId: string, active: boolean) => {
    const { error } = await (supabase as any).from("product_attribute_definitions").update({ is_active: !active }).eq("id", fieldId);
    if (error) {
      toast({ title: "Could not change field status", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: active ? "Field archived" : "Field restored" });
    await fetchData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><SlidersHorizontal className="h-4 w-4" /> Catalogue schema</div>
          <h1 className="mt-2 font-display text-3xl font-bold text-foreground">Product types and fields</h1>
          <p className="mt-1 max-w-3xl text-muted-foreground">Define the facts sellers must provide for each kind of product. These definitions power the seller form, CSV templates, server validation and buyer comparison without hard-coding electronics-only fields.</p>
        </div>
        <div className="flex gap-2"><Button type="button" variant="outline" onClick={() => void fetchData()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button><Button type="button" onClick={startNewType}><Plus className="mr-2 h-4 w-4" />New product type</Button></div>
      </div>

      {migrationUnavailable && <Card className="border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100"><CardContent className="flex gap-3 p-4 text-sm"><Database className="mt-0.5 h-5 w-5 shrink-0" /><p>The persistent schema migration is not available in this database yet. Existing code-defined product fields remain safe; apply the reviewed additive migration in a disposable environment before using this builder.</p></CardContent></Card>}
      {loadError && <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{loadError}</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]">
        <Card>
          <CardHeader><CardTitle>Product types</CardTitle><CardDescription>{schemas.length} persistent definition{schemas.length === 1 ? "" : "s"}. Keep drafts private until their fields are reviewed.</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {loading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading schemas...</p> : schemas.length === 0 ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No persistent types yet. Existing code schemas still power the current catalogue.</p> : schemas.map((schema) => {
              const category = categories.find((item) => item.id === schema.categoryId);
              return <button key={schema.id} type="button" onClick={() => setSelectedId(schema.id)} className={`w-full rounded-xl border p-4 text-left transition-colors ${selectedId === schema.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}>
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold text-foreground">{schema.label}</p><p className="mt-1 truncate text-xs text-muted-foreground">{category?.name ?? "Unknown category"} · {schema.key}</p></div><Badge variant={schema.status === "active" ? "secondary" : "outline"}>{schema.status}</Badge></div>
                <p className="mt-2 text-xs text-muted-foreground">{schema.fields.filter((field) => field.isActive !== false).length} active field{schema.fields.filter((field) => field.isActive !== false).length === 1 ? "" : "s"}</p>
              </button>;
            })}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>{selectedSchema ? "Edit product type" : "Create product type"}</CardTitle><CardDescription>A product type is the reusable template sellers choose after selecting a category.</CardDescription></CardHeader>
            <CardContent><form className="grid gap-4" onSubmit={saveType}>
              <label className="grid gap-1.5 text-sm font-medium">Category<select value={typeForm.categoryId} onChange={(event) => setTypeForm((current) => ({ ...current, categoryId: event.target.value }))} className="h-10 rounded-md border border-input bg-background px-3 text-sm" required><option value="">Choose a category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}{category.is_active === false ? " (archived)" : ""}</option>)}</select></label>
              <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-sm font-medium">Label<Input value={typeForm.label} onChange={(event) => setTypeForm((current) => ({ ...current, label: event.target.value, key: current.key || toKey(event.target.value) }))} placeholder="Formal shoes" required /></label><label className="grid gap-1.5 text-sm font-medium">Stable key<Input value={typeForm.key} onChange={(event) => setTypeForm((current) => ({ ...current, key: toKey(event.target.value) }))} placeholder="formal-shoes" required /></label></div>
              <label className="grid gap-1.5 text-sm font-medium">Description<Textarea value={typeForm.description} onChange={(event) => setTypeForm((current) => ({ ...current, description: event.target.value }))} placeholder="What belongs in this product type?" /></label>
              <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-sm font-medium">Status<Select value={typeForm.status} onValueChange={(value: TypeForm["status"]) => setTypeForm((current) => ({ ...current, status: value }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="draft">Draft</SelectItem><SelectItem value="active">Active for sellers</SelectItem><SelectItem value="archived">Archived</SelectItem></SelectContent></Select></label><label className="grid gap-1.5 text-sm font-medium">Sort order<Input type="number" value={typeForm.sortOrder} onChange={(event) => setTypeForm((current) => ({ ...current, sortOrder: event.target.value }))} /></label></div>
              <div className="flex gap-2"><Button type="submit" disabled={saving || migrationUnavailable}><Save className="mr-2 h-4 w-4" />{saving ? "Saving..." : selectedSchema ? "Save product type" : "Create product type"}</Button>{selectedSchema && <Button type="button" variant="outline" onClick={startNewType}>New type</Button>}</div>
            </form></CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{editingFieldId ? "Edit field" : "Add a field"}</CardTitle><CardDescription>{selectedSchema ? `Fields for ${selectedSchema.label}. Archive a field instead of deleting it so existing product values remain readable.` : "Save a product type first, then add fields."}</CardDescription></CardHeader>
            <CardContent><form className="grid gap-4" onSubmit={saveField}>
              <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-sm font-medium">Field label<Input value={fieldForm.label} onChange={(event) => setFieldForm((current) => ({ ...current, label: event.target.value, key: current.key || toKey(event.target.value) }))} placeholder="Heel height" required /></label><label className="grid gap-1.5 text-sm font-medium">Stable key<Input value={fieldForm.key} onChange={(event) => setFieldForm((current) => ({ ...current, key: toKey(event.target.value) }))} placeholder="heel_height" required /></label></div>
              <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-sm font-medium">Field type<Select value={fieldForm.fieldType} onValueChange={(value: ProductAttributeFieldType) => setFieldForm((current) => ({ ...current, fieldType: value }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{PRODUCT_ATTRIBUTE_FIELD_TYPES.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent></Select></label><label className="grid gap-1.5 text-sm font-medium">Unit<Input value={fieldForm.unit} onChange={(event) => setFieldForm((current) => ({ ...current, unit: event.target.value }))} placeholder="cm, kg, GB" /></label></div>
              {(fieldForm.fieldType === "select" || fieldForm.fieldType === "multiselect") && <label className="grid gap-1.5 text-sm font-medium">Options<Textarea value={fieldForm.options} onChange={(event) => setFieldForm((current) => ({ ...current, options: event.target.value }))} placeholder="Small, Medium, Large" /><span className="text-xs font-normal text-muted-foreground">Separate options with commas, pipes or new lines.</span></label>}
              <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-sm font-medium">Placeholder<Input value={fieldForm.placeholder} onChange={(event) => setFieldForm((current) => ({ ...current, placeholder: event.target.value }))} /></label><label className="grid gap-1.5 text-sm font-medium">Sort order<Input type="number" value={fieldForm.sortOrder} onChange={(event) => setFieldForm((current) => ({ ...current, sortOrder: event.target.value }))} /></label></div>
              <label className="grid gap-1.5 text-sm font-medium">Seller help text<Textarea value={fieldForm.helpText} onChange={(event) => setFieldForm((current) => ({ ...current, helpText: event.target.value }))} placeholder="Tell the seller exactly which verified fact to enter." /></label>
              <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-sm font-medium">Minimum length<Input type="number" min="0" value={fieldForm.minLength} onChange={(event) => setFieldForm((current) => ({ ...current, minLength: event.target.value }))} /></label><label className="grid gap-1.5 text-sm font-medium">Maximum length<Input type="number" min="0" value={fieldForm.maxLength} onChange={(event) => setFieldForm((current) => ({ ...current, maxLength: event.target.value }))} /></label><label className="grid gap-1.5 text-sm font-medium">Minimum number<Input type="number" value={fieldForm.minValue} onChange={(event) => setFieldForm((current) => ({ ...current, minValue: event.target.value }))} /></label><label className="grid gap-1.5 text-sm font-medium">Maximum number<Input type="number" value={fieldForm.maxValue} onChange={(event) => setFieldForm((current) => ({ ...current, maxValue: event.target.value }))} /></label></div>
              <div className="grid gap-2 rounded-lg border border-border p-3 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={fieldForm.required} onChange={(event) => setFieldForm((current) => ({ ...current, required: event.target.checked }))} className="h-4 w-4 accent-primary" />Required before seller submission</label><label className="flex items-center gap-2"><input type="checkbox" checked={fieldForm.filterable} onChange={(event) => setFieldForm((current) => ({ ...current, filterable: event.target.checked }))} className="h-4 w-4 accent-primary" />Show as a buyer catalogue filter</label><label className="flex items-center gap-2"><input type="checkbox" checked={fieldForm.searchable} onChange={(event) => setFieldForm((current) => ({ ...current, searchable: event.target.checked }))} className="h-4 w-4 accent-primary" />Include in catalogue search metadata</label></div>
              <div className="flex gap-2"><Button type="submit" disabled={!selectedSchema || saving || migrationUnavailable}><Plus className="mr-2 h-4 w-4" />{editingFieldId ? "Save field" : "Add field"}</Button>{editingFieldId && <Button type="button" variant="outline" onClick={() => { setEditingFieldId(null); setFieldForm(EMPTY_FIELD); }}>Cancel</Button>}</div>
            </form></CardContent>
          </Card>

          {selectedSchema && <Card><CardHeader><CardTitle>Configured fields</CardTitle><CardDescription>These are the facts the seller will see in the Details step.</CardDescription></CardHeader><CardContent className="space-y-2">{selectedSchema.fields.length === 0 ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No fields yet. Add the minimum facts buyers need to compare this product type.</p> : selectedSchema.fields.map((field) => <div key={field.id ?? field.key} className={`flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between ${field.isActive === false ? "opacity-60" : ""}`}><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-medium text-foreground">{field.label}</p><Badge variant="outline">{field.type}</Badge>{field.required && <Badge variant="secondary">Required</Badge>}{field.filterable && <Badge variant="outline">Filter</Badge>}{field.isActive === false && <Badge variant="outline">Archived</Badge>}</div><p className="mt-1 truncate text-xs text-muted-foreground">{field.key}{field.unit ? ` · ${field.unit}` : ""}{field.options?.length ? ` · ${field.options.join(", ")}` : ""}</p></div><div className="flex shrink-0 gap-2"><Button type="button" size="sm" variant="outline" onClick={() => editField(field)}><Edit3 className="mr-1.5 h-3.5 w-3.5" />Edit</Button><Button type="button" size="sm" variant="ghost" onClick={() => void archiveField(field.id!, field.isActive !== false)} disabled={!field.id}>{field.isActive === false ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Archive className="h-4 w-4 text-muted-foreground" />}</Button></div></div>)}</CardContent></Card>}
        </div>
      </div>
    </div>
  );
}
