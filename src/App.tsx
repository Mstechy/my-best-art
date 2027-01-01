import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect } from "react";
import AfterFirstPaint from "@/components/AfterFirstPaint";
import { BrowserRouter, Navigate, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { CartProvider } from "@/hooks/useCart";
import { CurrencyProvider } from "@/hooks/useCurrency";
import ProtectedRoute from "@/components/ProtectedRoute";
import RoleRedirect from "@/components/RoleRedirect";
import PageTransition from "@/components/PageTransition";
import { useOverlayLockWatchdog } from "@/hooks/useOverlayLockWatchdog";
import CookieConsent from "@/components/CookieConsent";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import SiteAnalyticsTracker from "@/components/SiteAnalyticsTracker";
import SkipLink from "@/components/SkipLink";
import RouteLoadingFallback from "@/components/RouteLoadingFallback";
import LandingPage from "@/pages/LandingPage";
import { NOINDEX_ROBOTS, robotsForPath } from "@/lib/seoRobots";

// Public pages - lazy load all for billion-scale bundle splitting
// Dashboard shell is route-only; loading it with the public app would pull
// dashboard navigation primitives and analytics pages into the first paint.
const DashboardLayout = lazy(() => import("@/components/DashboardLayout"));

const MarketplacePage = lazy(() => import("@/pages/MarketplacePage"));
const ProductDetailPage = lazy(() => import("@/pages/ProductDetailPage"));
const SellerStorePage = lazy(() => import("@/pages/SellerStorePage"));
const CheckoutPage = lazy(() => import("@/pages/CheckoutPage"));
const OrderSuccessPage = lazy(() => import("@/pages/OrderSuccessPage"));
const LoginPage = lazy(() => import("@/pages/auth/LoginPage"));
const RegisterPage = lazy(() => import("@/pages/auth/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("@/pages/auth/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("@/pages/auth/ResetPasswordPage"));
const AuthCallbackPage = lazy(() => import("@/pages/auth/AuthCallbackPage"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const PublicWishlistPage = lazy(() => import("@/pages/PublicWishlistPage"));
const TermsPage = lazy(() => import("@/pages/legal/TermsPage"));
const PrivacyPage = lazy(() => import("@/pages/legal/PrivacyPage"));
const RefundPolicyPage = lazy(() => import("@/pages/legal/RefundPolicyPage"));
const ContactPage = lazy(() => import("@/pages/legal/ContactPage"));
const CollectionPage = lazy(() => import("@/pages/CollectionPage"));
const SellOnTradibuPage = lazy(() => import("@/pages/SellOnTradibuPage"));

// Admin pages (lazy loaded)
const AdminDashboard = lazy(() => import("@/pages/admin/AdminDashboard"));
const AdminSellers = lazy(() => import("@/pages/admin/AdminSellers"));
const AdminAds = lazy(() => import("@/pages/admin/AdminAds"));
const AdminAnalytics = lazy(() => import("@/pages/admin/AdminAnalytics"));
const AdminDisputes = lazy(() => import("@/pages/admin/AdminDisputes"));
const AdminProducts = lazy(() => import("@/pages/admin/AdminProducts"));
const AdminOrders = lazy(() => import("@/pages/admin/AdminOrders"));
const AdminPages = lazy(() => import("@/pages/admin/AdminPages"));
const AdminCollections = lazy(() => import("@/pages/admin/AdminCollections"));
const AdminCategories = lazy(() => import("@/pages/admin/AdminCategories"));
const AdminProductSchemas = lazy(() => import("@/pages/admin/AdminProductSchemas"));
const AdminGoogleMerchant = lazy(() => import("@/pages/admin/AdminGoogleMerchant"));

// Seller pages (lazy loaded)
const SellerDashboard = lazy(() => import("@/pages/seller/SellerDashboard"));
const SellerProducts = lazy(() => import("@/pages/seller/SellerProducts"));
const SellerOrders = lazy(() => import("@/pages/seller/SellerOrders"));
const SellerOrderDetail = lazy(() => import("@/pages/seller/SellerOrderDetail"));
const SellerAds = lazy(() => import("@/pages/seller/SellerAds"));
const SellerWallet = lazy(() => import("@/pages/seller/SellerWallet"));
const SellerChat = lazy(() => import("@/pages/seller/SellerChat"));
const SellerStore = lazy(() => import("@/pages/seller/SellerStore"));
const SellerReviews = lazy(() => import("@/pages/seller/SellerReviews"));
const SellerAnalytics = lazy(() => import("@/pages/seller/SellerAnalytics"));
const SellerCollections = lazy(() => import("@/pages/seller/SellerCollections"));
const SellerOnboarding = lazy(() => import("@/pages/seller/SellerOnboarding"));

// Buyer pages (lazy loaded)
const BuyerDashboard = lazy(() => import("@/pages/buyer/BuyerDashboard"));
const BuyerOrders = lazy(() => import("@/pages/buyer/BuyerOrders"));
const BuyerTracking = lazy(() => import("@/pages/buyer/BuyerTracking"));
const BuyerChat = lazy(() => import("@/pages/buyer/BuyerChat"));
const BuyerReports = lazy(() => import("@/pages/buyer/BuyerReports"));
const BuyerWishlist = lazy(() => import("@/pages/buyer/BuyerWishlist"));
const BuyerProfile = lazy(() => import("@/pages/buyer/BuyerProfile"));

// Legal pages (lazy loaded)
const ShippingPage = lazy(() => import("@/pages/legal/ShippingPage"));
const PaymentPage = lazy(() => import("@/pages/legal/PaymentPage"));
const AboutPage = lazy(() => import("@/pages/legal/AboutPage"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 2,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
    },
    mutations: {
      retry: 1,
    },
  },
});

function AdminRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <RouteSuspense><DashboardLayout>{children}</DashboardLayout></RouteSuspense>
    </ProtectedRoute>
  );
}

function SellerRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute allowedRoles={["seller", "admin"]}>
      <RouteSuspense><DashboardLayout>{children}</DashboardLayout></RouteSuspense>
    </ProtectedRoute>
  );
}

function BuyerRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute allowedRoles={["buyer"]}>
      <RouteSuspense><DashboardLayout>{children}</DashboardLayout></RouteSuspense>
    </ProtectedRoute>
  );
}

function RouteSuspense({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={<RouteLoadingFallback />}
    >
      {children}
    </Suspense>
  );
}

/**
 * The first-paint shell is only valid for the homepage. If a visitor leaves
 * `/` before the homepage hero request settles, the shell must be hidden on
 * that client-side transition as well as on a full-page navigation.
 */
function FirstPaintShellGate() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname !== "/") document.documentElement.classList.add("app-ready");
  }, [pathname]);

  return null;
}

/** Keep protected and unknown SPA routes out of the search index, including
 * routes that do not render their own SEO hook (dashboard pages and 404s). */
function RouteIndexationPolicy() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (robotsForPath(pathname) !== NOINDEX_ROBOTS) return;
    let tag = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!tag) {
      tag = document.createElement("meta");
      tag.name = "robots";
      document.head.appendChild(tag);
    }
    tag.content = NOINDEX_ROBOTS;
  }, [pathname]);

  return null;
}

