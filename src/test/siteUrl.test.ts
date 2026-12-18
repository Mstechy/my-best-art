import { describe, expect, it } from "vitest";
import { normalizePublicSiteOrigin, resolveAuthOrigin } from "@/lib/siteUrl";

describe("trusted authentication origins", () => {
  it("keeps local development on the active local origin", () => {
    expect(resolveAuthOrigin("http://127.0.0.1:8080", "https://www.tradibu.com"))
      .toBe("http://127.0.0.1:8080");
  });

  it("uses the configured production origin instead of a deployed runtime host", () => {
    expect(resolveAuthOrigin("https://tradibu-preview.vercel.app", "https://www.tradibu.com"))
      .toBe("https://www.tradibu.com");
  });

  it("falls back to the canonical Tradibu origin when configuration is missing", () => {
    expect(resolveAuthOrigin("https://tradibu-preview.vercel.app", undefined))
      .toBe("https://www.tradibu.com");
  });

  it("rejects insecure or credential-bearing public URL configuration", () => {
    expect(normalizePublicSiteOrigin("http://tradibu.com")).toBeNull();
    expect(normalizePublicSiteOrigin("https://user:secret@www.tradibu.com")).toBeNull();
    expect(normalizePublicSiteOrigin("https://www.tradibu.com/path?redirect=elsewhere")).toBeNull();
  });
});
