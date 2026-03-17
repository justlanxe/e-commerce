# Commit Tracking Report: Checkout Form Validation + PSGC-Dependent Address Flow

Owner: Guanez  
Date: 2026-03-17  
Category: Feature Enhancement + UX Improvement  
Area: Checkout, Address Validation, PSGC Integration, Order Placement

## Summary

This report documents the checkout hardening and UX improvements completed today.

Main outcomes:

1. Checkout form validation was tightened for PH-specific data consistency.
2. Name and phone inputs were restricted at typing level (not only on submit).
3. Province and city were moved to dependent PSGC-backed dropdown behavior.
4. Barangay handling was upgraded from free text to dependent dropdown based on selected city.
5. Checkout now supports saved-vs-custom address mode, so users can choose from multiple saved addresses or enter a new one inline.
6. Saved billing address UI was refined (compact dropdown labels + dedicated preview card + aligned action controls).
7. Address field semantics were clarified to street/house details only, with separate structured PSGC components.
8. Checkout address creation flow was debugged and adjusted to satisfy backend validation requirements.
9. Address payload now includes `province_code`, `city_code`, and `barangay_code` for clean PH address normalization.

## Problems Addressed

### 1. Inconsistent checkout data input format

Phone/name validation was too loose, allowing inconsistent values and increasing risk of invalid shipping records.

### 2. Province-city UX was incomplete

City selection needed to be tightly linked to selected province to avoid invalid combinations.

### 3. Address creation failed during checkout fallback flow

When no saved address existed, checkout tried to create one on submit, but API returned `400 Bad Request`.

### 4. Backend validation mismatch (`label`, `barangay`)

Console diagnostics showed address create failures with errors on `label` and `barangay`.

### 5. Multi-address checkout UX gap

Checkout prefilled only default address and lacked a clear way for users with multiple saved addresses to select the right one.

### 6. Saved address controls and readability issues

Saved address dropdown text was too long and action controls needed better alignment/placement for easier scanning.

## Root Causes

1. Checkout form relied partially on post-submit validation rather than input-time restrictions.
2. City options were initially maintained as static/manual values instead of fully code-aware PSGC options.
3. Auto-created address payload used a non-accepted `label` value and missing/empty required fields.
4. Barangay was not originally captured with dependent PSGC code mapping.
5. Checkout address mode design did not initially separate "use saved address" versus "enter custom address" behavior.
6. Dropdown information density and control placement created unnecessary friction in the billing section.

## Fixes Applied

### A. Input Validation Hardening (Typing + Submit)

File updated:

- `client/src/pages/Checkout.tsx`

What changed:

- Enforced phone input as digits-only with 11-digit PH local format (`09XXXXXXXXX`).
- Enforced name input to prevent numeric characters while typing.
- Added strict validation messages for phone, names, province, city, barangay, and ZIP code.
- Kept UI phone display in local format while still normalizing for backend where needed.

### B. PSGC Province and City Dependency

File updated:

- `client/src/pages/Checkout.tsx`

What changed:

- Provinces are loaded dynamically from PSGC API.
- City options are loaded based on selected province (including NCR handling).
- City is reset automatically when province changes.
- City validation now ensures it belongs to selected province options.

### C. Barangay Dependency (Best-Practice PH Flow)

File updated:

- `client/src/pages/Checkout.tsx`

What changed:

- Converted barangay from free text to dropdown.
- Barangay list now loads from PSGC based on selected city.
- Barangay dropdown is disabled until city is selected.
- Barangay is reset when city/province changes.
- Barangay validation ensures selected value belongs to city options.

### D. Address Creation Fallback During Checkout

File updated:

- `client/src/pages/Checkout.tsx`

What changed:

- Preserved checkout fallback behavior to create address if user has no saved default address.
- Updated payload to align with backend expectations:
  - `label` uses accepted value (`home`)
  - `barangay` required and passed
  - `province_code`, `city_code`, `barangay_code` derived from PSGC selections
- Added targeted debug logs during troubleshooting to expose backend error response details.

### E. Error Messaging and Diagnostics

File updated:

- `client/src/pages/Checkout.tsx`

What changed:

- Improved error extraction from API responses so field-level address errors can surface clearly.
- Added development logs for address payload and response to accelerate validation mismatch debugging.

### F. Saved vs Custom Billing Address Flow

File updated:

- `client/src/pages/Checkout.tsx`

What changed:

- Added checkout address mode:
  - `saved` mode: place order using selected saved address ID.
  - `custom` mode: use form input and create address from checkout.
- Added saved address dropdown support for multiple addresses.
- Added address mode action controls:
  - `Use Saved Address`
  - `Use Custom Address`
- Ensured mode switching rehydrates billing data correctly when reselecting saved addresses.

### G. Saved Address UI Readability + Alignment Refinements

File updated:

- `client/src/pages/Checkout.tsx`

What changed:

- Saved dropdown labels were compacted to shorter summaries (`Label - City, Province`, with default marker).
- Added separate selected-address preview card (recipient, phone, full address) to preserve detail without overcrowding dropdown options.
- Refined control alignment to match the same two-column grid rhythm as the rest of billing fields.
- Updated control spacing so both mode buttons have equal width and fill their side consistently.

### H. Address Information Gathering Clarification

File updated:

- `client/src/pages/Checkout.tsx`

What changed:

- Reframed address input label to street-level semantics (`Street Address / House No.`).
- Added helper text clarifying that barangay/city/province/ZIP are selected separately.
- Added explicit validation messaging for missing street-level address details.
- Added custom address label selector (`Home/Work/Office/Other`) so labels are user-selected instead of being auto-assigned.

## Customer-Facing Result

1. Checkout form now enforces cleaner PH data formats before submission.
2. Province -> city -> barangay selection is guided and dependent, reducing invalid address combinations.
3. Users with multiple saved addresses can quickly choose the correct billing/shipping address in checkout.
4. Users can switch to custom entry without leaving checkout, then save with explicit address labeling.
5. Saved address UI is easier to scan and less overwhelming while preserving full detail context.
6. Users without pre-saved addresses can continue checkout through auto-created shipping address flow.
7. Address data consistency is improved for downstream shipping and order management.

## Files Changed (High-Level)

Frontend:

- `client/src/pages/Checkout.tsx`

## Verification Performed

1. Type diagnostics for checkout file were checked after each patch cycle (`No errors found` for modified file).
2. Runtime console traces were used to identify backend validation failures (`label`, `barangay`) and verify root-cause fields.
3. Payload mapping was aligned with PSGC dropdown selections for province/city/barangay codes.
4. Saved/custom address mode behavior was manually validated for selection, switching, and control alignment UX.

## Notes For Commit / Branching

Suggested commit scope label:

`checkout: ph validation + psgc province-city-barangay dependent flow`

Additional continuation scope label:

`checkout: saved-vs-custom address selector + billing info UX refinements`

Branch note:

- Continue using the same active feature stream (`feature/customer-product-flow`) because this is continuation checkout hardening work within the same customer flow scope.

## Follow-Up (Optional)

1. Remove or gate verbose checkout debug logs for production builds.
2. Add backend-side validation tests for address create payload from checkout fallback flow.
3. Add E2E test for no-saved-address checkout path:
   - fill form
   - select province/city/barangay
   - place order
   - verify address create + order create success.
