import { useMemo, useState, useRef, useCallback } from "react";
import {
  Search,
  Eye,
  Pencil,
  Trash2,
  Package,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  PackagePlus,
  AlertTriangle,
  Tag,
  X,
  Filter,
  Boxes,
  TrendingUp,
} from "lucide-react";
import { Button } from "../ui/button";
import type { InventoryItem, Warehouse } from "../../types/admin";
import type { Product } from "../../types/admin";

type InventoryEconomicsEntry = {
  item: InventoryItem;
  linkedProduct: Product | null;
  sellingPrice: number | null;
  unitMargin: number | null;
  marginPct: number | null;
};

interface WarehouseInventoryPanelProps {
  selectedWarehouse: Warehouse;
  isSelectedWarehouseFlowSource: boolean;
  flowSourceWarehouse: Warehouse | null;
  transferDestinationOptions: Warehouse[];
  filteredEconomics: InventoryEconomicsEntry[];
  paginatedEconomics: InventoryEconomicsEntry[];
  selectedInventory: InventoryItem | null;
  selectedInventoryWithEconomics: InventoryEconomicsEntry | null;
  pageStart: number;
  pageEnd: number;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  search: string;
  onSearchChange: (search: string) => void;
  actionTab: "stock" | "transfer" | "edit";
  onActionTabChange: (tab: "stock" | "transfer" | "edit") => void;
  onSaveItemEdit: (itemId: string, patch: {
    sku: string;
    reorder_point: number;
    max_stock: number;
    unit_cost: number;
    supplier: string;
    category: string;
  }) => Promise<void>;
  movementType: "restock" | "adjustment";
  onMovementTypeChange: (type: "restock" | "adjustment") => void;
  movementQuantity: string;
  onMovementQuantityChange: (qty: string) => void;
  movementCost: string;
  onMovementCostChange: (cost: string) => void;
  actionNotes: string;
  onActionNotesChange: (notes: string) => void;
  isActionSubmitting: boolean;
  onSaveMovement: () => void;
  transferDestinationId: string;
  onTransferDestinationIdChange: (id: string) => void;
  transferQuantity: string;
  onTransferQuantityChange: (qty: string) => void;
  transferReasonCode: string;
  onTransferReasonCodeChange: (code: string) => void;
  transferNotes: string;
  onTransferNotesChange: (notes: string) => void;
  isTransferSubmitting: boolean;
  onCreateTransfer: (submitAfterCreate: boolean) => void;
  onSelectItem: (item: InventoryItem) => void;
  onViewDetails: (item: InventoryItem) => void;
  onDeleteItem: (itemId: string) => void;
  onAddProduct: () => void;
  formatCurrency: (amount: number) => string;
  normalizeDisplayText: (text: string) => string;
  normalizeSkuText: (text: string) => string;
}

const STATUS_CONFIG: Record<string, { bg: string; dot: string; label: string }> = {
  "in-stock": {
    bg: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
    dot: "bg-emerald-500",
    label: "In Stock",
  },
  "low-stock": {
    bg: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
    dot: "bg-amber-500",
    label: "Low Stock",
  },
  "out-of-stock": {
    bg: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
    dot: "bg-red-500",
    label: "Out of Stock",
  },
  discontinued: {
    bg: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground/50",
    label: "Discontinued",
  },
};

const STOCK_STATUS_OPTIONS = [
  { value: "", label: "All Status" },
  { value: "in-stock", label: "In Stock" },
  { value: "low-stock", label: "Low Stock" },
  { value: "out-of-stock", label: "Out of Stock" },
  { value: "discontinued", label: "Discontinued" },
];

type ViewMode = "grid" | "list";

// ─── Inline Edit Form ───────────────────────────────────────────────────────
interface EditItemFormProps {
  item: InventoryItem;
  onSave: (patch: {
    sku: string;
    reorder_point: number;
    max_stock: number;
    unit_cost: number;
    supplier: string;
    category: string;
  }) => Promise<void>;
  formatCurrency: (n: number) => string;
  normalizeDisplayText: (s: string) => string;
}

