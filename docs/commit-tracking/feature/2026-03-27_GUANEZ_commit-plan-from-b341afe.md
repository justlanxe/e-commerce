# Local Commit Plan from b341afe

Owner: Guanez  
Date: 2026-03-27  
Base Commit: b341afe9c5b3809c033feb5a8b6bcd2c256e84ee  
Proposed Branch: feature/admin-dashboard-section

## Purpose

This document defines a clean, categorized multi-commit plan for all local modifications after b341afe.

## Important Notes

- Create docs first, then commit in grouped batches.
- `server/.env` is a local environment file and should NOT be committed.
- Suggested workflow: stage by file group, commit, then move to next group.

## Proposed Commit Sequence

1. Backend: activity logging infrastructure
- Doc: 2026-03-27_GUANEZ_admin-activity-logging-backend.md
- Scope: activity model, signals, serializers, admin registration, route wiring.

2. Frontend: admin dashboard live activities and analytics wiring
- Doc: 2026-03-27_GUANEZ_admin-dashboard-live-analytics-and-activities-ui.md
- Scope: live activity API mapping, dashboard integration, system activities page.

3. Frontend: admin navigation organization and chart layout hardening
- Doc: 2026-03-27_GUANEZ_admin-navigation-and-chart-layout-hardening.md
- Scope: grouped sidebar UX, chart sizing/responsive stability.

4. Storefront: category card stock/wishlist behavior fixes
- Doc: docs/commit-tracking/bugfix/2026-03-27_GUANEZ_wishlist-stock-ui-fixes.md
- Scope: unified stock logic, badge placement, wishlist behavior + data hydration.

5. Home theme polish
- Doc: docs/commit-tracking/bugfix/2026-03-27_GUANEZ_UI-home-fix.md
- Scope: home flowing menu/dark-light visual tweaks.

## Recommended Branching

- `feature/admin-dashboard-section`
	- backend activity logging
	- admin dashboard live activities/system activities page
	- admin nav/chart hardening
- `bugfix/wishlist-stock-ui`
	- category stock/wishlist behavior and wishlist metadata hydration
- `bugfix/home-hero-theme-polish`
	- home hero flowing menu theme/border polish

## Safe Workflow (Remote-First)

1. Fetch latest remote first: `git fetch origin`.
2. Create each branch from `origin/master` (not local `master`).
3. Stage/commit only that branch scope.
4. Push branch immediately after each commit set.
5. Keep `server/.env` out of all commits.

## File Exclusion Reminder

Do not include in commits:
- server/.env
