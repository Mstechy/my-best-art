import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (relative: string) => readFileSync(path.join(process.cwd(), relative), "utf8");

describe("dashboard data truthfulness", () => {
  it("uses authoritative seller order counts and exposes query failures", () => {
    const hook = read("src/hooks/useSellerDashboard.ts");
    const dashboard = read("src/pages/seller/SellerDashboard.tsx");

    expect(hook).toContain("useSellerOrderCounts(userId)");
    expect(hook).toContain('seller_dashboard_summary');
    expect(hook).toContain('.limit(100)');
    expect(hook).toContain("orderCounts.data?.byStatus.pending ?? 0");
    expect(hook).toContain("summary RPC is an optimization");
    expect(hook).not.toContain("summary.error ?? pendingApproval.error");
    expect(hook).toContain("if (error) throw error;");
    expect(dashboard).toContain("dashboardError");
    expect(dashboard).toContain("Seller dashboard unavailable");
  });

  it("uses a protected delivered-sales aggregate for admin top products", () => {
    const analytics = read("src/pages/admin/AdminAnalytics.tsx");
    const migration = read("supabase/migrations/20261020001000_admin_analytics_aggregates.sql");

    expect(analytics).toContain('"admin_top_products"');
    expect(analytics).not.toContain('from("order_items").select("quantity, products(title)").limit(500)');
    expect(analytics).toContain("Analytics unavailable");
    expect(migration).toContain("o.status = 'delivered'::order_status");
    expect(migration).toContain("Admin access required");
    expect(migration).toContain("GRANT EXECUTE ON FUNCTION public.admin_top_products(integer) TO authenticated");
  });

  it("does not turn admin queue/query failures into an empty success state", () => {
    const dashboard = read("src/pages/admin/AdminDashboard.tsx");
    const queue = read("src/components/admin/AdminOperationsQueue.tsx");

    expect(dashboard).toContain("dashboardError");
    expect(dashboard).toContain("Platform totals could not be loaded");
    expect(queue).toContain("Some operations could not be loaded");
    expect(queue).toContain("role=\"alert\"");
  });

  it("bounds dashboard history reads and selects only fields needed by the views", () => {
    const adminOrders = read("src/pages/admin/AdminOrders.tsx");
    const adminDisputes = read("src/pages/admin/AdminDisputes.tsx");
    const buyerOrders = read("src/pages/buyer/BuyerOrders.tsx");
    const buyerTracking = read("src/pages/buyer/BuyerTracking.tsx");
    const buyerReports = read("src/pages/buyer/BuyerReports.tsx");
    const wishlist = read("src/pages/buyer/BuyerWishlist.tsx");

    for (const source of [adminOrders, adminDisputes, buyerOrders, buyerTracking, buyerReports, wishlist]) {
      expect(source).toContain(".limit(");
      expect(source).not.toContain('.select("*")');
    }
    expect(buyerOrders).toContain("setLoadError(false)");
    expect(buyerOrders).toContain("Orders are temporarily unavailable");
    expect(buyerOrders).toContain("Your orders have not been changed");
  });

  it("aggregates seller catalogue signals without downloading event history", () => {
    const sellerProducts = read("src/pages/seller/SellerProducts.tsx");
    const migration = read("supabase/migrations/20261111113000_seller_product_stats.sql");

    expect(sellerProducts).toContain('rpc("seller_product_stats"');
    expect(sellerProducts).not.toContain('from("product_views").select("product_id")');
    expect(sellerProducts).not.toContain('from("wishlists").select("product_id")');
    expect(sellerProducts).not.toContain('from("order_items").select("product_id")');
    expect(migration).toContain("Seller access required");
    expect(migration).toContain("GRANT EXECUTE ON FUNCTION public.seller_product_stats");
  });

  it("keeps the buyer dashboard aggregate and recent feed bounded", () => {
    const dashboard = read("src/pages/buyer/BuyerDashboard.tsx");
    const migration = read("supabase/migrations/20261116100000_buyer_dashboard_summary.sql");

    expect(dashboard).toContain('rpc("buyer_dashboard_summary")');
    expect(dashboard).toContain(".limit(3)");
    expect(dashboard).not.toContain('from("order_items")');
    expect(dashboard).toContain("Your orders and account data have not been changed");
    expect(migration).toContain("WHERE buyer_id = auth.uid()");
    expect(migration).toContain("SECURITY DEFINER");
    expect(migration).toContain("GRANT EXECUTE ON FUNCTION public.buyer_dashboard_summary() TO authenticated");
  });

  it("does not show zero-value dashboard content while buyer data is loading", () => {
    const dashboard = read("src/pages/buyer/BuyerDashboard.tsx");

    expect(dashboard).toContain("value: loading ? null");
    expect(dashboard).toContain('aria-label="Loading recent orders"');
    expect(dashboard).toContain("Your order history is waiting for its first chapter.");
    expect(dashboard).toContain('to="/marketplace"');
  });

  it("retries payment against the existing orders instead of creating duplicates", () => {
    const checkout = read("src/pages/CheckoutPage.tsx");

    expect(checkout).toContain("pendingPaymentOrderIdsRef");
    expect(checkout).toContain("checkoutIdempotencyKeyRef.current ?? generateIdempotencyKey()");
    expect(checkout).toContain("Retry Payment");
    expect(checkout).toContain("without creating another order");
    expect(checkout).toContain("initializeMarketplacePayment(");
  });
});
