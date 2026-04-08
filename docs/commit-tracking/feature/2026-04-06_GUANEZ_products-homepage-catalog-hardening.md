# Commit Activity Report: Products + Homepage + Catalog Hardening

Owner: Guanez  
Date: 2026-04-06  
Category: Frontend UX + API Integration + Backend Storefront Settings + Data Migrations  
Branch: feature/products

## Summary

This document tracks all work completed today after the previous commit.

Primary outcomes:
1. Added admin-configurable storefront hero categories (backend + frontend + admin UI).
2. Simplified homepage and category browsing UX for consistency and better balance.
3. Added and integrated category SVG icons for header dropdown categories.
4. Hardened product/wishlist image handling and fallbacks.
5. Fixed duplicate out-of-stock messaging and corrected sort/filter behavior in category listing.
6. Added migration and seeding support for catalog/image reconciliation and storefront settings.

## Key Changes

### Backend

Files:
- server/ecommerce/urls.py
- server/products/admin.py
- server/products/models.py
- server/products/views.py
- server/products/tests.py
- server/products/management/commands/seed_catalog_data.py
- server/products/management/commands/sync_kst_product_images.py
- server/products/migrations/0028_sync_catalog_with_kst_product_folders.py
- server/products/migrations/0029_sync_seed_product_images_and_remove_legacy_defaults.py
- server/products/migrations/0030_backfill_missing_product_images_from_kst.py
- server/products/migrations/0031_remove_unused_legacy_categories.py
- server/products/migrations/0032_storefrontsettings.py

What changed:
- Added singleton `StorefrontSettings` domain with public GET and admin PATCH endpoint.
- Added URL wiring for storefront settings endpoint.
- Added backend validation/tests for hero category settings behavior.
- Added catalog/image synchronization and cleanup migrations/command support.

### Frontend

Files:
- client/src/pages/Home.tsx
- client/src/pages/Category.tsx
- client/src/pages/Wishlist.tsx
- client/src/pages/admin/AdminSettings.tsx
- client/src/components/Header.tsx
- client/src/lib/categoryDisplay.ts
- client/src/services/api.ts
- client/src/assets/category-icons/*

What changed:
- Homepage hero right panel now supports admin-selected categories.
- Admin Settings includes modal-driven hero category configuration flow.
- Shop/category browsing controls were simplified and rebalanced.
- Header product dropdown uses SVG category icons (theme-visible behavior included).
- Wishlist image URL normalization and fallback rendering improved.
- Trending product cards now use top badges/buttons consistently and removed duplicate bottom out-of-stock behavior.
- Category sorting fixed: Most Popular / Low to High / High to Low / Newest now map to valid backend ordering.

## Validation Performed

1. Frontend build:
- `npm run build` in `client` passed after each major change and final pass.

2. Backend checks/tests:
- Prior in-session migrations/tests were run and passed for storefront settings changes.

## Commit Scope

This commit includes all modified and new files currently present in the working tree, including:
- Code changes listed above.
- New category icon assets.
- Migration and management command additions.
- Updated commit-tracking notes.

## Notes

- Branch created for this work: `feature/products`.
- This file is intended as commit-tracking documentation for today’s implementation batch.
