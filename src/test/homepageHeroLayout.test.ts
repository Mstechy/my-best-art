import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const landing = readFileSync(path.join(process.cwd(), "src/pages/LandingPage.tsx"), "utf8");
const hero = readFileSync(path.join(process.cwd(), "src/components/HeroSlider.tsx"), "utf8");

describe("homepage hero layout contract", () => {
  it("keeps a focused full-width hero with the existing hero component", () => {
    expect(landing).toContain("<HeroSlider");
    expect(landing).toContain("autoRotate={heroSlides.length > 1}");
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
    expect(landing).toContain("order-1 w-full py-5");
    expect(landing).toContain("order-0 border-b border-[#E8E8E8]");
    expect(landing).toContain('rounded-full border border-[#D8D4C8]');
  });

  it("keeps Flash Deals as a bounded preview rail with the full catalogue behind View all", () => {
    expect(landing).toContain('className="w-full order-2 py-10 [content-visibility:auto] [contain-intrinsic-size:auto_600px]"');
    expect(landing).toContain("feeds.flash_deals.slice(0, HOME_PREVIEW_LIMIT)");
    expect(landing).toContain("renderItem={renderFeedCard}");
    expect(landing).toContain("mobileRail");
    expect(landing).toContain("flashDealEndAt: card.flashDealEndAt");
  });

  it("does not turn the homepage preview into a paginated catalogue", () => {
    expect(landing).toContain("const HOME_PREVIEW_LIMIT = 8;");
    expect(landing).not.toContain("useCatalogueFeed");
    expect(landing).not.toContain("onLoadMore={catchAllFeed.loadMore}");
  });

  it("uses a grid for broad mobile discovery and rails for curated modules", () => {
    expect(landing).toContain("mobileRail={feed.key !== CATCH_ALL_FEED}");
    expect(landing).toContain("Explore the market uses a two-column mobile grid");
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
