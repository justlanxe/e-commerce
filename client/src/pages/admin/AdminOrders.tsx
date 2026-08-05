import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  BarChart,
  TrendingUp,
  Pencil,
  Eye,
  Package,
  Palette,
  Truck,
} from "lucide-react";
import type {
  AdminOrderResponse,
  DeliveryBookingPayload,
  OrderItemResponse,
} from "../../services/api";
import AdminOrderDetailsModal from "../../components/admin/AdminOrderDetailsModal";
import AdminDesignPreviewModal from "../../components/admin/AdminDesignPreviewModal";
import OrderStatusChangeModal from "../../components/admin/OrderStatusChangeModal";
import BookDeliveryModal from "../../components/admin/BookDeliveryModal";
import AdminSearchFilterBar from "../../components/admin/AdminSearchFilterBar";
import type { FilterRow } from "../../components/admin/AdminSearchFilterBar";
import { MiniTrendChart } from "../../components/admin/MiniTrendChart";
import {
  useAdminBookDelivery,
  useAdminOrders,
  useAdminUpdateOrderStatus,
} from "../../hooks/useAdmin";
import {
  BACKEND_ORDER_STATUS_OPTIONS,
  getAdminStatusLabel,
  getBackendStatusBadgeClass,
} from "../../lib/orderStatus";

interface AdminOrdersProps {
  isPreorder?: boolean;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 2,
  }).format(value || 0);
}

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "All Statuses" },
  ...BACKEND_ORDER_STATUS_OPTIONS.map((s) => ({
    value: s,
    label: getAdminStatusLabel(s),
  })),
];

