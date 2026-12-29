import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const landing = readFileSync(path.join(process.cwd(), "src/pages/LandingPage.tsx"), "utf8");
const hero = readFileSync(path.join(process.cwd(), "src/components/HeroSlider.tsx"), "utf8");

describe("homepage hero layout contract", () => {
  it("keeps a focused full-width hero with the existing hero component", () => {
    expect(landing).toContain("<HeroSlider");
    expect(landing).toContain('<div className="min-w-0">');
    expect(landing).not.toContain("CategorySidebar");
  });

  it("keeps the crafted hero short and wide on mobile", () => {
    expect(landing).toContain('variant="editorial"');
    expect(hero).toContain('aspect-[16/9] min-h-[220px] sm:min-h-[260px] md:aspect-[2.2/1]');
    expect(hero).not.toContain('aspect-[4/5] min-h-[420px]');
  });

  it("keeps trust messaging directly below the hero", () => {
    expect(landing).toContain('className="mt-3 border-t border-[#E8E8E8] pt-3');
    expect(landing).toContain("home.verifiedSellers");
    expect(landing).toContain("home.fastDelivery");
    expect(landing).toContain("home.easyReturns");
  });

  it("keeps one crafted category section and puts it before the campaign on phones", () => {
    expect(landing).not.toContain('<nav aria-label={t("home.shopByCategory")}');
    expect(landing).not.toContain("populatedCategories.slice(0, 6)");
    expect(landing).toContain("visibleCategories.slice(0, 6)");
    expect(landing).toContain("order-0 w-full py-5");
    expect(landing).toContain("order-1 border-b border-[#E8E8E8]");
    expect(landing).toContain('rounded-full border border-[#D8D4C8]');
  });

  it("keeps Flash Deals as a conventional responsive product grid", () => {
    expect(landing).toContain('className="w-full order-2 py-10 [content-visibility:auto] [contain-intrinsic-size:auto_600px]"');
    expect(landing).toContain('className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"');
    expect(landing).toContain("feeds.flash_deals.slice(0, 5)");
    expect(landing).toContain("flashDealEndAt: card.flashDealEndAt");
  });

  it("uses a crafted circular category ring with real catalogue imagery", () => {
    expect(landing).toContain('className="flex snap-x gap-4 overflow-x-auto scrollbar-hide pb-2 sm:grid sm:grid-cols-4 sm:gap-x-4 sm:gap-y-6"');
    expect(landing).toContain("visibleCategories.slice(0, 6)");
    expect(landing).toContain('rounded-full border border-[#D8D4C8]');
    expect(landing).toContain('rounded-full border border-dashed border-[#BDB6A8]');
    expect(landing).toContain("See the whole market");
  });

  it("uses mobile swipe previews while preserving desktop feed layout", () => {
    expect(landing).toContain("<MasonryFeedGrid");
    expect(landing).toContain("mobileRail");
  });
});
