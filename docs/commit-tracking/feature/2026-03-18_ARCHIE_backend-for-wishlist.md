# Commit Tracking Report: Backend for Wishlist

Owner: Archie.
Date: 2026-03-18
Category: Feature Enhancement
Area: UI/UX, Frontend

## Summary
-------
This patch implements guest wishlist persistence, immediate UI updates when adding/removing wishlist items, and improves Wishlist page rendering and typing. It also adds product descriptions to wishlist entries so the Wishlist page can show them.

Why
---
- Adding items to wishlist from Product page did not make them appear on the Wishlist page when not logged in.

## What I changed
--------------
1. WishlistContext (client/src/context/WishlistContext.tsx)
   - Implemented guest (unauthenticated) wishlist persistence using localStorage at key `local_wishlist`.
   - fetchWishlist now reads localStorage for guests and normalizes older shapes (e.g. `{ items: [...] }`) to ensure we always set an array in state.
   - When loading from localStorage, normalize fields:
     - product_price is coerced to Number(...) (defaults to 0)
     - product_description is preserved if present
   - addToWishlist now accepts a second optional parameter productInfo (Partial<WishlistItem>) so Product.tsx can pass metadata when adding as guest.
   - For guests, addToWishlist creates a local WishlistItem with fields: id (Date.now()), product_id, product_name, product_price (Number), product_image, product_category, product_description, added_at; writes the updated array to localStorage and updates state.
   - removeFromWishlist removes items from localStorage and state for guests.

2. Product Page (client/src/pages/Product.tsx)
   - Updated wishlist button handler to pass product metadata when calling addToWishlist for guests:
     - product_name, product_price, product_image, product_category, product_description
   - Removed automatic navigate to `/wishlist` after adding — the wishlist button now behaves like "Add to Cart" (adds/removes, stays on page).

3. Wishlist Page (client/src/pages/Wishlist.tsx)
   - Defensive rendering and type-safe handling:
     - Use `item.id ?? item.product_id` for React keys.
     - Guard navigation (handleGoToProduct) when product_id is missing.
     - Convert product_price to Number before formatting: `Number(item.product_price) || 0`.
     - Use a safe fallback for addToCart payload: fall back to item.id when product_id absent.
   - Display product_description under the product name (line-clamped to 2 lines).
   - Removed debug UI that previously printed raw wishlist JSON to the page (used only for development troubleshooting).
   - Improved handleAddToCart signature so it accepts optional fields and coerces types before calling addToCart.

4. Types (client/src/services/api.ts)
   - Extended `WishlistItem` interface with `product_description?: string` so TypeScript knows about the new field and to avoid type errors.

5. Data normalization
   - When loading from localStorage, the code now normalizes stored entries (coerce product_price to number, include description if present). This prevents crashes when localStorage contains old or malformed data.

## Follow-ups / Possible improvements
----------------------------------
- Optionally rewrite existing local_wishlist entries on first run to replace string prices with numbers (normalization in storage). Currently normalization is done in-memory on load.
- Use UUIDs for guest item ids instead of Date.now() to avoid collisions and make id format consistent with server-side ids.
- Add tests around WishlistContext functions (add/remove/fetch) and localStorage handling.
- Consider showing an inline toast or subtle UI indicator when guests add items to wishlist to confirm operation.

## Files changed
-------------
- client/src/context/WishlistContext.tsx (major changes)
- client/src/pages/Product.tsx (pass product info to addToWishlist, removed navigate)
- client/src/pages/Wishlist.tsx (render description, defensive guards, removed debug UI)
- client/src/services/api.ts (extended WishlistItem type)

## Credits
-------
Work performed by: ARCHIE
Date: 2026-03-18