# Commit Activity Report: Auth Phone Enforcement + PH Format Consistency

Owner: Guanez  
Date: 2026-04-10  
Category: Frontend Auth/Profile/Checkout + Backend Validation + UX Consistency  
Branch: master

## Summary

This document tracks all working-tree changes made after commit `8625418` (`preview images and 3d backend flow updates`) and before the next commit/push.

Primary outcomes:
1. Enforced required phone completion as a real guarded flow (not only UI) for authenticated non-admin users.
2. Reworked Google sign-in phone completion into the Login page flow and removed the separate route/page.
3. Standardized phone handling to Philippine format behavior (`+63` auto-formatting) across auth/profile/admin/checkout inputs.
4. Added profile edit support for primary phone number with validation.
5. Updated checkout to auto-populate phone and name with profile-first priority and consistent formatting/validation.
6. Hardened backend phone validation for profile and admin update paths to PH `+63` format.

## Key Changes

### Frontend

Files:
- client/src/lib/phoneValidation.ts
- client/src/components/ProtectedRoute.tsx
- client/src/pages/Login.tsx
- client/src/pages/Signup.tsx
- client/src/components/ProfileInfo.tsx
- client/src/components/admin/UserModal.tsx
- client/src/pages/Checkout.tsx
- client/src/context/AuthContext.tsx
- client/src/services/api.ts
- client/src/pages/Editor.tsx

What changed:
- Added shared phone validation/normalization helpers and PH-format helpers in `phoneValidation.ts`.
- Enforced phone completion in `ProtectedRoute` for non-admin authenticated users by checking profile phone completeness.
- Login flow:
  - Uses inline phone completion step for Google sign-in when phone is missing/invalid.
  - Added strict cancellation behavior (sign out).
  - Removed right-side overlay pattern and kept consistent left-panel UX.
  - Applied PH formatting and validation to phone inputs.
- Signup flow:
  - Uses shared phone validators/sanitizers.
  - Applied PH formatting and validation to phone inputs.
- Profile page:
  - Added primary phone display in profile section.
  - Added primary phone edit input with validation in Edit Profile modal.
  - Saves `phone_number` during profile updates.
- Admin user modal:
  - Added PH phone sanitization/formatting/validation for Edit User phone input.
- Checkout:
  - Unified billing phone input format/validation to PH behavior.
  - Auto-populates phone from primary profile first, then saved/default address fallback.
  - Auto-populates first/last name from profile first (then display name/address fallback).
- API typing/context:
  - Extended profile update payload support for phone fields and signup phone persistence.
- Minor editor file carry-over change included in this batch (`Editor.tsx`).

### Backend

Files:
- server/ecommerce/views.py

What changed:
- Updated profile PATCH phone validation to require PH format (`+63` + 10 digits).
- Updated admin user update endpoint phone validation to require PH format.

## Validation Performed

1. Frontend build:
- `npm run build` in `client` passed after final changes.

2. Backend checks:
- `python manage.py check` in `server` passed after validation updates.

## Commit Scope

Baseline (last committed state before this batch):
- `8625418`
- Message: `preview images and 3d backend flow updates`

This report documents the current uncommitted change set intended for the next commit/push.

## Notes

- User requested that `docs/info` not be included in commit staging for this push.
- This tracking doc is included in the commit as commit-scope documentation.
