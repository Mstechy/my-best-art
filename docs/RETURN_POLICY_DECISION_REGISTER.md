# Tradibu Return Policy Decision Register

Status: **Awaiting business-owner decisions**
Scope: public refund/return wording, product-page policy display and Google Merchant Center consistency

## Purpose

This register records what the application currently exposes and which business terms are still missing. It deliberately does not publish or infer return promises.

## Current policy sources

| Source | Current role | Evidence | Authority concern |
| --- | --- | --- | --- |
| `site_pages` row with slug `refund` | Public `/refund-policy` page and platform fallback shown on product pages | `RefundPolicyPage.tsx` renders `DynamicPage slug="refund"`; `useResolvedPolicies.ts` reads `site_pages` | This is the current public source, but its wording does not provide every operational term needed by customers or Merchant Center. |
| `site_pages` row with slug `shipping` | Public shipping page and product-page fallback | `useResolvedPolicies.ts` reads it with the refund page | Must not contradict seller shipping responsibilities or approved return terms. |
| `seller_stores` return fields | Seller-level return policy data | `return_accepted`, `return_window_days`, `return_conditions`, `return_shipping_payer` are selected by `useResolvedPolicies.ts` | The resolver currently prefers the platform page before seller return data. The precedence needs to be an explicit business decision. |
| `platform_policies` | Structured platform policy table | Migration `20260923020000_editable_product_policies.sql` creates it | The current public policy resolver does not read this table, so it is not the effective public source today. |
| Seed migration | Historical defaults only | Migration `20260702015510_838852b0-7315-4683-8478-cac83358bcdc.sql` contains example terms | Seed values must not be treated as approved live policy without owner confirmation. |

## Values currently found

The current public refund content describes buyer-protection situations such as damaged or defective products, wrong products, products that materially differ from their descriptions and non-delivery. It also describes contacting the seller, return conditions, refund processing and applicable law.

The historical seed contains the following values, but they are **not approved by this register**:

- a seven-day dispute window;
- seller response within 48 hours;
- refunds in five to ten business days;
- change-of-mind, final-sale and personalised-item exclusions;
- sellers responsible for shipping;
- example standard and express delivery ranges.

## Decisions required before policy publication

| Topic | Current evidence | Owner decision required |
| --- | --- | --- |
| Return window | Not stated as a dependable public operating term in the current page | Number of days after delivery, or category/seller-specific rules |
| Eligible reasons | Damaged, defective, wrong, materially misdescribed and non-delivery are described | Confirm exact list and evidence requirements |
| Change of mind | Historical seed says it is excluded unless a seller agrees | Confirm whether it is excluded, seller-controlled or generally allowed |
| Product condition | Return conditions are referenced but not complete enough for operations | Packaging, accessories, tags, seals, usage and inspection requirements |
| Return method | Not clearly specified | Pickup, drop-off, seller address, courier workflow or case-by-case handling |
| Return shipping cost | No single approved public rule | Seller pays, buyer pays, free return or case-by-case |
| Return approval | Contacting the seller is described | Who approves, response deadline, escalation path and evidence handling |
| Refund timing | Historical seed says five to ten business days; current public wording must be confirmed | Exact timing and whether it varies by payment method or inspection |
| Refund method | Must be made explicit | Original payment method, wallet, bank transfer or another approved method |
| Exchanges | Not confirmed | Available or unavailable; operational process if available |
| Non-returnable products | Historical seed mentions final-sale and personalised items | Complete approved list, including category-specific exclusions |
| Seller/platform precedence | Seller fields exist, but platform page currently resolves first | Decide the hierarchy and how conflicts are shown to buyers |
| Disputes and escalation | Buyer protection is referenced | Support channel, response time, escalation authority and final decision process |
| Effective date/version | No owner-approved version is recorded here | Policy owner, approval date, effective date and change process |

## Required next action

The owner should provide the decisions above. After approval, one authoritative policy source should be selected, the customer-facing page should be updated at the existing `/refund-policy` URL, product-page summaries should use the same approved rules, and Google Merchant Center should be configured to match.

Until then, Tradibu must not claim that the return service is fully configured or that the Merchant Center warning is resolved.
