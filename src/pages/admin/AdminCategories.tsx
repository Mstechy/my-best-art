import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ExternalLink, FolderTree, Pencil, Plus, RefreshCw, ToggleLeft, ToggleRight } from "lucide-react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { getCategorySchemaSummary } from "@/lib/categorySchemaRegistry";
import { loadProductTypeSchemas } from "@/lib/productAttributeSchema";
import type { ProductTypeConfig } from "@/lib/categoryConfig";
import { getCategoryPath } from "@/lib/categoryUrls";
import { checkImageUpload, readImageDimensionsFromFile } from "@/lib/imageDimensions";

type CategoryRecord = {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  parent_id: string | null;
  description: string | null;
  image_url: string | null;
  is_active: boolean;
  sort_order: number;
  productTypes?: ProductTypeConfig[];
};

type CategoryForm = {
  name: string;
  slug: string;
  parentId: string;
  icon: string;
  description: string;
  imageUrl: string;
  sortOrder: string;
  isActive: boolean;
};

const EMPTY_FORM: CategoryForm = {
  name: "",
  slug: "",
  parentId: "",
  icon: "",
  description: "",
  imageUrl: "",
  sortOrder: "0",
  isActive: false,
};

const toSlug = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const CATEGORY_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

function categoryPath(category: CategoryRecord, categories: readonly CategoryRecord[], seen = new Set<string>()): string {
  if (seen.has(category.id) || !category.parent_id) return category.name;
  const parent = categories.find((candidate) => candidate.id === category.parent_id);
  if (!parent) return category.name;
  seen.add(category.id);
  return `${categoryPath(parent, categories, seen)} / ${category.name}`;
}
function descendantsOf(categoryId: string, categories: readonly CategoryRecord[]): Set<string> {
  const descendants = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const category of categories) {
      if (category.parent_id && (category.parent_id === categoryId || descendants.has(category.parent_id)) && !descendants.has(category.id)) {
        descendants.add(category.id);
        changed = true;
      }
    }
  }
  return descendants;
}
export default function AdminCategories() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [form, setForm] = useState<CategoryForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    const [{ data, error }, schemaResult] = await Promise.all([
      (supabase as any)
        .from("categories")
        .select("id,name,slug,icon,parent_id,description,image_url,is_active,sort_order")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      loadProductTypeSchemas(),
    ]);

    if (error) {
      toast({ title: "Could not load categories", description: error.message, variant: "destructive" });
    } else {
      setCategories((data ?? []).map((category: CategoryRecord) => ({
        ...category,
        parent_id: category.parent_id ?? null,
        description: category.description ?? null,
        image_url: category.image_url ?? null,
        is_active: category.is_active !== false,
        productTypes: schemaResult.schemas.filter((schema) => schema.categoryId === category.id),
      })));
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

  const parentOptions = useMemo(() => {
    const blocked = editingId ? new Set([editingId, ...descendantsOf(editingId, categories)]) : new Set<string>();
    return categories.filter((category) => !blocked.has(category.id));
  }, [categories, editingId]);

  const formSchema = useMemo(() => {
    const currentCategory = editingId ? categories.find((category) => category.id === editingId) : null;
    return getCategorySchemaSummary(
      { name: form.name, slug: form.slug },
      { productTypes: currentCategory?.productTypes },
    );
  }, [categories, editingId, form.name, form.slug]);

  const startCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const uploadCategoryImage = async (file: File) => {
    if (!user) {
      toast({ title: "Sign in required", description: "An administrator session is required to upload category artwork.", variant: "destructive" });
      return;
    }

    const dimensions = await readImageDimensionsFromFile(file);
    const check = checkImageUpload({
      width: dimensions?.width,
      height: dimensions?.height,
      bytes: file.size,
      type: file.type,
      name: file.name,
      maxBytes: CATEGORY_IMAGE_MAX_BYTES,
    });
    if (check.errors.length > 0) {
      toast({ title: "Category image not added", description: check.errors[0], variant: "destructive" });
      return;
    }

    setImageUploading(true);
    const extension = check.format ?? "jpg";
    const path = `categories/${user.id}/${Date.now()}-${toSlug(file.name.replace(/\.[^.]+$/, "")) || "category"}.${extension}`;
    const { error } = await supabase.storage.from("product-images").upload(path, file, {
      contentType: file.type || "image/jpeg",
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) {
      toast({ title: "Category image upload failed", description: error.message, variant: "destructive" });
    } else {
      const { data } = supabase.storage.from("product-images").getPublicUrl(path);
      setForm((current) => ({ ...current, imageUrl: data.publicUrl }));
      toast({ title: "Category image uploaded", description: check.warnings[0] });
    }
    setImageUploading(false);
  };

  const startEdit = (category: CategoryRecord) => {
    setEditingId(category.id);
    setForm({
      name: category.name,
      slug: category.slug,
      parentId: category.parent_id ?? "",
      icon: category.icon ?? "",
      description: category.description ?? "",
      imageUrl: category.image_url ?? "",
      sortOrder: String(category.sort_order ?? 0),
      isActive: category.is_active,
    });
  };

  const saveCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = form.name.trim();
    const slug = toSlug(form.slug || name);
    if (!name || !slug) {
      toast({ title: "Name and slug are required", description: "Use a readable category name and URL-safe slug.", variant: "destructive" });
      return;
    }
    if (editingId && form.parentId && descendantsOf(editingId, categories).has(form.parentId)) {
      toast({ title: "Invalid parent", description: "A category cannot be placed under one of its own children.", variant: "destructive" });
      return;
    }
    const schema = getCategorySchemaSummary(
      { name, slug },
      { productTypes: editingId ? categories.find((category) => category.id === editingId)?.productTypes : undefined },
    );
    if (form.isActive && schema.status === "unmapped") {
      toast({
        title: "Category schema review required",
        description: "Save this category inactive first. Add and review its product types and required fields before activating seller listings.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    const payload = {
      name,
      slug,
      icon: form.icon.trim() || null,
      parent_id: form.parentId || null,
      description: form.description.trim() || null,
      image_url: form.imageUrl.trim() || null,
      sort_order: Number.isFinite(Number(form.sortOrder)) ? Number(form.sortOrder) : 0,
      is_active: form.isActive,
    };
    const query = (supabase as any).from("categories");
    const result = editingId
      ? await query.update(payload).eq("id", editingId)
      : await query.insert(payload);
    setSaving(false);

    if (result.error) {
      const duplicate = /duplicate|unique/i.test(result.error.message);
      toast({
        title: duplicate ? "Slug already exists" : "Could not save category",
        description: duplicate ? "Choose a different URL slug; category URLs must be unique." : result.error.message,
        variant: "destructive",
      });
      return;
    }

    toast({ title: editingId ? "Category updated" : "Category created" });
    startCreate();
    await fetchCategories();
  };

  const toggleCategory = async (category: CategoryRecord) => {
    const nextActive = !category.is_active;
    if (nextActive && getCategorySchemaSummary(category, { productTypes: category.productTypes }).status === "unmapped") {
      toast({
        title: "Category schema review required",
        description: "This category cannot be activated until its product types and required fields are reviewed.",
        variant: "destructive",
      });
      return;
    }
    if (!nextActive && categories.some((candidate) => candidate.parent_id === category.id && candidate.is_active)) {
      toast({ title: "Move or archive child categories first", description: "An active parent cannot be hidden while it still has active children.", variant: "destructive" });
      return;
    }
    const { error } = await (supabase as any).from("categories").update({ is_active: nextActive }).eq("id", category.id);
    if (error) {
      toast({ title: "Could not change category status", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: nextActive ? "Category activated" : "Category archived" });
    await fetchCategories();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><FolderTree className="h-4 w-4" /> Catalogue architecture</div>
          <h1 className="mt-2 font-display text-3xl font-bold text-foreground">Category management</h1>
          <p className="mt-1 max-w-2xl text-muted-foreground">Create a controlled department tree for buyer discovery and seller listing assignment. Archive categories instead of deleting them; define seller fields in the product schema builder.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/product-schemas" className="inline-flex min-h-10 items-center rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-muted">Manage product schemas</Link>
          <Button type="button" variant="outline" onClick={() => void fetchCategories()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
          <Button type="button" onClick={startCreate}><Plus className="mr-2 h-4 w-4" />New category</Button>
        </div>
      </div>

      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="grid gap-3 p-4 text-sm text-muted-foreground md:grid-cols-3">
          <p><strong className="text-foreground">Category:</strong> owns the buyer route and primary product placement.</p>
          <p><strong className="text-foreground">Product type:</strong> owns the exact fields needed for comparison, such as RAM, storage or shoe size.</p>
          <p><strong className="text-foreground">Safety:</strong> this page changes only category metadata. Attribute-schema changes require a separate reviewed migration.</p>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>{editingId ? "Edit category" : "Create category"}</CardTitle>
            <CardDescription>Keep categories specific enough for search and filters. Use a parent for navigation grouping, not to erase product differences.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={saveCategory}>
              <label className="grid gap-1.5 text-sm font-medium">Name<Input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value, slug: editingId ? current.slug : toSlug(event.target.value) }))} placeholder="Computers & Office" required /></label>
              <label className="grid gap-1.5 text-sm font-medium">URL slug<Input value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slug: toSlug(event.target.value) }))} placeholder="computers-office" required /><span className="text-xs font-normal text-muted-foreground">Public route: {getCategoryPath(form.slug || "category")}</span></label>
              <label className="grid gap-1.5 text-sm font-medium">Parent category<select value={form.parentId} onChange={(event) => setForm((current) => ({ ...current, parentId: event.target.value }))} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="">Top-level department</option>{parentOptions.map((category) => <option key={category.id} value={category.id}>{categoryPath(category, categories)}</option>)}</select></label>
              <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-1.5 text-sm font-medium">Icon name<Input value={form.icon} onChange={(event) => setForm((current) => ({ ...current, icon: event.target.value }))} placeholder="Laptop" /></label><label className="grid gap-1.5 text-sm font-medium">Sort order<Input type="number" value={form.sortOrder} onChange={(event) => setForm((current) => ({ ...current, sortOrder: event.target.value }))} /></label></div>
              <label className="grid gap-1.5 text-sm font-medium">Description<Textarea value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="What belongs in this category?" /></label>
              <div className="grid gap-2 rounded-lg border border-border p-3">
                <div>
                  <p className="text-sm font-medium">Category artwork</p>
                  <p className="mt-1 text-xs font-normal text-muted-foreground">Choose an image from your computer. Tradibu stores the uploaded image securely and uses the resulting public image automatically.</p>
                </div>
                {form.imageUrl && <img src={form.imageUrl} alt="Category preview" loading="lazy" decoding="async" className="h-28 w-full rounded-md object-cover" />}
                <Input type="file" accept="image/jpeg,image/png,image/webp" disabled={imageUploading} onChange={(event) => { const file = event.target.files?.[0]; event.currentTarget.value = ""; if (file) void uploadCategoryImage(file); }} />
                <p className="text-xs text-muted-foreground">JPG, PNG or WebP · maximum 10 MB · use at least 800px on the shortest side.</p>
                {imageUploading && <p className="text-xs text-primary" role="status">Uploading category artwork...</p>}
              </div>
              <div className={`rounded-lg border p-3 text-sm ${formSchema.status === "unmapped" ? "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100" : "border-border bg-muted/30"}`} aria-live="polite">
                <div className="flex flex-wrap items-center gap-2"><span className="font-medium">Listing schema</span><Badge variant={formSchema.status === "unmapped" ? "outline" : "secondary"}>{formSchema.statusLabel}</Badge></div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {formSchema.status === "unmapped"
                    ? "This slug is not mapped to a category-specific schema. Keep the category inactive until its product types and required fields are reviewed."
                    : `${formSchema.productTypes.length} product type${formSchema.productTypes.length === 1 ? "" : "s"} and ${formSchema.filters.length} buyer filter${formSchema.filters.length === 1 ? "" : "s"} are available from the current code registry.`}
                </p>
              </div>
              <label className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} className="mt-0.5 h-4 w-4 accent-primary" /><span><span className="font-medium">Active for buyer and seller discovery</span><span className="mt-1 block text-xs text-muted-foreground">Leave inactive while the category still needs a product schema or QA.</span></span></label>
              <div className="flex flex-wrap gap-2 pt-2"><Button type="submit" disabled={saving || imageUploading}>{saving ? "Saving..." : editingId ? "Save changes" : "Create category"}</Button>{editingId && <Button type="button" variant="outline" onClick={startCreate}>Cancel</Button>}</div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Category tree</CardTitle><CardDescription>{categories.length} categories configured. Active categories can be selected by sellers and linked from public discovery.</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {loading ? <div className="py-12 text-center text-sm text-muted-foreground">Loading categories...</div> : categories.length === 0 ? <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No categories found.</div> : categories.map((category) => {
              const childCount = categories.filter((candidate) => candidate.parent_id === category.id).length;
              const schema = getCategorySchemaSummary(category, { productTypes: category.productTypes });
              return <div key={category.id} className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate font-semibold text-foreground">{categoryPath(category, categories)}</p><Badge variant={category.is_active ? "secondary" : "outline"}>{category.is_active ? "Active" : "Archived"}</Badge><Badge variant={schema.status === "unmapped" ? "outline" : "secondary"}>{schema.statusLabel}</Badge></div><p className="mt-1 text-xs text-muted-foreground">/{category.slug} · {childCount} direct child{childCount === 1 ? "" : "ren"} · {schema.productTypes.length} product type{schema.productTypes.length === 1 ? "" : "s"} · order {category.sort_order}</p></div>
                <div className="flex shrink-0 items-center gap-2"><Link to={getCategoryPath(category.slug)} target="_blank" className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-3 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"><ExternalLink className="h-3.5 w-3.5" />View</Link><Button type="button" variant="outline" size="sm" onClick={() => startEdit(category)}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit</Button><Button type="button" variant="ghost" size="sm" onClick={() => void toggleCategory(category)} title={category.is_active ? "Archive category" : "Activate category"}>{category.is_active ? <ToggleRight className="h-5 w-5 text-primary" /> : <ToggleLeft className="h-5 w-5 text-muted-foreground" />}</Button></div>
              </div>;
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
