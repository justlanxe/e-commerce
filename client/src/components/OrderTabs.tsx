import { useState, useEffect, useCallback } from "react";
import {
  ChevronRight,
  Loader2,
  Package,
  Wrench,
  Star,
  ChevronDown,
  Clock,
  CheckCircle,
  Truck,
  XCircle,
  RotateCcw,
  RefreshCw,
} from "lucide-react";
import OrderDetails from "./OrderDetails";
import ReviewModal from "./ReviewModal";
import { apiService } from "../services/api";
import type { OrderResponse, OrderItemResponse } from "../services/api";
import { useToast } from "../context/ToastContext";
import {
  CUSTOMER_TAB_LABELS,
  getAdminStatusLabel,
  getBackendStatusBadgeClass,
  getTabStatusFromBackend,
  type BackendOrderStatus,
  type CustomerOrderTabStatus,
} from "../lib/orderStatus";

// Status options for admin testing menu - organized by dashboard tabs
const statusOptions: Array<{
  value: BackendOrderStatus;
  icon: typeof Clock;
  color: string;
}> = [
  {
    value: "pending",
    icon: Clock,
    color: "text-red-600 bg-red-100 dark:bg-red-900/30 hover:bg-red-200",
  },
  {
    value: "confirmed",
    icon: CheckCircle,
    color: "text-red-600 bg-red-100 dark:bg-red-900/30 hover:bg-red-200",
  },
  {
    value: "paid",
    icon: CheckCircle,
    color: "text-blue-600 bg-blue-100 dark:bg-blue-900/30 hover:bg-blue-200",
  },
  {
    value: "processing",
    icon: Package,
    color: "text-blue-600 bg-blue-100 dark:bg-blue-900/30 hover:bg-blue-200",
  },
  {
    value: "shipped",
    icon: Truck,
    color:
      "text-amber-600 bg-amber-100 dark:bg-amber-900/30 hover:bg-amber-200",
  },
  {
    value: "delivered",
    icon: CheckCircle,
    color:
      "text-green-600 bg-green-100 dark:bg-green-900/30 hover:bg-green-200",
  },
  {
    value: "cancelled",
    icon: XCircle,
    color: "text-gray-600 bg-gray-100 dark:bg-gray-900/30 hover:bg-gray-200",
  },
  {
    value: "refunded",
    icon: RotateCcw,
    color:
      "text-purple-600 bg-purple-100 dark:bg-purple-900/30 hover:bg-purple-200",
  },
];

