const PRODUCTION_SITE_ORIGIN = "https://www.tradibu.com";
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]"]);

function isLocalHostname(hostname: string): boolean {
  return LOCAL_HOSTNAMES.has(hostname.toLowerCase());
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
    const local = isLocalHostname(url.hostname);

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

  // Local links must continue to work when the developer opens the app on a
  // phone or another device on the local network. Never use a local runtime
  // origin for a deployed email flow.
  if (runtime) {
    try {
      if (isLocalHostname(new URL(runtime).hostname)) return runtime;
    } catch {
      // Fall through to the configured production origin.
    }
  }

  return normalizePublicSiteOrigin(configuredSiteUrl) ?? PRODUCTION_SITE_ORIGIN;
}

export function getAuthOrigin(): string {
  const runtimeOrigin = typeof window === "undefined" ? undefined : window.location.origin;
  return resolveAuthOrigin(runtimeOrigin, import.meta.env.VITE_PUBLIC_SITE_URL);
}
