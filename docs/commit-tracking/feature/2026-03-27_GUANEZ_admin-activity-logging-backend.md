# Commit Activity Report: Admin Activity Logging Backend

Owner: Guanez  
Date: 2026-03-27  
Category: Feature Delivery (Backend)

## Summary

Implemented backend infrastructure for persistent system/admin activity logs, with automatic order event capture and admin-facing read APIs.

## Problems Addressed

1. Dashboard activity feed relied on mock data.
2. No persistent server-side activity history existed.
3. No API endpoint available for admin to query recent/system activities.

## Backend Changes

### Data Model and Migration

Files:
- server/orders/models.py
- server/orders/migrations/0007_activity.py

What changed:
- Added `Activity` model with fields:
  - `type` (order/product/user/system)
  - `action`
  - `message`
  - `status` (success/warning/error/info)
  - `user` (nullable FK)
  - `target_type`, `target_id`
  - `created_at`
- Added indexes for type/status/user/time.
- Added migration to create activity table.

### Signals and App Registration

Files:
- server/orders/signals.py
- server/orders/apps.py

What changed:
- Added order signal handlers:
  - order created -> activity entry
  - order status changed -> activity entry
- Added signal registration in app `ready()`.
- Added helper `log_activity(...)` for manual logging.

### API Serialization and Views

Files:
- server/orders/serializers.py
- server/orders/views.py
- server/ecommerce/urls.py

What changed:
- Added `ActivitySerializer` with user display helpers.
- Added `ActivityViewSet` (admin-only, read-only).
- Added filtering/search support and `recent` action.
- Registered `/api/activities/` route via router.

### Admin Site Integration

Files:
- server/orders/admin.py

What changed:
- Registered `Activity` in Django admin for inspection/debugging.

## Actor Attribution Fix

Files:
- server/orders/views.py
- server/orders/signals.py

What changed:
- Passed acting admin user into order status updates.
- Signals now use `_activity_user` when present so status changes display correct actor (not always System).

## Suggested Commit Message

feat(admin-backend): add activity logging model, signals, and admin activity APIs

## Commit File List

- server/orders/models.py
- server/orders/migrations/0007_activity.py
- server/orders/signals.py
- server/orders/apps.py
- server/orders/serializers.py
- server/orders/views.py
- server/orders/admin.py
- server/ecommerce/urls.py