function EditItemForm({ item, onSave, normalizeDisplayText }: EditItemFormProps) {
  const [sku, setSku] = useState(item.sku);
  const [reorderPoint, setReorderPoint] = useState(String(item.reorderPoint));
  const [maxStock, setMaxStock] = useState(String(item.maxStock));
  const [unitCost, setUnitCost] = useState(String(item.unitCost));
  const [supplier, setSupplier] = useState(item.supplier || "");
  const [category, setCategory] = useState(normalizeDisplayText(item.category || ""));
  const [saving, setSaving] = useState(false);

  const handleSubmit = useCallback(async () => {
    setSaving(true);
    try {
      await onSave({
        sku: sku.trim(),
        reorder_point: parseInt(reorderPoint, 10) || 0,
        max_stock: parseInt(maxStock, 10) || 0,
        unit_cost: parseFloat(unitCost) || 0,
        supplier: supplier.trim(),
        category: category.trim(),
      });
    } finally {
      setSaving(false);
    }
  }, [sku, reorderPoint, maxStock, unitCost, supplier, category, onSave]);

  const fieldCls = "w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors";

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-foreground mb-1.5">SKU</label>
        <input type="text" value={sku} onChange={e => setSku(e.target.value)} className={fieldCls} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-foreground mb-1.5">Reorder Point</label>
          <input type="number" min="0" value={reorderPoint} onChange={e => setReorderPoint(e.target.value)} className={fieldCls} />
        </div>
        <div>
          <label className="block text-xs font-medium text-foreground mb-1.5">Max Stock</label>
          <input type="number" min="0" value={maxStock} onChange={e => setMaxStock(e.target.value)} className={fieldCls} />
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium text-foreground mb-1.5">Unit Cost</label>
        <input type="number" min="0" step="0.01" value={unitCost} onChange={e => setUnitCost(e.target.value)} className={fieldCls} />
      </div>
      <div>
        <label className="block text-xs font-medium text-foreground mb-1.5">Supplier</label>
        <input type="text" value={supplier} onChange={e => setSupplier(e.target.value)} className={fieldCls} />
      </div>
      <div>
        <label className="block text-xs font-medium text-foreground mb-1.5">Category</label>
        <input type="text" value={category} onChange={e => setCategory(e.target.value)} className={fieldCls} />
      </div>
      <Button type="button" size="sm" className="w-full h-10" disabled={saving} onClick={handleSubmit}>
        {saving ? "Saving\u2026" : "Save Changes"}
      </Button>
    </div>
  );
}

