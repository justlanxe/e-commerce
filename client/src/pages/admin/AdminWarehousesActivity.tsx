import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Download, RefreshCcw, RotateCcw, Search } from "lucide-react";
import { Button } from "../../components/ui/button";
import { apiService } from "../../services/api";
import type { Warehouse, WarehouseInventoryMovement } from "../../types/admin";

type DateRangeFilter = "all" | "24h" | "7d" | "30d";
type EventTypeFilter =
  | "all"
  | "purchase_restock"
  | "adjustment"
  | "issue"
  | "transfer_in"
  | "transfer_out";
type DirectionFilter = "all" | "increase" | "decrease" | "neutral";

interface WarehouseActivityLogEntry {
  id: string;
  timestamp: string;
  warehouseId: string;
  warehouseName: string;
  eventType: Exclude<EventTypeFilter, "all">;
  eventLabel: string;
  productLabel: string;
  sku: string;
  quantityDelta: number;
  quantityAfter: number;
  actor: string;
  reference: string;
  notes: string;
  direction: Exclude<DirectionFilter, "all">;
  searchableText: string;
}

interface AdminWarehousesActivityProps {
  canEditOperatingFlow: boolean;
  selectedWarehouseId?: string | null;
  onSelectedWarehouseChange?: (warehouseId: string | null) => void;
}

const eventTypeOptions: Array<{ value: EventTypeFilter; label: string }> = [
  { value: "all", label: "All Event Types" },
  { value: "purchase_restock", label: "Purchases / Restocks" },
  { value: "adjustment", label: "Stock Adjustments" },
  { value: "issue", label: "Stock Issues" },
  { value: "transfer_in", label: "Transfer In" },
  { value: "transfer_out", label: "Transfer Out" },
];

const directionOptions: Array<{ value: DirectionFilter; label: string }> = [
  { value: "all", label: "All Directions" },
  { value: "increase", label: "Increase" },
  { value: "decrease", label: "Decrease" },
  { value: "neutral", label: "No Change" },
];

