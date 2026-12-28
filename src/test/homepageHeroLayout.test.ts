import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const landing = readFileSync(path.join(process.cwd(), "src/pages/LandingPage.tsx"), "utf8");

describe("homepage hero layout contract", () => {
  it("uses a three-column desktop hero with the existing category and hero components", () => {
    expect(landing).toContain('import CategorySidebar from "@/components/CategorySidebar";');
    expect(landing).toContain("<CategorySidebar");
    expect(landing).toContain("<HeroSlider");
    expect(landing).toContain("lg:grid-cols-[220px_minmax(0,1fr)_220px]");
  });

  it("keeps the category sidebar and promo shortcuts out of the mobile hero", () => {
    expect(landing).toContain('className="hidden lg:block"');
    expect(landing).toContain('className="hidden gap-3 lg:flex lg:flex-col"');
    expect(landing).toContain('to="/marketplace?sort=flash_deals"');
    expect(landing).toContain('to="/auth/register"');
  });

  it("keeps the Flash Deals preview as a horizontal countdown rail before categories", () => {
    expect(landing).toContain('import HorizontalScrollSection from "@/components/ui/HorizontalScrollSection";');
    expect(landing).toContain("<HorizontalScrollSection");
    expect(landing).toContain('className="order-1 w-full [content-visibility:auto] [contain-intrinsic-size:auto_600px]"');
    expect(landing).toContain('className="w-full order-2 py-8 [content-visibility:auto] [contain-intrinsic-size:auto_320px]"');
    expect(landing).toContain("flashDealEndAt: card.flashDealEndAt");
  });

  it("uses a responsive category grid without horizontal overflow", () => {
    expect(landing).toContain('className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8"');
    expect(landing).toContain("visibleCategories.slice(0, 8)");
    expect(landing).not.toContain("flex snap-x gap-4 overflow-x-auto pb-2 sm:grid");
  });
});
