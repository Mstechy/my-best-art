import { COUNTRIES } from "@/lib/countries";

export const GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID = 5859123831;

export function normalizeGoogleDeliveryCountry(value: string | null | undefined): string | null {
  const normalized = value?.trim().toUpperCase() || "";
  if (COUNTRIES.some((country) => country.code === normalized)) return normalized;

  const byName = COUNTRIES.find((country) => country.name.toUpperCase() === normalized);
  return byName?.code ?? null;
}

export function normalizeGoogleDeliveryDate(value: string | null | undefined): string | null {
  const raw = value?.trim() || "";
  if (!raw) return null;

  // Preserve a database date without applying a browser timezone conversion,
  // and reject dates such as 2027-02-30 that JavaScript would normalize.
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnlyMatch) {
    const [, year, month, day] = dateOnlyMatch;
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (
      date.getUTCFullYear() !== Number(year) ||
      date.getUTCMonth() !== Number(month) - 1 ||
      date.getUTCDate() !== Number(day)
    ) {
      return null;
    }
    return raw;
  }

  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

export function isValidCustomerEmail(value: string | null | undefined): value is string {
  return Boolean(value?.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()));
}