export default function AdminOrders({
  isPreorder = false,
}: AdminOrdersProps) {
  const { data: orders = [], isLoading } = useAdminOrders();
  const updateOrderStatusMutation = useAdminUpdateOrderStatus();
  const bookDeliveryMutation = useAdminBookDelivery();
  const queryClient = useQueryClient();
  const activeStatuses = useMemo(
    () => new Set(["pending", "confirmed", "paid", "processing", "shipped"]),
    [],
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterProduct, setFilterProduct] = useState<string>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderResponse | null>(
    null,
  );
  const [statusChangeOrder, setStatusChangeOrder] =
    useState<AdminOrderResponse | null>(null);
  const [deliveryOrder, setDeliveryOrder] =
    useState<AdminOrderResponse | null>(null);
  const [designPreview, setDesignPreview] = useState<{
    item: OrderItemResponse;
    userId: number | null;
    orderNumber: string;
  } | null>(null);

  const getDesignItem = (order: AdminOrderResponse) =>
    order.items.find((i) => i.is_personalized && i.design_preview_url);

  const relevantOrders = useMemo(() => {
    if (!isPreorder) return orders;
    return orders.filter((order) => order.items.some((i) => i.is_preorder));
  }, [orders, isPreorder]);

  const ordersWithQueue = useMemo(() => {
    if (!isPreorder) return relevantOrders;
    return [...relevantOrders].sort((a, b) => {
      const aPos = Math.min(...a.items.filter(i => i.is_preorder && i.preorder_queue_position != null).map(i => i.preorder_queue_position as number), Infinity);
      const bPos = Math.min(...b.items.filter(i => i.is_preorder && i.preorder_queue_position != null).map(i => i.preorder_queue_position as number), Infinity);
      return aPos - bPos;
    });
  }, [relevantOrders, isPreorder]);

  const productFilterOptions = useMemo(() => {
    if (!isPreorder) return [];
    const names = new Set<string>();
    for (const order of relevantOrders) {
      for (const item of order.items) {
        if (item.is_preorder) names.add(item.product_name);
      }
    }
    return [
      { value: "all", label: "All Products" },
      ...[...names].sort().map((n) => ({ value: n, label: n })),
    ];
  }, [relevantOrders, isPreorder]);

  const filteredOrders = useMemo(() => {
    return ordersWithQueue.filter((order) => {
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

      const matchesProduct =
        !isPreorder ||
        filterProduct === "all" ||
        order.items.some((i) => i.is_preorder && i.product_name === filterProduct);

      return matchesSearch && matchesStatus && matchesProduct;
    });
  }, [ordersWithQueue, searchQuery, filterStatus, filterProduct, isPreorder]);

  const stats = useMemo(() => {
    const totalRevenue = relevantOrders.reduce((sum, order) => sum + order.total, 0);
    const activeFulfillment = relevantOrders.filter((order) =>
      ["pending", "confirmed", "paid", "processing", "shipped"].includes(
        order.status,
      ),
    ).length;

    return {
      totalOrders: relevantOrders.length,
      totalRevenue,
      activeFulfillment,
      delivered: relevantOrders.filter((order) => order.status === "delivered").length,
    };
  }, [relevantOrders]);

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

    for (const order of relevantOrders) {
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
  }, [relevantOrders, activeStatuses]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
    setIsRefreshing(false);
  };

  const handleStatusConfirm = async (newStatus: string, adminNotes: string) => {
    if (!statusChangeOrder) return;
    await updateOrderStatusMutation.mutateAsync({
      orderId: statusChangeOrder.id,
      data: { status: newStatus, admin_notes: adminNotes },
    });
  };

  const handleBookDelivery = async (payload: DeliveryBookingPayload) => {
    if (!deliveryOrder) return;
    await bookDeliveryMutation.mutateAsync({
      orderId: deliveryOrder.id,
      data: payload,
    });
  };

  const filterRows: FilterRow[] = [
    {
      key: "status",
      label: "Status",
      options: STATUS_FILTER_OPTIONS,
      value: filterStatus,
      onChange: (v) => setFilterStatus(v),
      resetValue: "all",
    },
    ...(isPreorder
      ? [
          {
            key: "product",
            label: "Product",
            options: productFilterOptions,
            value: filterProduct,
            onChange: (v: string) => setFilterProduct(v),
            resetValue: "all",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <PackageCheck className="w-6 h-6 text-primary" />
            {isPreorder ? "Pre-orders Management" : "Orders Management"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {isPreorder ? "Track and manage pre-order requests." : "Track customer orders and update fulfillment status."}
          </p>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card border rounded-xl p-4 h-full flex flex-col">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">{isPreorder ? "Total Pre-orders" : "Total Orders"}</p>
              <div className="mt-1 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-primary" />
                <p className="text-2xl font-bold">{stats.totalOrders}</p>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <p className="text-xs text-muted-foreground mt-1">{isPreorder ? "All pre-order records" : "All recorded orders"}</p>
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

          {/* Orders table card */}
          <div className="bg-card border rounded-xl overflow-hidden">
            <AdminSearchFilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Search order #, customer, city…"
              filters={filterRows}
              title={isPreorder ? "All Pre-orders" : "All Orders"}
              titleIcon={<ShoppingBag className="w-4 h-4 text-primary" />}
              countLabel={`${filteredOrders.length} order${filteredOrders.length !== 1 ? "s" : ""}`}
              trailing={
                <button
                  onClick={handleRefresh}
                  className="p-2 rounded-lg border border-input hover:bg-muted/40 transition-colors"
                  title="Refresh orders"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                  />
                </button>
              }
            />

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
                    <tr className="border-b bg-muted/20 text-[11px] uppercase tracking-wide text-muted-foreground">
                      {isPreorder && <th className="px-3 py-3 text-center font-medium">Queue</th>}
                      <th className="px-4 py-3 text-left font-medium">Order</th>
                      <th className="px-4 py-3 text-left font-medium">Customer</th>
                      <th className="px-4 py-3 text-center font-medium">Items</th>
                      <th className="px-4 py-3 text-right font-medium">Total</th>
                      <th className="px-4 py-3 text-left font-medium">Status</th>
                      <th className="px-4 py-3 text-left font-medium">Created</th>
                      <th className="px-4 py-3 text-left font-medium">Notes</th>
                      <th className="px-4 py-3 text-center font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredOrders.map((order, rowIdx) => (
                      <tr key={order.id} className="hover:bg-muted/30 transition-colors group">
                        {isPreorder && (() => {
                          const positions = order.items
                            .filter(i => i.preorder_queue_position != null)
                            .map(i => i.preorder_queue_position as number);
                          const queueNum = positions.length > 0 ? Math.min(...positions) : rowIdx + 1;
                          return (
                            <td className="px-3 py-3 text-center">
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs border border-primary/20">
                                #{queueNum}
                              </span>
                            </td>
                          );
                        })()}
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">{order.order_number}</div>
                          <div className="text-xs text-muted-foreground">
                            {order.shipping_city}, {order.shipping_region}
                          </div>
                          {order.items.some((i) => i.is_personalized) && (
                            <span className="inline-flex items-center gap-1 mt-1 rounded-full bg-violet-100 dark:bg-violet-900/30 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300 whitespace-nowrap">
                              <Palette className="w-2.5 h-2.5" />
                              Personalized
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">
                            {order.user_name || order.shipping_recipient_name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {order.user_email || "No email"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-center gap-1">
                            <div className="flex items-center">
                              {order.items.slice(0, 3).map((item, i) => (
                                <div
                                  key={item.id}
                                  className="relative w-8 h-8 rounded-lg border-2 border-card overflow-visible bg-muted flex-shrink-0 flex items-center justify-center"
                                  style={{ marginLeft: i > 0 ? "-6px" : 0, zIndex: order.items.length - i }}
                                  title={item.product_name}
                                >
                                  <div className="w-full h-full rounded-lg overflow-hidden flex items-center justify-center">
                                    {item.product_image ? (
                                      <img src={item.product_image} alt={item.product_name} className="w-full h-full object-cover" />
                                    ) : (
                                      <Package className="w-3.5 h-3.5 text-muted-foreground" />
                                    )}
                                  </div>
                                  {isPreorder && (
                                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[14px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[9px] font-bold leading-none px-0.5 border border-card z-10">
                                      {order.status === 'paid' ? item.quantity : (item.fulfilled_quantity || 0)}/{item.quantity}
                                    </span>
                                  )}
                                </div>
                              ))}
                              {order.items.length > 3 && (
                                <div
                                  className="w-8 h-8 rounded-lg border-2 border-card bg-muted flex items-center justify-center text-[10px] font-semibold text-muted-foreground flex-shrink-0"
                                  style={{ marginLeft: "-6px" }}
                                >
                                  +{order.items.length - 3}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-muted-foreground">{order.items.length} item{order.items.length !== 1 ? "s" : ""}</span>
                              {!isPreorder && order.has_preorder_items && (
                                <span className="inline-flex items-center rounded-full bg-amber-100 dark:bg-amber-900/30 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300 whitespace-nowrap">
                                  {order.preorder_items_count || 0} PO
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-foreground">
                          {formatCurrency(order.total)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${getBackendStatusBadgeClass(order.status)}`}
                          >
                            {getAdminStatusLabel(order.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {new Date(order.created_at).toLocaleDateString()}
                          <div className="text-[10px]">
                            {new Date(order.created_at).toLocaleTimeString()}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground max-w-[180px]">
                          <div className="line-clamp-2">{order.admin_notes || "—"}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => setStatusChangeOrder(order)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 transition-colors"
                              title={`Update status for ${order.order_number}`}
                            >
                              <Pencil className="w-3 h-3" />
                              Status
                            </button>
                            {/* Booking a courier only makes sense once the goods
                                are paid for; the server enforces the same rule. */}
                            {["paid", "processing", "shipped"].includes(
                              order.status,
                            ) && (
                              <button
                                onClick={() => setDeliveryOrder(order)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-input hover:bg-muted/50 transition-colors"
                                title={
                                  order.delivery
                                    ? `Update delivery booking for ${order.order_number}`
                                    : `Book delivery for ${order.order_number}`
                                }
                              >
                                <Truck className="w-3 h-3" />
                                {order.delivery ? "Delivery" : "Book"}
                              </button>
                            )}
                            <button
                              onClick={() => setSelectedOrder(order)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-input hover:bg-muted/50 transition-colors"
                              title="View order details"
                            >
                              <Eye className="w-3 h-3" />
                              View
                            </button>
                            {(() => {
                              const designItem = getDesignItem(order);
                              return (
                                designItem && (
                                  <button
                                    onClick={() =>
                                      setDesignPreview({
                                        item: designItem,
                                        userId: order.user_id,
                                        orderNumber: order.order_number,
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-input hover:bg-muted/50 transition-colors"
                                    title="View customer design"
                                  >
                                    <Palette className="w-3 h-3" />
                                    Design
                                  </button>
                                )
                              );
                            })()}
                          </div>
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

      <BookDeliveryModal
        isOpen={!!deliveryOrder}
        onClose={() => setDeliveryOrder(null)}
        onConfirm={handleBookDelivery}
        orderNumber={deliveryOrder?.order_number || ""}
        customerName={
          deliveryOrder?.user_name ||
          deliveryOrder?.shipping_recipient_name ||
          "Customer"
        }
        existingDelivery={deliveryOrder?.delivery ?? null}
      />

      <OrderStatusChangeModal
        isOpen={!!statusChangeOrder}
        onClose={() => setStatusChangeOrder(null)}
        onConfirm={handleStatusConfirm}
        orderNumber={statusChangeOrder?.order_number || ""}
        customerName={
          statusChangeOrder?.user_name ||
          statusChangeOrder?.shipping_recipient_name ||
          ""
        }
        currentStatus={statusChangeOrder?.status || "pending"}
        currentAdminNotes={statusChangeOrder?.admin_notes || ""}
      />

      <AdminDesignPreviewModal
        item={designPreview?.item ?? null}
        customerUserId={designPreview?.userId ?? null}
        orderNumber={designPreview?.orderNumber}
        isOpen={!!designPreview}
        onClose={() => setDesignPreview(null)}
      />
    </div>
  );
}
