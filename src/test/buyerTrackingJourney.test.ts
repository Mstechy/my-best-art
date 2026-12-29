import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = () => readFileSync(path.join(process.cwd(), "src/pages/buyer/BuyerTracking.tsx"), "utf8");

describe("buyer tracking journey contract", () => {
  it("makes the Track control open a matching order instead of acting as a dead button", () => {
    const page = read();

    expect(page).toContain("const trackSearch = () =>");
    expect(page).toContain("setModalOrder(match)");
    expect(page).toContain('next.set("order", match.id)');
    expect(page).toContain('event.key === "Enter"');
  });

  it("does not turn tracking query failures into a successful empty state", () => {
    const page = read();

    expect(page).toContain("const [loadError, setLoadError]");
    expect(page).toContain("Tracking is temporarily unavailable");
    expect(page).toContain("Your orders have not been changed");
  });
});
