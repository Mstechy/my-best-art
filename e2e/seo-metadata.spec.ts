import { expect, test } from "@playwright/test";

const INDEXABLE_ROBOTS = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";

test.describe("public SEO indexation metadata", () => {
  test("keeps public commerce routes indexable", async ({ page }) => {
    for (const route of ["/", "/marketplace", "/categories/electronics"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.locator("main:visible")).toHaveCount(1, { timeout: 30_000 });
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", INDEXABLE_ROBOTS);
    }
  });

  test("keeps auth and unknown routes out of the index", async ({ page }) => {
    for (const route of ["/auth/login", "/not-a-real-route"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      if (route === "/not-a-real-route") {
        await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible({ timeout: 30_000 });
      } else {
        await expect(page.locator("main:visible")).toHaveCount(1, { timeout: 30_000 });
      }
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
    }
  });
});
