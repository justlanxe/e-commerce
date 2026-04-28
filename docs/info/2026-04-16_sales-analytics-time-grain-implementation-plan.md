# Sales Analytics Time-Grain Implementation Plan

Date: April 16, 2026  
Owner: Admin Analytics Team  
Status: Planned

## 1) Goal

Implement daily, weekly, monthly, and yearly sales analytics in a production-safe way, starting with Sales Analytics and designed for reuse across Dashboard and Orders pages.

Primary business outcome: enable product viability decisions (continue, optimize, or stop producing low-significance products) based on trend-aware cost/revenue signals.

## 2) Why This Is The Right Scope

- This is appropriate for ecommerce production because trend interpretation changes by time horizon (daily is volatile, monthly/yearly reveals patterns).
- Start with Sales Analytics for fast delivery and low risk.
- Build shared date-range/granularity infrastructure so Dashboard and Orders can reuse it without rework.

## 3) Current State (From Codebase)

- Admin analytics exists but major calculations are currently client-side.
- Sales data views are derived from fetched orders in React, not a dedicated backend analytics API.
- There is already backend summary logic for delivered sales in warehouse summary endpoints, but not time-grain analytics endpoints.

Implication: We should move aggregation responsibility to backend, then wire the UI to that API.

## 4) Target Outcome

By end of rollout, admin can:

- Select date range presets (Today, Last 7d, Last 30d, This Month, Last Month, This Year, Last Year, Custom).
- Select granularity (day, week, month, year).
- Toggle compare mode (previous equivalent period).
- See consistent KPIs and time-series in Sales Analytics.
- Reuse the same controls and response contract for Dashboard/Orders later.

## 5) KPI And Time Rules (Lock Before Coding)

Define and freeze these rules first:

- Order inclusion status for Sales Analytics: delivered only (phase 1).
- Revenue timestamp: use order created_at for phase 1 (if delivered_at is unavailable); document this explicitly.
- Timezone: store UTC, aggregate and label in business timezone (Asia/Manila unless changed).
- Week start: Monday.
- Comparison rule: previous period with equal length.
- Empty buckets: always return zero-valued buckets so charts do not break.

## 6) Implementation Order (Step-by-Step)

## Step 1 - Analytics Contract (Backend + Frontend agreement)

Deliverables:

- Query params:
  - start_date (ISO date)
  - end_date (ISO date)
  - granularity (day|week|month|year)
  - compare (true|false)
  - timezone (optional, default business timezone)
- Response shape:
  - summary: total_orders, total_revenue, average_order_value
  - series: list of buckets with period_start, period_end, label, orders, revenue
  - compare: optional mirror summary/series for previous period

Acceptance criteria:

- Contract documented in one markdown/API note.
- Frontend types can be generated/implemented without ambiguity.

## Step 2 - Backend Endpoint Skeleton + Validation

Deliverables:

- Add admin analytics endpoint in Django (new view or action under admin analytics area).
- Validate date inputs, date range max window, and allowed granularity values.
- Return clear 400 errors for invalid requests.

Acceptance criteria:

- Endpoint returns 200 for valid requests and deterministic 400 for invalid params.
- Auth and admin permission checks are enforced.

## Step 3 - Backend Aggregation Engine (Day first, then week/month/year)

Deliverables:

- Build bucket-generation helper by granularity in business timezone.
- Aggregate delivered orders into buckets and summary.
- Implement compare period derivation and parallel aggregation.
- Ensure zero-filled buckets for missing periods.

Acceptance criteria:

- Day, week, month, year all produce correct bucket counts and boundaries.
- Compare period mirrors main period bucket count.

## Step 4 - Backend Tests (Critical)

Deliverables:

- Unit tests for:
  - Bucket boundary logic (month-end/year-end/leap year).
  - Week-start logic (Monday).
  - Timezone-sensitive boundaries.
  - Zero-bucket behavior.
- API tests for:
  - Auth/permission.
  - Validation failures.
  - Success response schema.

Acceptance criteria:

- New analytics tests pass in CI/local test run.
- No regressions in existing order/product tests.

## Step 5 - Frontend Shared Filter State

Deliverables:

- Create reusable analytics filter state (hook/context) with:
  - date preset
  - custom range
  - granularity
  - compare toggle
- Keep state serializable for URL sync later.

Acceptance criteria:

- Sales Analytics page can read/write shared filter state without local ad-hoc logic.

