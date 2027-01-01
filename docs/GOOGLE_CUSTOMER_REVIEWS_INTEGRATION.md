# Google Customer Reviews Integration

**Merchant ID:** `5859123831`  
**Status:** Implemented in code; Google Merchant Center ownership, policy acceptance and live-domain verification still require account access.

## Verified implementation path

Tradibu's Paystack callback returns to:

`https://www.tradibu.com/buyer/orders?payment_reference=...`

That first-party buyer-orders page is the actual payment confirmation flow. The Google Customer Reviews opt-in now renders there only after the returned orders are confirmed as paid. The existing `/order-success/:id` route remains supported for direct order-confirmation links.

The opt-in uses:

- the signed-in buyer email;
- a unique checkout payment reference when multiple seller orders share one payment;
- the order's two-letter delivery country code;
- `estimated_delivery_to` from the authoritative shipping quote, falling back to `estimated_delivery` when present;
- the optional bottom-tray presentation style.

If the country or delivery date is missing or invalid, the code does not send an invalid Google request. This prevents a required-field error and leaves the transaction available for a later valid confirmation visit.

## Store widget

The current Google Store Widget is loaded once on public pages through `GoogleCustomerReviewsBadge`. It uses the configured merchant ID, Nigeria region, right-bottom placement and margins above the mobile navigation bar. The script is kept mounted across route changes so React navigation does not create duplicate widget scripts.

## Google requirements checked

- `index.html` begins with `<!DOCTYPE html>`.
- Cart and checkout are first-party routes on `www.tradibu.com`.
- Paystack returns to a first-party confirmation route rather than leaving the customer on the gateway domain.
- The opt-in is not rendered for unpaid, invalid or incomplete orders.
- The opt-in code is present on the actual payment-return page for desktop and mobile because the app uses one responsive route.
- No customer email, order data or merchant credentials are sent to any service except Google's documented widget and opt-in endpoints.

## Official references

- [Integrate the survey opt-in module](https://support.google.com/merchants/answer/14629205)
- [Integrate the Google Store Widget](https://support.google.com/merchants/answer/14632921)
- [Google Customer Reviews guidelines](https://support.google.com/merchants/answer/14629803)
- [Survey opt-in troubleshooting](https://support.google.com/merchants/answer/14633731)

## Account-level steps still required

1. Verify and claim the exact `https://www.tradibu.com` website URL or domain in Merchant Center.
2. Accept the Google Customer Reviews agreement for the merchant's country.
3. Confirm that Google Merchant Center shows merchant ID `5859123831` for the verified Tradibu account.
4. Complete a controlled paid test order and inspect the confirmation page for the opt-in module and browser console/network errors.
5. Confirm that the Store Widget displays the expected rating state; Google may show “no rating available” before enough data exists.