export default function WarehouseInventoryPanel({
  selectedWarehouse,
  isSelectedWarehouseFlowSource,
  flowSourceWarehouse,
  transferDestinationOptions,
  filteredEconomics,
  paginatedEconomics,
  selectedInventory,
  selectedInventoryWithEconomics,
  pageStart,
  pageEnd,
  currentPage,
  totalPages,
  onPageChange,
  search,
  onSearchChange,
  actionTab,
  onActionTabChange,
  movementType,
  onMovementTypeChange,
  movementQuantity,
  onMovementQuantityChange,
  movementCost,
  onMovementCostChange,
  actionNotes,
  onActionNotesChange,
  isActionSubmitting,
  onSaveMovement,
  transferDestinationId,
  onTransferDestinationIdChange,
  transferQuantity,
  onTransferQuantityChange,
  transferReasonCode,
  onTransferReasonCodeChange,
  transferNotes,
  onTransferNotesChange,
  isTransferSubmitting,
  onCreateTransfer,
  onSaveItemEdit,
  onSelectItem,
  onViewDetails,
  onDeleteItem,
  onAddProduct,
  formatCurrency,
  normalizeDisplayText,
  normalizeSkuText,
}: WarehouseInventoryPanelProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [activeCategory, setActiveCategory] = useState<string>("");
  const [activeStatus, setActiveStatus] = useState<string>("");
  const [showFilters, setShowFilters] = useState(false);
  const leftPanelRef = useRef<HTMLDivElement>(null);
  const [filterWarehouseKey, setFilterWarehouseKey] = useState(selectedWarehouse.id);

  if (filterWarehouseKey !== selectedWarehouse.id) {
    setFilterWarehouseKey(selectedWarehouse.id);
    if (activeCategory !== "") setActiveCategory("");
    if (activeStatus !== "") setActiveStatus("");
  }

  const categories = useMemo(() => {
    const catMap = new Map<string, number>();
    filteredEconomics.forEach(({ item }) => {
      const cat = normalizeDisplayText(item.category || "Uncategorized");
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
    });
    return Array.from(catMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
  }, [filteredEconomics, normalizeDisplayText]);

  const localFiltered = useMemo(() => {
    let items = paginatedEconomics;
    if (activeCategory) {
      items = items.filter(
        ({ item }) =>
          normalizeDisplayText(item.category || "Uncategorized") === activeCategory
      );
    }
    if (activeStatus) {
      items = items.filter(({ item }) => item.status === activeStatus);
    }
    return items;
  }, [paginatedEconomics, activeCategory, activeStatus, normalizeDisplayText]);

  const summaryStats = useMemo(() => {
    const total = filteredEconomics.length;
    const lowStock = filteredEconomics.filter(({ item }) => item.status === "low-stock").length;
    const outOfStock = filteredEconomics.filter(({ item }) => item.status === "out-of-stock").length;
    const totalValue = filteredEconomics.reduce((sum, { item }) => sum + item.totalValue, 0);
    return { total, lowStock, outOfStock, totalValue };
  }, [filteredEconomics]);

  const getStockLevel = (item: InventoryItem) => {
    if (item.maxStock <= 0) return 0;
    return Math.min(100, Math.round((item.quantity / item.maxStock) * 100));
  };

  const getStockLevelColor = (pct: number) => {
    if (pct >= 60) return "bg-emerald-500";
    if (pct >= 30) return "bg-amber-500";
    return "bg-red-500";
  };

  return (
    <div className="flex items-start gap-4">
      {/* ─── LEFT PANEL: Product Catalog ─── */}
      <div
        ref={leftPanelRef}
        className="flex-1 flex flex-col min-w-0 rounded-xl border bg-card overflow-hidden"
      >
        {/* Top Bar: Summary Stats */}
        <div className="px-4 py-3 border-b bg-muted/10 grid grid-cols-4 gap-3">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-primary/10 p-1.5">
              <Boxes className="w-3.5 h-3.5 text-primary" />
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground leading-none">Products</p>
              <p className="text-sm font-semibold text-foreground">{summaryStats.total}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-amber-500/10 p-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground leading-none">Low Stock</p>
              <p className="text-sm font-semibold text-foreground">{summaryStats.lowStock}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-red-500/10 p-1.5">
              <Package className="w-3.5 h-3.5 text-red-600" />
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground leading-none">Out of Stock</p>
              <p className="text-sm font-semibold text-foreground">{summaryStats.outOfStock}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-emerald-500/10 p-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground leading-none">Total Value</p>
              <p className="text-sm font-semibold text-foreground">{formatCurrency(summaryStats.totalValue)}</p>
            </div>
          </div>
        </div>

        {/* Search + Filter Bar */}
        <div className="px-4 py-2.5 border-b bg-background flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by name, SKU, or category…"
              className="w-full pl-9 pr-3 py-2 text-xs border border-input rounded-lg bg-background focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:bg-muted text-muted-foreground"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`p-2 rounded-lg border transition-colors ${
              showFilters || activeCategory || activeStatus
                ? "border-primary bg-primary/10 text-primary"
                : "border-input text-muted-foreground hover:text-foreground hover:border-foreground/20"
            }`}
            title="Toggle filters"
          >
            <Filter className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center rounded-lg border border-input overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`p-2 transition-colors ${
                viewMode === "grid"
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Grid view"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`p-2 transition-colors ${
                viewMode === "list"
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="List view"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>
          <Button type="button" size="sm" onClick={onAddProduct} className="gap-1.5 shrink-0">
            <PackagePlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Item</span>
          </Button>
        </div>

        {/* Filter Row: Categories + Status */}
        {showFilters && (
          <div className="px-4 py-2.5 border-b bg-muted/5 space-y-2">
            {/* Status Filter */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide shrink-0 w-12">Status</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {STOCK_STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setActiveStatus(activeStatus === opt.value ? "" : opt.value)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                      activeStatus === opt.value
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-transparent bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Filter */}
            {categories.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide shrink-0 w-12">
                  <Tag className="w-3 h-3 inline -mt-0.5" /> Cat.
                </span>
                <div className="flex items-center gap-1.5 flex-wrap overflow-x-auto scrollbar-hide">
                  <button
                    type="button"
                    onClick={() => setActiveCategory("")}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                      !activeCategory
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-transparent bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                  >
                    All ({filteredEconomics.length})
                  </button>
                  {categories.map(({ name, count }) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setActiveCategory(activeCategory === name ? "" : name)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                        activeCategory === name
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-transparent bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                    >
                      {name} ({count})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(activeCategory || activeStatus) && (
              <div className="flex items-center gap-2 pt-0.5">
                <span className="text-[11px] text-muted-foreground">Active filters:</span>
                {activeCategory && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium">
                    {activeCategory}
                    <button type="button" onClick={() => setActiveCategory("")} className="hover:text-foreground">
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                )}
                {activeStatus && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium">
                    {STOCK_STATUS_OPTIONS.find((o) => o.value === activeStatus)?.label}
                    <button type="button" onClick={() => setActiveStatus("")} className="hover:text-foreground">
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => { setActiveCategory(""); setActiveStatus(""); }}
                  className="text-[11px] text-muted-foreground hover:text-foreground underline"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>
        )}

        {/* Product Grid / List */}
        <div className="p-3">
          {localFiltered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center py-12">
              <Package className="w-10 h-10 text-muted-foreground/30 mb-3" />
              <p className="text-sm font-medium text-muted-foreground">
                {search || activeCategory || activeStatus
                  ? "No items match your filters."
                  : "No inventory items for this warehouse."}
              </p>
              {(search || activeCategory || activeStatus) && (
                <button
                  type="button"
                  onClick={() => { onSearchChange(""); setActiveCategory(""); setActiveStatus(""); }}
                  className="mt-2 text-xs text-primary hover:underline"
                >
                  Clear all filters
                </button>
              )}
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2.5">
              {localFiltered.map(({ item, sellingPrice, marginPct }) => {
                const isSelected = selectedInventory?.id === item.id;
                const statusCfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.discontinued;
                const stockPct = getStockLevel(item);

                return (
                  <div
                    key={item.id}
                    onClick={() => onSelectItem(item)}
                    className={`group relative rounded-lg border p-3 cursor-pointer transition-all duration-150 ${
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary/20 shadow-sm"
                        : "border-border bg-card hover:border-foreground/15 hover:shadow-sm"
                    }`}
                  >
                    {/* Quick Actions Overlay */}
                    <div
                      className="absolute top-1.5 right-1.5 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title="View details"
                        onClick={() => onViewDetails(item)}
                        className="p-1 rounded-md bg-card/90 border border-border/50 hover:bg-blue-50 dark:hover:bg-blue-900/20 text-blue-600 transition-colors shadow-sm"
                      >
                        <Eye className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => onDeleteItem(item.id)}
                        className="p-1 rounded-md bg-card/90 border border-border/50 hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 transition-colors shadow-sm"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Status Badge */}
                    <div className="flex items-center justify-between mb-2">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${statusCfg.bg}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot}`} />
                        {statusCfg.label}
                      </span>
                      {item.category && (
                        <span className="text-[10px] text-muted-foreground truncate max-w-[80px]">
                          {normalizeDisplayText(item.category)}
                        </span>
                      )}
                    </div>

                    {/* Product Name */}
                    <h4 className="text-xs font-semibold text-foreground leading-snug truncate mb-0.5" title={normalizeDisplayText(item.productName)}>
                      {normalizeDisplayText(item.productName)}
                    </h4>
                    <p className="text-[10px] font-mono text-muted-foreground truncate mb-2">
                      {normalizeSkuText(item.sku)}
                    </p>

                    {/* Stock Level Bar */}
                    <div className="mb-2">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-[10px] text-muted-foreground">Stock Level</span>
                        <span className={`text-[10px] font-semibold ${
                          item.quantity <= item.reorderPoint ? "text-amber-600" : "text-foreground"
                        }`}>
                          {item.quantity.toLocaleString()} / {item.maxStock.toLocaleString()}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${getStockLevelColor(stockPct)}`}
                          style={{ width: `${stockPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Key Metrics */}
                    <div className="grid grid-cols-3 gap-x-1 text-[10px]">
                      <div>
                        <p className="text-muted-foreground mb-0.5">Unit Cost</p>
                        <p className="font-medium text-foreground">{formatCurrency(item.unitCost)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-muted-foreground mb-0.5">Sell Price</p>
                        <p className="font-medium text-foreground">
                          {sellingPrice === null ? "—" : formatCurrency(sellingPrice)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-muted-foreground mb-0.5">Margin</p>
                        <p className={`font-medium ${
                          marginPct === null
                            ? "text-muted-foreground"
                            : marginPct >= 0
                              ? "text-emerald-600"
                              : "text-red-600"
                        }`}>
                          {marginPct === null ? "—" : `${marginPct.toFixed(1)}%`}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* List View */
            <div className="space-y-1">
              {localFiltered.map(({ item, sellingPrice, marginPct }) => {
                const isSelected = selectedInventory?.id === item.id;
                const statusCfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.discontinued;
                const stockPct = getStockLevel(item);

                return (
                  <div
                    key={item.id}
                    onClick={() => onSelectItem(item)}
                    className={`group flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-all duration-150 ${
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                        : "border-border bg-card hover:border-foreground/15"
                    }`}
                  >
                    {/* Product Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-semibold text-foreground truncate">
                          {normalizeDisplayText(item.productName)}
                        </h4>
                        <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-px text-[9px] font-medium shrink-0 ${statusCfg.bg}`}>
                          <span className={`w-1 h-1 rounded-full ${statusCfg.dot}`} />
                          {statusCfg.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] font-mono text-muted-foreground">{normalizeSkuText(item.sku)}</span>
                        {item.category && (
                          <>
                            <span className="text-muted-foreground/40">·</span>
                            <span className="text-[10px] text-muted-foreground">{normalizeDisplayText(item.category)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Stock */}
                    <div className="w-24 shrink-0 text-[10px]">
                      <p className="text-muted-foreground mb-0.5">Stock Level</p>
                      <p className={`font-semibold mb-1 ${
                        item.quantity <= item.reorderPoint ? "text-amber-600" : "text-foreground"
                      }`}>
                        {item.quantity.toLocaleString()}
                        <span className="text-muted-foreground font-normal"> / {item.maxStock.toLocaleString()}</span>
                      </p>
                      <div className="h-1 rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full ${getStockLevelColor(stockPct)}`}
                          style={{ width: `${stockPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Metrics */}
                    <div className="hidden lg:flex items-center gap-3 shrink-0 text-[10px]">
                      <div className="w-20 text-right">
                        <p className="text-muted-foreground">Unit Cost</p>
                        <p className="font-medium text-foreground">{formatCurrency(item.unitCost)}</p>
                      </div>
                      <div className="w-20 text-right">
                        <p className="text-muted-foreground">Sell Price</p>
                        <p className="font-medium text-foreground">
                          {sellingPrice === null ? "—" : formatCurrency(sellingPrice)}
                        </p>
                      </div>
                      <div className="w-14 text-right">
                        <p className="text-muted-foreground">Margin</p>
                        <p className={`font-medium ${
                          marginPct === null ? "text-muted-foreground" : marginPct >= 0 ? "text-emerald-600" : "text-red-600"
                        }`}>
                          {marginPct === null ? "—" : `${marginPct.toFixed(1)}%`}
                        </p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div
                      className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title="View"
                        onClick={() => onViewDetails(item)}
                        className="p-1.5 rounded-md hover:bg-blue-50 dark:hover:bg-blue-900/20 text-blue-600 transition-colors"
                      >
                        <Eye className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Delete"
                        onClick={() => onDeleteItem(item.id)}
                        className="p-1.5 rounded-md hover:bg-red-50 dark:hover:bg-red-900/20 text-red-500 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pagination Footer */}
        {filteredEconomics.length > 0 && (
          <div className="px-4 py-2 border-t bg-muted/10 flex items-center justify-between text-xs shrink-0">
            <p className="text-muted-foreground">
              {pageStart}–{pageEnd} of {filteredEconomics.length} items
              {(activeCategory || activeStatus) && (
                <span className="ml-1 text-primary">
                  ({localFiltered.length} visible)
                </span>
              )}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => onPageChange(currentPage - 1)}
                className="p-1.5 rounded-md border border-input hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-muted-foreground font-medium">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => onPageChange(currentPage + 1)}
                className="p-1.5 rounded-md border border-input hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── RIGHT PANEL: Action Panel (always visible, sticky) ─── */}
      <div className="w-[340px] xl:w-[360px] shrink-0 flex flex-col rounded-xl border bg-card self-start sticky top-6">
        {/* Panel Header */}
        {selectedInventoryWithEconomics ? (
          <>
            <div className="px-4 py-3 border-b bg-muted/10">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Selected Product</p>
                  <h3 className="text-sm font-semibold text-foreground mt-0.5 truncate" title={normalizeDisplayText(selectedInventoryWithEconomics.item.productName)}>
                    {normalizeDisplayText(selectedInventoryWithEconomics.item.productName)}
                  </h3>
                  <p className="text-[11px] text-muted-foreground font-mono mt-0.5">
                    {normalizeSkuText(selectedInventoryWithEconomics.item.sku)}
                  </p>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium shrink-0 ${
                  (STATUS_CONFIG[selectedInventoryWithEconomics.item.status] ?? STATUS_CONFIG.discontinued).bg
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    (STATUS_CONFIG[selectedInventoryWithEconomics.item.status] ?? STATUS_CONFIG.discontinued).dot
                  }`} />
                  {(STATUS_CONFIG[selectedInventoryWithEconomics.item.status] ?? STATUS_CONFIG.discontinued).label}
                </span>
              </div>
            </div>

            {/* Quick Stats Row */}
            <div className="grid grid-cols-3 divide-x divide-border border-b">
              {[
                { label: "On Hand", value: selectedInventoryWithEconomics.item.quantity, warn: selectedInventoryWithEconomics.item.quantity <= selectedInventoryWithEconomics.item.reorderPoint },
                { label: "Reserved", value: selectedInventoryWithEconomics.item.reservedQuantity, warn: false },
                { label: "Available", value: selectedInventoryWithEconomics.item.availableQuantity, warn: false },
              ].map(({ label, value, warn }) => (
                <div key={label} className="px-3 py-2 text-center">
                  <p className="text-[10px] text-muted-foreground leading-none mb-0.5">{label}</p>
                  <p className={`text-sm font-bold ${warn ? "text-amber-600" : "text-foreground"}`}>
                    {value.toLocaleString()}
                  </p>
                </div>
              ))}
            </div>

            {/* Action Tabs */}
            <div className="grid grid-cols-3 border-b">
              {(["stock", "transfer"] as const).map((tab) => {
                const isActive = actionTab === tab;
                const tabLabel = tab === "stock" ? "Restock" : "Transfer";
                const TabIcon = tab === "stock" ? PackagePlus : ArrowRightLeft;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => onActionTabChange(tab)}
                    className={`py-2.5 text-[11px] font-medium transition-all flex items-center justify-center gap-1.5 border-b-2 ${
                      isActive
                        ? "border-primary text-primary bg-primary/5"
                        : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/20"
                    }`}
                  >
                    <TabIcon className="w-3 h-3" />
                    {tabLabel}
                  </button>
                );
              })}
              {/* Edit — content tab */}
              <button
                type="button"
                onClick={() => onActionTabChange("edit")}
                className={`py-2.5 text-[11px] font-medium transition-all flex items-center justify-center gap-1.5 border-b-2 ${
                  actionTab === "edit"
                    ? "border-primary text-primary bg-primary/5"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/20"
                }`}
              >
                <Pencil className="w-3 h-3" />
                Edit
              </button>
            </div>

            {/* Tab Content */}
            <div className="p-4 space-y-3">
              {/* ── Restock Tab ── */}
              {actionTab === "stock" && (
                <>
                  {movementType === "restock" && !isSelectedWarehouseFlowSource && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-900/20 px-3 py-2.5 text-xs text-amber-700 dark:text-amber-400 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        Receipts can only be posted to the Supply Hub
                        {flowSourceWarehouse ? ` (${flowSourceWarehouse.name})` : ""}.
                        Adjustments are allowed at any warehouse.
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1.5">Movement Type</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onMovementTypeChange("restock")}
                        className={`py-2 text-xs rounded-lg border transition-colors font-medium ${
                          movementType === "restock"
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border text-muted-foreground hover:border-primary/50"
                        }`}
                      >
                        Purchase / Restock
                      </button>
                      <button
                        type="button"
                        onClick={() => onMovementTypeChange("adjustment")}
                        className={`py-2 text-xs rounded-lg border transition-colors font-medium ${
                          movementType === "adjustment"
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border text-muted-foreground hover:border-primary/50"
                        }`}
                      >
                        Adjustment
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1.5">
                      {movementType === "restock" ? "Quantity to Add" : "New Quantity"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={movementQuantity}
                      onChange={(e) => onMovementQuantityChange(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors"
                    />
                  </div>

                  {movementType === "restock" && (
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1.5">
                        Unit Cost <span className="text-muted-foreground font-normal">(optional)</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={movementCost}
                        onChange={(e) => onMovementCostChange(e.target.value)}
                        placeholder={formatCurrency(selectedInventoryWithEconomics.item.unitCost)}
                        className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1.5">Notes</label>
                    <textarea
                      rows={2}
                      value={actionNotes}
                      onChange={(e) => onActionNotesChange(e.target.value)}
                      placeholder="Optional notes…"
                      className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background resize-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors"
                    />
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    className="w-full h-10"
                    disabled={isActionSubmitting || (movementType === "restock" && !isSelectedWarehouseFlowSource)}
                    onClick={onSaveMovement}
                  >
                    {isActionSubmitting ? "Saving…" : "Save Movement"}
                  </Button>
                </>
              )}

              {/* ── Edit Tab ── */}
              {actionTab === "edit" && (
                <EditItemForm
                  key={selectedInventoryWithEconomics.item.id}
                  item={selectedInventoryWithEconomics.item}
                  onSave={(patch) => onSaveItemEdit(selectedInventoryWithEconomics.item.id, patch)}
                  formatCurrency={formatCurrency}
                  normalizeDisplayText={normalizeDisplayText}
                />
              )}

              {/* ── Transfer Tab ── */}
              {actionTab === "transfer" && (
                <>
                  {!isSelectedWarehouseFlowSource && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-900/20 px-3 py-2.5 text-xs text-amber-700 dark:text-amber-400 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        Transfers can only be initiated from the Supply Hub
                        {flowSourceWarehouse ? ` (${flowSourceWarehouse.name})` : ""}.
                      </span>
                    </div>
                  )}

                  <div className="rounded-lg border bg-muted/20 p-3">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1">Transfer From</p>
                    <p className="text-xs font-semibold text-foreground">{selectedWarehouse.name}</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1.5">Destination Warehouse</label>
                    <select
                      value={transferDestinationId}
                      onChange={(e) => onTransferDestinationIdChange(e.target.value)}
                      disabled={!isSelectedWarehouseFlowSource}
                      className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label="Transfer destination warehouse"
                    >
                      <option value="">Select destination…</option>
                      {transferDestinationOptions.map((wh) => (
                        <option key={wh.id} value={wh.id}>
                          {wh.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1.5">
                      Quantity{" "}
                      <span className="text-muted-foreground font-normal">
                        (max: {selectedInventoryWithEconomics.item.availableQuantity.toLocaleString()})
                      </span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max={selectedInventoryWithEconomics.item.availableQuantity}
                      value={transferQuantity}
                      onChange={(e) => onTransferQuantityChange(e.target.value)}
                      disabled={!isSelectedWarehouseFlowSource}
                      className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1.5">Reason Code</label>
                    <select
                      value={transferReasonCode}
                      onChange={(e) => onTransferReasonCodeChange(e.target.value)}
                      disabled={!isSelectedWarehouseFlowSource}
                      className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      aria-label="Transfer reason code"
                    >
                      <option value="rebalancing">Rebalancing</option>
                      <option value="replenishment">Replenishment</option>
                      <option value="return">Return</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1.5">Notes</label>
                    <textarea
                      rows={2}
                      value={transferNotes}
                      onChange={(e) => onTransferNotesChange(e.target.value)}
                      placeholder="Optional notes…"
                      disabled={!isSelectedWarehouseFlowSource}
                      className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background resize-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-10"
                      disabled={isTransferSubmitting || !isSelectedWarehouseFlowSource}
                      onClick={() => onCreateTransfer(false)}
                    >
                      Save Draft
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-10"
                      disabled={isTransferSubmitting || !isSelectedWarehouseFlowSource}
                      onClick={() => onCreateTransfer(true)}
                    >
                      {isTransferSubmitting ? "Submitting…" : "Submit"}
                    </Button>
                  </div>
                </>
              )}

            </div>
          </>
        ) : (
          /* Empty State: No item selected */
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <div className="rounded-xl bg-muted/30 p-4 mb-4">
              <Package className="w-8 h-8 text-muted-foreground/40" />
            </div>
            <h3 className="text-sm font-semibold text-foreground mb-1">No Product Selected</h3>
            <p className="text-xs text-muted-foreground max-w-[200px] leading-relaxed">
              Select a product from the inventory list to view details, restock, or transfer.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
