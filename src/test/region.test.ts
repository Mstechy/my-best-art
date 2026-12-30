import { describe, expect, it, vi } from "vitest";
import { countryFromTimeZone, countryToCurrency, detectCountryFromEnvironment, detectCountryFromIP, resolveCountryPreference } from "@/lib/region";
import { phonePlaceholder } from "@/lib/countries";

describe("region detection", () => {
  it.each([
    ["Africa/Lagos", "NG", "NGN"],
    ["Africa/Johannesburg", "ZA", "ZAR"],
    ["Africa/Nairobi", "KE", "KES"],
    ["Africa/Accra", "GH", "GHS"],
    ["Europe/Berlin", "DE", "EUR"],
  ])("maps %s to %s and %s", (timeZone, country, currency) => {
    expect(countryFromTimeZone(timeZone)).toBe(country);
    expect(countryToCurrency(country)).toBe(currency);
  });

  it("does not treat a timezone region as a country", () => {
    expect(countryFromTimeZone("Africa/Maputo")).toBeNull();
    expect(countryFromTimeZone("Europe/Athens")).toBeNull();
    expect(countryFromTimeZone("America/Argentina/Buenos_Aires")).toBeNull();
  });

  it("prefers the exact timezone country before the browser language region", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", { language: "en-US" });
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
      locale: "en-US",
      timeZone: "Africa/Johannesburg",
    } as Intl.ResolvedDateTimeFormatOptions);

    expect(detectCountryFromEnvironment()).toBe("ZA");

    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("uses the selected country's dial code in checkout guidance", () => {
    expect(phonePlaceholder("NG")).toContain("+234");
    expect(phonePlaceholder("US")).toContain("+1");
  });

  it("preserves Ship anywhere instead of rewriting it to the detected country", () => {
    expect(resolveCountryPreference(null, "NG")).toEqual({ country: null, currency: "NGN" });
    expect(resolveCountryPreference(" us ", "NG")).toEqual({ country: "US", currency: "USD" });
  });

  it("uses a supported IP country as a best-effort default and caches only the country code", async () => {
    localStorage.removeItem("tradibu:ip-country:v1");
    vi.stubEnv("VITE_IP_COUNTRY_ENDPOINT", "https://ipapi.co/country/");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, text: async () => "NG\n" }));

    await expect(detectCountryFromIP()).resolves.toBe("NG");

    const cached = localStorage.getItem("tradibu:ip-country:v1");
    expect(cached).toContain('"country":"NG"');
    expect(cached).not.toContain("ip");
    expect(cached).not.toContain("address");

    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    localStorage.removeItem("tradibu:ip-country:v1");
  });

  it("does not call a third-party IP endpoint unless one is configured", async () => {
    localStorage.removeItem("tradibu:ip-country:v1");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(detectCountryFromIP()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });
});
