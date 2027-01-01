import { expect, test, type Page } from "@playwright/test";

const INDEXABLE_ROBOTS = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";

function readJsonLd(page: Page) {
  return page.locator("script#page-structured-data").evaluate((node) => JSON.parse(node.textContent || "{}"));
}

function findSchemaNode(document: Record<string, unknown>, type: string): Record<string, unknown> {
  const nodes = Array.isArray(document["@graph"]) ? document["@graph"] : [document];
  const node = nodes.find((candidate) => {
    return candidate && typeof candidate === "object" && (candidate as Record<string, unknown>)["@type"] === type;
  });
  expect(node, `expected ${type} JSON-LD node`).toBeTruthy();
  return node as Record<string, unknown>;
}

test("client-side navigation updates title, canonical, social metadata and category schema", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("main:visible")).toHaveCount(1, { timeout: 30_000 });

  await page.getByRole("link", { name: "View All" }).first().click();
  await expect(page).toHaveURL(/\/marketplace(?:\?.*)?$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://www.tradibu.com/marketplace");
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", "https://www.tradibu.com/marketplace");
  await expect.poll(() => page.title()).toBe("Shop the marketplace | Tradibu");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", INDEXABLE_ROBOTS);

  const categoryLink = page.locator('main:visible a[href^="/categories/"]').first();
  await expect(categoryLink).toBeVisible({ timeout: 30_000 });
  const categoryHref = await categoryLink.getAttribute("href");
  await categoryLink.click();
  expect(categoryHref).toBeTruthy();
  await expect.poll(() => {
    return new URL(page.url()).pathname;
  }).toBe(new URL(categoryHref!, "http://local.test").pathname);
  await expect(page.locator("main:visible h1")).toBeVisible({ timeout: 30_000 });
  const categoryUrl = `https://www.tradibu.com${new URL(page.url()).pathname}`;
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", categoryUrl);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", categoryUrl);
  const categorySchemaDocument = await readJsonLd(page);
  const categorySchema = findSchemaNode(categorySchemaDocument, "CollectionPage");
  expect(categorySchema.url).toBe(categoryUrl);
  const categoryBreadcrumb = findSchemaNode(categorySchemaDocument, "BreadcrumbList");
  expect(categoryBreadcrumb["@type"]).toBe("BreadcrumbList");

  const productLink = page.locator('main:visible a[href^="/product/"]').first();
  await expect(productLink).toBeVisible({ timeout: 30_000 });
  await productLink.click();
  await expect(page.locator("main:visible h1")).toBeVisible({ timeout: 30_000 });
  const productUrl = `https://www.tradibu.com${new URL(page.url()).pathname}`;
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", productUrl);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", productUrl);
  const productSchemaDocument = await readJsonLd(page);
  const productSchema = findSchemaNode(productSchemaDocument, "Product");
  const productOffers = productSchema.offers as Record<string, unknown>;
  expect(productOffers.url).toBe(productUrl);
  const productBreadcrumb = findSchemaNode(productSchemaDocument, "BreadcrumbList");
  expect(productBreadcrumb["@type"]).toBe("BreadcrumbList");
});
