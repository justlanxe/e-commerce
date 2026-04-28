# Deployment Hardening and Cleanup Summary (April 13-14, 2026)

Owner: Guanez  
Scope: Initial free-hosting deployment completion + production stabilization + cleanup

## TL;DR

From April 13 to April 14, deployment moved from initial hosting setup to a hardened production state.

Main outcomes:
1. Split hosting setup completed and stabilized (Vercel + Render + Neon + Cloudinary).
2. Product and avatar uploads migrated to Cloudinary-first behavior.
3. Image reliability issues fixed end-to-end (legacy URL cleanup + frontend fallback hardening).
4. Hosted runtime resilience improved (timeouts, retries, startup gating, optimized image delivery).
5. Upload UX and safety finalized (5MB limits + upload progress UI).

## Deployment Goal (This Cycle)

The objective was to complete a free-tier production deployment and remove all known blockers that appeared after go-live, especially around:
- media uploads and broken image URLs,
- hosted timeout behavior,
- startup loading consistency,
- branch safety and deployment sync.

## Day-by-Day Timeline

## April 13 - Foundation + Migration Tooling

What was completed:
- Updated backend runtime dependencies for Render compatibility.
- Switched Firebase server config to env-only initialization for cleaner deployment config.
- Added product image migration tooling:
  - CSV-based product image assignment command.
  - Cloudinary sync command with product-slug targeting.
  - Dry-run support and improved resilience for Neon SSL read/write disconnects.

Why it mattered:
- Deployment became less dependent on local/manual media workflows.
- Migration commands made it possible to fix existing image data safely and repeatably.
- Retry logic reduced migration interruptions on free-tier DB/network instability.

## April 14 - Production Stabilization and UX Hardening

What was completed:
- Routed product upload endpoints to Cloudinary.
- Increased hosted upload timeout handling.
- Enforced Cloudinary requirement in production (no silent local media fallback).
- Improved upload configuration error visibility in admin UI.
- Routed profile avatar uploads to Cloudinary.
- Synced deployment branch with latest master safely and resolved merge typing issue.
- Added hosted performance hardening:
  - API retry strategy for transient errors.
  - Cloudinary URL optimization for delivery.
  - Render/Gunicorn tuning updates.
- Reworked startup loading to gate rendering on readiness checks.
- Fixed post-loader visual issues:
  - Hero pre-load flash.
  - Product gallery fallback edge cases.
  - Horizontal overflow/scrollbar issue.
- Added automated cleanup for legacy image URLs:
  - New management command to replace legacy local URLs where possible.
  - Integrated cleanup command into Render deploy pipeline.
- Finalized upload safety/UX:
  - Enforced 5MB upload limits.
  - Added upload progress indicators in key admin/profile flows.

Why it mattered:
- Upload and image rendering behavior now matches production hosting constraints.
- Users see fewer timeouts and broken images.
- Deploys now auto-heal legacy image URL data without manual shell access.
- Startup and page-level UX became consistent across slow hosted cold starts.

## Core Problem -> Fix Map

1. Problem: Upload requests timing out on hosted environment.  
Fix: Increased upload timeout policy and added retry logic for transient failures.

2. Problem: Media URLs falling back to Render local media paths (`/media/...`).  
Fix: Enforced Cloudinary-only behavior for production upload paths.

3. Problem: Avatar uploads failed after media policy tightening.  
Fix: Migrated avatar upload flow to Cloudinary-first logic.

4. Problem: Product pages still showed broken image in mixed-data scenarios.  
Fix: Added frontend fallback hardening and backend legacy URL cleanup command.

5. Problem: Free-tier shell limitations blocked one-time manual cleanup.  
Fix: Wired cleanup command into Render build/deploy flow.

6. Problem: Post-splash UI appeared before required data was ready.  
Fix: Added startup bootstrap gating before app render.

7. Problem: Upload UX lacked confidence and could allow oversized files.  
Fix: Added 5MB server/client checks and progress feedback UI.

## Key Implementation Areas

Frontend:
- API timeout/retry and Cloudinary optimization.
- Startup loading orchestration.
- Product gallery/image fallback resilience.
- Upload error visibility and progress feedback.
- Layout overflow fixes.

Backend:
- Cloudinary-first media upload behavior for product/category/variant/avatar endpoints.
- Production-safe media fallback policy.
- Data cleanup and migration commands for image URL normalization.
- Deploy/build pipeline automation for cleanup execution.

Infrastructure/Deployment:
- Render dependency/runtime tuning.
- Render build command updates for post-migration cleanup.
- Deployment branch synchronization with master updates.

## Validation Snapshot

During this cycle, the following validations were repeatedly used after major changes:
- Frontend build checks (`npm run build`).
- Django checks (`python manage.py check`).
- Hosted API endpoint verification (products, image URLs, auth/profile behavior).
- Visual verification for home/product/loading states.

## Current Status (End of This Cycle)

Deployment readiness:
- Initial free deployment setup: completed.
- Deployment hardening and cleanup pass: completed.

Known follow-up work:
- Final local Firebase admin credential alignment for local auth testing.
- Production credential hygiene actions (key rotation and secret-store refresh) tracked separately as security follow-up.

## Presentation One-Liner

From April 13-14, we took the free-tier deployment from "running with blockers" to "production-hardened": Cloudinary-first uploads, resilient hosted behavior, automatic legacy data cleanup, and stable startup/image UX across the app.
