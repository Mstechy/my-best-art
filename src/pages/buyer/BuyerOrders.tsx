import React, { useState, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Search, Package, ArrowRight, Truck, Flag, X, Star, Loader2, ShoppingBag, CheckCircle2, Clock, XCircle } from "lucide-react";
import AnimatedSection from "@/components/AnimatedSection";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { useCurrency } from "@/hooks/useCurrency";
import { useSearchParams } from "react-router-dom";
import { trackVerifiedPurchase } from "@/lib/marketingAnalytics";
import { ANALYTICS_CONSENT_CHANGED } from "@/lib/analyticsConsent";
import { resolvePaymentReturnState, type PaymentReturnState } from "@/lib/paymentReturnState";
import GoogleCustomerReviews from "@/components/GoogleCustomerReviews";

interface OrderItem {
  id: string;
  product_id: string | null;
  quantity: number;
  unit_price: number;
  product_title: string;
  product_image: string | null;
}

interface Order {
  id: string;
  status: string;
  total_amount: number;
  currency: string;
  created_at: string;
  seller_id: string;
  seller_name: string;
  tracking_number: string | null;
  payment_status: string | null;
  items: OrderItem[];
}

type Tab = "all" | "pending" | "processing" | "shipped" | "delivered" | "cancelled";

const STATUS_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  pending:    { bg: "bg-[#F6C75D]/15", text: "text-[#5C3A00] dark:text-[#F6C75D]", label: "Pending" },
  processing: { bg: "bg-blue-50 dark:bg-blue-900/20", text: "text-blue-600 dark:text-blue-400", label: "Processing" },
  shipped:    { bg: "bg-purple-50 dark:bg-purple-900/20", text: "text-purple-600 dark:text-purple-400", label: "Shipped" },
  delivered:  { bg: "bg-emerald-50 dark:bg-emerald-900/20", text: "text-emerald-600 dark:text-emerald-400", label: "Delivered" },
  cancelled:  { bg: "bg-red-50 dark:bg-red-900/20", text: "text-red-500 dark:text-red-400", label: "Cancelled" },
  disputed:   { bg: "bg-red-50 dark:bg-red-900/20", text: "text-red-500 dark:text-red-400", label: "Disputed" },
};

const STATUS_META: Record<string, { icon: React.ElementType; iconColor: string; label: string; desc: string }> = {
  pending:    { icon: Clock,        iconColor: "text-[#F6C75D]",                    label: "Awaiting Confirmation", desc: "Your order is waiting to be accepted by the seller." },
  processing: { icon: Package,      iconColor: "text-blue-500",                     label: "Being Prepared",        desc: "The seller is packing and preparing your order." },
  shipped:    { icon: Truck,        iconColor: "text-purple-500",                   label: "On Its Way",            desc: "Your order has been dispatched and is with the courier." },
  delivered:  { icon: CheckCircle2, iconColor: "text-emerald-500",                  label: "Delivered",             desc: "Your order has arrived. Enjoy your purchase!" },
  cancelled:  { icon: XCircle,      iconColor: "text-red-400",                      label: "Cancelled",             desc: "This order was cancelled and will not be fulfilled." },
  disputed:   { icon: Flag,         iconColor: "text-red-400",                      label: "Under Dispute",         desc: "A dispute has been raised for this order." },
};

const PAYMENT_RETURN_COPY: Record<PaymentReturnState, { title: string; description: string }> = {
  checking: {
    title: "Checking payment",
    description: "We are waiting for secure payment confirmation. This is not a paid-order confirmation yet.",
  },
  "load-error": {
    title: "Payment status unavailable",
    description: "We could not load the latest payment status. Refresh to check again before taking further action.",
  },
  "not-found": {
    title: "Payment record not found",
    description: "No order was found for this payment reference. Check your orders before attempting another payment.",
  },
  paid: {
    title: "Payment confirmed",
    description: "Your payment is confirmed. Your seller can now prepare your order.",
  },
  awaiting: {
    title: "Waiting for payment confirmation",
    description: "If you just completed Paystack, refresh in a moment. Your order is not marked paid until confirmation arrives.",
  },
  failed: {
    title: "Payment not completed",
    description: "We have not confirmed this payment. If your account was charged, contact support before trying again.",
  },
  "refund-required": {
    title: "Payment needs assistance",
    description: "Payment was received, but the order could not be fulfilled automatically. Contact support for help.",
  },
  refunded: {
    title: "Payment refunded",
    description: "The payment for this order has been refunded.",
  },
  mixed: {
    title: "Payment status needs attention",
    description: "These orders have different payment states. Refresh to check again or contact support before taking action.",
  },
};