function AppRoutes() {
  useOverlayLockWatchdog();
  return (
    <ErrorBoundary>
      <PageTransition>
        <Routes>
          <Route path="/" element={<RouteSuspense><LandingPage /></RouteSuspense>} />
          <Route path="/marketplace" element={<RouteSuspense><MarketplacePage /></RouteSuspense>} />
          {/* The bare categories entry is the marketplace discovery surface.
              Leaf department URLs remain real, filterable catalogue routes. */}
          <Route path="/categories" element={<Navigate to="/marketplace" replace />} />
          <Route path="/categories/:slug" element={<RouteSuspense><MarketplacePage /></RouteSuspense>} />
          <Route path="/collections/:slug" element={<RouteSuspense><CollectionPage /></RouteSuspense>} />
          <Route path="/product/:id" element={<RouteSuspense><ProductDetailPage /></RouteSuspense>} />
          <Route path="/seller/:id" element={<RouteSuspense><SellerStorePage /></RouteSuspense>} />
          <Route path="/sell-on-tradibu" element={<RouteSuspense><SellOnTradibuPage /></RouteSuspense>} />
          <Route path="/checkout" element={<RouteSuspense><CheckoutPage /></RouteSuspense>} />
          <Route path="/order-success/:id" element={<ProtectedRoute allowedRoles={["buyer"]}><RouteSuspense><OrderSuccessPage /></RouteSuspense></ProtectedRoute>} />
          <Route path="/auth/login" element={<RouteSuspense><LoginPage /></RouteSuspense>} />
          <Route path="/auth/register" element={<RouteSuspense><RegisterPage /></RouteSuspense>} />
          <Route path="/auth/forgot-password" element={<RouteSuspense><ForgotPasswordPage /></RouteSuspense>} />
          <Route path="/auth/reset-password" element={<RouteSuspense><ResetPasswordPage /></RouteSuspense>} />
          <Route path="/auth/callback" element={<RouteSuspense><AuthCallbackPage /></RouteSuspense>} />
          <Route path="/wishlist/:userId" element={<RouteSuspense><PublicWishlistPage /></RouteSuspense>} />
          <Route path="/terms" element={<RouteSuspense><TermsPage /></RouteSuspense>} />
          <Route path="/privacy" element={<RouteSuspense><PrivacyPage /></RouteSuspense>} />
          <Route path="/refund-policy" element={<RouteSuspense><RefundPolicyPage /></RouteSuspense>} />
          <Route path="/shipping" element={<RouteSuspense><ShippingPage /></RouteSuspense>} />
          <Route path="/payment" element={<RouteSuspense><PaymentPage /></RouteSuspense>} />
          <Route path="/cookies" element={<RouteSuspense><PrivacyPage /></RouteSuspense>} />
          <Route path="/seller-agreement" element={<RouteSuspense><TermsPage /></RouteSuspense>} />
          <Route path="/prohibited-items" element={<RouteSuspense><TermsPage /></RouteSuspense>} />
          <Route path="/about" element={<RouteSuspense><AboutPage /></RouteSuspense>} />
          <Route path="/faq" element={<RouteSuspense><AboutPage /></RouteSuspense>} />
          <Route path="/contact" element={<RouteSuspense><ContactPage /></RouteSuspense>} />
          <Route path="/dashboard" element={<RoleRedirect />} />
          <Route path="/admin/dashboard" element={<AdminRoute><RouteSuspense><AdminDashboard /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/sellers" element={<AdminRoute><RouteSuspense><AdminSellers /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/ads" element={<AdminRoute><RouteSuspense><AdminAds /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/collections" element={<AdminRoute><RouteSuspense><AdminCollections /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/categories" element={<AdminRoute><RouteSuspense><AdminCategories /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/product-schemas" element={<AdminRoute><RouteSuspense><AdminProductSchemas /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/analytics" element={<AdminRoute><RouteSuspense><AdminAnalytics /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/google-merchant" element={<AdminRoute><RouteSuspense><AdminGoogleMerchant /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/disputes" element={<AdminRoute><RouteSuspense><AdminDisputes /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/products" element={<AdminRoute><RouteSuspense><AdminProducts /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/orders" element={<AdminRoute><RouteSuspense><AdminOrders /></RouteSuspense></AdminRoute>} />
          <Route path="/admin/pages" element={<AdminRoute><RouteSuspense><AdminPages /></RouteSuspense></AdminRoute>} />
          <Route path="/seller/dashboard" element={<SellerRoute><RouteSuspense><SellerDashboard /></RouteSuspense></SellerRoute>} />
          <Route path="/seller/onboarding" element={<ProtectedRoute allowPendingSeller><RouteSuspense><SellerOnboarding /></RouteSuspense></ProtectedRoute>} />
          <Route path="/seller/products" element={<SellerRoute><RouteSuspense><SellerProducts /></RouteSuspense></SellerRoute>} />
          <Route path="/seller/store" element={<SellerRoute><RouteSuspense><SellerStore /></RouteSuspense></SellerRoute>} />
          <Route path="/seller/collections" element={<SellerRoute><RouteSuspense><SellerCollections /></RouteSuspense></SellerRoute>} />
          <Route path="/seller/orders" element={<SellerRoute><RouteSuspense><SellerOrders /></RouteSuspense></SellerRoute>} />
           <Route path="/seller/orders/:id" element={<SellerRoute><RouteSuspense><SellerOrderDetail /></RouteSuspense></SellerRoute>} />
          <Route path="/seller/reviews" element={<SellerRoute><RouteSuspense><SellerReviews /></RouteSuspense></SellerRoute>} />
          <Route path="/seller/analytics" element={<SellerRoute><RouteSuspense><SellerAnalytics /></RouteSuspense></SellerRoute>} />
          <Route path="/seller/ads" element={<SellerRoute><RouteSuspense><SellerAds /></RouteSuspense></SellerRoute>} />
          <Route path="/seller/wallet" element={<SellerRoute><RouteSuspense><SellerWallet /></RouteSuspense></SellerRoute>} />
          <Route path="/seller/chat" element={<SellerRoute><RouteSuspense><SellerChat /></RouteSuspense></SellerRoute>} />
          <Route path="/buyer/dashboard" element={<BuyerRoute><RouteSuspense><BuyerDashboard /></RouteSuspense></BuyerRoute>} />
          <Route path="/buyer/profile" element={<BuyerRoute><RouteSuspense><BuyerProfile /></RouteSuspense></BuyerRoute>} />
          <Route path="/buyer/orders" element={<BuyerRoute><RouteSuspense><BuyerOrders /></RouteSuspense></BuyerRoute>} />
          <Route path="/buyer/wishlist" element={<BuyerRoute><RouteSuspense><BuyerWishlist /></RouteSuspense></BuyerRoute>} />
          <Route path="/buyer/tracking" element={<BuyerRoute><RouteSuspense><BuyerTracking /></RouteSuspense></BuyerRoute>} />
          <Route path="/buyer/chat" element={<BuyerRoute><RouteSuspense><BuyerChat /></RouteSuspense></BuyerRoute>} />
          <Route path="/buyer/reports" element={<BuyerRoute><RouteSuspense><BuyerReports /></RouteSuspense></BuyerRoute>} />
          <Route path="*" element={<RouteSuspense><NotFound /></RouteSuspense>} />
        </Routes>
      </PageTransition>
    </ErrorBoundary>
  );
}

// Two complete toast systems are mounted in the shell: the shadcn/radix Toaster
// and sonner. Neither is visible on the first paint, and between them they drag
// their portal, animation and state machinery through the critical path. Loading
// them after the first paint - the same treatment NotificationsHub already gets -
// takes them out of the parse-and-execute path the first paint waits on.
// TooltipProvider stays eager: it is a context provider wrapping the whole app,
// so deferring it would hold back the first render it exists to serve.
const LazyNotificationsHub = lazy(() => import("@/components/NotificationsHub"));
const LazyToaster = lazy(() => import("@/components/ui/toaster").then((m) => ({ default: m.Toaster })));
const LazySonner = lazy(() => import("@/components/ui/sonner").then((m) => ({ default: m.Toaster })));

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AfterFirstPaint>
        <Suspense fallback={null}>
          <LazyToaster />
          <LazySonner />
        </Suspense>
      </AfterFirstPaint>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <FirstPaintShellGate />
        <RouteIndexationPolicy />
        {/* Rendered before any route so the WCAG 2.4.1 bypass block is the
             first focusable element on every page of the SPA. */}
        <SkipLink />
        <AfterFirstPaint>
          <SiteAnalyticsTracker />
        </AfterFirstPaint>
        <AuthProvider>
          <CurrencyProvider>
            <CartProvider>
              <AfterFirstPaint>
                <Suspense fallback={null}>
                  <LazyNotificationsHub />
                </Suspense>
              </AfterFirstPaint>
              <CookieConsent />
              <AppRoutes />
            </CartProvider>
          </CurrencyProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
