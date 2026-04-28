# Sales Analytics API Contract v1

Date: April 16, 2026  
Status: Approved for Implementation  
Scope: Step 1 (Contract) for daily/weekly/monthly/yearly analytics

## Business Objective

The core purpose of this analytics implementation is product viability decision-making, not just reporting.

- Identify products and categories that are worth continuing.
- Detect low-significance products early so production can be reduced or stopped.
- Support cost vs revenue review over daily/weekly/monthly/yearly horizons for operational decisions.

## 1) Endpoint

Method: GET  
Path: /api/admin/analytics/sales/

Auth:

- Requires authenticated admin user.
- Use the same permission pattern as existing admin endpoints: IsAuthenticated + IsAdminUser.

## 2) Query Parameters

Required:

- start_date: ISO date, format YYYY-MM-DD
- end_date: ISO date, format YYYY-MM-DD
- granularity: one of day | week | month | year

Optional:

- compare: boolean (true | false), default false
- timezone: IANA timezone string, default Asia/Manila
- week_start: one of monday | sunday, default monday (phase 1 lock = monday)

Example:

GET /api/admin/analytics/sales/?start_date=2026-03-01&end_date=2026-03-31&granularity=day&compare=true&timezone=Asia/Manila

## 3) Data Inclusion Rules (Phase 1)

- Included order statuses: delivered only.
- Revenue metric: order.total.
- Time anchor for bucketing: delivered_at if present, else created_at.
- Currency: PHP display in frontend, numeric raw values from API.

Rationale:

- delivered status keeps Sales Analytics aligned with realized sales in your current codebase.
- delivered_at fallback avoids dropping legacy records with null delivered_at.

## 4) Validation Rules

- start_date and end_date must parse as valid dates.
- start_date must be <= end_date.
- Maximum date span:
  - day: 366 days
  - week: 3 years
  - month: 5 years
  - year: 10 years
- granularity outside allowed set returns 400.
- invalid timezone returns 400.

Error payload format:

{
  "error": "Human-readable message"
}

This matches existing admin API error style.

## 5) Response Schema

{
  "meta": {
    "request": {
      "start_date": "2026-03-01",
      "end_date": "2026-03-31",
      "granularity": "day",
      "compare": true,
      "timezone": "Asia/Manila",
      "week_start": "monday"
    },
    "period": {
      "label": "Mar 1, 2026 - Mar 31, 2026",
      "bucket_count": 31
    },
    "last_updated": "2026-04-16T03:22:11Z"
  },
  "summary": {
    "orders": 142,
    "revenue": 328450.75,
    "average_order_value": 2313.03
  },
  "series": [
    {
      "period_start": "2026-03-01",
      "period_end": "2026-03-01",
      "label": "Mar 1",
      "orders": 4,
      "revenue": 8450.50,
      "average_order_value": 2112.63
    }
  ],
  "compare": {
    "meta": {
      "start_date": "2026-01-29",
      "end_date": "2026-02-28",
      "label": "Previous period"
    },
    "summary": {
      "orders": 119,
      "revenue": 274992.00,
      "average_order_value": 2310.86
    },
    "series": [
      {
        "period_start": "2026-01-29",
        "period_end": "2026-01-29",
        "label": "Jan 29",
        "orders": 3,
        "revenue": 6220.00,
        "average_order_value": 2073.33
      }
    ],
    "deltas": {
      "orders_pct": 19.3,
      "revenue_pct": 19.4,
      "average_order_value_pct": 0.1
    }
  }
}

## 6) Field Definitions

Meta fields:

- meta.request: echo of validated request.
- meta.period.bucket_count: number of returned buckets in series.
- meta.last_updated: server UTC timestamp of response generation.

Summary fields:

- orders: delivered orders count in selected period.
- revenue: sum(order.total) for delivered orders.
- average_order_value: revenue / orders, 0 if orders = 0.

Series fields:

- period_start, period_end: bucket boundaries in request timezone.
- label: human-readable bucket label.
- orders, revenue, average_order_value: bucket-level metrics.

Compare fields:

- compare is null when compare=false.
- compare.series bucket count should match main series bucket count where possible.

## 7) Empty Data Behavior

- API must return zero-filled buckets for full requested range.
- summary values must return 0, not null.
- compare returns same zero-fill behavior when compare=true.

## 8) HTTP Status Codes

- 200: success
- 400: invalid query params
- 401: unauthenticated
- 403: authenticated but not admin
- 500: unexpected server error

## 9) Performance Contract (v1)

- P95 target for common ranges:
  - day, last 30 days: under 500ms
  - month/year ranges within allowed limits: under 1200ms
- For expensive requests, use short-lived cache keyed by query signature.

## 10) Security And Governance

- Endpoint must not expose per-customer PII in analytics payload.
- Audit logging should capture admin user id, query params, and response status.
- Keep response aggregate-only.

## 11) Compatibility Notes For Current Project

- Current server timezone setting is UTC. Contract requires business timezone conversion during aggregation.
- Existing order model has delivered_at and created_at; v1 uses delivered_at with created_at fallback.
- Existing frontend currently computes many analytics client-side; this endpoint replaces that for Sales Analytics.

## 12) Step 1 Sign-off Checklist

- Contract reviewed by backend + frontend.
- KPI definitions accepted (orders, revenue, AOV).
- Time rules accepted (timezone, week start, compare behavior).
- Error payload convention aligned with existing APIs.

When this checklist is done, Step 2 implementation can start safely.
