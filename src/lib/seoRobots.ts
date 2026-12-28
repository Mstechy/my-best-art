export const INDEXABLE_ROBOTS = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
export const NOINDEX_ROBOTS = "noindex, nofollow";

const PUBLIC_STATIC_PATHS = new Set([
  "/",
  "/marketplace",
  "/categories",
  "/sell-on-tradibu",
  "/about",
  "/faq",
  "/terms",
  "/seller-agreement",
  "/prohibited-items",
  "/privacy",
  "/cookies",
  "/refund-policy",
  "/shipping",
  "/payment",
  "/contact",
]);

const PRIVATE_PREFIXES = [
  "/auth/",
  "/admin/",
  "/buyer/",
  "/checkout",
  "/dashboard",
  "/order-success/",
  "/seller/dashboard",
  "/seller/onboarding",
  "/seller/products",
  "/seller/store",
  "/seller/orders",
  "/seller/reviews",
  "/seller/analytics",
  "/seller/ads",
  "/seller/wallet",
  "/seller/chat",
  "/seller/collections",
  "/wishlist/",
];

function normalizePath(pathname: string): string {
  const path = pathname.split(/[?#]/)[0];
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path || "/";
}

/** Public routes that are eligible for search indexing by default. */
export function isIndexablePublicPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  if (PUBLIC_STATIC_PATHS.has(path)) return true;
  if (PRIVATE_PREFIXES.some((prefix) => path.startsWith(prefix))) return false;
  if (/^\/categories\/[^/]+$/.test(path)) return true;
  if (/^\/collections\/[^/]+$/.test(path)) return true;
  if (/^\/product\/[^/]+$/.test(path)) return true;
  // `/seller/:id` is the public storefront. Protected seller routes are
  // excluded above before this single-segment match is evaluated.
  if (/^\/seller\/[^/]+$/.test(path)) return true;
  return false;
}

export function robotsForPath(pathname: string): string {
  return isIndexablePublicPath(pathname) ? INDEXABLE_ROBOTS : NOINDEX_ROBOTS;
}
