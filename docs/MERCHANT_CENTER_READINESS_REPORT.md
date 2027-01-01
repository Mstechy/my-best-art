# Tradibu Merchant Center Readiness Report

Date: 2027-01-01
Status: **Evidence collected; external account changes still required**

This report separates website/feed evidence from actions that require access to Tradibu's Google Merchant Center account. No Merchant Center settings, product feed or production product records were changed.

## Executive findings

1. Return-policy readiness is blocked by missing approved business terms. The public page describes several buyer-protection cases, but it does not provide a complete return window, method, fee rule and refund rule.
2. The live image pipeline works for the inspected sample: public image URLs returned HTTP 200, the formats were JPEG/WebP, and card derivatives were 600×600.
3. The inspected product original and detail images were 800×800. That is above the current general minimum but below the Store Quality high-resolution signal threshold of more than 1048 pixels and below Google's recommended 1500×1500 target.
4. The complete catalogue cannot be certified from a public browser sample. A read-only catalogue/image export or Merchant Center's impacted-products report is still required.
5. Product JSON-LD and Google feed GTIN handling now reject unsupported, invalid-checksum and all-zero values. Existing stored product data still needs an admin-led data review and feed regeneration after deployment.

## Evidence inspected

### Public product detail sample

The inspected OLEVS watch page exposed:

- original gallery image: 800×800 JPEG;
- four card thumbnails: 600×600 WebP;
- four detail images: 800×800 JPEG;
- all sampled image requests returned HTTP 200;
- the structured-data `Product.image` pointed to the 800×800 original;
- the sampled page emitted the placeholder GTIN `000000000000` before the code correction in this worktree.

### Public electronics category sample

The inspected category page exposed product card images at 600×600 WebP. The sampled URLs were direct Supabase Storage objects, returned `content-type: image/webp`, had public access, and returned HTTP 200 with long cache headers.

The category's first visible product card initially used a UUID product link. The forward-only `seo_slug` RPC migration created in this batch is intended to remove that avoidable internal redirect after it is reviewed and applied through the normal migration process.

### What was not proven

- No complete catalogue-wide dimension distribution was available through the public page.
- Sharpness, blur, watermark and product-fill quality cannot be reliably determined from DOM dimensions alone.
- Merchant Center's actual affected-product list was not accessed.
- Feed regeneration was not run.

## Google requirements relevant to Tradibu

Google's current image guidance says product image links must be direct, public raw-image URLs in supported formats. The announced minimum is 500×500 for all product images beginning January 31, 2027; Google recommends approximately 1500×1500 or larger for best performance across listing formats. See [Google's image-link requirements](https://support.google.com/merchants/answer/6324350).

Google's Store Quality documentation describes its high-resolution image metric as the percentage of website images larger than 1048 pixels. See [About the Store Quality program](https://support.google.com/merchants/answer/14261098).

Google also expects the return policy to state the return timeframe, method, fees and refund handling, and the policy must be accessible on the website. See [Google's return-policy setup guidance](https://support.google.com/merchants/answer/14011730) and [Google's shipping and return configuration guidance](https://support.google.com/merchants/answer/15254380).

## Image remediation plan

### Immediate seller/catalogue rules

- Keep the original upload as the feed and structured-data candidate.
- Never use `card320`, `card`, or other small derivatives as the Merchant Center primary image.
- Require at least 500×500 before the January 31, 2027 enforcement date; target 1500×1500 or larger for new uploads.
- Preserve the complete product and avoid excessive empty margins; do not upscale a blurry source and call it high quality.
- Require a clean primary image with no sale text, watermarks, price overlays or unrelated products.
- Require additional views for products where angles, condition, colour or included accessories matter.
- Keep image URLs stable only when the bytes are intentionally unchanged; when replacing an image at the same URL, plan for re-crawl delay.

### Source-level checks still required

Run a read-only catalogue report containing:

| Field | Required check |
| --- | --- |
| Product ID and title | Identify the exact seller listing needing correction |
| `product_images.image_url` | HTTPS, direct raw image, HTTP 200, correct MIME type |
| Original width/height | Flag below 500×500 now and below 1500×1500 as quality risk |
| File size and format | Flag over 16 MB, over 64 megapixels, unsupported or mismatched MIME/extension |
| `is_primary` | Confirm one genuine primary image per product |
| Image count | Identify products with only one weak image |
| `card_small_url` / card derivatives | Confirm these are not used in feed or Product JSON-LD |
| Feed image link | Compare the generated `image_link` with the original image URL |
| Variant image | Confirm colour/storage/size variants use the matching image where applicable |

The repository already stores image dimensions for newer uploads and has backfill utilities. The missing evidence is a complete, read-only result set, not a new image system.

## Merchant Center return-policy checklist

Complete this only after the owner approves the terms in [`RETURN_POLICY_DECISION_REGISTER.md`](./RETURN_POLICY_DECISION_REGISTER.md).

1. Publish the approved policy at `/refund-policy`.
2. Confirm the page is reachable without login and has one authoritative version.
3. Confirm the footer, product-page policy sheet and shipping page do not contradict it.
4. In Merchant Center open **Products & store → Shipping and returns → Return policies**.
5. Create or edit the policy for Nigeria.
6. Enter the approved return eligibility, return window, return method, return fee and refund timing.
7. Add approved category or product exceptions only when the website explains the same exceptions.
8. Use a default policy for the catalogue unless approved exception policies are required.
9. Save and check the policy status. Google reports **Verified**, **Pending** or **Rejected**; do not call the issue resolved while it is Pending or Rejected.
10. Compare the Merchant Center policy against the live website, generated feed and product-page wording.
11. Record the verification date and status in the project tracker.

Google's official guidance says return-policy review may take up to 10 business days. Store Quality signals can take longer to reflect; Google's Store Quality documentation says policy changes can take up to 30 days to affect the program. These are processing expectations, not guarantees.

## Actions requiring owner or external-account access

- Approve the actual return and refund business rules.
- Provide safe Merchant Center access or perform the Merchant Center checklist personally.
- Download the Merchant Center impacted-products report for image warnings.
- Approve any seller communication or request for replacement photographs.
- Approve any feed regeneration or production deployment.

## Current decision

**Do not claim Merchant Center readiness yet.** The website and feed code are improving, but policy approval, catalogue-wide image evidence and Merchant Center verification remain outstanding.
