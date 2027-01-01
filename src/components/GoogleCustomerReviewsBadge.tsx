import { useEffect } from "react";

import { GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID } from "@/lib/googleCustomerReviews";

declare global {
  interface Window {
    merchantwidget?: {
      start: (options: Record<string, unknown>) => void;
    };
  }
}

const SCRIPT_ID = "google-customer-reviews-store-widget";
let merchantWidgetStarted = false;

/**
 * Loads Google's current Store Widget once for public Tradibu pages.
 * The widget is optional; a failed third-party load never blocks the store.
 */
export default function GoogleCustomerReviewsBadge() {
  useEffect(() => {
    const startWidget = () => {
      if (merchantWidgetStarted || !window.merchantwidget) return;

      window.merchantwidget.start({
        merchant_id: GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID,
        position: "RIGHT_BOTTOM",
        region: "NG",
        sideMargin: 20,
        bottomMargin: 80,
        mobileSideMargin: 12,
        mobileBottomMargin: 88,
      });
      merchantWidgetStarted = true;
    };

    const existingScript = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    if (existingScript) {
      if (window.merchantwidget) startWidget();
      else existingScript.addEventListener("load", startWidget, { once: true });
      return () => existingScript.removeEventListener("load", startWidget);
    }

    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = "https://www.gstatic.com/shopping/merchant/merchantwidget.js";
    script.defer = true;
    script.addEventListener("load", startWidget, { once: true });
    document.head.appendChild(script);

    // Keep the script mounted across route changes. Google's widget owns its
    // fixed UI after start(), and removing/re-adding it causes duplicate loads.
    return () => script.removeEventListener("load", startWidget);
  }, []);

  return null;
}