## Step 6 - Frontend API Integration + Types

Deliverables:

- Add API client method for sales analytics endpoint.
- Add TypeScript types for request/response contract.
- Replace client-side aggregation logic in Sales Analytics with API response.

Acceptance criteria:

- Sales chart and KPI cards render from backend analytics response only.
- Loading, empty, and error states are handled.

## Step 7 - UI Controls + Compare UX

Deliverables:

- Add global controls in Sales Analytics:
  - range preset dropdown
  - date picker for custom
  - granularity selector
  - compare toggle
- Update chart label formatting by granularity.
- Add compare indicators in summary cards.

Acceptance criteria:

- Controls trigger a single source-of-truth query update.
- User can switch between day/week/month/year and compare without visual breakage.

## Step 8 - Performance + Caching

Deliverables:

- Add DB indexes if needed for order status + created_at.
- Add response caching (short TTL) for repeated admin analytics calls.
- Add protection on maximum date window for day granularity to avoid heavy scans.

Acceptance criteria:

- Endpoint remains responsive under expected admin load.
- No obvious N+1 or full-table scan issues in profiling.

## Step 9 - Observability + Rollout Guardrails

Deliverables:

- Add server logs/metrics for analytics endpoint latency and failure rate.
- Add frontend telemetry event for filter usage and failures.
- Add feature flag if needed for phased rollout.

Acceptance criteria:

- Team can detect performance/error regressions quickly after release.

## Step 10 - Reuse On Dashboard (Phase 2)

Deliverables:

- Reuse same filter + API contract for Dashboard high-level sales widgets.
- Keep endpoint generic enough for Orders analytics extension.

Acceptance criteria:

- Dashboard cards use same KPI definitions as Sales Analytics.

## 7) Recommended 10-Day Execution Plan

## Day 1

- Lock KPI definitions and time rules.
- Write API contract document.

## Day 2

- Implement endpoint skeleton + validation + permissions.
- Commit baseline tests for validation/auth.

## Day 3

- Implement day granularity aggregation.
- Implement day compare period.

## Day 4

- Implement week/month/year aggregation.
- Add zero-fill bucket behavior.

## Day 5

- Add boundary-focused backend tests (DST/leap/month-end/year-end).
- Fix defects from tests.

## Day 6

- Create frontend shared analytics filter state and types.
- Add API client method.

## Day 7

- Integrate Sales Analytics UI to backend response.
- Remove duplicated client-side aggregation where replaced.

## Day 8

- Add compare-mode UI and granularity-aware labels.
- Validate empty/loading/error UX.

## Day 9

- Performance pass (indexes/cache/date-window limits).
- Add endpoint telemetry.

## Day 10

- QA + release checklist.
- Soft launch to admins and monitor logs/metrics.

## 8) File-Level Change Map (Expected)

Likely backend touches:

- server/orders/views.py or server/products/views.py (analytics endpoint location decision)
- server/ecommerce/urls.py (route registration)
- server/orders/tests.py and/or server/products/tests.py (API + aggregation tests)

Likely frontend touches:

- client/src/services/api.ts (new analytics API method)
- client/src/types/admin.ts (analytics response/request types)
- client/src/pages/admin/AdminSalesAnalytics.tsx (replace local aggregation with API)
- client/src/pages/admin/AdminDashboard.tsx (phase 2 reuse)
- client/src/hooks or client/src/context (shared filter state)

## 9) Definition Of Done

Feature is done when all are true:

- Sales Analytics supports day/week/month/year with custom range.
- Compare mode works for each granularity.
- KPI definitions are documented and consistent with endpoint output.
- Backend tests cover time-boundary edge cases.
- Frontend no longer depends on ad-hoc local aggregation for this feature.
- Performance is acceptable and telemetry is in place.

## 10) Risks And Mitigation

- Risk: KPI disputes later.
  - Mitigation: freeze KPI definitions before coding and add examples.
- Risk: timezone/week boundary bugs.
  - Mitigation: boundary tests with explicit fixtures.
- Risk: slow analytics queries on large order tables.
  - Mitigation: index + cache + bounded date windows.
- Risk: inconsistent behavior between pages.
  - Mitigation: shared filter state + shared API contract.

## 11) Immediate Next Action

Start with Step 1 and Step 2 in the same branch:

- Write analytics contract note.
- Scaffold backend endpoint with validation and tests.

This creates a stable foundation before UI changes begin.
