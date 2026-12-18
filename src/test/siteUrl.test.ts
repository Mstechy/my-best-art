import { describe, expect, it } from "vitest";
import { normalizePublicSiteOrigin, resolveAuthOrigin } from "@/lib/siteUrl";

describe("trusted authentication origins", () => {
  it("prefers the configured public origin over a local runtime origin", () => {
    expect(resolveAuthOrigin("http://127.0.0.1:8080", "https://www.tradibu.com"))
      .toBe("https://www.tradibu.com");
  });

  it("allows an explicitly configured local origin for deliberate LAN testing", () => {
    expect(resolveAuthOrigin("http://127.0.0.1:8080", "http://192.168.0.4:8080"))
      .toBe("http://192.168.0.4:8080");
  });

  it("uses the configured production origin instead of a deployed runtime host", () => {
    expect(resolveAuthOrigin("https://tradibu-preview.vercel.app", "https://www.tradibu.com"))
      .toBe("https://www.tradibu.com");
  });

  it("falls back to the canonical Tradibu origin when configuration is missing", () => {
    expect(resolveAuthOrigin("http://localhost:8080", undefined))
      .toBe("http://localhost:8080");
    expect(resolveAuthOrigin("https://tradibu-preview.vercel.app", undefined))
      .toBe("https://www.tradibu.com");
  });

  it("rejects insecure or credential-bearing public URL configuration", () => {
    expect(normalizePublicSiteOrigin("http://tradibu.com")).toBeNull();
    expect(normalizePublicSiteOrigin("https://user:secret@www.tradibu.com")).toBeNull();
    expect(normalizePublicSiteOrigin("https://www.tradibu.com/path?redirect=elsewhere")).toBeNull();
  });
});
