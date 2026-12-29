import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (relative: string) => readFileSync(path.join(process.cwd(), relative), "utf8");

describe("admin category management contract", () => {
  it("exposes a protected category-management route and navigation entry", () => {
    const app = read("src/App.tsx");
    const layout = read("src/components/DashboardLayout.tsx");
    expect(app).toContain('path="/admin/categories"');
    expect(app).toContain("<AdminRoute>");
    expect(layout).toContain('{ label: "Categories", href: "/admin/categories"');
  });

  it("keeps category changes reversible and hierarchy-safe", () => {
    const page = read("src/pages/admin/AdminCategories.tsx");
    expect(page).toContain("parent_id");
    expect(page).toContain("is_active");
    expect(page).toContain("Archive category");
    expect(page).toContain("A category cannot be placed under one of its own children.");
    expect(page).not.toContain(".delete(");
    expect(page).toContain("Attribute-schema changes require a separate reviewed migration");
  });

  it("uses a direct image upload instead of asking admins to find a URL", () => {
    const page = read("src/pages/admin/AdminCategories.tsx");
    expect(page).toContain('type="file"');
    expect(page).toContain('storage.from("product-images").upload');
    expect(page).toContain("getPublicUrl(path)");
    expect(page).not.toContain('Image URL<Input type="url"');
  });
});
