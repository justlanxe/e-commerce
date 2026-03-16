# Commit Tracking Report: Customer Product Flow DB Alignment + Custom Design Checkout

Owner: Guanez  
Date: 2026-03-16  
Category: Bugfix + Feature Enhancement  
Area: Customer Flow, Categories, Editor, Cart, Checkout, Orders, Django API

## Summary

This update covers the customer-flow work completed today across frontend and backend.

Main outcomes:

1. Category display is now DB/API-driven instead of hardcoded across customer pages.
2. Category data was seeded into DB and display-order conflicts were fixed.
3. Storefront category UX was reorganized (Wearables/Tools/Others) with lighter browsing controls.
4. Custom design data now persists end-to-end from editor to cart to checkout to order items.
5. Product/design mismatch bug was fixed so custom designs do not silently checkout as another product (for example mugs fallback).

## Problems Addressed

### 1. Category Mismatch Between UI and Database

Customer-facing category sections were previously hardcoded, which caused visible mismatch against DB categories.

### 2. Missing Category Seed Data and Display-Order Conflicts

Hardcoded catalog categories needed to exist in DB as real category rows.
There were also `display_order` conflicts that caused unstable ordering behavior.

### 3. Overloaded Category Browsing UI

Home/category browsing was too dense and difficult to scan quickly.

### 4. Designed Product Checked Out As Wrong Product

Design editor saved data in session storage only, but no checkout/cart consumer existed for that payload.
Additionally, editor fallback logic could resolve to unrelated products when `productId` context was missing or category mapping mismatched.

## Root Causes

1. Hardcoded category arrays in multiple customer UI components.
2. Seed/category bootstrap not fully integrated into DB lifecycle.
3. No schema fields for custom design metadata in cart and order item models.
4. Editor route context and fallback logic were not strict enough.
5. Frontend product transformation used inconsistent category fields from API payload.

## Fixes Applied

### A. Category System: Hardcoded to DB-Driven

Updated customer UI components to fetch categories from backend API and render dynamically.

Files updated:

- `client/src/pages/Home.tsx`
- `client/src/components/Header.tsx`
- `client/src/components/Footer.tsx`
- `client/src/pages/Category.tsx`
- `client/src/lib/categoryDisplay.ts` (new)

What changed:

- Home, Header, Footer now consume API categories.
- Category page title/description/count now derive from DB/API.
- Added storefront sorting helper to prioritize category groups.

### B. Seed + Display-Order Normalization

Added idempotent management command for initial catalog category seeding.

Files added:

- `server/products/management/__init__.py`
- `server/products/management/commands/__init__.py`
- `server/products/management/commands/seed_catalog_data.py`

What changed:

- Seed command supports repeat-safe runs and dry-run.
- New category insertions avoid reusing occupied `display_order` slots.
- Existing category metadata can be updated without destructive overwrites.

### C. Category UX Reorganization

Implemented grouped browsing and simplified controls:

- Wearables
- Tools
- Others
- All (for category section where needed)

Hero controls were adjusted to remove unnecessary broad filter option per request.

Primary file:

- `client/src/pages/Home.tsx`

### D. Custom Design Persistence (Editor -> Cart -> Order)

Implemented full custom metadata flow through backend models, serializers, views, and frontend state/API contracts.

Backend model and migration updates:

- `server/orders/models.py`
- `server/orders/migrations/0005_cartitem_orderitem_design_fields.py`
- `server/orders/migrations/0006_alter_design_preview_fields.py`

Design fields added:

- `design_name`
- `design_preview_url` (stored as text payload/URL)
- `design_payload` (JSON)

Backend API updates:

- `server/orders/serializers.py`
- `server/orders/views.py`

Behavior updates:

- Cart add/merge now accepts and persists design metadata.
- Cart merge avoids collapsing items with unique custom design payload.
- Checkout/order creation copies design metadata from cart items to order items.

Frontend API/context updates:

- `client/src/services/api.ts`
- `client/src/context/CartContext.tsx`

Behavior updates:

- Cart item types now include design metadata.
- `addToCart` and merge payloads now pass design metadata.

Editor and product-flow updates:

- `client/src/pages/Product.tsx`
- `client/src/pages/Editor.tsx`

Behavior updates:

- Product customize link now includes `productId` and `productSlug` context.
- Editor save now adds actual custom line item to cart (not session-only behavior).
- Uploaded design image is converted to data URL for persistence.
- Fallback product resolution now uses safer category-based matching.

### E. Product Category Mapping Bug Fix (Mug False-Negative)

Resolved mismatch where frontend transformed product category using inconsistent field mapping.

File updated:

- `client/src/services/api.ts`

What changed:

- Product transform now prioritizes backend category fields in this order:
  - `category_slug`
  - `category`
  - `category_name`

Additional editor hardening:

- `client/src/pages/Editor.tsx`

What changed:

- Added normalized category key matching so variants like `mug`, `mugs`, and `mug-lid` map correctly.
- Prevents false "No mugs product exists" errors when DB already has mug-category products.

## Customer-Facing Result

1. Category navigation and listing now reflect DB state.
2. Category ordering is stable and conflict-safe.
3. Category browsing is cleaner and less visually overloaded.
4. Designed products stay designed through cart and checkout.
5. Order records now keep custom design metadata for downstream display and review.
6. Wrong-product fallback risk is significantly reduced in editor save flow.

## Files Changed (High-Level)

Frontend:

- `client/src/pages/Home.tsx`
- `client/src/components/Header.tsx`
- `client/src/components/Footer.tsx`
- `client/src/pages/Category.tsx`
- `client/src/lib/categoryDisplay.ts`
- `client/src/pages/Product.tsx`
- `client/src/pages/Editor.tsx`
- `client/src/services/api.ts`
- `client/src/context/CartContext.tsx`
- `client/src/pages/Cart.tsx`
- `client/src/pages/Checkout.tsx`
- `client/src/components/OrderTabs.tsx`
- `client/src/components/OrderDetails.tsx`

Backend:

- `server/products/management/commands/seed_catalog_data.py`
- `server/orders/models.py`
- `server/orders/serializers.py`
- `server/orders/views.py`
- `server/orders/migrations/0005_cartitem_orderitem_design_fields.py`
- `server/orders/migrations/0006_alter_design_preview_fields.py`

## Verification Performed

1. Applied Django migrations successfully for custom design fields.
2. Confirmed categories and products exist in DB via Django shell queries.
3. Checked modified frontend/backend files for new compile/model errors related to this scope.
4. Validated custom design metadata rendering added to cart/checkout/order UI components.

## Notes For Commit / Branching

Suggested commit scope label:

`customer-flow: db-driven categories + custom-design checkout persistence`

Suggested branch naming pattern:

`bugfix/guanez-customer-flow-db-custom-checkout-2026-03-16`

## Follow-Up (Optional)

1. Move large design preview payloads from data URLs to uploaded media URLs for better performance.
2. Add automated tests for custom design cart merge and checkout transfer behavior.
3. Continue reducing pre-existing lint/accessibility warnings not introduced by this change set.
