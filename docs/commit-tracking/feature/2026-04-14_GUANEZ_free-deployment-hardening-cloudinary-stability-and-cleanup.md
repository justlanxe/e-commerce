# Commit Activity Report: Free Deployment Hardening, Cloudinary, Stability, and Cleanup

Owner: Guanez  
Date: 2026-04-14  
Category: Deployment/Production Hardening  
Branch: vercel-render/deployment

## Summary

This report tracks the deployment-focused work completed across April 13-14 to finalize free-tier hosting readiness and resolve post-deploy issues.

Scope includes:
1. Cloudinary migration for hosted media reliability.
2. Timeout/retry and hosted runtime stabilization.
3. Startup/loading and product image rendering hardening.
4. Automated legacy media URL cleanup during deploy.
5. Upload limits/progress UX improvements.
6. Safe branch sync with latest master.

## Branch and Sync Notes

- Active delivery branch: `vercel-render/deployment`.
- Branch was synchronized with `origin/master` and conflict-fixed for type compatibility.

Reference merge commit:
- `2919899` - Merge remote-tracking branch 'origin/master' into vercel-render/deployment

Post-merge stabilization commit:
- `71d1ce8` - Fix Firebase error typing after master merge

## Key Commits (Chronological)

### April 13 - Deployment Foundation

1) `fa5450c`  
Message: `fix(deploy): bump psycopg binary for render runtime`  
Impact: Improved Render runtime compatibility for DB driver layer.

2) `76a356d`  
Message: `refactor(firebase): switch to env-only config for new project`  
Files:
- `client/src/config/firebase.ts`
- `server/ecommerce/firebase.py`  
Impact: Standardized Firebase configuration approach for deployment.

3) `9e4a411`  
Message: `feat(admin): add bulk CSV product image assignment command`  
Files:
- `server/products/management/commands/bulk_assign_product_images.py`  
Impact: Added migration tooling for catalog image corrections.

4) `8634983`  
Message: `feat(images): add automatic Cloudinary sync by product slug`  
Files:
- `server/.env.example`
- `server/products/management/commands/sync_product_images_to_cloudinary.py`
- `server/requirements.txt`  
Impact: Enabled targeted Cloudinary sync flow.

5) `bc37aff`  
Message: `feat(images): add Cloudinary product image sync command`  
Files:
- `server/.env.example`
- `server/products/management/commands/sync_product_images_to_cloudinary.py`
- `server/requirements.txt`  
Impact: Established reusable sync command for migration support.

6) `2e71ff2`  
Message: `chore(images): allow dry-run without Cloudinary auth`  
Impact: Reduced friction for safe preflight migration checks.

7) `57246a0`  
Message: `fix(images): retry DB writes on Neon SSL disconnect`  
Impact: Improved reliability for long migration/write operations.

8) `459a5b7`  
Message: `fix(images): retry DB reads on Neon disconnects`  
Impact: Reduced transient failure rates during sync reads.

### April 14 - Production Hardening and UX Stabilization

9) `69a7729`  
Message: `Route product upload endpoints to Cloudinary`  
Files:
- `server/products/views.py`  
Impact: Shifted core product-related uploads to Cloudinary-backed URLs.

10) `c9031e1`  
Message: `Increase API upload timeout for hosted image uploads`  
Files:
- `client/src/services/api.ts`  
Impact: Reduced hosted upload timeout failures.

11) `0181611`  
Message: `Require Cloudinary for production media uploads`  
Files:
- `server/products/views.py`  
Impact: Removed silent local-media fallback risk in production.

12) `d878e9b`  
Message: `Make Cloudinary config explicit and show upload setup errors`  
Files:
- `client/src/pages/admin/AllCategoriesPage.tsx`
- `server/products/views.py`  
Impact: Faster diagnosis of upload configuration issues.

13) `41102e2`  
Message: `Route profile avatar uploads through Cloudinary`  
Files:
- `client/src/components/ProfileInfo.tsx`
- `server/ecommerce/views.py`  
Impact: Unified avatar and product media behavior for hosted deployment.

14) `b8744aa`  
Message: `Optimize hosted image delivery and timeout resilience`  
Files:
- `client/.env.example`
- `client/src/services/api.ts`
- `render.yaml`
- `server/Procfile`  
Impact: Added delivery optimization and improved hosted request resilience.

15) `171904e`  
Message: `Gate startup loader on backend warmup and hero image preload`  
Files:
- `client/src/App.tsx`  
Impact: Eliminated partial-render feeling during startup.

16) `e5b127a`  
Message: `Fix hero pre-load flash, product gallery image fallback, and page overflow`  
Files:
- `client/src/index.css`
- `client/src/pages/Home.tsx`
- `client/src/pages/Product.tsx`  
Impact: Fixed visual regressions and image fallback edge cases.

17) `bd85b30`  
Message: `Add legacy media URL cleanup command and product image fallback hardening`  
Files:
- `client/src/App.tsx`
- `client/src/pages/Product.tsx`
- `server/products/management/commands/cleanup_legacy_media_urls.py`  
Impact: Added data cleanup tooling and strengthened gallery behavior with mixed legacy data.

18) `c288f82`  
Message: `Run legacy image URL cleanup during Render deploy`  
Files:
- `render.yaml`  
Impact: Automated cleanup for environments without shell access.

19) `92706e2`  
Message: `Enforce 5MB uploads and add upload progress feedback`  
Files:
- `client/src/components/ProfileInfo.tsx`
- `client/src/pages/admin/AllCategoriesPage.tsx`
- `client/src/services/api.ts`
- `server/products/views.py`  
Impact: Enforced upload safety rules and improved user feedback during transfers.

## Functional Outcome by Area

Media Uploads:
- Product/category/variant/avatar uploads now align with Cloudinary-first production behavior.
- Explicit configuration errors replace silent fallbacks.

Resilience and Performance:
- Better timeout handling for hosted uploads and API calls.
- Retry strategy for transient failures and Neon disconnect behavior.
- Cloudinary delivery optimization and startup readiness gating.

Data Cleanup:
- Added command-level remediation for legacy local URLs.
- Deployment automation executes cleanup without manual intervention.

UX Improvements:
- Startup loading appears intentional and complete.
- Product gallery fallback behavior handles legacy edge cases better.
- Upload progress UI now visible for key image flows.

## Validation Notes

Validation checkpoints used during this cycle:
- Frontend production build checks.
- Backend Django check command.
- Hosted API smoke tests for products/media/auth endpoints.
- Manual verification of product page images, homepage loader behavior, and upload feedback.

## Status

This deployment hardening cycle is complete for initial free-tier go-live scope.  
Open follow-up remains in security operations: credential rotation/secret hygiene and local auth credential alignment.
