# Commit Activity Report: Admin Dashboard Live Analytics and Activities UI

Owner: Guanez  
Date: 2026-03-27  
Category: Feature Delivery (Frontend Admin)

## Summary

Converted admin dashboard analytics/activity areas from mock-driven behavior to live data and added a dedicated System Activities admin page.

## Problems Addressed

1. Recent Activity block used mock entries.
2. No dedicated admin section for full activity history.
3. API activity payload shape did not fully match frontend expected fields.

## Frontend Changes

### API Layer Activity Mapping

File:
- client/src/services/api.ts

What changed:
- Added activity transform normalization to map backend fields consistently:
  - `created_at` -> `timestamp`
  - `user_name`/`user` -> `user`
  - normalized `type` and `status`
- Added/updated admin activity methods:
  - `admin.activities.getAll(...)`
  - `admin.activities.getRecent(...)`

### Dashboard Integration

File:
- client/src/pages/admin/AdminDashboard.tsx

What changed:
- Dashboard fetch now includes real activity data.
- `RecentActivityTable` uses live activities.
- Added navigation action from dashboard card to full activities page.

### System Activities Page

File:
- client/src/pages/admin/AdminSystemActivities.tsx (new)

What changed:
- Added full activity table page in admin panel.
- Added filtering (type/status), search, refresh, and summary metrics.

### Layout Routing

File:
- client/src/pages/admin/AdminLayout.tsx

What changed:
- Added activities route handling and section rendering.
- Wired activities section into admin content switch.

### Recent Activity Component

File:
- client/src/components/admin/RecentActivityTable.tsx

What changed:
- Added optional `onViewAll` callback for dashboard-to-page handoff.

## Suggested Commit Message

feat(admin-ui): add live system activities page and dashboard activity integration

## Commit File List

- client/src/services/api.ts
- client/src/pages/admin/AdminDashboard.tsx
- client/src/pages/admin/AdminLayout.tsx
- client/src/pages/admin/AdminSystemActivities.tsx
- client/src/components/admin/RecentActivityTable.tsx
