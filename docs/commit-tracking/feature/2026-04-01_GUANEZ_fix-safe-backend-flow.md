# Commit Activity Report: Review Guardrails + Warehouse DB Flow + Seed Reconciliation

Owner: Guanez  
Date: 2026-04-01  
Category: Backend/API + Admin Frontend + Data Migration/Seed Reliability  
Branch: master (working tree, not committed yet)

## Summary

This document tracks all implementation work completed after the last local commit, before creating new commits.

Primary outcomes:
1. Fixed review failures when ordered products were deleted.
2. Implemented warehouse and warehouse inventory as database-backed backend domain + APIs.
3. Switched Admin Warehouses UI from mock data to API data, including create/delete/edit/update flows.
4. Added robust seed/migration reconciliation so dependency order is safe: categories -> warehouse -> products -> inventory.

## Important Repo Context

1. Team member already merged work into master.
2. Current workspace is intentionally left uncommitted.
3. This report is for commit-tracking only (no commit done by agent).

## Problems Addressed

1. Review creation could crash/fail when order items referenced deleted products.
2. Admin warehouse screen depended on mock data instead of production DB/API flows.
3. Warehouse endpoints could 500 on environments where latest migrations were not yet applied.
4. Seeded product catalog and warehouse/inventory seeding could drift or fail dependency assumptions across environments.

## Commit Breakdown (Suggested Split)

### Commit 1: Review Deleted-Product Guardrails (Backend + UI)

Files:
- client/src/components/OrderDetails.tsx
- client/src/components/OrderTabs.tsx
- client/src/components/ReviewModal.tsx
- server/reviews/serializers.py
- server/reviews/views.py
- server/reviews/tests.py

What changed:
- Backend review validation now blocks deleted-product order items with friendly 400 responses.
- Reviewable items endpoint excludes order items with null product.
- UI review actions now hide/disable unavailable review paths and show clear messaging.
- Added backend regression tests for deleted-product review behavior.

Suggested commit message:
- fix(reviews): block deleted-product review attempts and harden reviewable item flow

### Commit 2: Warehouse Domain + Admin APIs (Database-Driven)

Files:
- server/products/models.py
- server/products/warehouse_serializers.py
- server/products/views.py
- server/products/admin.py
- server/ecommerce/urls.py
- server/products/migrations/0025_warehouse_warehouseinventory.py
- server/products/tests.py

What changed:
- Added Warehouse and WarehouseInventory models with validation, computed values, indexes, constraints.
- Added admin-only CRUD APIs for warehouses and inventory.
- Added transfer action for inventory movement between warehouses.
- Ensured create/update endpoints return read serializer payloads (with id/computed fields).
- Added/updated API tests for warehouse and inventory flows.

Suggested commit message:
- feat(warehouse): add warehouse and inventory models with admin CRUD/transfer APIs

### Commit 3: Admin Warehouse UI API Wiring (Load/Create/Delete/Edit)

Files:
- client/src/pages/admin/AdminWarehouses.tsx
- client/src/services/api.ts
- client/src/types/admin.ts

What changed:
- Replaced mock initialization with API-backed data loading.
- Wired create/delete for warehouses and inventory to backend APIs.
- Added edit/update flow support with mode-aware modal behavior and submit states.
- Added warehouse type mapping in frontend type/transform layer for accurate edit prefill.
- Added basic view summaries for warehouse and inventory rows.

Suggested commit message:
- feat(admin-warehouses): switch to API-backed CRUD with edit-mode support

### Commit 4: Seed Dependency Reconciliation and Idempotent Seeding

Files:
- server/products/migrations/0026_seed_default_warehouse_inventory.py
- server/products/migrations/0027_reconcile_seed_dependencies.py

What changed:
- Added seeded inventory generation for default seeded products.
- Reused existing warehouse when present; created fallback only when missing.
- Added reconciliation migration to enforce seed dependency order at data level:
  - categories -> warehouse -> products -> inventory
- Made seeding idempotent (safe re-runs, update_or_create/get_or_create behavior).
- Added stale-seed cleanup for removed seed keys.

Suggested commit message:
- chore(seeds): reconcile category-warehouse-product-inventory seed dependencies

## Validation Performed

1. python manage.py check
- Passed (no issues).

2. python manage.py migrate
- Applied products.0025_warehouse_warehouseinventory
- Applied products.0026_seed_default_warehouse_inventory
- Applied products.0027_reconcile_seed_dependencies

3. python manage.py test reviews.tests.ReviewDeletedProductHandlingTests products.tests.WarehouseInventoryApiTests
- Passed.

4. npm run build (client)
- Passed.

## Migration/Runtime Notes

1. If environment throws no such table products_warehouse/products_warehouseinventory, run:
- python manage.py migrate

2. Warehouse/inventory list consumers must handle paginated and non-paginated response shapes.

3. Keep historical migrations immutable; use forward reconciliation migrations for ordering fixes.

## Out-of-Scope Working Tree Changes (Do Not Mix in Same Commit)

There are large untracked product asset files under:
- KST Products/

Recommendation:
1. Exclude or commit these separately from the backend/frontend/migration work above.
2. Keep code/migration commits focused to simplify review and rollback.

## Final File List (Tracked Scope)

- client/src/components/OrderDetails.tsx
- client/src/components/OrderTabs.tsx
- client/src/components/ReviewModal.tsx
- client/src/pages/admin/AdminWarehouses.tsx
- client/src/services/api.ts
- client/src/types/admin.ts
- server/ecommerce/urls.py
- server/products/admin.py
- server/products/models.py
- server/products/tests.py
- server/products/views.py
- server/products/warehouse_serializers.py
- server/products/migrations/0025_warehouse_warehouseinventory.py
- server/products/migrations/0026_seed_default_warehouse_inventory.py
- server/products/migrations/0027_reconcile_seed_dependencies.py
- server/reviews/serializers.py
- server/reviews/tests.py
- server/reviews/views.py

## Next-Step Recommendation (When You Are Ready To Commit)

1. Stage and commit by the four suggested commit groups above.
2. Keep KST Products/ assets as a separate commit or separate PR.
3. Rebase or merge latest master before pushing, then run migrate + targeted tests once more.
