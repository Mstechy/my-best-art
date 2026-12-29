import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = () => readFileSync(path.join(process.cwd(), "src/pages/seller/SellerOnboarding.tsx"), "utf8");

describe("seller onboarding media guidance", () => {
  it("does not ask applicants to find and paste a store logo URL", () => {
    const page = read();

    expect(page).not.toContain("Store logo URL");
    expect(page).not.toContain('type="url"');
    expect(page).toContain("Upload your logo from Store Profile after seller approval.");
    expect(page).toContain("_logo_url: form.logoUrl.trim() || null");
  });
});
