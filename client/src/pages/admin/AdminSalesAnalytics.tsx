import { Fragment, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  DollarSign,
  Download,
  Filter,
  PackageCheck,
  Percent,
  RefreshCw,
  Search,
  ShoppingBag,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { MiniTrendChart } from "../../components/admin/MiniTrendChart";
import type { AdminOrderResponse } from "../../services/api";

// ─── Types ─────────────────────────────────────────────────────────────────────

interface AdminSalesAnalyticsProps {
  orders: AdminOrderResponse[];
  isOrdersLoading?: boolean;
  onRefreshOrders?: () => Promise<void> | void;
}

type HealthStatus = "healthy" | "watch" | "critical";

type SortColumn =
  | "name"
  | "unitsSold"
  | "revenue"
  | "cogs"
  | "grossProfit"
  | "marginPct"
  | "velocity"
  | "health";

type SortDirection = "asc" | "desc";

interface ProductHealthMetrics {
  name: string;
  productId: number | null;
  unitsSold: number;
  revenue: number;
  cogs: number;
  hasCogs: boolean;
  grossProfit: number;
  marginPct: number;
  velocity: number;
  weeklyUnits: number[];
  weeklyRevenue: number[];
  trendChange: number;
  health: HealthStatus;
}

// ─── Constants ─────────────────────────────────────────────────────────────────

const ITEMS_PER_PAGE = 12;

const deliveredStatuses = new Set(["delivered"]);

const HEALTH_CONFIG: Record<HealthStatus, { bg: string; dot: string; label: string }> = {
  healthy: {
    bg: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
    dot: "bg-emerald-500",
    label: "Healthy",
  },
  watch: {
    bg: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
    dot: "bg-amber-500",
    label: "Watch",
  },
  critical: {
    bg: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
    dot: "bg-red-500",
    label: "Critical",
  },
};

const HEALTH_FILTER_OPTIONS = [
  { value: "", label: "All Health" },
  { value: "healthy", label: "Healthy" },
  { value: "watch", label: "Watch" },
  { value: "critical", label: "Critical" },
];

const PERIOD_OPTIONS = [
  { value: "all", label: "All Time" },
  { value: "month", label: "This Month" },
  { value: "30days", label: "Last 30 Days" },
  { value: "90days", label: "Last 90 Days" },
];

const currency = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 2,
});

const compactNumber = new Intl.NumberFormat("en-PH", {
  notation: "compact",
  maximumFractionDigits: 1,
});

// ─── Helpers ───────────────────────────────────────────────────────────────────

const toDate = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatDate = (value: string) => {
  const parsed = toDate(value);
  if (!parsed) {
    return "-";
  }

  return parsed.toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
};

const percentChange = (series: number[]) => {
  if (series.length < 2) return 0;
  const current = series[series.length - 1];
  const previous = series[series.length - 2];
  if (previous === 0) return current === 0 ? 0 : 100;
  return Number((((current - previous) / previous) * 100).toFixed(1));
};

const computeHealth = (
  marginPct: number,
  hasCogs: boolean,
  velocity: number,
  medianVelocity: number,
  trendChange: number,
): HealthStatus => {
  const marginHealth = !hasCogs
    ? "healthy"
    : marginPct >= 25
      ? "healthy"
      : marginPct >= 10
        ? "watch"
        : "critical";

  const velocityHealth =
    velocity >= medianVelocity && velocity > 0
      ? "healthy"
      : velocity > 0
        ? "watch"
        : "critical";

  const trendHealth =
    trendChange >= -5 ? "healthy" : trendChange >= -25 ? "watch" : "critical";

  const scores: Record<HealthStatus, number> = { healthy: 0, watch: 1, critical: 2 };
  const worst = Math.max(scores[marginHealth], scores[velocityHealth], scores[trendHealth]);
  return worst === 2 ? "critical" : worst === 1 ? "watch" : "healthy";
};

const HEALTH_SORT_ORDER: Record<HealthStatus, number> = { critical: 0, watch: 1, healthy: 2 };

