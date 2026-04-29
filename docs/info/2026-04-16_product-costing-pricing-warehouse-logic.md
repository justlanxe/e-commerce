# Product Costing, Pricing, and Warehouse Logic (Implemented)

Date: April 16, 2026  
Status: Implemented (Backend + Tests)

## Why this was added

Sales trend analytics alone is not enough for product decisions.
To decide if a product should continue, be repriced, or be discontinued, we need:

- product cost visibility,
- margin guardrails on price updates,
- correct weighted costing when inventory moves between warehouses.

## What is now implemented

## 1) Product Costing Snapshot API

Endpoint:

- GET /api/products/{product_id}/costing/

Returns:

- current_base_price
- weighted_unit_cost (from active inventory)
- unit_margin
- unit_margin_pct_of_price
- inventory totals (quantity/available/value)
- delivered sales totals (units/revenue/cogs/gross margin)
- delivered items missing COGS snapshots
- viability_signal: insufficient_data | at_risk | watch | healthy

Use this endpoint when deciding:

- is this product profitable enough,
- should we adjust price,
- should we continue production.

## 2) Margin-Safe Product Price Update API

Endpoint:

- POST /api/products/{product_id}/update-pricing/

Payload:

- new_base_price (or base_price)
- minimum_margin_pct (optional, default 0)
- reason (optional)

Behavior:

- Calculates weighted_unit_cost from current active inventory.
- Calculates minimum_allowed_price based on minimum_margin_pct.
- Rejects update if new price is below guardrail.
- Updates product.base_price only when valid.

Example rule:

- weighted_unit_cost = 100
- minimum_margin_pct = 10
- minimum_allowed_price = 110
- new_base_price = 105 -> rejected
- new_base_price = 130 -> accepted

## 3) Warehouse Transfer Costing Improvement

Endpoint used:

- POST /api/warehouse-inventory/{inventory_id}/transfer/

Improvement:

- Transfer-in to an existing target inventory row now recalculates target unit_cost using weighted average.
- This keeps destination warehouse cost realistic after mixed-cost receipts/transfers.

Formula used:

- new_target_cost = (existing_qty * existing_cost + incoming_qty * incoming_cost) / (existing_qty + incoming_qty)

## How these pieces connect

1. Warehouses maintain inventory and unit_cost.
2. Transfers and receipts keep costs updated with weighted average logic.
3. Delivered orders with COGS snapshots produce realized margin history.
4. Product costing snapshot combines inventory + delivered COGS + revenue.
5. Price updates can be enforced against current cost floor.
6. Together, these support continue/optimize/stop product decisions.

## Important practical notes

- Costing accuracy depends on COGS snapshot completeness in OrderItem.
- Monitor `items_without_cogs` in costing response; high values reduce confidence.
- Guardrails should be tuned by category (for example low margin vs premium products).

## Implemented files

- server/products/views.py
  - ProductViewSet.costing
  - ProductViewSet.update_pricing
  - weighted cost recalculation during warehouse transfer
- server/products/tests.py
  - ProductCostingAndPricingApiTests
  - transfer weighted-cost test in WarehouseInventoryApiTests

## Recommended next extensions

1. Add product viability ranking endpoint (top/bottom by margin % and sell-through).
2. Add category-level costing rollups.
3. Add audit trail for pricing updates (who changed, when, reason).
4. Surface costing snapshot directly in Admin product edit screen.