export default function OrderTabs() {
  const [activeStatus, setActiveStatus] =
    useState<CustomerOrderTabStatus>("all");
  const [selectedOrder, setSelectedOrder] = useState<OrderResponse | null>(
    null,
  );
  const [showOrderDetails, setShowOrderDetails] = useState(false);
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewingItem, setReviewingItem] = useState<OrderItemResponse | null>(
    null,
  );
  const [updatingStatusOrderId, setUpdatingStatusOrderId] = useState<
    number | null
  >(null);
  const [showStatusMenuOrderId, setShowStatusMenuOrderId] = useState<
    number | null
  >(null);
  const [processingOrderActionId, setProcessingOrderActionId] = useState<
    number | null
  >(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { addToast } = useToast();

  // Fetch orders from backend
  const fetchOrders = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }

    setError(null);
    try {
      const data = await apiService.getOrders();
      setOrders(data);
    } catch (err) {
      console.error("Failed to fetch orders:", err);
      setError("Failed to load orders. Please try again.");
    } finally {
      if (!silent) {
        setIsLoading(false);
      } else {
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchOrders();

    // Keep order statuses fresh when admins update them.
    const intervalId = window.setInterval(() => {
      fetchOrders({ silent: true });
    }, 15000);

    const handleWindowFocus = () => {
      fetchOrders({ silent: true });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchOrders({ silent: true });
      }
    };

    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchOrders]);

  useEffect(() => {
    if (!selectedOrder) {
      return;
    }

    const updatedOrder = orders.find((o) => o.id === selectedOrder.id);
    if (updatedOrder) {
      setSelectedOrder(updatedOrder);
    }
  }, [orders, selectedOrder]);

  const handleViewDetails = (order: OrderResponse) => {
    setSelectedOrder(order);
    setShowOrderDetails(true);
  };

  const closeOrderDetails = () => {
    setShowOrderDetails(false);
    setSelectedOrder(null);
  };

  const handleStatusChange = async (orderId: number, newStatus: string) => {
    setUpdatingStatusOrderId(orderId);
    setShowStatusMenuOrderId(null);
    try {
      await apiService.updateOrderStatus(orderId, newStatus);
      const statusLabel = getAdminStatusLabel(newStatus);
      addToast(`Order status updated to ${statusLabel}`, "success");
      await fetchOrders();
    } catch (err) {
      console.error("Failed to update order status:", err);
      addToast("Failed to update order status", "error");
    } finally {
      setUpdatingStatusOrderId(null);
    }
  };

  const handleReviewSuccess = async () => {
    await fetchOrders();
    setReviewingItem(null);
  };

  const handlePayNow = async (order: OrderResponse) => {
    setProcessingOrderActionId(order.id);
    try {
      const result = await apiService.payOrderNow(order.id);
      if (result.checkout_url) {
        window.location.href = result.checkout_url;
        return;
      }
      addToast("Redirecting to payment...", "info");
    } catch (err) {
      console.error("Failed to create payment session:", err);
      addToast("Unable to start payment. Please try again later.", "error");
    } finally {
      setProcessingOrderActionId(null);
    }
  };

  const handleRequestReturn = async (order: OrderResponse) => {
    setProcessingOrderActionId(order.id);
    try {
      await apiService.requestOrderReturn(order.id);
      addToast("Return request submitted. Order moved to Return/Refund.", "success");
      await fetchOrders();
    } catch (err) {
      console.error("Failed to request return:", err);
      addToast("Unable to submit return request for this order.", "error");
    } finally {
      setProcessingOrderActionId(null);
    }
  };

  const handleConfirmReceived = async (order: OrderResponse) => {
    setProcessingOrderActionId(order.id);
    try {
      await apiService.confirmOrderReceived(order.id);
      addToast("Order marked as received successfully.", "success");
      await fetchOrders();
    } catch (err) {
      console.error("Failed to confirm received order:", err);
      addToast("Unable to confirm this order as received.", "error");
    } finally {
      setProcessingOrderActionId(null);
    }
  };

  const getFilteredOrders = () => {
    if (activeStatus === "all") return orders;
    return orders.filter(
      (order) => getTabStatusFromBackend(order.status) === activeStatus,
    );
  };

  const getStatusCount = (status: CustomerOrderTabStatus) => {
    if (status === "all") return orders.length;
    return orders.filter((o) => getTabStatusFromBackend(o.status) === status)
      .length;
  };

  const filteredOrders = getFilteredOrders();

  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 gap-3 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Loading orders...</span>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="text-center py-16">
        <div className="size-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mx-auto mb-4">
          <Package className="w-8 h-8 text-red-500" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-2">
          Something went wrong
        </h3>
        <p className="text-muted-foreground mb-4">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="px-6 py-2 rounded-full bg-primary text-primary-foreground font-medium hover:brightness-95 transition-all"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Status Tabs */}
      <div className="border-b border-border mb-6">
        <div className="flex items-center justify-between gap-3 mb-2">
          <p className="text-xs text-muted-foreground">
            {isRefreshing ? "Refreshing orders..." : "Orders auto-refresh every 15s"}
          </p>
          <button
            onClick={() => fetchOrders({ silent: true })}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-border text-xs font-medium text-foreground hover:bg-muted transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <div className="flex overflow-x-auto scrollbar-hide">
          {(Object.keys(CUSTOMER_TAB_LABELS) as CustomerOrderTabStatus[]).map((status) => (
            <button
              key={status}
              onClick={() => setActiveStatus(status)}
              className={`relative flex-shrink-0 px-6 py-4 text-sm font-medium transition-all duration-200 border-b-2 hover:text-primary ${
                activeStatus === status
                  ? "border-primary text-primary bg-primary/5"
                  : "border-transparent text-muted-foreground hover:border-gray-300"
              }`}
            >
              <span className="flex items-center gap-2">
                {CUSTOMER_TAB_LABELS[status]}
                {getStatusCount(status) > 0 && (
                  <span
                    className={`px-2 py-0.5 text-xs rounded-full ${
                      activeStatus === status
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {getStatusCount(status)}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Orders List */}
      <div className="space-y-4">
        {filteredOrders.length === 0 ? (
          <div className="text-center py-12">
            <div className="size-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl">📦</span>
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">
              No orders found
            </h3>
            <p className="text-muted-foreground">
              {activeStatus === "all"
                ? "You haven't placed any orders yet."
                : `No orders with status "${CUSTOMER_TAB_LABELS[activeStatus]}".`}
            </p>
          </div>
        ) : (
          filteredOrders.map((order, idx) => {
            const tabStatus = getTabStatusFromBackend(order.status);
            const firstItem = order.items[0];
            const totalItems = order.items.reduce(
              (sum, i) => sum + i.quantity,
              0,
            );
            const preorderUnits = order.items.reduce(
              (sum, i) => sum + (i.is_preorder ? i.quantity : 0),
              0,
            );
            const inStockUnits = Math.max(totalItems - preorderUnits, 0);
            const hasPreorderItems = preorderUnits > 0;
            const customDesignCount = order.items.filter(
              (i) => i.design_name || i.design_preview_url,
            ).length;
            const hasUnreviewedItems = order.items.some(
              (i) => !i.has_review && i.product_id !== null,
            );
            const isUpdatingThisOrder = updatingStatusOrderId === order.id;
            const showStatusMenuForThis = showStatusMenuOrderId === order.id;
            const isProcessingOrderAction = processingOrderActionId === order.id;

            return (
              <div
                key={order.id}
                className="bg-card border border-border rounded-2xl p-6 hover:border-primary hover:shadow-lg transition-all group"
                style={{
                  animation: `slideInUp 0.4s ease-out ${idx * 0.1}s backwards`,
                }}
              >
                <div className="flex flex-col lg:flex-row gap-6">
                  {/* Product Image */}
                  <div className="flex-shrink-0">
                    <div className="size-20 lg:size-24 rounded-xl overflow-hidden bg-muted">
                      {firstItem?.product_image ? (
                        <img
                          src={firstItem.product_image}
                          alt={firstItem.product_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <span className="text-2xl">📦</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Order Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
                      <div>
                        <h3 className="font-semibold text-foreground mb-1 truncate">
                          {firstItem?.product_name || "Order"}
                          {order.items.length > 1 && (
                            <span className="text-muted-foreground font-normal">
                              {" "}
                              +{order.items.length - 1} more
                            </span>
                          )}
                        </h3>
                        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                          <span>Order {order.order_number}</span>
                          <span>•</span>
                          <span>
                            {new Date(order.created_at).toLocaleDateString(
                              "en-US",
                              {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              },
                            )}
                          </span>
                          <span>•</span>
                          <span>
                            {totalItems} {totalItems === 1 ? "item" : "items"}
                          </span>
                          {order.items.some((i) => i.is_personalized) && (
                            <>
                              <span>•</span>
                              <span className="text-amber-600 dark:text-amber-400">
                                ✦ Personalized
                              </span>
                            </>
                          )}
                          {customDesignCount > 0 && (
                            <>
                              <span>•</span>
                              <span className="text-primary">
                                {customDesignCount} custom design
                                {customDesignCount > 1 ? "s" : ""}
                              </span>
                            </>
                          )}
                          {hasPreorderItems && (
                            <>
                              <span>•</span>
                              <span className="text-amber-700 dark:text-amber-300 font-medium">
                                {preorderUnits} pre-order
                                {preorderUnits > 1 ? " units" : " unit"}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <span
                          className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${getBackendStatusBadgeClass(
                            order.status,
                          )}`}
                        >
                          {CUSTOMER_TAB_LABELS[tabStatus]}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="text-lg font-bold text-foreground">
                          ₱{parseFloat(String(order.total)).toFixed(2)}
                        </div>
                        {hasPreorderItems && (
                          <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                            {inStockUnits > 0
                              ? `Split fulfillment: ${inStockUnits} in-stock, ${preorderUnits} pre-order`
                              : `Pre-order only: ${preorderUnits} unit${preorderUnits > 1 ? "s" : ""}`}
                          </p>
                        )}
                      </div>

                      <div className="flex gap-3">
                        {/* Dev-only Status Change Menu */}
                        {import.meta.env.DEV && (
                          <div className="relative">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowStatusMenuOrderId(
                                  showStatusMenuForThis ? null : order.id,
                                );
                              }}
                              disabled={isUpdatingThisOrder}
                              className="flex items-center gap-2 px-3 py-2 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-sm font-medium hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-all disabled:opacity-50 whitespace-nowrap"
                            >
                              {isUpdatingThisOrder ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  Updating...
                                </>
                              ) : (
                                <>
                                  <Wrench className="w-4 h-4" />
                                  <span className="hidden sm:inline">
                                    Status
                                  </span>
                                  <ChevronDown className="w-4 h-4" />
                                </>
                              )}
                            </button>

                            {/* Status Dropdown Menu */}
                            {showStatusMenuForThis && (
                              <div className="absolute top-full left-0 mt-2 w-56 bg-card border border-border rounded-xl shadow-xl overflow-hidden z-50 animate-scaleIn">
                                <div className="p-2 border-b border-border bg-muted/50">
                                  <p className="text-xs font-medium text-muted-foreground px-2 py-1">
                                    DEV: Change Status
                                  </p>
                                </div>
                                <div className="max-h-80 overflow-y-auto p-1">
                                  {statusOptions.map((statusOption) => {
                                    const Icon = statusOption.icon;
                                    const isCurrentStatus =
                                      order.status === statusOption.value;
                                    return (
                                      <button
                                        key={statusOption.value}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleStatusChange(
                                            order.id,
                                            statusOption.value,
                                          );
                                        }}
                                        disabled={isCurrentStatus}
                                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                                          isCurrentStatus
                                            ? "opacity-50 cursor-not-allowed bg-muted/50"
                                            : statusOption.color
                                        }`}
                                      >
                                        {statusOption.value === "paid" ? (
                                          <span className="w-4 h-4 flex items-center justify-center text-xs font-bold">₱</span>
                                        ) : (
                                          <Icon className="w-4 h-4" />
                                        )}
                                        <span className="flex-1 text-left">
                                          {getAdminStatusLabel(statusOption.value)}
                                        </span>
                                        {isCurrentStatus && (
                                          <CheckCircle className="w-4 h-4" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {tabStatus === "to_pay" && (
                          <button
                            onClick={() => handlePayNow(order)}
                            disabled={isProcessingOrderAction}
                            className="px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:brightness-95 transition-all disabled:opacity-60"
                          >
                            {isProcessingOrderAction ? "Processing..." : "Pay Now"}
                          </button>
                        )}
                        {tabStatus === "to_receive" && (
                          <button
                            onClick={() => handleConfirmReceived(order)}
                            disabled={isProcessingOrderAction}
                            className="px-4 py-2 rounded-full bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-all disabled:opacity-60"
                          >
                            {isProcessingOrderAction ? "Processing..." : "Confirm Received"}
                          </button>
                        )}
                        {tabStatus === "completed" && (
                          <>
                            {hasUnreviewedItems && (
                              <button
                                onClick={() => {
                                  const unreviewedItem = order.items.find(
                                    (i) => !i.has_review && i.product_id !== null,
                                  );
                                  if (unreviewedItem) {
                                    setReviewingItem(unreviewedItem);
                                  } else {
                                    addToast(
                                      "This product is no longer available and cannot be reviewed.",
                                      "error",
                                    );
                                  }
                                }}
                                className="flex items-center gap-2 px-4 py-2 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-sm font-medium hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-all"
                              >
                                <Star className="w-4 h-4" />
                                Write Review
                              </button>
                            )}
                            <button className="px-4 py-2 rounded-full border border-border text-foreground text-sm font-medium hover:bg-muted transition-all">
                              Buy Again
                            </button>
                            <button
                              onClick={() => handleRequestReturn(order)}
                              disabled={isProcessingOrderAction}
                              className="px-4 py-2 rounded-full border border-border text-foreground text-sm font-medium hover:bg-muted transition-all disabled:opacity-60"
                            >
                              {isProcessingOrderAction ? "Submitting..." : "Request Return"}
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleViewDetails(order)}
                          className="flex items-center gap-2 px-4 py-2 rounded-full border border-border text-foreground text-sm font-medium hover:bg-muted transition-all group-hover:border-primary"
                        >
                          View Details
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <OrderDetails
          order={selectedOrder}
          isOpen={showOrderDetails}
          onClose={closeOrderDetails}
          onOrderUpdated={fetchOrders}
        />
      )}

      {/* Review Modal */}
      {reviewingItem && (
        <ReviewModal
          isOpen={!!reviewingItem}
          onClose={() => setReviewingItem(null)}
          orderItem={reviewingItem}
          onSuccess={handleReviewSuccess}
        />
      )}
    </div>
  );
}
