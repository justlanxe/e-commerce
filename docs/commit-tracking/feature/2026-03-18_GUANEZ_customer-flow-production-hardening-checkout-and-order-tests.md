# Commit Tracking Report: Customer Flow Production Hardening (Checkout + Order Tests)

Owner: Guanez  
Date: 2026-03-18  
Category: Feature Hardening + Quality Assurance  
Area: Checkout Address Payload, Order Safety, Regression Tests, Accessibility

## Summary

This update strengthens customer product flow reliability for production readiness.

Main outcomes:

1. Checkout address payload now maps PH region fields correctly (region and region_code).
2. Verbose checkout debug logs were removed from submit path.
3. Regression tests were added for selected-item checkout and skip-unavailable order behavior.
4. Address serializer validation coverage now includes required region checks.
5. Product quantity input accessibility was improved.

## Problems Addressed

### 1. Checkout address payload could send incorrect region value

`region` was mapped from province text and `region_code` was incomplete for non-NCR paths.

### 2. Production noise risk from checkout debug logs

Verbose logs exposed request payload details during normal checkout processing.

### 3. No automated tests guarding critical customer order paths

Order flow behavior (selected cart items and unavailable-item skipping) had no backend regression safety net.

### 4. Accessibility warning on quantity control

Product quantity input lacked explicit accessible labeling metadata.

## Fixes Applied

### A. Checkout PH Region Mapping Fix

File updated:

- `client/src/pages/Checkout.tsx`

What changed:

- Added region metadata (`regionName`, `regionCode`) to province options.
- Address payload now sends:
  - `region` from mapped PSGC region name.
  - `region_code` from mapped PSGC region code.
- Kept `province_code` behavior NCR-aware.

### B. Checkout Debug Log Cleanup

File updated:

- `client/src/pages/Checkout.tsx`

What changed:

- Removed verbose submit-path debug logs for address payload and success/failure spam.
- Kept centralized error handling behavior intact.

### C. Order Regression Test Coverage

File updated:

- `server/orders/tests.py`

What changed:

- Added `test_create_order_only_processes_selected_cart_items`.
- Added `test_create_order_skips_unavailable_items_but_continues`.
- Added `test_region_is_required_for_create` for address serializer contract.

### D. Product Accessibility Improvement

File updated:

- `client/src/pages/Product.tsx`

What changed:

- Added explicit input metadata (`id`, `aria-label`, `title`) for quantity field.

## Verification Performed

1. Type diagnostics checked for modified frontend files.
2. Backend tests executed:
   - `python manage.py test orders --verbosity 1`
3. Result:
   - All new/updated order tests passed (`OK`).

## Files Changed (This Pass)

- `client/src/pages/Checkout.tsx`
- `server/orders/tests.py`
- `client/src/pages/Product.tsx`

## Notes

- Existing unrelated unstaged changes were present in `server/orders/serializers.py` before this hardening pass and were intentionally left untouched.
- There are still existing lint/style issues in other customer pages (inline styles), which can be handled in a separate UI quality pass.

## Suggested Follow-Up

1. Add frontend E2E checkout test for custom-address creation path.
2. Add API test for invalid PSGC code combinations.
3. Complete customer-page lint cleanup pass (Home/Category/Cart/Product inline styles).
