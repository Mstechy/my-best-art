import { describe, expect, it } from "vitest";
import {
  buildAuthCallbackUrl,
  getAuthCallbackErrorMessage,
  isSupportedEmailTokenType,
} from "@/lib/authCallback";

describe("auth callback routing", () => {
  it("builds a same-origin callback URL and preserves a safe destination", () => {
    expect(buildAuthCallbackUrl("https://www.tradibu.com", "/seller/onboarding"))
      .toBe("https://www.tradibu.com/auth/callback?redirect=%2Fseller%2Fonboarding");
  });

  it("does not carry an external redirect through email verification", () => {
    expect(buildAuthCallbackUrl("https://www.tradibu.com", "https://example.com/steal-session"))
      .toBe("https://www.tradibu.com/auth/callback");
  });

  it("turns expired or rejected links into a useful recovery message", () => {
    const params = new URLSearchParams({
      error: "access_denied",
      error_description: "Email link is invalid or has expired",
    });

    expect(getAuthCallbackErrorMessage(params)).toContain("invalid or has expired");
  });

  it("accepts both Supabase confirmation token types", () => {
    expect(isSupportedEmailTokenType("email")).toBe(true);
    expect(isSupportedEmailTokenType("signup")).toBe(true);
    expect(isSupportedEmailTokenType("recovery")).toBe(false);
  });
});
