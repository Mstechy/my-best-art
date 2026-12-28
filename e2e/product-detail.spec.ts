import { expect, test } from "@playwright/test";

// A seeded, approved catalogue item used by the existing public product smoke
// checks. This test is deliberately read-only: it never signs in or mutates a
// cart/order.
const PRODUCT_PATH = "/product/16a98878-7bf5-4299-a8ef-d7e984170ea6";

for (const viewport of [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`product detail remains usable at ${viewport.name} width`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const consoleErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });

    const response = await page.goto(PRODUCT_PATH, { waitUntil: "domcontentloaded" });
    expect(response?.status(), "product route should return a document").toBeLessThan(400);
    await expect(page.locator("main:visible")).toHaveCount(1, { timeout: 45_000 });
    await expect(page.locator("h1")).toHaveCount(1, { timeout: 45_000 });
    const heroImage = page.locator('img[alt^="Apple iPhone 17 Unlocked"]').first();
    await expect(heroImage).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => heroImage.evaluate((image) => (image as HTMLImageElement).naturalWidth), { timeout: 20_000 }).toBeGreaterThan(0);
    const expandDescription = page.getByRole("button", { name: "Show full listing details" });
    if (await expandDescription.count()) {
      await expandDescription.click();
    }
    const descriptionImages = page.locator('#product-description-images img');
    expect(await descriptionImages.count(), "seller-uploaded product detail images should render").toBeGreaterThan(0);
    for (let index = 0; index < await descriptionImages.count(); index += 1) {
      await expect(descriptionImages.nth(index)).toHaveAttribute("alt", /.+/);
    }
    for (let index = 0; index < await descriptionImages.count(); index += 1) {
      const descriptionImage = descriptionImages.nth(index);
      await descriptionImage.scrollIntoViewIfNeeded();
      await expect.poll(() => descriptionImage.evaluate((image) => (image as HTMLImageElement).naturalWidth), { timeout: 20_000 }).toBeGreaterThan(0);
      await expect(descriptionImage).toHaveClass(/opacity-100/);
    }
    await expect(page.getByRole("navigation", { name: "Product information" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Share product" })).toBeVisible();

    if (viewport.name === "mobile") {
      await expect(page.getByText("Available configurations")).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Product highlights" })).toHaveCount(0);
      const chooseButton = page.getByRole("button", { name: "Choose options" }).first();
      await expect(chooseButton).toBeVisible();
      await chooseButton.click();
      await expect(page.getByRole("dialog").getByRole("heading", { name: /Choose/ })).toBeVisible();
      await expect.poll(() => page.getByRole("dialog").locator("img").count()).toBeGreaterThan(0);
    }

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(overflow, "product page must not overflow horizontally").toBe(false);
    expect(consoleErrors, consoleErrors.join("\n")).toEqual([]);
    await page.screenshot({ path: test.info().outputPath(`${viewport.name}-product-detail.png`), fullPage: false });
  });
}
