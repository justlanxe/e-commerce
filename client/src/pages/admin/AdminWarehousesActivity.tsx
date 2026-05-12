import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, ArrowRightLeft, Download, Package, RefreshCcw } from "lucide-react";
import { Button } from "../../components/ui/button";
import { apiService } from "../../services/api";
import type { Warehouse, WarehouseInventoryMovement } from "../../types/admin";
import AdminSearchFilterBar from "../../components/admin/AdminSearchFilterBar";
import type { FilterRow } from "../../components/admin/AdminSearchFilterBar";
import AdminPagination from "../../components/admin/AdminPagination";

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
  selectedWarehouseId: _selectedWarehouseId,
  onSelectedWarehouseChange: _onSelectedWarehouseChange,
}: AdminWarehousesActivityProps) {
  void _canEditOperatingFlow;
  void _selectedWarehouseId;
  void _onSelectedWarehouseChange;

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [movements, setMovements] = useState<WarehouseInventoryMovement[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [warehouseFilter, setWarehouseFilter] = useState<string>("all");
  const [eventTypeFilter, setEventTypeFilter] = useState<EventTypeFilter>("all");
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>("all");
  const [dateRangeFilter, setDateRangeFilter] = useState<DateRangeFilter>("all");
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
              <div className="flex items-center gap-2 mt-2">
                <Activity className="w-4 h-4 text-muted-foreground" />
                <p className="text-2xl font-bold text-foreground">{totalEvents.toLocaleString()}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Transfer Events</p>
              <div className="flex items-center gap-2 mt-2">
                <ArrowRightLeft className="w-4 h-4 text-blue-500" />
                <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{transferEvents.toLocaleString()}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Restocks</p>
              <div className="flex items-center gap-2 mt-2">
                <Package className="w-4 h-4 text-emerald-500" />
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{restockEvents.toLocaleString()}</p>
              </div>
            </div>
            <div className="bg-card p-5 rounded-lg border">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Issues / Adjustments</p>
              <div className="flex items-center gap-2 mt-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <p className={`text-2xl font-bold ${issueEvents > 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"}`}>{issueEvents.toLocaleString()}</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-card overflow-hidden">
            <AdminSearchFilterBar
              searchQuery={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search reference, warehouse, product, actor…"
              title="Activity Logs"
              titleIcon={<Activity className="w-4 h-4 text-primary" />}
              countLabel={`${filteredLogs.length} log${filteredLogs.length !== 1 ? "s" : ""}`}
              filters={[
                {
                  key: "warehouse",
                  label: "Warehouse",
                  options: warehouseOptions,
                  value: warehouseFilter,
                  onChange: (v) => setWarehouseFilter(v),
                  resetValue: "all",
                },
                {
                  key: "eventType",
                  label: "Event",
                  options: eventTypeOptions,
                  value: eventTypeFilter,
                  onChange: (v) => setEventTypeFilter(v as EventTypeFilter),
                  resetValue: "all",
                },
                {
                  key: "direction",
                  label: "Direction",
                  options: directionOptions,
                  value: directionFilter,
                  onChange: (v) => setDirectionFilter(v as DirectionFilter),
                  resetValue: "all",
                },
                {
                  key: "dateRange",
                  label: "Period",
                  options: dateRangeOptions,
                  value: dateRangeFilter,
                  onChange: (v) => setDateRangeFilter(v as DateRangeFilter),
                  resetValue: "all",
                },
              ] satisfies FilterRow[]}
            />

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

            <AdminPagination
              currentPage={safePage}
              totalPages={totalPages}
              totalItems={filteredLogs.length}
              onPageChange={setPage}
              itemsPerPage={pageSize}
              noun="logs"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
