# Commit Activity Report: Branch Recovery, Firebase Realignment, and Master Backport

Owner: Guanez  
Date: 2026-04-15  
Category: Branch Management + Firebase Config Safety + Targeted Backport

## Summary

This report tracks the work done after deployment hardening to:
1. finalize pending branch work,
2. protect local env/secret workflow,
3. and backport one specific frontend fix from deployment into master.

## Branch Actions

## Deployment branch (`vercel-render/deployment`)

- Restored pending stashed work.
- Kept docs untracked as local-only artifacts.
- Committed and pushed non-doc pending changes.

Commit:
- `21facbd` - fix(auth): relax invalid bearer handling and add product image template

## Master branch (`master`)

- Re-established Firebase migration state on master.
- Applied secret-safety hardening (untrack env files, strengthen ignore behavior, update examples).
- Performed safe sync checks with `origin/master` while preserving local env values.
- Cherry-picked targeted UI fix from deployment.

Commits:
- `5ee0b2d` - firebase: migrate master to new env-based project config safely
- `3b673fe` - chore(firebase): align project examples and untrack local env secrets
- `f1967c1` - Fix hero pre-load flash, product gallery image fallback, and page overflow (cherry-picked from deployment `e5b127a`)

## Notable Technical Decisions

1. Use targeted cherry-pick instead of branch merge
- Prevented importing unrelated deployment commits into master.
- Applied only the requested fix scope (`index.css`, `Home.tsx`, `Product.tsx`).

2. Keep docs local-only during code commits
- Followed requested workflow: docs remained untracked and excluded from deployment code commit.

3. Preserve env files as local secrets
- Removed tracked `.env` files from version control while preserving them on disk.
- Updated `.env.example` files as canonical committed reference.

4. Verify env persistence with hashes
- Computed SHA-256 before and after master sync to prove no local secret loss.

## Files/Areas Affected (High Level)

- Firebase/Env safety
  - `.gitignore`
  - `client/.env.example`
  - `server/.env.example`
  - untracked local `client/.env` and `server/.env`

- Backported frontend stability fix
  - `client/src/index.css`
  - `client/src/pages/Home.tsx`
  - `client/src/pages/Product.tsx`

- Deployment completion commit scope
  - `server/ecommerce/middleware.py`
  - `server/product-image-template.csv`

## Outcome

- Deployment branch has no pending code leftovers from the recovered stash path.
- Master contains the required Firebase realignment commits plus the requested backported UI fix.
- Local env secrets are preserved and no longer part of tracked repository state.
