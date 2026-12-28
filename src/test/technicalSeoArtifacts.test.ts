import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (relative: string) => readFileSync(path.join(process.cwd(), relative), "utf8");

describe("technical SEO artifacts", () => {
  it("serves crawl rules and points crawlers at the sitemap index", () => {
    const robots = read("public/robots.txt");
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Disallow: /admin/");
    expect(robots).toContain("Disallow: /checkout");
    expect(robots).toContain("Disallow: /seller/dashboard");
    expect(robots).toContain("Sitemap: https://www.tradibu.com/sitemap.xml");
  });

  it("has a complete sitemap delivery path for pages, products, categories and sellers", () => {
    const index = read("public/sitemap.xml");
    const vercel = read("vercel.json");
    const prerenderer = read("scripts/prerenderPublicPages.ts");
    for (const child of ["sitemap-pages.xml", "sitemap-products.xml", "sitemap-categories.xml", "sitemap-sellers.xml"]) {
      expect(index).toContain(`https://www.tradibu.com/${child}`);
    }
    expect(vercel).toContain('"source": "/sitemap-products.xml"');
    expect(vercel).toContain('"destination": "/api/sitemap"');
    expect(vercel).toContain('"source": "/sitemap-sellers.xml"');
    expect(prerenderer).toContain('"sitemap-categories.xml"');
  });
});
