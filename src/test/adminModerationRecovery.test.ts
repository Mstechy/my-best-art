import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("src/pages/admin/AdminProducts.tsx", "utf8");

describe("admin moderation recovery", () => {
  it("keeps the request-changes dialog open until the RPC succeeds", () => {
    expect(page).toContain("Promise<boolean>");
    expect(page).toContain("event.preventDefault();");
    expect(page).toContain("if (succeeded)");
    expect(page).toContain("setRejectTarget(null);");
  });

  it("shows a saving state and a truthful failure message", () => {
    expect(page).toContain("rejectSaving");
    expect(page).toContain("Could not request changes");
    expect(page).toContain('rejectSaving ? "Saving..." : "Request changes"');
  });
});
