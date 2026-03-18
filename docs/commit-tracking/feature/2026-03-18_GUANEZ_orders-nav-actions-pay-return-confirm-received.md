# Commit Tracking Report: Orders Nav Actions (Pay Now, Request Return, Confirm Received)

Owner: Guanez  
Date: 2026-03-18  
Category: Feature Enhancement + Flow Completion  
Area: Customer Orders, Order Details, Order Status Actions, Backend API

## Summary

This update makes customer order action buttons functional and backed by real API behavior.

Main outcomes:

1. `Pay Now` now executes backend logic and moves payable orders to `paid`.
2. `Request Return/Refund` now executes backend logic for delivered orders and moves to `refunded`.
3. `Confirm Received` / `Order Received` now executes backend logic and marks shipped orders as `delivered`.
4. Redundant back arrow in Order Details header was removed (X close remains as primary exit action).
5. Order action flow now has backend regression tests covering success and rejection paths.

## Problems Addressed

### 1. Orders nav action buttons were UI-only

Buttons in order list/details did not call any backend endpoints, so clicks appeared to do nothing.

### 2. Missing receive-confirmation flow

There was no customer endpoint to confirm a shipped order as received.

### 3. Redundant navigation control in modal

Order Details showed a back arrow while already having a close (`X`) control.

## Fixes Applied

### A. Backend Order Action Endpoints

File updated:

- `server/orders/views.py`

What changed:

- Added `POST /api/orders/{id}/pay-now/`
  - Allowed statuses: `pending`, `confirmed`
  - Updates order to `paid`
  - Sets `paid_at`
  - Optionally stores `payment_method` and `payment_id`
- Added `POST /api/orders/{id}/request-return/`
  - Allowed status: `delivered`
  - Updates order to `refunded` (current status model fallback)
  - Appends optional reason to `customer_notes`
- Added `POST /api/orders/{id}/confirm-received/`
  - Allowed status: `shipped`
  - Updates order to `delivered`
  - Sets `delivered_at`
  - Returns current order safely if already delivered

### B. Frontend API Integration

File updated:

- `client/src/services/api.ts`

What changed:

- Added `payOrderNow(orderId, payload)`
- Added `requestOrderReturn(orderId, payload)`
- Added `confirmOrderReceived(orderId)`

### C. Orders List Button Wiring

File updated:

- `client/src/components/OrderTabs.tsx`

What changed:

- `Pay Now` now calls `payOrderNow` and refreshes order list.
- `Confirm Received` now calls `confirmOrderReceived` and refreshes order list.
- `Request Return` now calls `requestOrderReturn` for delivered/completed entries.
- Added per-order action loading state and success/error toasts.

### D. Order Details Modal Wiring + UX Cleanup

File updated:

- `client/src/components/OrderDetails.tsx`

What changed:

- `Order Received` now calls `confirmOrderReceived`.
- `Pay Now` now calls `payOrderNow`.
- Support card action now triggers `requestOrderReturn` (guarded by delivered/completed status).
- Removed redundant back arrow icon from modal header; close (`X`) remains.

### E. Regression Tests

File updated:

- `server/orders/tests.py`

What changed:

- Added success/rejection tests for:
  - `pay-now`
  - `request-return`
  - `confirm-received`
- Test suite now protects critical customer order-action transitions.

## Customer-Facing Result

1. Clicking order action buttons now produces real outcomes and status movement.
2. Users can reliably complete the final order lifecycle transitions in-app.
3. Order details modal is cleaner and less redundant.

## Verification Performed

1. Executed backend tests:
   - `python manage.py test orders --verbosity 1`
2. Result:
   - All order tests passed (`9 tests`, `OK`).

## Files Changed (This Scope)

- `server/orders/views.py`
- `server/orders/tests.py`
- `client/src/services/api.ts`
- `client/src/components/OrderTabs.tsx`
- `client/src/components/OrderDetails.tsx`

## Notes

- Delivery route map/path in Order Details remains simulation UI for now by decision.
- Recommended future step: backend tracking timeline endpoint for real delivery event history.
