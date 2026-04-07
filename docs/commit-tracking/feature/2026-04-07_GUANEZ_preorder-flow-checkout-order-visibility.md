# Commit Activity Report: Preorder Flow + Checkout + Orders Visibility

Owner: Guanez  
Date: 2026-04-07  
Category: Frontend UX + Backend Checkout Logic + Order Serialization + Data Migrations  
Branch: master

## Summary

This document tracks the work included in commit `90b9d5e740a0b76bc1aa82d5ed6e720f671be707`.

Primary outcomes:
1. Added product-level preorder controls and surfaced them in admin product management.
2. Implemented preorder-aware checkout handling, including split fulfillment behavior.
3. Added preorder metadata to order items and order-level summary fields.
4. Improved customer and admin order visibility for preorder and split-fulfillment context.
5. Improved cart and checkout UX consistency for preorder-eligible products.
6. Added and applied migrations for preorder-related model updates.

## Key Changes

### Backend

Files:
- server/products/models.py
- server/products/admin.py
- server/products/migrations/0033_merge_20260407_0818.py
- server/products/migrations/0034_product_preorder_fields.py
- server/orders/models.py
- server/orders/serializers.py
- server/orders/views.py
- server/orders/tests.py
- server/orders/migrations/0009_remove_preorderrequest_orders_preo_status_efa2e9_idx_and_more.py
- server/ecommerce/serializers.py

What changed:
- Added preorder fields on products to support preorder toggling and messaging.
- Updated checkout/order creation logic to support preorder lines and split fulfillment behavior.
- Added preorder fields to order items for downstream customer/admin visibility.
- Extended serializer payloads to expose preorder and fulfillment metadata.
- Added tests covering preorder checkout/order behavior.
- Added migrations for products and orders schema updates.

### Frontend

Files:
- client/src/components/Header.tsx
- client/src/components/OrderDetails.tsx
- client/src/components/OrderTabs.tsx
- client/src/components/admin/AdminOrderDetailsModal.tsx
- client/src/components/admin/ProductModal.tsx
- client/src/context/CartContext.tsx
- client/src/context/WishlistContext.tsx
- client/src/pages/Cart.tsx
- client/src/pages/Checkout.tsx
- client/src/pages/Home.tsx
- client/src/pages/Product.tsx
- client/src/pages/Wishlist.tsx
- client/src/pages/admin/AdminLayout.tsx
- client/src/pages/admin/AdminOrders.tsx
- client/src/services/api.ts
- client/src/types/admin.ts

What changed:
- Added preorder controls in admin product management UX.
- Updated cart/header drawer handling for preorder eligibility and selection behavior.
- Improved checkout summary and order displays with preorder/split-fulfillment indicators.
- Extended API typings and transforms for preorder/order fulfillment metadata.
- Updated dashboard/admin order surfaces to display preorder-aware order information.

## Validation Performed

1. Frontend build:
- `npm run build` in `client` passed.

2. Backend checks/tests:
- Django checks and targeted order tests were run and passed during implementation.

## Commit Scope

This tracking document corresponds to the commit:
- `90b9d5e740a0b76bc1aa82d5ed6e720f671be707`
- Message: `pre order feature update`
- Diff summary: 26 files changed, 943 insertions, 159 deletions.

## Notes

- This document was added after the code commit to complete commit-tracking coverage.
- Existing unstaged local changes not related to this documentation update were intentionally excluded from this tracking-doc commit.
