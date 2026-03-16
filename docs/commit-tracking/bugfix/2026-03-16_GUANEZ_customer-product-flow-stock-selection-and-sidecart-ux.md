# Commit Tracking Report: Customer Product Flow Stock Handling + Selective Checkout + Side Cart UX

Owner: Guanez  
Date: 2026-03-16  
Category: Bugfix + UX Enhancement  
Area: Customer Flow, Cart, Checkout, Inventory Validation, Side Cart

## Summary

This report documents the continuation changes made after the earlier customer product flow push, still under the same feature scope/branch.

Main outcomes:

1. Inventory validation was tightened across cart add/update/merge and checkout.
2. Guest cart behavior was hardened to avoid stock overrun and runtime crashes.
3. Product/Home/Category add-to-cart interactions now show clearer stock-aware states.
4. Cart and checkout were upgraded to selective checkout flow (choose items to proceed).
5. Unavailable items now remain in cart but are ignored during checkout processing.
6. Side cart (quick cart) UX was improved with inline quantity controls and stock-aware subtotaling.

## Problems Addressed

### 1. Out-of-stock/low-stock items could still slip into cart or checkout paths

Some routes were relying on UI checks only, while server enforcement was incomplete for stock quantities and availability.

### 2. Guest cart quantity could exceed available stock

Local cart merge/update flow could cap inconsistently and still produce confusing UX in some edge cases.

### 3. Add-to-cart spam created noisy/misleading feedback

Users could repeatedly click quick-add and still see success messages even when quantity was already capped.

### 4. Cart checkout flow forced all-or-nothing behavior

Original flow expected checkout for all cart items, which is not aligned with common marketplace behavior.

### 5. Side cart had limited control and misleading subtotal behavior

Quick cart previously allowed remove only, and subtotal included unavailable items, which felt unfair/confusing.

## Root Causes

1. Stock checks were not consistently centralized at backend validation points.
2. Guest/local cart persisted stale state and lacked robust revalidation hooks.
3. Add-to-cart components lacked in-flight and stock-limit UX guardrails.
4. Order creation accepted full cart by default rather than selected item subsets.
5. Side cart UI did not expose quantity controls or checkout-eligible subtotal semantics.

## Fixes Applied

### A. Backend Inventory Validation Hardening

Files updated:

- `server/orders/views.py`
- `server/orders/serializers.py`

What changed:

- Added stock validation helpers for product/variant checks.
- Enforced stock constraints for:
  - add item
  - update quantity
  - cart merge
- Checkout now validates stock under transaction with variant row locks.
- Inventory deduction is performed atomically for successfully purchased variant lines.

### B. Cart Availability Metadata for Frontend Decisions

Files updated:

- `server/orders/serializers.py`
- `client/src/services/api.ts`
- `client/src/context/CartContext.tsx`

What changed:

- Cart item API now includes:
  - `is_available`
  - `available_stock`
- Frontend cart types/context now map these fields for UI and checkout gating.

### C. Product/Home/Category Add-to-Cart UX + Guardrails

Files updated:

- `client/src/pages/Product.tsx`
- `client/src/pages/Home.tsx`
- `client/src/pages/Category.tsx`

What changed:

- Add buttons now account for stock limits and in-flight state.
- Improved status signaling:
  - out of stock
  - low stock
  - max in cart reached
  - adding in progress
- Variant-aware checks were added on product details page.

### D. Guest Cart Resilience and Revalidation

Files updated:

- `client/src/context/CartContext.tsx`
- `client/src/pages/Cart.tsx`
- `client/src/pages/Checkout.tsx`

What changed:

- Added `refreshCart()` workflow.
- For guests, local cart is revalidated against live product/variant data.
- Cart and checkout now refresh stock state when pages open.
- Prevents stale-cart surprises while still preserving line items.

### E. Selective Checkout (Marketplace-Style)

Files updated:

- `client/src/context/CartContext.tsx`
- `client/src/pages/Cart.tsx`
- `client/src/pages/Checkout.tsx`
- `client/src/services/api.ts`
- `server/orders/serializers.py`
- `server/orders/views.py`

What changed:

- Added selectable cart item checkout flow.
- Users can choose which eligible items to proceed with.
- Unavailable items are kept in cart and excluded from checkout payload.
- Backend accepts optional `cart_item_ids` on order create.
- Checkout processes selected valid lines and keeps skipped/unavailable lines in cart.
- API response can include `skipped_items` metadata for transparency.

### F. Side Cart (Quick Cart) UX Upgrade

File updated:

- `client/src/components/Header.tsx`

What changed:

- Added inline quantity controls (+/-) in side cart.
- Added per-item update loading state.
- Added stock-aware disabling of controls.
- Added item-level unavailable messaging.
- Changed side cart subtotal behavior to checkout-eligible subtotal only.
- Added notice that unavailable items are not included in subtotal.

## Customer-Facing Result

1. Stock integrity is more reliable across cart and checkout.
2. Users can keep unavailable items without losing cart context.
3. Checkout can proceed with selected valid items only.
4. Side cart is now actionable (quantity editing) and clearer in pricing.
5. Overall flow aligns better with typical shopping marketplace UX.

## Files Changed (High-Level)

Frontend:

- `client/src/context/CartContext.tsx`
- `client/src/services/api.ts`
- `client/src/pages/Product.tsx`
- `client/src/pages/Home.tsx`
- `client/src/pages/Category.tsx`
- `client/src/pages/Cart.tsx`
- `client/src/pages/Checkout.tsx`
- `client/src/components/Header.tsx`

Backend:

- `server/orders/serializers.py`
- `server/orders/views.py`

## Verification Performed

1. Django system checks ran successfully for modified backend scope.
2. Edited frontend/backend files were checked for direct compile/model issues from this change set.
3. Cart and checkout flow logic was reviewed to confirm:
   - selected checkout behavior
   - skip-unavailable semantics
   - side cart subtotal exclusion for unavailable lines

## Notes For Commit / Branching

Continuation scope:

- This documentation covers follow-up work after earlier push, still under the same customer product flow branch.

Suggested commit scope label:

`customer-flow: stock-safe selective checkout + sidecart ux`

Branch note:

- Keep using the same branch as requested (`feature/customer-product-flow`) since this is continuation work on the same customer product flow stream.

## Follow-Up (Optional)

1. Add "Move to wishlist" / "Save for later" actions for unavailable cart lines.
2. Add a dedicated "Skipped items" summary UI after order placement.
3. Add automated tests for:
   - selected checkout item filtering
   - skip-unavailable order behavior
   - side cart subtotal exclusion rules
