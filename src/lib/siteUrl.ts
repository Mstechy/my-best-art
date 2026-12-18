const PRODUCTION_SITE_ORIGIN = "https://www.tradibu.com";
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]"]);

function isLocalHostname(hostname: string): boolean {
  return LOCAL_HOSTNAMES.has(hostname.toLowerCase());
}

function isPrivateNetworkHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  if (isLocalHostname(normalized) || normalized.endsWith(".local")) return true;

  const octets = normalized.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false;
  }

  const [first, second] = octets;
  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}

/**
 * Return an origin that is safe to use in an email redirect.
 *
 * A browser's current origin is useful for local development, but it must not
 * decide where production confirmation links send customers. Production and
 * preview deployments should set VITE_PUBLIC_SITE_URL explicitly.
 */
export function normalizePublicSiteOrigin(value: string | undefined | null): string | null {
  const candidate = value?.trim();
  if (!candidate) return null;

  try {
    const url = new URL(candidate);
    const local = isPrivateNetworkHostname(url.hostname);

    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.pathname !== "/" && url.pathname !== "") return null;

    return url.origin;
  } catch {
    return null;
  }
}

export function resolveAuthOrigin(
  runtimeOrigin: string | undefined | null,
  configuredSiteUrl?: string | null,
): string {
  const runtime = normalizePublicSiteOrigin(runtimeOrigin);
  const configured = normalizePublicSiteOrigin(configuredSiteUrl);

  // An explicit public URL is authoritative. This prevents a signup made from
  // localhost from sending a confirmation link back to the developer's
  // machine, which is unreachable when the buyer opens the email on a phone.
  // Local development can still be tested deliberately by setting
  // VITE_PUBLIC_SITE_URL to a reachable local/LAN origin and allowlisting it
  // in Supabase Auth.
  if (configured) return configured;

  if (runtime) {
    try {
      if (isLocalHostname(new URL(runtime).hostname)) return runtime;
    } catch {
      // Fall through to the canonical production origin.
    }
  }

  return PRODUCTION_SITE_ORIGIN;
}

export function getAuthOrigin(): string {
  const runtimeOrigin = typeof window === "undefined" ? undefined : window.location.origin;
  return resolveAuthOrigin(runtimeOrigin, import.meta.env.VITE_PUBLIC_SITE_URL);
}
