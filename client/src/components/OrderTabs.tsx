import { useState, useEffect } from "react";
import { ChevronRight, Loader2, Package, Wrench, Star } from "lucide-react";
import OrderDetails from "./OrderDetails";
import ReviewModal from "./ReviewModal";
import { apiService } from "../services/api";
import type { OrderResponse, OrderItemResponse } from "../services/api";
import { useToast } from "../context/ToastContext";

// Map backend statuses to frontend tab categories
type TabStatus =
  | "all"
  | "to_pay"
  | "to_ship"
  | "to_receive"
  | "delivered"
  | "completed"
  | "cancelled"
  | "return_refund";

const backendStatusToTab: Record<string, TabStatus> = {
  pending: "to_pay",
  confirmed: "to_pay",
  paid: "to_ship",
  processing: "to_ship",
  shipped: "to_receive",
  delivered: "delivered",
  cancelled: "cancelled",
  refunded: "return_refund",
};

const getTabStatus = (backendStatus: string): TabStatus =>
  backendStatusToTab[backendStatus] || "to_pay";

const statusStyles: Record<TabStatus, string> = {
  delivered:
    "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400",
  completed:
    "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400",
  to_pay: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400",
  to_ship: "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400",
  to_receive:
    "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400",
  cancelled:
    "bg-gray-100 dark:bg-gray-900/30 text-gray-700 dark:text-gray-400",
  return_refund:
    "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400",
  all: "bg-primary/10 text-primary",
};

const statusLabels: Record<TabStatus, string> = {
  all: "All",
  to_pay: "To Pay",
  to_ship: "To Ship",
  to_receive: "To Receive",
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
  return_refund: "Return/Refund",
};

export default function OrderTabs() {
  const [activeStatus, setActiveStatus] = useState<TabStatus>("all");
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
  const [markingDelivered, setMarkingDelivered] = useState<number | null>(null);
  const { addToast } = useToast();

  // Fetch orders from backend
  const fetchOrders = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await apiService.getOrders();
      setOrders(data);
    } catch (err) {
      console.error("Failed to fetch orders:", err);
      setError("Failed to load orders. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleViewDetails = (order: OrderResponse) => {
    setSelectedOrder(order);
    setShowOrderDetails(true);
  };

  const closeOrderDetails = () => {
    setShowOrderDetails(false);
    setSelectedOrder(null);
  };

  const handleMarkDelivered = async (orderId: number) => {
    setMarkingDelivered(orderId);
    try {
      await apiService.markOrderDelivered(orderId);
      addToast("Order marked as delivered", "success");
      await fetchOrders();
    } catch (err) {
      console.error("Failed to mark order as delivered:", err);
      addToast("Failed to mark order as delivered", "error");
    } finally {
      setMarkingDelivered(null);
    }
  };

  const handleReviewSuccess = async () => {
    await fetchOrders();
    setReviewingItem(null);
  };

  const getFilteredOrders = () => {
    if (activeStatus === "all") return orders;
    return orders.filter((o) => getTabStatus(o.status) === activeStatus);
  };

  const getStatusCount = (status: TabStatus) => {
    if (status === "all") return orders.length;
    return orders.filter((o) => getTabStatus(o.status) === status).length;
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
      <div className="border-b border-gray-200 dark:border-gray-800 mb-6">
        <div className="flex overflow-x-auto scrollbar-hide">
          {(Object.keys(statusLabels) as TabStatus[]).map((status) => (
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
                {statusLabels[status]}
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
                ? "You haven\'t placed any orders yet."
                : `No orders with status "${statusLabels[activeStatus]}".`}
            </p>
          </div>
        ) : (
          filteredOrders.map((order, idx) => {
            const tabStatus = getTabStatus(order.status);
            const firstItem = order.items[0];
            const totalItems = order.items.reduce(
              (sum, i) => sum + i.quantity,
              0,
            );
            const hasUnreviewedItems = order.items.some((i) => !i.has_review);
            const canMarkDelivered =
              order.status !== "delivered" &&
              order.status !== "cancelled" &&
              order.status !== "refunded";

            return (
              <div
                key={order.id}
                className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 hover:border-primary hover:shadow-lg transition-all group"
                style={{
                  animation: `slideInUp 0.4s ease-out ${
                    idx * 0.1
                  }s backwards`,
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
                            {totalItems}{" "}
                            {totalItems === 1 ? "item" : "items"}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <span
                          className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                            statusStyles[tabStatus]
                          }`}
                        >
                          {statusLabels[tabStatus]}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="text-lg font-bold text-foreground">
                        ₱{parseFloat(String(order.total)).toFixed(2)}
                      </div>

                      <div className="flex gap-3">
                        {/* Dev-only Mark Delivered button */}
                        {import.meta.env.DEV && canMarkDelivered && (
                          <button
                            onClick={() => handleMarkDelivered(order.id)}
                            disabled={markingDelivered === order.id}
                            className="flex items-center gap-2 px-3 py-2 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-sm font-medium hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-all disabled:opacity-50"
                          >
                            {markingDelivered === order.id ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Marking...
                              </>
                            ) : (
                              <>
                                <Wrench className="w-4 h-4" />
                                Mark Delivered
                              </>
                            )}
                          </button>
                        )}

                        {tabStatus === "to_pay" && (
                          <button className="px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:brightness-95 transition-all">
                            Pay Now
                          </button>
                        )}
                        {tabStatus === "to_receive" && (
                          <button className="px-4 py-2 rounded-full bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-all">
                            Confirm Received
                          </button>
                        )}
                        {(tabStatus === "delivered" || tabStatus === "completed") && (
                          <>
                            {hasUnreviewedItems && (
                              <button
                                onClick={() => {
                                  const unreviewedItem = order.items.find(
                                    (i) => !i.has_review,
                                  );
                                  if (unreviewedItem) {
                                    setReviewingItem(unreviewedItem);
                                  }
                                }}
                                className="flex items-center gap-2 px-4 py-2 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-sm font-medium hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-all"
                              >
                                <Star className="w-4 h-4" />
                                Write Review
                              </button>
                            )}
                            <button className="px-4 py-2 rounded-full border border-gray-200 dark:border-gray-800 text-foreground text-sm font-medium hover:bg-muted transition-all">
                              Buy Again
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleViewDetails(order)}
                          className="flex items-center gap-2 px-4 py-2 rounded-full border border-gray-200 dark:border-gray-800 text-foreground text-sm font-medium hover:bg-muted transition-all group-hover:border-primary"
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
