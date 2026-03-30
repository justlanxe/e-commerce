# Commit Activity Report: Cart UX and Backend logic update

Owner: Guanez  
Date: 2026-03-30  
Category: Storefront Cart + Wishlist + Stock Rule Reliability  
Branch: feature/customer-product-flow

## Summary

Hardened customer purchase flow behavior across product/cart/wishlist surfaces with better quantity UX, safer cart identity handling, and backend-enforced aggregate stock/maximum checks.

## Problems Addressed

1. Cart quick-view lacked checkout selection controls and clear mode/variant context.
2. Quantity controls were button-only in several customer surfaces.
3. Personalized add spam produced duplicate key instability and stale-row failures.
4. Aggregate stock/order-limit behavior could fail only at API time without enough UI guidance.
5. Wishlist could allow adding out-of-stock items due to missing stock metadata hydration.

## Commit Breakdown

### Commit 1: Cart Surface UX + Selection Parity

Files:
- client/src/components/Header.tsx
- client/src/pages/Cart.tsx

What changed:
- Added checkout item selection controls in drawer/cart parity flow.
- Added selected subtotal behavior in drawer checkout footer.
- Added typed quantity inputs in cart list/grid and drawer with Enter/blur commit.
- Removed browser number spinners where plus/minus controls already exist.
- Improved cart grid footer alignment for price/quantity controls.

Suggested commit message:
- feat(cart-ui): add selection parity and typed quantity inputs across cart surfaces

### Commit 2: Cart Identity + Personalized Merge Reliability

Files:
- client/src/context/CartContext.tsx
- server/orders/views.py

What changed:
- Stabilized cart item ids (backend-id aware ids + collision-proof local personalized ids).
- Added local dedupe/sanitization pass for cart id collisions.
- Added stale authenticated fallback behavior (missing backend id / 404 remove-update fallback).
- Added personalized design signature matching so identical personalized designs merge quantity instead of creating duplicate rows.
- Enforced aggregate max/stock checks on add/update/merge using same product+variant totals.

Suggested commit message:
- fix(cart-core): stabilize ids and merge identical personalized designs with aggregate stock checks

### Commit 3: Wishlist Stock Integrity + API Hydration

Files:
- client/src/pages/Wishlist.tsx
- client/src/context/WishlistContext.tsx
- client/src/services/api.ts
- server/ecommerce/serializers.py
- server/products/views.py

What changed:
- Added wishlist stock metadata (in-stock flag + total stock) from backend serializer.
- Prefetched variants/category for wishlist list path to avoid missing data states.
- Blocked out-of-stock wishlist add-to-cart actions in UI.
- Extended client wishlist normalization/hydration for stock-aware behavior.

Suggested commit message:
- fix(wishlist): enforce out-of-stock guards with backend stock metadata hydration

## Commit File List (Branch Scope)

- client/src/components/Header.tsx
- client/src/pages/Cart.tsx
- client/src/context/CartContext.tsx
- client/src/pages/Wishlist.tsx
- client/src/context/WishlistContext.tsx
- client/src/services/api.ts
- server/orders/views.py
- server/ecommerce/serializers.py
- server/products/views.py