export default function BuyerOrders() {
  const { formatPrice } = useCurrency();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const paymentReference = searchParams.get("payment_reference");
  const pendingPurchaseRef = React.useRef<Parameters<typeof trackVerifiedPurchase>[0] | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadWarning, setLoadWarning] = useState(false);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [reviewedProducts, setReviewedProducts] = useState<Set<string>>(new Set());

  const [cancelOrder, setCancelOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelNote, setCancelNote] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);
  const [confirmingDeliveryId, setConfirmingDeliveryId] = useState<string | null>(null);

  const [reviewItem, setReviewItem] = useState<{ order: Order; item: OrderItem } | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewPhotos, setReviewPhotos] = useState<File[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);

  const fetchOrders = useCallback(async () => {
    if (!user) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(false);
    setLoadWarning(false);

    try {
      let ordersQuery = supabase
        .from("orders")
        .select("id,status,total_amount,currency,created_at,seller_id,tracking_number,payment_reference,payment_status")
        .eq("buyer_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (paymentReference) ordersQuery = ordersQuery.eq("payment_reference", paymentReference);
      const { data: ordersData, error: ordersError } = await ordersQuery;
      if (ordersError) throw ordersError;
      if (!ordersData) throw new Error("Orders response was empty");

      let hasEnrichmentWarning = false;
      const sellerIds = [...new Set(ordersData.map(o => o.seller_id))];
      const { data: profiles, error: profilesError } = sellerIds.length > 0
        ? await supabase.from("profiles").select("user_id, full_name").in("user_id", sellerIds)
        : { data: [], error: null };
      if (profilesError) hasEnrichmentWarning = true;
      const sellerMap: Record<string, string> = {};
      profiles?.forEach(p => { sellerMap[p.user_id] = p.full_name || "Unknown Seller"; });

      const orderIds = ordersData.map(o => o.id);
      const { data: itemsData, error: itemsError } = orderIds.length > 0
        ? await supabase.from("order_items").select("id, order_id, quantity, unit_price, product_id").in("order_id", orderIds)
        : { data: [], error: null };
      // Without order items the page cannot accurately describe what was
      // purchased, so treat this as a recoverable page failure instead of
      // showing incomplete order cards.
      if (itemsError) throw itemsError;

      const productIds = [...new Set((itemsData || []).filter(i => i.product_id).map(i => i.product_id!))];
      const productMap: Record<string, { title: string; image: string | null }> = {};
      if (productIds.length > 0) {
        const [{ data: products, error: productsError }, { data: images, error: imagesError }] = await Promise.all([
          supabase.from("products").select("id, title").in("id", productIds),
          supabase.from("product_images").select("product_id, image_url, is_primary").in("product_id", productIds),
        ]);
        if (productsError || imagesError) hasEnrichmentWarning = true;
        products?.forEach(p => {
          const img = images?.find(i => i.product_id === p.id && i.is_primary) || images?.find(i => i.product_id === p.id);
          productMap[p.id] = { title: p.title, image: img?.image_url || null };
        });
      }

      const itemsByOrder: Record<string, OrderItem[]> = {};
      itemsData?.forEach(item => {
        if (!itemsByOrder[item.order_id]) itemsByOrder[item.order_id] = [];
        const product = item.product_id ? productMap[item.product_id] : null;
        itemsByOrder[item.order_id].push({
          id: item.id, product_id: item.product_id, quantity: item.quantity, unit_price: item.unit_price,
          product_title: product?.title || "Product details unavailable", product_image: product?.image || null,
        });
      });

      if (paymentReference) {
        const paidOrders = ordersData.filter(
          (order) => order.payment_reference === paymentReference && order.payment_status === "paid",
        );
        if (paidOrders.length > 0) {
          const paidOrderIds = new Set(paidOrders.map((order) => order.id));
          const purchaseItems = (itemsData ?? [])
            .filter((item) => paidOrderIds.has(item.order_id))
            .map((item) => ({
              item_id: item.product_id || item.id,
              item_name: item.product_id ? productMap[item.product_id]?.title || "Product" : "Product",
              price: Number(item.unit_price),
              quantity: item.quantity,
            }));
          const purchase = {
            transaction_id: paymentReference,
            value: paidOrders.reduce((total, order) => total + Number(order.total_amount), 0),
            currency: paidOrders[0].currency || "NGN",
            items: purchaseItems,
          };
          pendingPurchaseRef.current = purchase;
          trackVerifiedPurchase(purchase);
        }
      }

      setOrders(ordersData.map(o => ({
        id: o.id, status: o.status, total_amount: o.total_amount, currency: o.currency,
        created_at: o.created_at, seller_id: o.seller_id,
        seller_name: sellerMap[o.seller_id] || "Seller details unavailable",
        tracking_number: o.tracking_number, payment_status: o.payment_status,
        items: itemsByOrder[o.id] || [],
      })));

      const { data: reviews, error: reviewsError } = await supabase.from("reviews").select("product_id").eq("buyer_id", user.id);
      if (reviewsError) hasEnrichmentWarning = true;
      setReviewedProducts(new Set((reviews || []).map(r => r.product_id)));
      setLoadWarning(hasEnrichmentWarning);
    } catch {
      // Keep an already rendered order list during background refresh failures;
      // only replace the empty state when the first load actually failed.
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user, paymentReference]);

  useEffect(() => {
    const trackPendingPurchase = () => {
      if (pendingPurchaseRef.current) trackVerifiedPurchase(pendingPurchaseRef.current);
    };
    window.addEventListener(ANALYTICS_CONSENT_CHANGED, trackPendingPurchase);
    return () => window.removeEventListener(ANALYTICS_CONSENT_CHANGED, trackPendingPurchase);
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchOrders();
    const channel = supabase.channel(`buyer-orders-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: `buyer_id=eq.${user.id}` }, () => fetchOrders())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, fetchOrders]);

  const submitCancel = async () => {
    if (!cancelOrder || !user) return;
    if (cancelReason.trim().length < 3) { toast.error("Please choose or describe a reason"); return; }
    setCancelLoading(true);
    const { error: cancelErr } = await supabase.rpc("request_buyer_order_cancellation", {
      p_order_id: cancelOrder.id,
      p_reason: cancelReason.trim(),
      p_note: cancelNote.trim() || null,
    });
    if (cancelErr) { toast.error(cancelErr.message); setCancelLoading(false); return; }
    toast.success("Order cancelled");
    setCancelOrder(null); setCancelReason(""); setCancelNote(""); setCancelLoading(false);
    fetchOrders();
  };

  const confirmDelivery = async (orderId: string) => {
    setConfirmingDeliveryId(orderId);
    const { error } = await supabase.rpc("confirm_buyer_order_delivery" as never, { p_order_id: orderId } as never);
    setConfirmingDeliveryId(null);
    if (error) { toast.error(error.message); return; }
    toast.success("Delivery confirmed. You can now review your items.");
    fetchOrders();
  };

  const submitReview = async () => {
    if (!reviewItem || !user || !reviewItem.item.product_id) return;
    if (rating < 1 || rating > 5) { toast.error("Pick a rating"); return; }
    if (reviewComment.trim().length < 10) { toast.error("Review must be at least 10 characters"); return; }
    setReviewLoading(true);
    const { data: inserted, error } = await supabase.from("reviews").insert({
      buyer_id: user.id, seller_id: reviewItem.order.seller_id, product_id: reviewItem.item.product_id,
      order_id: reviewItem.order.id, rating, title: reviewTitle.trim() || null, comment: reviewComment.trim(), is_verified_purchase: true,
    }).select("id").single();
    if (error || !inserted) { setReviewLoading(false); toast.error(error?.message || "Could not save review"); return; }
    for (let i = 0; i < reviewPhotos.slice(0, 3).length; i++) {
      const f = reviewPhotos[i];
      const ext = f.name.split(".").pop();
      const path = `${user.id}/${inserted.id}/${Date.now()}_${i}.${ext}`;
      const { error: upErr } = await supabase.storage.from("product-images").upload(path, f);
      if (!upErr) {
        const { data: urlData } = supabase.storage.from("product-images").getPublicUrl(path);
        await (supabase as any).from("review_photos").insert({ review_id: inserted.id, url: urlData.publicUrl, position: i });
      }
    }
    setReviewLoading(false);
    toast.success("Review submitted");
    setReviewedProducts(prev => new Set(prev).add(reviewItem.item.product_id!));
    setReviewItem(null); setRating(5); setReviewTitle(""); setReviewComment(""); setReviewPhotos([]);
  };

  const filtered = orders.filter(o => {
    const matchesSearch = !search || o.id.includes(search) || o.tracking_number?.includes(search) || o.seller_name.toLowerCase().includes(search.toLowerCase());
    const matchesTab = tab === "all" || o.status === tab;
    return matchesSearch && matchesTab;
  });

  const tabs: Tab[] = ["all", "pending", "processing", "shipped", "delivered", "cancelled"];
  const cancelReasons = ["Changed my mind", "Found a better price", "Ordered by mistake", "Shipping takes too long", "Other"];
  const paymentReturnState = paymentReference
    ? resolvePaymentReturnState(orders.map((order) => order.payment_status), loading, loadError)
    : null;

  return (
    <div className="space-y-6 max-w-[1280px]">

      {/* Header */}
      <AnimatedSection variant="fade-up">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#111111] dark:text-[#FAF5F2] tracking-tight">My Orders</h1>
            <p className="mt-1 text-xs text-[#6E6C64] dark:text-[#A0A0A0]">
              {orders.length} order{orders.length !== 1 ? "s" : ""} total
            </p>
          </div>
          <Link to="/marketplace">
            <button className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111111] dark:bg-[#FAF5F2] text-white dark:text-[#111111] text-xs font-semibold hover:bg-[#2A2A2A] dark:hover:bg-[#EAE0D8] transition-colors">
              <Search className="h-3.5 w-3.5" /> Continue Shopping
            </button>
          </Link>
        </div>
      </AnimatedSection>

      {/* Pending reviews banner */}
      {(() => {
        const pending = orders.flatMap(o =>
          o.status === "delivered"
            ? o.items.filter(it => it.product_id && !reviewedProducts.has(it.product_id)).map(it => ({ order: o, item: it }))
            : []
        );
        if (pending.length === 0) return null;
        return (
          <AnimatedSection variant="fade-up" delay={30}>
            <div className="rounded-2xl border border-[#F6C75D]/30 bg-[#F6C75D]/8 dark:bg-[#F6C75D]/5 p-4 flex items-start gap-3">
              <Star className="h-4 w-4 text-[#F6C75D] shrink-0 mt-0.5 fill-[#F6C75D]" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-[#111111] dark:text-[#FAF5F2]">
                  {pending.length} delivered order{pending.length > 1 ? "s" : ""} awaiting your review
                </p>
                <p className="text-[10px] text-[#6E6C64] dark:text-[#A0A0A0] mt-0.5">Help other buyers by rating the products you received.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {pending.slice(0, 3).map(p => (
                    <button key={p.item.id}
                      onClick={() => setReviewItem({ order: p.order, item: p.item })}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E8E8E8] dark:border-[#222222] bg-white dark:bg-[#1A1A1A] text-[10px] font-semibold text-[#111111] dark:text-[#FAF5F2] hover:bg-[#F2F3F5] dark:hover:bg-[#111111] transition-colors"
                    >
                      <Star className="h-2.5 w-2.5" /> Rate "{p.item.product_title.slice(0, 24)}"
                    </button>
                  ))}
                  {pending.length > 3 && <span className="text-[10px] text-[#6E6C64] self-center">+{pending.length - 3} more</span>}
                </div>
              </div>
            </div>
          </AnimatedSection>
        );
      })()}

      {/* Search */}
      {loadError && !paymentReference && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F3D7A6] bg-[#FFF8E8] px-4 py-3 text-xs text-[#7C4A03] dark:border-[#5B421B] dark:bg-[#2A2111] dark:text-[#F8D48A]" role="alert">
          <span>We could not load the latest order information. Your orders have not been changed.</span>
          <button type="button" onClick={() => void fetchOrders()} className="min-h-10 rounded-full border border-current px-4 font-semibold transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6C75D] dark:hover:bg-white/5">Try again</button>
        </div>
      )}
      {loadWarning && !loadError && (
        <div className="rounded-xl border border-[#E8E8E8] bg-white px-4 py-3 text-xs text-[#6E6C64] dark:border-[#2A2A2A] dark:bg-[#1A1A1A] dark:text-[#A0A0A0]" role="status">
          Some seller or product details are temporarily unavailable. Your order status and totals are still shown from the latest successful order data.
        </div>
      )}
      {paymentReturnState && (
        <div
          className={`rounded-xl border px-4 py-3 ${
            paymentReturnState === "paid" || paymentReturnState === "refunded"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-100"
              : paymentReturnState === "checking" || paymentReturnState === "awaiting"
                ? "border-[#F6C75D]/40 bg-[#F6C75D]/10 text-[#5C3A00] dark:text-[#F6C75D]"
                : "border-red-200 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-100"
          }`}
          role={paymentReturnState === "paid" || paymentReturnState === "awaiting" || paymentReturnState === "checking" || paymentReturnState === "refunded" ? "status" : "alert"}
          aria-live="polite"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              {paymentReturnState === "paid" || paymentReturnState === "refunded"
                ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                : paymentReturnState === "checking" || paymentReturnState === "awaiting"
                  ? <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  : <Flag className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
              <div>
                <p className="text-sm font-semibold">{PAYMENT_RETURN_COPY[paymentReturnState].title}</p>
                <p className="mt-1 text-xs opacity-85">{PAYMENT_RETURN_COPY[paymentReturnState].description}</p>
              </div>
            </div>
            {(paymentReturnState === "checking" || paymentReturnState === "awaiting" || paymentReturnState === "load-error" || paymentReturnState === "mixed") && (
              <button
                type="button"
                onClick={fetchOrders}
                disabled={loading}
                className="shrink-0 rounded-full border border-current px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {loading ? "Refreshing..." : "Refresh status"}
              </button>
            )}
            {(paymentReturnState === "failed" || paymentReturnState === "refund-required" || paymentReturnState === "mixed" || paymentReturnState === "not-found") && (
              <Link to="/contact" className="shrink-0 text-xs font-semibold underline underline-offset-2">
                Contact support
              </Link>
            )}
          </div>
        </div>
      )}

      {paymentReference && paymentReturnState === "paid" && orders[0] && (
        <GoogleCustomerReviews orderId={orders[0].id} transactionId={paymentReference} />
      )}

      <AnimatedSection variant="fade-up" delay={50}>
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6E6C64]" />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search by order ID, tracking number, or seller..."
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E8E8E8] dark:border-[#2A2A2A] bg-white dark:bg-[#1A1A1A] text-[#111111] dark:text-[#FAF5F2] text-sm placeholder-[#C0C0B8] dark:placeholder-[#555555] outline-none focus:border-[#111111] dark:focus:border-[#555555] transition-colors"
          />
        </div>
      </AnimatedSection>

      {/* Tabs */}
      <AnimatedSection variant="fade-up" delay={80}>
        <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-none">
          {tabs.map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-[11px] font-semibold transition-all capitalize ${
                tab === t
                  ? "bg-[#111111] dark:bg-[#FAF5F2] text-white dark:text-[#111111]"
                  : "text-[#6E6C64] dark:text-[#A0A0A0] hover:bg-[#F2F3F5] dark:hover:bg-[#1A1A1A] hover:text-[#111111] dark:hover:text-[#FAF5F2]"
              }`}
            >{t === "all" ? "All Orders" : t}</button>
          ))}
        </div>
      </AnimatedSection>

      {/* Order list */}
      <AnimatedSection variant="fade-up" delay={100}>
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-[#6E6C64]" />
          </div>
        ) : loadError && orders.length === 0 ? (
          <div className="bg-white dark:bg-[#1A1A1A] rounded-2xl border border-[#E8E8E8] dark:border-[#222222] py-16" role="alert">
            <div className="flex flex-col items-center justify-center text-center gap-3 px-6">
              <div className="h-14 w-14 rounded-2xl bg-[#FFF4E8] dark:bg-[#2A2111] flex items-center justify-center">
                <Package className="h-6 w-6 text-[#C2410C] dark:text-[#FDBA74]" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#111111] dark:text-[#FAF5F2]">Orders are temporarily unavailable</p>
                <p className="mt-1 text-xs text-[#6E6C64] dark:text-[#A0A0A0]">Try again to load your order history.</p>
              </div>
              <button type="button" onClick={() => void fetchOrders()} className="flex min-h-11 items-center gap-2 rounded-full bg-[#111111] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#2A2A2A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6C75D] dark:bg-[#FAF5F2] dark:text-[#111111]">Try again</button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white dark:bg-[#1A1A1A] rounded-2xl border border-[#E8E8E8] dark:border-[#222222] py-16">
            <div className="flex flex-col items-center justify-center text-center gap-3">
              <div className="h-14 w-14 rounded-2xl bg-[#F2F3F5] dark:bg-[#111111] flex items-center justify-center">
                <Package className="h-6 w-6 text-[#6E6C64] dark:text-[#A0A0A0]" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#111111] dark:text-[#FAF5F2]">No orders found</p>
                <p className="mt-1 text-xs text-[#6E6C64] dark:text-[#A0A0A0]">
                  {orders.length === 0 ? "When you purchase products, your orders will appear here." : "No orders match your filters."}
                </p>
              </div>
              <Link to="/marketplace">
                <button className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111111] dark:bg-[#FAF5F2] text-white dark:text-[#111111] text-xs font-semibold hover:bg-[#2A2A2A] transition-colors">
                  Browse Marketplace <ArrowRight className="h-3 w-3" />
                </button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            {filtered.map(order => {
              const s = STATUS_STYLE[order.status] ?? { bg: "bg-[#F2F3F5]", text: "text-[#6E6C64]", label: order.status };
              const isAwaitingPayment = order.status === "pending" && order.payment_status !== "paid";
              const meta = isAwaitingPayment
                ? {
                    icon: order.payment_status === "failed" ? XCircle : Clock,
                    iconColor: order.payment_status === "failed" ? "text-red-500" : "text-[#F6C75D]",
                    label: order.payment_status === "failed" ? "Payment not completed" : "Awaiting payment",
                    desc: order.payment_status === "failed"
                      ? "Payment has not been confirmed. Contact support if you were charged."
                      : "The order will be prepared after payment is confirmed.",
                  }
                : STATUS_META[order.status] ?? { icon: Package, iconColor: "text-[#6E6C64]", label: order.status, desc: "" };
              const StatusIcon = meta.icon;
              // Pick first item image as the card thumbnail
              const thumb = order.items.find(it => it.product_image)?.product_image ?? null;
              return (
                <div key={order.id} className="relative flex flex-col justify-between bg-white dark:bg-[#1A1A1A] rounded-2xl border border-[#E8E8E8] dark:border-[#222222] p-4 overflow-hidden min-h-[172px]">

                  {/* Status icon */}
                  <StatusIcon className={`h-6 w-6 mb-2 shrink-0 ${meta.iconColor}`} />

                  {/* Labels */}
                  <div className="flex-1">
                    <p className="text-sm font-bold text-[#111111] dark:text-[#FAF5F2] leading-snug">{meta.label}</p>
                    <p className="text-[10px] text-[#6E6C64] dark:text-[#A0A0A0] mt-1 leading-relaxed pr-10">{meta.desc}</p>
                  </div>

                  {/* Meta row */}
                  <p className="text-[9px] font-mono text-[#6E6C64] dark:text-[#555555] mt-2">
                    #{order.id.slice(0, 8).toUpperCase()} / {new Date(order.created_at).toLocaleDateString()}
                  </p>

                  {/* Action buttons + total */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-3">
                    <span className="text-xs font-bold text-[#111111] dark:text-[#FAF5F2] mr-1">{formatPrice(order.total_amount)}</span>

                    {order.status === "pending" && (
                      <button onClick={() => setCancelOrder(order)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-red-200 dark:border-red-900/40 text-[9px] font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">
                        <X className="h-2.5 w-2.5" /> Cancel
                      </button>
                    )}
                    {(order.status === "shipped" || order.tracking_number) && (
                      <Link to={`/buyer/tracking?order=${encodeURIComponent(order.id)}`}>
                        <button className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#E8E8E8] dark:border-[#222222] text-[9px] font-semibold text-[#111111] dark:text-[#FAF5F2] hover:bg-[#F2F3F5] dark:hover:bg-[#111111] transition-colors">
                          <Truck className="h-2.5 w-2.5" /> Track
                        </button>
                      </Link>
                    )}
                    {order.status === "shipped" && (
                      <button onClick={() => confirmDelivery(order.id)} disabled={confirmingDeliveryId === order.id}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-[9px] font-semibold text-white hover:bg-emerald-700 transition-colors disabled:opacity-50">
                        <CheckCircle2 className="h-2.5 w-2.5" /> {confirmingDeliveryId === order.id ? "Confirming…" : "Received"}
                      </button>
                    )}
                    {order.status === "delivered" && order.items.some(it => it.product_id && !reviewedProducts.has(it.product_id)) && (
                      <button onClick={() => { const it = order.items.find(it => it.product_id && !reviewedProducts.has(it.product_id!))!; setReviewItem({ order, item: it }); }}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#E8E8E8] dark:border-[#222222] text-[9px] font-semibold text-[#111111] dark:text-[#FAF5F2] hover:bg-[#F2F3F5] dark:hover:bg-[#111111] transition-colors">
                        <Star className="h-2.5 w-2.5" /> Review
                      </button>
                    )}
                    <Link to="/buyer/reports">
                      <button className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#E8E8E8] dark:border-[#222222] text-[9px] font-semibold text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">
                        <Flag className="h-2.5 w-2.5" /> Report
                      </button>
                    </Link>
                  </div>

                  {/* Product thumbnail — bottom-right decoration */}
                  {thumb ? (
                    <img
                      src={thumb}
                      alt=""
                      className="absolute bottom-0 right-0 h-20 w-20 object-cover rounded-tl-2xl opacity-90"
                    />
                  ) : (
                    <div className="absolute bottom-2 right-2 h-14 w-14 rounded-2xl bg-[#F2F3F5] dark:bg-[#111111] flex items-center justify-center opacity-60">
                      <ShoppingBag className="h-6 w-6 text-[#C0C0B8] dark:text-[#333333]" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </AnimatedSection>

      {/* Cancel Dialog */}
      <Dialog open={!!cancelOrder} onOpenChange={(open) => { if (!open) setCancelOrder(null); }}>
        <DialogContent className="bg-white dark:bg-[#1A1A1A] border-[#E8E8E8] dark:border-[#222222] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-[#111111] dark:text-[#FAF5F2]">Cancel Order</DialogTitle>
            <DialogDescription className="text-xs text-[#6E6C64] dark:text-[#A0A0A0]">
              Cancelling order #{cancelOrder?.id.slice(0, 8)}. Tell us why so we can improve.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {cancelReasons.map(r => (
                <button key={r} type="button" onClick={() => setCancelReason(r)}
                  className={`rounded-full border px-3 py-1.5 text-[10px] font-semibold transition-colors ${
                    cancelReason === r
                      ? "bg-[#111111] dark:bg-[#FAF5F2] text-white dark:text-[#111111] border-[#111111] dark:border-[#FAF5F2]"
                      : "border-[#E8E8E8] dark:border-[#222222] text-[#6E6C64] dark:text-[#A0A0A0] hover:bg-[#F2F3F5] dark:hover:bg-[#111111]"
                  }`}>{r}</button>
              ))}
            </div>
            <Textarea placeholder="Add details (optional)" value={cancelNote} onChange={e => setCancelNote(e.target.value)} rows={3}
              className="rounded-xl border-[#E8E8E8] dark:border-[#222222] bg-[#FAFAFA] dark:bg-[#111111] text-xs" />
          </div>
          <DialogFooter>
            <button onClick={() => setCancelOrder(null)} disabled={cancelLoading}
              className="px-4 py-2 rounded-full border border-[#E8E8E8] dark:border-[#222222] text-xs font-semibold text-[#111111] dark:text-[#FAF5F2] hover:bg-[#F2F3F5] dark:hover:bg-[#111111] transition-colors">
              Keep Order
            </button>
            <button onClick={submitCancel} disabled={cancelLoading}
              className="px-4 py-2 rounded-full bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition-colors disabled:opacity-50">
              {cancelLoading ? "Cancelling..." : "Confirm Cancel"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review Dialog */}
      <Dialog open={!!reviewItem} onOpenChange={(open) => { if (!open) setReviewItem(null); }}>
        <DialogContent className="bg-white dark:bg-[#1A1A1A] border-[#E8E8E8] dark:border-[#222222] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-[#111111] dark:text-[#FAF5F2]">Review {reviewItem?.item.product_title}</DialogTitle>
            <DialogDescription className="text-xs text-[#6E6C64] dark:text-[#A0A0A0]">Share your experience. Reviews can only be left once.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex items-center gap-1">
              {[1,2,3,4,5].map(n => (
                <button key={n} type="button" onClick={() => setRating(n)} className="p-1 transition-transform hover:scale-110">
                  <Star className={`h-6 w-6 ${n <= rating ? "fill-[#F6C75D] text-[#F6C75D]" : "text-[#E8E8E8] dark:text-[#2A2A2A]"}`} />
                </button>
              ))}
            </div>
            <input placeholder="Headline (optional)" value={reviewTitle} onChange={e => setReviewTitle(e.target.value)} maxLength={80}
              className="w-full h-10 px-4 rounded-xl border border-[#E8E8E8] dark:border-[#2A2A2A] bg-[#FAFAFA] dark:bg-[#111111] text-xs text-[#111111] dark:text-[#FAF5F2] outline-none focus:border-[#111111] dark:focus:border-[#555555] transition-colors" />
            <Textarea placeholder="What did you think of this product?" value={reviewComment} onChange={e => setReviewComment(e.target.value)} rows={4}
              className="rounded-xl border-[#E8E8E8] dark:border-[#222222] bg-[#FAFAFA] dark:bg-[#111111] text-xs" />
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[#6E6C64] dark:text-[#A0A0A0]">Add up to 3 photos (optional)</label>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={e => setReviewPhotos(Array.from(e.target.files || []).slice(0, 3))}
                className="mt-1 block w-full text-xs text-[#6E6C64] file:mr-3 file:rounded-full file:border-0 file:bg-[#111111] file:dark:bg-[#FAF5F2] file:px-3 file:py-1.5 file:text-[10px] file:font-semibold file:text-white file:dark:text-[#111111] hover:file:opacity-80" />
              {reviewPhotos.length > 0 && (
                <div className="mt-2 flex gap-2">
                  {reviewPhotos.map((f, i) => (
                    <img key={i} src={URL.createObjectURL(f)} alt="" className="h-12 w-12 rounded-xl object-cover border border-[#E8E8E8] dark:border-[#222222]" />
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <button onClick={() => setReviewItem(null)} disabled={reviewLoading}
              className="px-4 py-2 rounded-full border border-[#E8E8E8] dark:border-[#222222] text-xs font-semibold text-[#111111] dark:text-[#FAF5F2] hover:bg-[#F2F3F5] dark:hover:bg-[#111111] transition-colors">
              Cancel
            </button>
            <button onClick={submitReview} disabled={reviewLoading}
              className="px-4 py-2 rounded-full bg-[#111111] dark:bg-[#FAF5F2] text-white dark:text-[#111111] text-xs font-semibold hover:bg-[#2A2A2A] dark:hover:bg-[#EAE0D8] transition-colors disabled:opacity-50">
              {reviewLoading ? "Submitting..." : "Submit Review"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