const dateRangeOptions: Array<{ value: DateRangeFilter; label: string }> = [
  { value: "all", label: "All Time" },
  { value: "24h", label: "Last 24h" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

const getRangeStartDate = (range: DateRangeFilter): Date | null => {
  const now = new Date();

  if (range === "24h") {
    return new Date(now.getTime() - 24 * 60 * 60 * 1000);
  }

  if (range === "7d") {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }

  if (range === "30d") {
    return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }

  return null;
};

const mapMovementEventType = (
  movementType: WarehouseInventoryMovement["movement_type"],
): Exclude<EventTypeFilter, "all"> => {
  if (movementType === "receipt") {
    return "purchase_restock";
  }

  if (movementType === "adjustment") {
    return "adjustment";
  }

  if (movementType === "issue") {
    return "issue";
  }

  if (movementType === "transfer_in") {
    return "transfer_in";
  }

  return "transfer_out";
};

const mapEventLabel = (eventType: Exclude<EventTypeFilter, "all">) => {
  if (eventType === "purchase_restock") {
    return "Purchase / Restock";
  }

  if (eventType === "adjustment") {
    return "Stock Adjustment";
  }

  if (eventType === "issue") {
    return "Stock Issue";
  }

  if (eventType === "transfer_in") {
    return "Transfer In";
  }

  return "Transfer Out";
};

const mapDirection = (quantityDelta: number): Exclude<DirectionFilter, "all"> => {
  if (quantityDelta > 0) {
    return "increase";
  }

  if (quantityDelta < 0) {
    return "decrease";
  }

  return "neutral";
};

const mapMovementToLog = (movement: WarehouseInventoryMovement): WarehouseActivityLogEntry => {
  const eventType = mapMovementEventType(movement.movement_type);
  const reference =
    movement.reference_id
      ? `${movement.reference_type || "ref"}:${movement.reference_id}`
      : movement.reference_type || `MOV-${movement.id}`;

  const searchableText = [
    movement.warehouse_name,
    movement.product_name,
    movement.sku,
    movement.movement_type,
    movement.reference_type,
    movement.reference_id,
    movement.notes,
    movement.performed_by_name,
  ]
    .join(" ")
    .toLowerCase();

  return {
    id: `movement-${movement.id}`,
    timestamp: movement.created_at,
    warehouseId: String(movement.warehouse),
    warehouseName: movement.warehouse_name,
    eventType,
    eventLabel: mapEventLabel(eventType),
    productLabel: movement.product_name || movement.sku || "Unknown item",
    sku: movement.sku || "-",
    quantityDelta: movement.quantity_delta,
    quantityAfter: movement.quantity_after,
    actor: movement.performed_by_name || "System",
    reference,
    notes: movement.notes || "-",
    direction: mapDirection(movement.quantity_delta),
    searchableText,
  };
};

export default function AdminWarehousesActivity({
  canEditOperatingFlow: _canEditOperatingFlow,
  selectedWarehouseId,
  onSelectedWarehouseChange,
}: AdminWarehousesActivityProps) {
  void _canEditOperatingFlow;

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [movements, setMovements] = useState<WarehouseInventoryMovement[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState<string>(selectedWarehouseId || "all");
  const [eventTypeFilter, setEventTypeFilter] = useState<EventTypeFilter>("all");
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>("all");
  const [dateRangeFilter, setDateRangeFilter] = useState<DateRangeFilter>("30d");
  const [page, setPage] = useState(1);

  const loadActivityData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const [warehouseData, movementData] = await Promise.all([
        apiService.admin.warehouses.getAll(),
        apiService.admin.inventory.getMovements(),
      ]);

      setWarehouses(warehouseData);
      setMovements(movementData);
    } catch {
      setError("Failed to load activity logs. Please refresh and try again.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadActivityData();
  }, [loadActivityData]);

  const warehouseOptions = useMemo(() => {
    return [
      { value: "all", label: "All Warehouses" },
      ...warehouses.map((warehouse) => ({
        value: String(warehouse.id),
        label: warehouse.name,
      })),
    ];
  }, [warehouses]);

  const allLogs = useMemo(() => {
    return movements
      .map(mapMovementToLog)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [movements]);

  const filteredLogs = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const rangeStart = getRangeStartDate(dateRangeFilter);

    return allLogs.filter((entry) => {
      if (warehouseFilter !== "all" && entry.warehouseId !== String(warehouseFilter)) {
        return false;
      }

      if (eventTypeFilter !== "all" && entry.eventType !== eventTypeFilter) {
        return false;
      }

      if (directionFilter !== "all" && entry.direction !== directionFilter) {
        return false;
      }

      if (rangeStart && new Date(entry.timestamp).getTime() < rangeStart.getTime()) {
        return false;
      }

      if (normalizedSearch && !entry.searchableText.includes(normalizedSearch)) {
        return false;
      }

      return true;
    });
  }, [allLogs, warehouseFilter, eventTypeFilter, directionFilter, dateRangeFilter, search]);

  useEffect(() => {
    setPage(1);
  }, [warehouseFilter, eventTypeFilter, directionFilter, dateRangeFilter, search]);

  useEffect(() => {
    setWarehouseFilter(selectedWarehouseId || "all");
  }, [selectedWarehouseId]);

  useEffect(() => {
    if (!onSelectedWarehouseChange) {
      return;
    }

    if (warehouseFilter === "all") {
      onSelectedWarehouseChange(null);
      return;
    }

    onSelectedWarehouseChange(warehouseFilter);
  }, [warehouseFilter, onSelectedWarehouseChange]);

  const resetFilters = () => {
    setSearch("");
    setWarehouseFilter("all");
    setEventTypeFilter("all");
    setDirectionFilter("all");
    setDateRangeFilter("30d");
  };

  const handleExportCsv = () => {
    const headers = [
      "Date & Time",
      "Warehouse",
      "Activity Type",
      "Product",
      "SKU",
      "Adjustment Units",
      "Updated Stock",
      "Direction",
      "Updated By",
      "Reference ID",
      "Notes",
    ];

    const rows = filteredLogs.map((entry) => [
      new Date(entry.timestamp).toLocaleString(),
      entry.warehouseName,
      entry.eventLabel,
      entry.productLabel,
      entry.sku,
      entry.quantityDelta,
      entry.quantityAfter,
      entry.direction,
      entry.actor,
      entry.reference,
      entry.notes,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `warehouse-activity-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const totalEvents = allLogs.length;
  const transferEvents = allLogs.filter(
    (entry) => entry.eventType === "transfer_in" || entry.eventType === "transfer_out",
  ).length;
  const restockEvents = allLogs.filter(
    (entry) => entry.eventType === "purchase_restock",
  ).length;
  const issueEvents = allLogs.filter(
    (entry) => entry.eventType === "issue" || entry.eventType === "adjustment",
  ).length;

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = filteredLogs.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const pageEnd =
    filteredLogs.length === 0
      ? 0
      : Math.min(safePage * pageSize, filteredLogs.length);
  const paginatedLogs = filteredLogs.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
                <Activity className="w-6 h-6 text-primary" />
                Warehouse Activity Logs
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Global warehouse ledger across transfers, restocks, adjustments, and issues.
              </p>
            </div>
            <div className="flex items-center gap-2 lg:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={handleExportCsv}
                disabled={isLoading || filteredLogs.length === 0}
              >
                <Download className="w-4 h-4 mr-2" />
                Export CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={loadActivityData}
                disabled={isLoading}
              >
                <RefreshCcw className="w-4 h-4 mr-2" />
                Refresh Logs
              </Button>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Total Events</p>
              <p className="text-2xl font-bold text-foreground mt-2">{totalEvents.toLocaleString()}</p>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Transfer Events</p>
              <p className="text-2xl font-bold text-foreground mt-2">{transferEvents.toLocaleString()}</p>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Restocks</p>
              <p className="text-2xl font-bold text-foreground mt-2">{restockEvents.toLocaleString()}</p>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Issues / Adjustments</p>
              <p className="text-2xl font-bold text-foreground mt-2">{issueEvents.toLocaleString()}</p>
            </div>
          </div>

          <div className="rounded-xl border bg-card overflow-hidden">
            <div className="px-4 py-4 border-b bg-muted/30 space-y-3">
              <div className="flex flex-col xl:flex-row xl:items-center gap-3">
                <div className="relative flex-1 min-w-[260px]">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search reference, warehouse, product, actor"
                    className="w-full pl-9 pr-3 py-2 border border-input rounded-lg bg-background text-sm"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={resetFilters}>
                    <RotateCcw className="w-4 h-4 mr-2" />
                    Reset Filters
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                <select
                  value={warehouseFilter}
                  onChange={(event) => setWarehouseFilter(event.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm"
                  aria-label="Filter logs by warehouse"
                >
                  {warehouseOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <select
                  value={eventTypeFilter}
                  onChange={(event) => setEventTypeFilter(event.target.value as EventTypeFilter)}
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm"
                  aria-label="Filter logs by event type"
                >
                  {eventTypeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <select
                  value={directionFilter}
                  onChange={(event) => setDirectionFilter(event.target.value as DirectionFilter)}
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm"
                  aria-label="Filter logs by quantity direction"
                >
                  {directionOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <select
                  value={dateRangeFilter}
                  onChange={(event) => setDateRangeFilter(event.target.value as DateRangeFilter)}
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm"
                  aria-label="Filter logs by date range"
                >
                  {dateRangeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/20 text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-3 text-left">Date & Time</th>
                    <th className="px-4 py-3 text-left">Warehouse</th>
                    <th className="px-4 py-3 text-left">Activity Type</th>
                    <th className="px-4 py-3 text-left">Product</th>
                    <th className="px-4 py-3 text-left">Adjustment</th>
                    <th className="px-4 py-3 text-left">Updated Stock</th>
                    <th className="px-4 py-3 text-left">Updated By</th>
                    <th className="px-4 py-3 text-left">Reference ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {isLoading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                        Loading activity logs...
                      </td>
                    </tr>
                  ) : paginatedLogs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                        No logs match your current filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedLogs.map((entry) => {
                      const isIncrease = entry.quantityDelta > 0;
                      const isDecrease = entry.quantityDelta < 0;

                      return (
                        <tr key={entry.id} className="hover:bg-muted/20 transition-colors">
                          <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                            {new Date(entry.timestamp).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-foreground">{entry.warehouseName}</td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-full border border-border bg-background px-2 py-1 text-xs font-medium text-foreground">
                              {entry.eventLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-foreground">{entry.productLabel}</p>
                            <p className="text-xs text-muted-foreground mt-1">SKU: {entry.sku}</p>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-semibold ${
                                isIncrease
                                  ? "text-emerald-600"
                                  : isDecrease
                                    ? "text-red-600"
                                    : "text-muted-foreground"
                              }`}
                            >
                              {entry.quantityDelta > 0 ? "+" : ""}
                              {entry.quantityDelta.toLocaleString()} units
                            </span>
                          </td>
                          <td className="px-4 py-3 text-foreground">
                            {entry.quantityAfter.toLocaleString()} units
                          </td>
                          <td className="px-4 py-3 text-foreground">{entry.actor}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{entry.reference}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t bg-muted/10 flex items-center justify-between text-xs">
              <p className="text-muted-foreground">
                Showing {pageStart}-{pageEnd} of {filteredLogs.length} logs
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={safePage <= 1}
                >
                  Prev
                </Button>
                <span className="min-w-[56px] text-center text-muted-foreground">
                  {safePage} / {totalPages}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  disabled={safePage >= totalPages}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
