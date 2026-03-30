# Commit Activity Report: Admin Navigation and Chart Layout Hardening

Owner: Guanez  
Date: 2026-03-27  
Category: UX Refinement + Stability Hardening

## Summary

Improved admin sidebar information architecture and stabilized Sales Analytics chart sizing to prevent runtime width/height warnings.

## Problems Addressed

1. Sidebar menu order lacked priority grouping.
2. Sales chart container produced Recharts width/height warnings under certain resize/layout states.
3. Chart/activity panel alignment needed better stretch behavior.

## Changes

### Sidebar Reorganization

File:
- client/src/components/admin/AdminSidebar.tsx

What changed:
- Reorganized navigation into grouped sections:
  - Core
  - Catalog
  - Community
  - System
- Preserved behavior in collapsed/mobile states.
- Added accessibility titles for utility buttons.

### Sales Chart Sizing Hardening

Files:
- client/src/components/admin/SalesChart.tsx
- client/src/pages/admin/AdminDashboard.tsx

What changed:
- Switched to measured chart rendering with explicit dimensions.
- Added stronger min-size and layout constraints to avoid invalid chart dimensions.
- Improved chart/activity row stretch alignment in dashboard grid.

## Suggested Commit Message

fix(admin-ui): reorganize sidebar and harden sales chart sizing/layout behavior

## Commit File List

- client/src/components/admin/AdminSidebar.tsx
- client/src/components/admin/SalesChart.tsx
- client/src/pages/admin/AdminDashboard.tsx
