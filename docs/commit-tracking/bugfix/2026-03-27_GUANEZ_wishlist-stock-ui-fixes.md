# Local Activity Report: Wishlist and Stock UI Fixes

Owner: Guanez  
Date: 2026-03-27  
Category: Bug Fix + UX Consistency (Storefront)

## Summary

Fixed conflicting stock indicators on category product cards and corrected wishlist behavior/data so out-of-stock products can still be wishlisted and wishlist cards show complete product info.

## Problems Addressed

1. Duplicate/conflicting stock messages:
- top-right stock badge overlapped wishlist button
- bottom text repeated stock state
- low-stock text could show invalid values (e.g., 0)

2. Wishlist interaction incorrectly blocked for out-of-stock products.

3. Wishlist cards could show missing metadata (`No Image`, `₱0.00`, missing description) for items added with incomplete local payload.

## Changes

### Category Product Card Stock and Wishlist Behavior

File:
- client/src/pages/Category.tsx

What changed:
- Unified stock state logic:
  - out-of-stock when unavailable/zero
  - low-stock when positive and below threshold
- Kept stock badge as top-left indicator only.
- Removed duplicate bottom stock status messaging.
- Enabled wishlist actions even for out-of-stock items.
- Ensured add-to-wishlist sends full product metadata (name/price/image/category/description).

### Wishlist Local Data Hydration

File:
- client/src/context/WishlistContext.tsx

What changed:
- Added hydration path for legacy local wishlist entries missing metadata.
- On load, fetches product details for incomplete local entries and rewrites local storage with enriched values.

## Suggested Commit Message

fix(storefront): unify stock badges and enable out-of-stock wishlist with metadata hydration

## Commit File List

- client/src/pages/Category.tsx
- client/src/context/WishlistContext.tsx