export default function AdminSalesAnalytics({
  orders,
  isOrdersLoading = false,
  onRefreshOrders,
}: AdminSalesAnalyticsProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [periodFilter, setPeriodFilter] = useState<"all" | "month" | "30days" | "90days">("all");
  const [healthFilter, setHealthFilter] = useState<HealthStatus | "">("");
  const [sortColumn, setSortColumn] = useState<SortColumn>("revenue");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [expandedProduct, setExpandedProduct] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  // ─── Delivered orders base ─────────────────────────────────────────────────

  const deliveredOrders = useMemo(
    () =>
      orders.filter((order) =>
        deliveredStatuses.has(String(order.status || "").toLowerCase()),
      ),
    [orders],
  );

  // ─── Period-filtered delivered orders ──────────────────────────────────────

  const filteredDeliveredOrders = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    return deliveredOrders.filter((order) => {
      const createdAt = new Date(order.created_at);
      if (Number.isNaN(createdAt.getTime())) return false;

      return (
        periodFilter === "all" ||
        (periodFilter === "month" && createdAt >= monthStart) ||
        (periodFilter === "30days" && createdAt >= thirtyDaysAgo) ||
        (periodFilter === "90days" && createdAt >= ninetyDaysAgo)
      );
    });
  }, [deliveredOrders, periodFilter]);

  // ─── Weeks in selected period (for velocity) ──────────────────────────────

  const weeksInPeriod = useMemo(() => {
    if (periodFilter === "30days") return 30 / 7;
    if (periodFilter === "90days") return 90 / 7;
    if (periodFilter === "month") {
      const now = new Date();
      const dayOfMonth = now.getDate();
      return Math.max(dayOfMonth / 7, 1);
    }

    if (filteredDeliveredOrders.length === 0) return 1;

    const dates = filteredDeliveredOrders
      .map((o) => new Date(o.created_at).getTime())
      .filter((t) => !Number.isNaN(t));
    if (dates.length === 0) return 1;

    const oldest = Math.min(...dates);
    const newest = Math.max(...dates);
    const span = (newest - oldest) / (7 * 24 * 60 * 60 * 1000);
    return Math.max(span, 1);
  }, [periodFilter, filteredDeliveredOrders]);

  // ─── Product Health Metrics ────────────────────────────────────────────────

  const productHealthData = useMemo(() => {
    const WEEKS = 8;
    const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;
    const now = new Date();
    const trendStart = new Date(now);
    trendStart.setHours(0, 0, 0, 0);
    trendStart.setDate(trendStart.getDate() - (WEEKS - 1) * 7);

    type Accumulator = {
      productId: number | null;
      unitsSold: number;
      revenue: number;
      cogs: number;
      hasCogs: boolean;
      weeklyUnits: number[];
      weeklyRevenue: number[];
    };

    const map = new Map<string, Accumulator>();

    for (const order of filteredDeliveredOrders) {
      const orderDate = new Date(order.created_at);
      const weekIdx =
        orderDate >= trendStart
          ? Math.min(Math.floor((orderDate.getTime() - trendStart.getTime()) / MS_PER_WEEK), WEEKS - 1)
          : -1;

      for (const item of order.items) {
        const key = item.product_name || "Unnamed Product";
        let acc = map.get(key);
        if (!acc) {
          acc = {
            productId: item.product_id,
            unitsSold: 0,
            revenue: 0,
            cogs: 0,
            hasCogs: false,
            weeklyUnits: Array(WEEKS).fill(0) as number[],
            weeklyRevenue: Array(WEEKS).fill(0) as number[],
          };
          map.set(key, acc);
        }

        acc.unitsSold += item.quantity;
        acc.revenue += item.line_total;

        if (item.cogs_total_snapshot != null) {
          acc.cogs += item.cogs_total_snapshot;
          acc.hasCogs = true;
        }

        if (weekIdx >= 0) {
          acc.weeklyUnits[weekIdx] += item.quantity;
          acc.weeklyRevenue[weekIdx] += item.line_total;
        }
      }
    }

    const raw: Omit<ProductHealthMetrics, "health">[] = [];
    for (const [name, acc] of map) {
      const grossProfit = acc.revenue - acc.cogs;
      const marginPct = acc.revenue > 0 && acc.hasCogs ? (grossProfit / acc.revenue) * 100 : 0;
      const velocity = weeksInPeriod > 0 ? acc.unitsSold / weeksInPeriod : 0;
      const trendChange = percentChange(acc.weeklyUnits);

      raw.push({
        name,
        productId: acc.productId,
        unitsSold: acc.unitsSold,
        revenue: acc.revenue,
        cogs: acc.cogs,
        hasCogs: acc.hasCogs,
        grossProfit,
        marginPct,
        velocity,
        weeklyUnits: acc.weeklyUnits,
        weeklyRevenue: acc.weeklyRevenue,
        trendChange,
      });
    }

    const velocities = raw.map((p) => p.velocity).sort((a, b) => a - b);
    const medianVelocity =
      velocities.length > 0
        ? velocities.length % 2 === 0
          ? (velocities[velocities.length / 2 - 1] + velocities[velocities.length / 2]) / 2
          : velocities[Math.floor(velocities.length / 2)]
        : 0;

    const products: ProductHealthMetrics[] = raw.map((p) => ({
      ...p,
      health: computeHealth(p.marginPct, p.hasCogs, p.velocity, medianVelocity, p.trendChange),
    }));

    return { products, medianVelocity };
  }, [filteredDeliveredOrders, weeksInPeriod]);

  // ─── Summary metrics ──────────────────────────────────────────────────────

  const summaryMetrics = useMemo(() => {
    const { products } = productHealthData;
    const totalRevenue = products.reduce((s, p) => s + p.revenue, 0);
    const totalCogs = products.reduce((s, p) => s + p.cogs, 0);
    const grossProfit = totalRevenue - totalCogs;
    const hasCogs = products.some((p) => p.hasCogs);
    const avgMargin = totalRevenue > 0 && hasCogs ? (grossProfit / totalRevenue) * 100 : 0;
    const healthyCount = products.filter((p) => p.health === "healthy").length;
    const watchCount = products.filter((p) => p.health === "watch").length;
    const criticalCount = products.filter((p) => p.health === "critical").length;

    return { totalRevenue, grossProfit, hasCogs, avgMargin, healthyCount, watchCount, criticalCount, totalProducts: products.length };
  }, [productHealthData]);

  // ─── Trend data (for summary cards) ────────────────────────────────────────

  const trendData = useMemo(() => {
    const weeks = 8;
    const millisPerWeek = 7 * 24 * 60 * 60 * 1000;
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (weeks - 1) * 7);

    const buckets = Array.from({ length: weeks }, () => ({
      revenue: 0,
      cogs: 0,
      deliveredOrders: 0,
    }));

    for (const order of deliveredOrders) {
      const createdAt = new Date(order.created_at);
      if (Number.isNaN(createdAt.getTime()) || createdAt < start) continue;

      const index = Math.min(Math.floor((createdAt.getTime() - start.getTime()) / millisPerWeek), weeks - 1);
      if (index < 0) continue;

      buckets[index].revenue += order.total;
      buckets[index].deliveredOrders += 1;
      for (const item of order.items) {
        if (item.cogs_total_snapshot != null) {
          buckets[index].cogs += item.cogs_total_snapshot;
        }
      }
    }

    const revenueSeries = buckets.map((b) => b.revenue);
    const profitSeries = buckets.map((b) => b.revenue - b.cogs);
    const marginSeries = buckets.map((b) => (b.revenue > 0 ? ((b.revenue - b.cogs) / b.revenue) * 100 : 0));
    const ordersSeries = buckets.map((b) => b.deliveredOrders);

    return {
      revenueSeries,
      profitSeries,
      marginSeries,
      ordersSeries,
      revenueChange: percentChange(revenueSeries),
      profitChange: percentChange(profitSeries),
      marginChange: percentChange(marginSeries),
      ordersChange: percentChange(ordersSeries),
    };
  }, [deliveredOrders]);

  // ─── Filter, search, sort, paginate ────────────────────────────────────────

  const filteredProducts = useMemo(() => {
    let list = productHealthData.products;

    if (healthFilter) {
      list = list.filter((p) => p.health === healthFilter);
    }

    const q = searchQuery.toLowerCase().trim();
    if (q) {
      list = list.filter((p) => p.name.toLowerCase().includes(q));
    }

    return list;
  }, [productHealthData.products, healthFilter, searchQuery]);

  const sortedProducts = useMemo(() => {
    const sorted = [...filteredProducts];
    const dir = sortDirection === "asc" ? 1 : -1;

    sorted.sort((a, b) => {
      switch (sortColumn) {
        case "name":
          return dir * a.name.localeCompare(b.name);
        case "unitsSold":
          return dir * (a.unitsSold - b.unitsSold);
        case "revenue":
          return dir * (a.revenue - b.revenue);
        case "cogs":
          return dir * (a.cogs - b.cogs);
        case "grossProfit":
          return dir * (a.grossProfit - b.grossProfit);
        case "marginPct":
          return dir * (a.marginPct - b.marginPct);
        case "velocity":
          return dir * (a.velocity - b.velocity);
        case "health":
          return dir * (HEALTH_SORT_ORDER[a.health] - HEALTH_SORT_ORDER[b.health]);
        default:
          return 0;
      }
    });

    return sorted;
  }, [filteredProducts, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedProducts.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * ITEMS_PER_PAGE;
  const paginatedProducts = sortedProducts.slice(pageStart, pageStart + ITEMS_PER_PAGE);

  // ─── Handlers ──────────────────────────────────────────────────────────────

  const handleSort = (column: SortColumn) => {
    if (sortColumn === column) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortColumn(column);
      setSortDirection("desc");
    }
    setCurrentPage(1);
  };

  const handleRefresh = async () => {
    if (!onRefreshOrders) return;
    try {
      setIsRefreshing(true);
      await onRefreshOrders();
    } finally {
      setIsRefreshing(false);
    }
  };

  const toggleExpanded = (name: string) => {
    setExpandedProduct((prev) => (prev === name ? null : name));
  };

  const handleExportCsv = () => {
    const headers = ["Product", "Units Sold", "Revenue", "COGS", "Gross Profit", "Margin %", "Velocity (units/wk)", "Health"];
    const rows = sortedProducts.map((p) => [
      `"${p.name.replace(/"/g, '""')}"`,
      p.unitsSold,
      p.revenue.toFixed(2),
      p.hasCogs ? p.cogs.toFixed(2) : "",
      p.hasCogs ? p.grossProfit.toFixed(2) : "",
      p.hasCogs ? p.marginPct.toFixed(1) : "",
      p.velocity.toFixed(1),
      p.health,
    ]);

    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sales-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const SortIcon = ({ column }: { column: SortColumn }) => {
    if (sortColumn !== column) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDirection === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
  };

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        {/* ── Header ── */}
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <PackageCheck className="w-6 h-6 text-primary" />
            Sales Analytics
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Product health scorecard — identify profitable, fast-moving products and flag underperformers.
          </p>
        </div>

        <div className="p-6 space-y-6">
          {/* ── Quick Actions Bar ── */}
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={productHealthData.products.length === 0}
            >
              <Download className="mr-2 h-4 w-4" />
              Export CSV
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isOrdersLoading || isRefreshing}
            >
              <RefreshCw
                className={`mr-2 h-4 w-4 ${isOrdersLoading || isRefreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>

          {/* ── Summary Cards ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Revenue */}
            <div className="bg-card border rounded-xl p-4 h-full flex flex-col">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Revenue</p>
              <div className="mt-1 flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-primary" />
                <p className="text-2xl font-bold">{currency.format(summaryMetrics.totalRevenue)}</p>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <p className="text-xs text-muted-foreground mt-1">
                  {deliveredOrders.length} delivered orders
                </p>
                <MiniTrendChart
                  points={trendData.revenueSeries}
                  change={trendData.revenueChange}
                  label="vs last week"
                  compact
                />
              </div>
            </div>

            {/* Gross Profit */}
            <div className="bg-card border rounded-xl p-4 h-full flex flex-col">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Gross Profit</p>
              <div className="mt-1 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                <p className="text-2xl font-bold">
                  {summaryMetrics.hasCogs ? currency.format(summaryMetrics.grossProfit) : "—"}
                </p>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <p className="text-xs text-muted-foreground mt-1">
                  {summaryMetrics.hasCogs ? "Revenue minus COGS" : "No COGS data yet"}
                </p>
                {summaryMetrics.hasCogs && (
                  <MiniTrendChart
                    points={trendData.profitSeries}
                    change={trendData.profitChange}
                    label="vs last week"
                    compact
                  />
                )}
              </div>
            </div>

            {/* Average Margin */}
            <div className="bg-card border rounded-xl p-4 h-full flex flex-col">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Avg Margin</p>
              <div className="mt-1 flex items-center gap-2">
                <Percent className="w-4 h-4 text-primary" />
                <p className="text-2xl font-bold">
                  {summaryMetrics.hasCogs ? `${summaryMetrics.avgMargin.toFixed(1)}%` : "—"}
                </p>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <p className="text-xs text-muted-foreground mt-1">
                  {summaryMetrics.hasCogs
                    ? summaryMetrics.avgMargin >= 25
                      ? "Healthy overall margin"
                      : summaryMetrics.avgMargin >= 10
                        ? "Margin needs attention"
                        : "Critical margin level"
                    : "Awaiting COGS data"}
                </p>
                {summaryMetrics.hasCogs && (
                  <MiniTrendChart
                    points={trendData.marginSeries}
                    change={trendData.marginChange}
                    label="vs last week"
                    compact
                  />
                )}
              </div>
            </div>

            {/* Health Breakdown */}
            <div className="bg-card border rounded-xl p-4 h-full flex flex-col">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Product Health</p>
              <div className="mt-1 flex items-center gap-2">
                <Zap className="w-4 h-4 text-primary" />
                <p className="text-2xl font-bold">{summaryMetrics.totalProducts}</p>
              </div>
              <div className="mt-auto pt-2">
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="text-muted-foreground">{summaryMetrics.healthyCount}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    <span className="text-muted-foreground">{summaryMetrics.watchCount}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-red-500" />
                    <span className="text-muted-foreground">{summaryMetrics.criticalCount}</span>
                  </span>
                </div>
                {summaryMetrics.totalProducts > 0 && (
                  <div className="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden flex">
                    {summaryMetrics.healthyCount > 0 && (
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${(summaryMetrics.healthyCount / summaryMetrics.totalProducts) * 100}%` }}
                      />
                    )}
                    {summaryMetrics.watchCount > 0 && (
                      <div
                        className="h-full bg-amber-500 transition-all"
                        style={{ width: `${(summaryMetrics.watchCount / summaryMetrics.totalProducts) * 100}%` }}
                      />
                    )}
                    {summaryMetrics.criticalCount > 0 && (
                      <div
                        className="h-full bg-red-500 transition-all"
                        style={{ width: `${(summaryMetrics.criticalCount / summaryMetrics.totalProducts) * 100}%` }}
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── Product Health Scorecard ── */}
          <div className="bg-card border rounded-xl overflow-hidden">
            {/* Scorecard Header */}
            <div className="px-4 py-3 border-b bg-muted/10 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">Product Health Scorecard</h3>
                <span className="text-xs text-muted-foreground">
                  ({filteredProducts.length} product{filteredProducts.length !== 1 ? "s" : ""})
                </span>
              </div>
              <div className="flex items-center gap-2">
                {/* Search */}
                <div className="relative flex-1 md:w-56">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                    placeholder="Search products…"
                    className="w-full pl-9 pr-3 py-2 text-xs border border-input rounded-lg bg-background focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => { setSearchQuery(""); setCurrentPage(1); }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:bg-muted text-muted-foreground"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {/* Filter Toggle */}
                <button
                  type="button"
                  onClick={() => setShowFilters(!showFilters)}
                  className={`p-2 rounded-lg border transition-colors ${
                    showFilters || healthFilter || periodFilter !== "all"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-input text-muted-foreground hover:text-foreground hover:border-foreground/20"
                  }`}
                  title="Toggle filters"
                >
                  <Filter className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Filter Row */}
            {showFilters && (
              <div className="px-4 py-2.5 border-b bg-muted/5 space-y-2">
                {/* Health Filter */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide shrink-0 w-14">Health</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {HEALTH_FILTER_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => { setHealthFilter(healthFilter === opt.value ? "" : opt.value as HealthStatus | ""); setCurrentPage(1); }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                          healthFilter === opt.value
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-transparent bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Period Filter */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide shrink-0 w-14">Period</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {PERIOD_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => { setPeriodFilter(opt.value as typeof periodFilter); setCurrentPage(1); }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                          periodFilter === opt.value
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-transparent bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Active Filters */}
                {(healthFilter || periodFilter !== "all" || searchQuery) && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <span className="text-[11px] text-muted-foreground">Active filters:</span>
                    {healthFilter && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium">
                        {HEALTH_CONFIG[healthFilter].label}
                        <button type="button" onClick={() => setHealthFilter("")} className="hover:text-foreground">
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    )}
                    {periodFilter !== "all" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-medium">
                        {PERIOD_OPTIONS.find((o) => o.value === periodFilter)?.label}
                        <button type="button" onClick={() => setPeriodFilter("all")} className="hover:text-foreground">
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => { setHealthFilter(""); setPeriodFilter("all"); setSearchQuery(""); setCurrentPage(1); }}
                      className="text-[11px] text-muted-foreground hover:text-foreground underline"
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/20">
                    {([
                      { key: "name" as SortColumn, label: "Product", align: "text-left" },
                      { key: "unitsSold" as SortColumn, label: "Units Sold", align: "text-right" },
                      { key: "revenue" as SortColumn, label: "Revenue", align: "text-right" },
                      { key: "cogs" as SortColumn, label: "COGS", align: "text-right" },
                      { key: "grossProfit" as SortColumn, label: "Gross Profit", align: "text-right" },
                      { key: "marginPct" as SortColumn, label: "Margin", align: "text-right" },
                      { key: "velocity" as SortColumn, label: "Velocity", align: "text-right" },
                      { key: "health" as SortColumn, label: "Health", align: "text-center" },
                    ]).map((col) => (
                      <th
                        key={col.key}
                        className={`px-4 py-3 text-[11px] uppercase tracking-wide text-muted-foreground font-medium cursor-pointer hover:text-foreground transition-colors select-none ${col.align}`}
                        onClick={() => handleSort(col.key)}
                      >
                        <span className="inline-flex items-center gap-1">
                          {col.label}
                          <SortIcon column={col.key} />
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedProducts.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="h-40 text-center text-sm text-muted-foreground">
                        <div className="flex flex-col items-center gap-2 py-8">
                          <PackageCheck className="w-8 h-8 text-muted-foreground/30" />
                          <p>
                            {searchQuery || healthFilter
                              ? "No products match your filters."
                              : "No delivered product data yet."}
                          </p>
                          {(searchQuery || healthFilter) && (
                            <button
                              type="button"
                              onClick={() => { setSearchQuery(""); setHealthFilter(""); setCurrentPage(1); }}
                              className="text-xs text-primary hover:underline"
                            >
                              Clear all filters
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedProducts.map((product) => {
                      const isExpanded = expandedProduct === product.name;
                      const healthCfg = HEALTH_CONFIG[product.health];

                      return (
                        <Fragment key={product.name}>
                          {/* Main Row */}
                          <tr
                            className="hover:bg-muted/30 transition-colors cursor-pointer group"
                            onClick={() => toggleExpanded(product.name)}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <button type="button" className="p-0.5 text-muted-foreground group-hover:text-foreground transition-colors">
                                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                </button>
                                <span className="font-medium text-foreground truncate max-w-[200px]" title={product.name}>
                                  {product.name}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right text-foreground tabular-nums">
                              {product.unitsSold.toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right font-medium text-foreground tabular-nums">
                              {currency.format(product.revenue)}
                            </td>
                            <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
                              {product.hasCogs ? currency.format(product.cogs) : "—"}
                            </td>
                            <td className={`px-4 py-3 text-right font-medium tabular-nums ${
                              !product.hasCogs
                                ? "text-muted-foreground"
                                : product.grossProfit >= 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-red-600 dark:text-red-400"
                            }`}>
                              {product.hasCogs ? currency.format(product.grossProfit) : "—"}
                            </td>
                            <td className={`px-4 py-3 text-right font-medium tabular-nums ${
                              !product.hasCogs
                                ? "text-muted-foreground"
                                : product.marginPct >= 25
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : product.marginPct >= 10
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-red-600 dark:text-red-400"
                            }`}>
                              {product.hasCogs ? `${product.marginPct.toFixed(1)}%` : "—"}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              <span className="text-foreground">{product.velocity.toFixed(1)}</span>
                              <span className="text-[10px] text-muted-foreground ml-0.5">/wk</span>
                            </td>
                            <td className="px-4 py-3 text-center">
                              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${healthCfg.bg}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${healthCfg.dot}`} />
                                {healthCfg.label}
                              </span>
                            </td>
                          </tr>

                          {/* Expanded Detail Row */}
                          {isExpanded && (
                            <tr className="bg-muted/10">
                              <td colSpan={8} className="px-4 py-4">
                                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                  {/* Weekly Units Trend */}
                                  <div className="bg-card border rounded-lg p-3">
                                    <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide mb-2">
                                      Weekly Units (Last 8 Weeks)
                                    </p>
                                    <div className="flex items-end gap-1 h-16">
                                      {product.weeklyUnits.map((val, i) => {
                                        const max = Math.max(...product.weeklyUnits, 1);
                                        const pct = (val / max) * 100;
                                        return (
                                          <div key={i} className="flex-1 flex flex-col items-center gap-0.5">
                                            <span className="text-[9px] text-muted-foreground tabular-nums">{val}</span>
                                            <div
                                              className="w-full rounded-sm bg-primary/60 transition-all min-h-[2px]"
                                              style={{ height: `${Math.max(pct, 3)}%` }}
                                            />
                                            <span className="text-[9px] text-muted-foreground">W{i + 1}</span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                    <div className="mt-2 flex items-center justify-between">
                                      <span className="text-[10px] text-muted-foreground">Trend</span>
                                      <MiniTrendChart
                                        points={product.weeklyUnits}
                                        change={product.trendChange}
                                        label="vs prev week"
                                        compact
                                      />
                                    </div>
                                  </div>

                                  {/* Weekly Revenue Trend */}
                                  <div className="bg-card border rounded-lg p-3">
                                    <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide mb-2">
                                      Weekly Revenue (Last 8 Weeks)
                                    </p>
                                    <div className="flex items-end gap-1 h-16">
                                      {product.weeklyRevenue.map((val, i) => {
                                        const max = Math.max(...product.weeklyRevenue, 1);
                                        const pct = (val / max) * 100;
                                        return (
                                          <div key={i} className="flex-1 flex flex-col items-center gap-0.5">
                                            <span className="text-[9px] text-muted-foreground tabular-nums">{compactNumber.format(val)}</span>
                                            <div
                                              className="w-full rounded-sm bg-emerald-500/60 transition-all min-h-[2px]"
                                              style={{ height: `${Math.max(pct, 3)}%` }}
                                            />
                                            <span className="text-[9px] text-muted-foreground">W{i + 1}</span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                    <div className="mt-2 flex items-center justify-between">
                                      <span className="text-[10px] text-muted-foreground">Trend</span>
                                      <MiniTrendChart
                                        points={product.weeklyRevenue}
                                        change={percentChange(product.weeklyRevenue)}
                                        label="vs prev week"
                                        compact
                                      />
                                    </div>
                                  </div>

                                  {/* Health Breakdown */}
                                  <div className="bg-card border rounded-lg p-3">
                                    <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide mb-3">
                                      Health Factors
                                    </p>
                                    <div className="space-y-2.5">
                                      {/* Margin Factor */}
                                      <div className="flex items-center justify-between">
                                        <span className="text-xs text-muted-foreground">Margin</span>
                                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                          !product.hasCogs
                                            ? "bg-muted text-muted-foreground"
                                            : product.marginPct >= 25
                                              ? HEALTH_CONFIG.healthy.bg
                                              : product.marginPct >= 10
                                                ? HEALTH_CONFIG.watch.bg
                                                : HEALTH_CONFIG.critical.bg
                                        }`}>
                                          {!product.hasCogs ? "No data" : `${product.marginPct.toFixed(1)}%`}
                                        </span>
                                      </div>
                                      {/* Velocity Factor */}
                                      <div className="flex items-center justify-between">
                                        <span className="text-xs text-muted-foreground">Velocity</span>
                                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                          product.velocity >= productHealthData.medianVelocity && product.velocity > 0
                                            ? HEALTH_CONFIG.healthy.bg
                                            : product.velocity > 0
                                              ? HEALTH_CONFIG.watch.bg
                                              : HEALTH_CONFIG.critical.bg
                                        }`}>
                                          {product.velocity.toFixed(1)}/wk
                                          {product.velocity >= productHealthData.medianVelocity && product.velocity > 0
                                            ? " (above median)"
                                            : product.velocity > 0
                                              ? " (below median)"
                                              : " (no sales)"}
                                        </span>
                                      </div>
                                      {/* Trend Factor */}
                                      <div className="flex items-center justify-between">
                                        <span className="text-xs text-muted-foreground">Trend</span>
                                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                          product.trendChange >= -5
                                            ? HEALTH_CONFIG.healthy.bg
                                            : product.trendChange >= -25
                                              ? HEALTH_CONFIG.watch.bg
                                              : HEALTH_CONFIG.critical.bg
                                        }`}>
                                          {product.trendChange > 0 ? "+" : ""}{product.trendChange.toFixed(1)}%
                                        </span>
                                      </div>
                                      {/* Overall */}
                                      <div className="pt-2 border-t flex items-center justify-between">
                                        <span className="text-xs font-medium text-foreground">Overall</span>
                                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${healthCfg.bg}`}>
                                          <span className={`w-1.5 h-1.5 rounded-full ${healthCfg.dot}`} />
                                          {healthCfg.label}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {sortedProducts.length > 0 && (
              <div className="px-4 py-2 border-t bg-muted/10 flex items-center justify-between text-xs shrink-0">
                <p className="text-muted-foreground">
                  {pageStart + 1}–{Math.min(pageStart + ITEMS_PER_PAGE, sortedProducts.length)} of {sortedProducts.length} products
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage(safePage - 1)}
                    className="p-1.5 rounded-md border border-input hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 text-muted-foreground font-medium">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage(safePage + 1)}
                    className="p-1.5 rounded-md border border-input hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ── Recent Delivered Orders (compact) ── */}
          <div className="bg-card border rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b bg-muted/10 text-[11px] uppercase tracking-wide text-muted-foreground font-medium">
              Recent Delivered Orders
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/20 text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-3 text-left font-medium">Order</th>
                    <th className="px-4 py-3 text-left font-medium">Customer</th>
                    <th className="px-4 py-3 text-left font-medium">Date</th>
                    <th className="px-4 py-3 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {deliveredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="h-32 text-center text-sm text-muted-foreground">
                        No delivered orders yet.
                      </td>
                    </tr>
                  ) : (
                    [...deliveredOrders]
                      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                      .slice(0, 8)
                      .map((order) => (
                        <tr key={order.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3 font-medium text-foreground">{order.order_number}</td>
                          <td className="px-4 py-3 text-muted-foreground">{order.user_name || order.user_email}</td>
                          <td className="px-4 py-3 text-muted-foreground">{formatDate(order.created_at)}</td>
                          <td className="px-4 py-3 text-right font-medium text-foreground">{currency.format(order.total)}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
