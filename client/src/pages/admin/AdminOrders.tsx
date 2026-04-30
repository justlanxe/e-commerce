import { useMemo, useState } from "react";
import {
  Search,
  Filter,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  BarChart,
  TrendingUp,
} from "lucide-react";
import type { AdminOrderResponse } from "../../services/api";
import AdminOrderDetailsModal from "../../components/admin/AdminOrderDetailsModal";
import { MiniTrendChart } from "../../components/admin/MiniTrendChart";
import {
  BACKEND_ORDER_STATUS_OPTIONS,
  getAdminStatusLabel,
  getBackendStatusBadgeClass,
} from "../../lib/orderStatus";

interface AdminOrdersProps {
  orders: AdminOrderResponse[];
  isLoading?: boolean;
  onRefresh: () => Promise<void>;
  onUpdateStatus: (
    orderId: number,
    status: string,
    adminNotes?: string,
  ) => Promise<void>;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2,
  }).format(value || 0);
}

export default function AdminOrders({
  orders,
  isLoading = false,
  onRefresh,
  onUpdateStatus,
}: AdminOrdersProps) {
  const activeStatuses = useMemo(
    () => new Set(["pending", "confirmed", "paid", "processing", "shipped"]),
    [],
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [savingOrderId, setSavingOrderId] = useState<number | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderResponse | null>(
    null,
  );

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        query.length === 0 ||
        order.order_number.toLowerCase().includes(query) ||
        order.user_name.toLowerCase().includes(query) ||
        order.user_email.toLowerCase().includes(query) ||
        order.shipping_recipient_name.toLowerCase().includes(query) ||
        order.shipping_city.toLowerCase().includes(query);

      const matchesStatus =
        filterStatus === "all" || order.status === filterStatus;

      return matchesSearch && matchesStatus;
    });
  }, [orders, searchQuery, filterStatus]);

  const stats = useMemo(() => {
    const totalRevenue = orders.reduce((sum, order) => sum + order.total, 0);
    const activeFulfillment = orders.filter((order) =>
      ["pending", "confirmed", "paid", "processing", "shipped"].includes(
        order.status,
      ),
    ).length;

    return {
      totalOrders: orders.length,
      totalRevenue,
      activeFulfillment,
      delivered: orders.filter((order) => order.status === "delivered").length,
    };
  }, [orders]);

  const trendData = useMemo(() => {
    const weeks = 8;
    const millisPerWeek = 7 * 24 * 60 * 60 * 1000;
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (weeks - 1) * 7);

    const buckets = Array.from({ length: weeks }, () => ({
      totalOrders: 0,
      totalRevenue: 0,
      activeFulfillment: 0,
      delivered: 0,
    }));

    for (const order of orders) {
      const createdAt = new Date(order.created_at);
      if (Number.isNaN(createdAt.getTime()) || createdAt < start) {
        continue;
      }

      const index = Math.floor((createdAt.getTime() - start.getTime()) / millisPerWeek);
      if (index < 0 || index >= weeks) {
        continue;
      }

      const bucket = buckets[index];
      bucket.totalOrders += 1;
      bucket.totalRevenue += order.total;
      if (activeStatuses.has(order.status)) {
        bucket.activeFulfillment += 1;
      }
      if (order.status === "delivered") {
        bucket.delivered += 1;
      }
    }

    const toSeries = (selector: (bucket: (typeof buckets)[number]) => number) =>
      buckets.map((bucket) => selector(bucket));

    const percentChange = (series: number[]) => {
      if (series.length < 2) {
        return 0;
      }
      const current = series[series.length - 1];
      const previous = series[series.length - 2];
      if (previous === 0) {
        return current === 0 ? 0 : 100;
      }
      return Number((((current - previous) / previous) * 100).toFixed(1));
    };

    const totalOrdersSeries = toSeries((bucket) => bucket.totalOrders);
    const totalRevenueSeries = toSeries((bucket) => bucket.totalRevenue);
    const activeFulfillmentSeries = toSeries((bucket) => bucket.activeFulfillment);
    const deliveredSeries = toSeries((bucket) => bucket.delivered);

    return {
      totalOrdersSeries,
      totalRevenueSeries,
      activeFulfillmentSeries,
      deliveredSeries,
      totalOrdersChange: percentChange(totalOrdersSeries),
      totalRevenueChange: percentChange(totalRevenueSeries),
      activeFulfillmentChange: percentChange(activeFulfillmentSeries),
      deliveredChange: percentChange(deliveredSeries),
    };
  }, [orders, activeStatuses]);

  const handleRefresh = async () => {
    try {
      setIsRefreshing(true);
      await onRefresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleStatusChange = async (
    orderId: number,
    status: string,
    currentNotes: string,
  ) => {
    const notes = window.prompt(
      "Optional admin notes (leave blank to keep current notes):",
      currentNotes || "",
    );

    setSavingOrderId(orderId);
    try {
      await onUpdateStatus(orderId, status, notes === null ? currentNotes : notes);
    } finally {
      setSavingOrderId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <PackageCheck className="w-6 h-6 text-primary" />
            Orders Management
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Track customer orders and update fulfillment status.
          </p>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card border rounded-xl p-4 h-full flex flex-col">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Total Orders</p>
              <div className="mt-1 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-primary" />
                <p className="text-2xl font-bold">{stats.totalOrders}</p>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <p className="text-xs text-muted-foreground mt-1">All recorded orders</p>
                <MiniTrendChart
                  points={trendData.totalOrdersSeries}
                  change={trendData.totalOrdersChange}
                  label="vs last week"
                  compact
                />
              </div>
            </div>
            <div className="bg-card border rounded-xl p-4 h-full flex flex-col">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Total Revenue</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-base font-bold text-primary">₱</span>
                <p className="text-2xl font-bold">{formatCurrency(stats.totalRevenue).replace("₱", "").trim()}</p>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <p className="text-xs text-muted-foreground mt-1">Gross order revenue</p>
                <MiniTrendChart
                  points={trendData.totalRevenueSeries}
                  change={trendData.totalRevenueChange}
                  label="vs last week"
                  compact
                />
              </div>
            </div>
            <div className="bg-card border rounded-xl p-4 h-full flex flex-col">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Active Fulfillment</p>
              <div className="mt-1 flex items-center gap-2">
                <BarChart className="w-4 h-4 text-primary" />
                <p className="text-2xl font-bold">{stats.activeFulfillment}</p>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <p className="text-xs text-muted-foreground mt-1">Pending to shipped orders</p>
                <MiniTrendChart
                  points={trendData.activeFulfillmentSeries}
                  change={trendData.activeFulfillmentChange}
                  label="vs last week"
                  compact
                />
              </div>
            </div>
            <div className="bg-card border rounded-xl p-4 h-full flex flex-col">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Delivered</p>
              <div className="mt-1 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                <p className="text-2xl font-bold">{stats.delivered}</p>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <p className="text-xs text-muted-foreground mt-1">Completed deliveries</p>
                <MiniTrendChart
                  points={trendData.deliveredSeries}
                  change={trendData.deliveredChange}
                  label="vs last week"
                  compact
                />
              </div>
            </div>
          </div>

          <div className="bg-card border rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Filter className="w-4 h-4" />
              Filters
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search order #, customer, city..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="flex gap-2">
                <select
                  value={filterStatus}
                  onChange={(event) => setFilterStatus(event.target.value)}
                  aria-label="Filter orders by status"
                  title="Filter orders by status"
                  className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="all">All Statuses</option>
                  {BACKEND_ORDER_STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {getAdminStatusLabel(status)}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleRefresh}
                  className="px-3 py-2 rounded-lg border border-input hover:bg-muted/40 transition-colors"
                  title="Refresh orders"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="bg-card border rounded-xl overflow-hidden">
            {isLoading ? (
              <div className="flex items-center justify-center h-48">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-muted-foreground">
                <PackageCheck className="w-10 h-10 mb-2 opacity-40" />
                <p className="text-sm">No orders found for the selected filter</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-3 text-left">Order</th>
                      <th className="px-4 py-3 text-left">Customer</th>
                      <th className="px-4 py-3 text-left">Items</th>
                      <th className="px-4 py-3 text-left">Pre-order</th>
                      <th className="px-4 py-3 text-left">Total</th>
                      <th className="px-4 py-3 text-left">Status</th>
                      <th className="px-4 py-3 text-left">Created</th>
                      <th className="px-4 py-3 text-left">Admin Notes</th>
                      <th className="px-4 py-3 text-left">Update</th>
                      <th className="px-4 py-3 text-left">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">{order.order_number}</div>
                          <div className="text-xs text-muted-foreground">
                            {order.shipping_city}, {order.shipping_region}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">
                            {order.user_name || order.shipping_recipient_name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {order.user_email || "No email"}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-foreground">{order.items.length}</td>
                        <td className="px-4 py-3">
                          {order.has_preorder_items ? (
                            <span className="inline-flex rounded-full bg-amber-100 dark:bg-amber-900/30 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                              {order.preorder_items_count || 0}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground">
                          {formatCurrency(order.total)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${getBackendStatusBadgeClass(order.status)}`}
                          >
                            {getAdminStatusLabel(order.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {new Date(order.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground max-w-[220px]">
                          <div className="line-clamp-2">{order.admin_notes || "No notes"}</div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={order.status}
                            onChange={(event) =>
                              handleStatusChange(
                                order.id,
                                event.target.value,
                                order.admin_notes,
                              )
                            }
                            aria-label={`Update status for order ${order.order_number}`}
                            title={`Update status for order ${order.order_number}`}
                            disabled={savingOrderId === order.id}
                            className="w-36 px-2 py-1.5 text-xs border border-input rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                          >
                            {BACKEND_ORDER_STATUS_OPTIONS.map((status) => (
                              <option key={status} value={status}>
                                {getAdminStatusLabel(status)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => setSelectedOrder(order)}
                            className="px-3 py-1.5 text-xs font-medium rounded-md border border-input hover:bg-muted/40 transition-colors"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>

      <AdminOrderDetailsModal
        order={selectedOrder}
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />
    </div>
  );
}
