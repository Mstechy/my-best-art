import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

import { supabase } from '@/integrations/supabase/client';
import {
  GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID,
  isValidCustomerEmail,
  normalizeGoogleDeliveryCountry,
  normalizeGoogleDeliveryDate,
} from '@/lib/googleCustomerReviews';

type GoogleCustomerReviewsProps = {
  /** Existing order row used to load the verified buyer and delivery details. */
  orderId?: string;
  /** Optional checkout-level identifier. Used for split seller orders sharing one payment. */
  transactionId?: string;
};

declare global {
  interface Window {
    renderOptIn?: () => void;
    gapi?: {
      load: (name: string, callback: () => void) => void;
      surveyoptin: { render: (params: Record<string, unknown>) => void };
    };
  }
}

/**
 * Google Customer Reviews opt-in for the order confirmation page
 * (`/order-success/:id`).
 *
 * The component is rendered on the real Paystack return page
 * (`/buyer/orders?payment_reference=...`) and can also be used by the
 * standalone `/order-success/:id` route. Both are first-party HTTPS routes.
 *
 * The snippet's REQUIRED fields are all available on this page:
 *  - order_id          -> orders.id      (URL parameter)
 *  - email             -> authenticated buyer's email (supabase session)
 *  - delivery_country  -> orders.shipping_address->>'country'
 *  - estimated_delivery_date -> orders.estimated_delivery (YYYY-MM-DD)
 *
 * `products` (with GTIN) is optional in Google's snippet and is omitted here:
 * the products table has no GTIN/MPN column, so product-level identifiers
 * cannot be supplied yet. See the data-readiness note below.
 *
 * Note: this script is injected into the page *after* the buyer's order is
 * known, so it never renders on cart, login or any other page.
 */
export default function GoogleCustomerReviews({ orderId, transactionId }: GoogleCustomerReviewsProps = {}) {
  const { id: routeOrderId } = useParams<{ id: string }>();
  const [ready, setReady] = useState(false);
  const resolvedOrderId = orderId || routeOrderId;

  useEffect(() => {
    if (!resolvedOrderId) return;

    let cancelled = false;
    let injectedScript: HTMLScriptElement | null = null;
    const previousRenderOptIn = window.renderOptIn;

    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData?.session;
      const { data: order } = await supabase
        .from('orders')
        .select('id, shipping_address, estimated_delivery, estimated_delivery_to, payment_status')
        .eq('id', resolvedOrderId)
        .single();

      if (cancelled || !order || order.payment_status !== 'paid' || !isValidCustomerEmail(session?.user?.email)) return;

      const shipping = order.shipping_address as Record<string, string> | null;
      const deliveryCountry = normalizeGoogleDeliveryCountry(shipping?.country);
      const estimatedDelivery = normalizeGoogleDeliveryDate(order.estimated_delivery_to || order.estimated_delivery);

      // Google marks all five values as required. Do not send a malformed
      // country or an empty delivery date just to force the widget to render.
      if (!deliveryCountry || !estimatedDelivery) return;

      // Define the onload hook before the script tag so `onload=renderOptIn`
      // is guaranteed to resolve the moment platform.js finishes downloading.
      window.renderOptIn = function () {
        window.gapi?.load('surveyoptin', () => {
          if (cancelled) return;
          window.gapi?.surveyoptin.render({
            merchant_id: GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID,
            order_id: transactionId || order.id,
            email: session.user.email.trim(),
            delivery_country: deliveryCountry,
            estimated_delivery_date: estimatedDelivery,
            opt_in_style: 'BOTTOM_TRAY',
          });
        });
      };

      const existingScript = document.getElementById('google-customer-reviews-platform') as HTMLScriptElement | null;
      if (existingScript && window.gapi) {
        window.renderOptIn();
      } else if (!existingScript) {
        injectedScript = document.createElement('script');
        injectedScript.id = 'google-customer-reviews-platform';
        injectedScript.src = 'https://apis.google.com/js/platform.js?onload=renderOptIn';
        injectedScript.async = true;
        injectedScript.defer = true;
        document.head.appendChild(injectedScript);
      }

      setReady(true);
    })();

    return () => {
      cancelled = true;
      if (injectedScript?.parentNode) injectedScript.remove();
      if (window.renderOptIn && window.renderOptIn !== previousRenderOptIn) {
        if (previousRenderOptIn) window.renderOptIn = previousRenderOptIn;
        else delete window.renderOptIn;
      }
    };
  }, [resolvedOrderId, transactionId]);

  return (
    <div className="no-print" aria-live="polite">
      {ready ? null : <div className="sr-only">Google Customer Reviews: loading...</div>}
    </div>
  );
}
