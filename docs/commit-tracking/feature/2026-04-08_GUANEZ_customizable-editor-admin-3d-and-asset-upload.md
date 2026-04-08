# Commit Activity Report: Customizable Editor + Admin 3D + Product Asset Upload

Owner: Guanez  
Date: 2026-04-08  
Category: Frontend Editor + Admin Product Management + Backend Product API + Validation + Tests  
Branch: master

## Summary

This document tracks all working-tree changes made after commit `30836eb` (`inventory stocks update`) and before the next commit/push.

Primary outcomes:
1. Removed hardcoded editor preview assets and switched customizable preview rendering to admin/API-provided image URLs.
2. Updated editor product label behavior to show the selected customizable product label in key UI and save-default text.
3. Simplified font-panel UX in editor (removed category chips, capped recent fonts to 3, hid engraving inputs while fonts panel is active).
4. Added admin-side product customization/3D fields wiring, including 3D toggle and model URL handling.
5. Added backend validation for customizable products to require a preview source.
6. Added backend upload endpoint for product assets (image/model) and connected frontend API helper.
7. Added/updated backend tests for customizable validation and product asset upload flows.

## Key Changes

### Backend

Files:
- server/ecommerce/serializers.py
- server/products/views.py
- server/products/tests.py

What changed:
- Added serializer validation to enforce preview-source requirements for customizable products:
  - Require `customization_preview_image_url` or fallback `image_url`.
- Added product asset upload API action:
  - `POST /api/products/upload-asset/`
  - Supports `asset_type=image` and `asset_type=model`.
  - Validates file type and size limits.
  - Returns canonical public URL payload (`asset_url`, plus `image_url` or `model_url`).
- Added tests for:
  - customizable preview-source requirement
  - product image asset upload success
  - product model upload rejection for invalid extension


### Frontend

Files:
- client/src/pages/Editor.tsx
- client/src/components/admin/ProductModal.tsx
- client/src/pages/admin/AdminLayout.tsx
- client/src/services/api.ts
- client/src/types/admin.ts

What changed:
- Editor:
  - Removed static local preview image map usage.
  - Added dynamic product preview image consumption from API/admin (`previewImageUrl`).
  - Added fallback empty-state preview when no configurable image is available.
  - Updated header/save naming to use active selected customizable product label.
  - Removed font category quick filters and related filter state.
  - Limited recent fonts to 3 across update/hydration paths.
  - Hid engraving text-input section when fonts panel is active.
- Admin product modal:
  - Added customization-related defaults and product hydration fields.
  - Added 3D enable toggle + 3D model URL control with upload support for model files.
  - Added validation: 3D enabled requires model URL.
  - Added read-only display cards for 3D status and model URL.
  - Kept Product Images section aligned to teammate's existing upload flow by removing duplicate upload control and retaining URL-list + add-image behavior.
- Admin layout/API/types:
  - Added customization + 3D fields to admin update payload.
  - Added API transform mappings for backend customization fields.
  - Added `uploadProductAsset` frontend helper.
  - Extended admin product TypeScript types with customization/3D fields.

## Validation Performed

1. Frontend build:
- `npm run build` in `client` passed after the final ProductModal cleanup.

2. Backend tests:
- `python manage.py test products.tests.ProductAssetUploadApiTests products.tests.CustomizableProductsApiTests` passed.

## Commit Scope

Baseline (last committed state before this batch):
- `30836eb`
- Message: `inventory stocks update`

This report documents the current uncommitted change set that is intended for the next commit/push.

## Notes

- This tracking document is intentionally created before committing, so the upcoming commit can include both code changes and documentation of scope.
- Existing unrelated files outside the listed set were not modified as part of this tracking update.
- A previously generated merge migration was intentionally excluded on this branch because its dependency chain does not exist in `mainfeature/design-your-own`.
