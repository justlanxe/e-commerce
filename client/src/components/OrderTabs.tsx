import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  ChevronRight,
  Loader2,
  Package,
  Star,
  RefreshCw,
} from "lucide-react";
import OrderDetails from "./OrderDetails";
import ReviewModal from "./ReviewModal";
import { apiService } from "../services/api";
import type { OrderResponse, OrderItemResponse } from "../services/api";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import {
  CUSTOMER_TAB_LABELS,
  getTabStatusFromBackend,
  type CustomerOrderTabStatus,
} from "../lib/orderStatus";



export default function OrderTabs() {
  const { user } = useAuth();
  const [activeStatus, setActiveStatus] =
    useState<CustomerOrderTabStatus>("to_pay");
  const [isStuck, setIsStuck] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const endSentinelRef = useRef<HTMLDivElement>(null);

  const scrollToTabs = useCallback(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const top = sentinel.getBoundingClientRect().top + window.scrollY - 73;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, []);

  useEffect(() => {
    const HEADER_HEIGHT = 73;
    const checkSticky = () => {
      const sentinel = sentinelRef.current;
      const endSentinel = endSentinelRef.current;
      if (!sentinel) return;
      const topPast = sentinel.getBoundingClientRect().top < HEADER_HEIGHT;
      const bottomVisible = endSentinel
        ? endSentinel.getBoundingClientRect().top > HEADER_HEIGHT
        : true;
      setIsStuck(topPast && bottomVisible);
    };
    window.addEventListener("scroll", checkSticky, { passive: true });
    checkSticky();
    return () => window.removeEventListener("scroll", checkSticky);
  }, []);
  const [seenSet, setSeenSet] = useState<Set<string>>(new Set());

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    const raw = window.localStorage.getItem(`orders:seenSignature:${uid}`) || "";
    setSeenSet(new Set(raw.split("|").filter(Boolean)));
  }, [user?.uid]);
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

  const unseenByTab = useMemo(() => {
    if (orders.length === 0) return {} as Record<string, number>;
    const counts: Record<string, number> = {};
    orders.forEach((order) => {
      const entry = `${order.id}:${order.status}:${order.created_at || ""}:${order.paid_at || ""}:${order.shipped_at || ""}:${order.delivered_at || ""}`;
      if (!seenSet.has(entry)) {
        const tab = getTabStatusFromBackend(order.status);
        counts[tab] = (counts[tab] || 0) + 1;
      }
    });
    return counts;
  }, [orders, seenSet]);

  const markTabAsSeen = (status: CustomerOrderTabStatus) => {
    const uid = user?.uid;
    if (!uid) return;
    // Always read fresh from localStorage to avoid overwriting previously seen entries
    const raw = window.localStorage.getItem(`orders:seenSignature:${uid}`) || "";
    const newSeenSet = new Set(raw.split("|").filter(Boolean));
    orders.filter((o) => getTabStatusFromBackend(o.status) === status).forEach((order) => {
      newSeenSet.add(`${order.id}:${order.status}:${order.created_at || ""}:${order.paid_at || ""}:${order.shipped_at || ""}:${order.delivered_at || ""}`);
    });
    setSeenSet(newSeenSet);
    window.localStorage.setItem(`orders:seenSignature:${uid}`, Array.from(newSeenSet).join("|"));
    window.dispatchEvent(new Event("orders-notification-updated"));
  };

  const filteredOrders = getFilteredOrders();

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
      {/* Sentinel — at the TOP of the tab bar to detect when it reaches the header */}
      <div ref={sentinelRef} className="h-px" />

      {/* Fixed copy shown only when stuck on mobile */}
      {isStuck && (
        <div className="fixed top-[72px] left-0 right-0 z-[45] bg-background border-b border-border lg:hidden px-4 md:px-10">
          <div className="flex overflow-x-auto scrollbar-hide">
            {(Object.keys(CUSTOMER_TAB_LABELS) as CustomerOrderTabStatus[]).filter((s) => s !== "all").map((status) => {
              const tabUnseen = unseenByTab[status] || 0;
              return (
                <button
                  key={status}
                  onClick={() => { setActiveStatus(status); markTabAsSeen(status); scrollToTabs(); }}
                  className={`relative flex-shrink-0 px-6 py-3 text-sm font-medium transition-all duration-200 border-b-2 hover:text-primary ${
                    activeStatus === status
                      ? "border-primary text-primary bg-primary/5"
                      : "border-transparent text-muted-foreground hover:border-gray-300"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {CUSTOMER_TAB_LABELS[status]}
                    {tabUnseen > 0 && activeStatus !== status ? (
                      <span className="px-2 py-0.5 text-xs rounded-full bg-red-500 text-white font-bold">{tabUnseen}</span>
                    ) : getStatusCount(status) > 0 ? (
                      <span className={`px-2 py-0.5 text-xs rounded-full ${
                        activeStatus === status ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                      }`}>{getStatusCount(status)}</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Status Tabs (in-flow, always rendered — invisible when fixed clone is active to prevent dual view) */}
      <div className={`lg:sticky lg:top-[130px] lg:z-[45] bg-background border-b border-border mb-6 ${isStuck ? "lg:visible invisible" : ""}`}>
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
          {(Object.keys(CUSTOMER_TAB_LABELS) as CustomerOrderTabStatus[]).filter((s) => s !== "all").map((status) => {
            const tabUnseen = unseenByTab[status] || 0;
            return (
            <button
              key={status}
              onClick={() => { setActiveStatus(status); markTabAsSeen(status); scrollToTabs(); }}
              className={`relative flex-shrink-0 px-6 py-4 text-sm font-medium transition-all duration-200 border-b-2 hover:text-primary ${
                activeStatus === status
                  ? "border-primary text-primary bg-primary/5"
                  : "border-transparent text-muted-foreground hover:border-gray-300"
              }`}
            >
              <span className="flex items-center gap-2">
                {CUSTOMER_TAB_LABELS[status]}
                {tabUnseen > 0 && activeStatus !== status ? (
                  <span className="px-2 py-0.5 text-xs rounded-full bg-red-500 text-white font-bold">
                    {tabUnseen}
                  </span>
                ) : getStatusCount(status) > 0 ? (
                  <span
                    className={`px-2 py-0.5 text-xs rounded-full ${
                      activeStatus === status
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {getStatusCount(status)}
                  </span>
                ) : null}
              </span>
            </button>
          )})}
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
            const hasPreorderItems = preorderUnits > 0;
            const customDesignCount = order.items.filter(
              (i) => i.design_name || i.design_preview_url,
            ).length;
            const hasUnreviewedItems = order.items.some(
              (i) => !i.has_review && i.product_id !== null,
            );
            const isProcessingOrderAction = processingOrderActionId === order.id;

            return (
              <div
                key={order.id}
                className="relative bg-card border border-border rounded-2xl p-4 sm:p-6 hover:border-primary hover:shadow-lg transition-all group"
                style={{
                  animation: `slideInUp 0.4s ease-out ${idx * 0.1}s backwards`,
                }}
              >
                {/* Price - absolute top right */}
                <span className="absolute top-3 right-3 text-sm font-bold text-foreground">
                  ₱{parseFloat(String(order.total)).toFixed(2)}
                </span>

                <div className="flex flex-row gap-3 sm:gap-6">
                  {/* Product Image */}
                  <div className="flex-shrink-0">
                    <div className="size-20 sm:size-20 lg:size-24 rounded-xl overflow-hidden bg-muted">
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
                    <div className="flex flex-col gap-1 mb-2 pr-16 sm:pr-0">
                      <div>
                        <h3 className="font-bold text-foreground text-sm sm:text-base mb-1 leading-tight">
                          {firstItem?.product_name || "Order"}
                          {order.items.length > 1 && (
                            <span className="text-muted-foreground font-normal">
                              {" "}
                              +{order.items.length - 1} more
                            </span>
                          )}
                        </h3>
                        <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                          <span>{order.order_number}</span>
                          <div className="flex items-center gap-1.5">
                            <span>
                              {new Date(order.created_at).toLocaleDateString(
                                "en-US",
                                { month: "short", day: "numeric", year: "numeric" },
                              )}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>•</span>
                            <span>{totalItems} {totalItems === 1 ? "item" : "items"}</span>
                            {order.items.some((i) => i.is_personalized) && (
                              <>
                                <span>•</span>
                                <span className="text-amber-600 dark:text-amber-400">✦ Personalized</span>
                              </>
                            )}
                            {customDesignCount > 0 && (
                              <>
                                <span>•</span>
                                <span className="text-primary">{customDesignCount} custom design{customDesignCount > 1 ? "s" : ""}</span>
                              </>
                            )}
                            {hasPreorderItems && (
                              <>
                                <span>•</span>
                                <span className="text-amber-700 dark:text-amber-300 font-medium">{preorderUnits} pre-order{preorderUnits > 1 ? " units" : " unit"}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                    </div>

                    <div className="flex justify-end gap-2 mt-2">
                        <button
                          onClick={() => handleViewDetails(order)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border text-foreground text-xs sm:text-sm font-medium hover:bg-muted transition-all group-hover:border-primary"
                        >
                          View Details
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        {tabStatus === "to_pay" && (
                          <button
                            onClick={() => handlePayNow(order)}
                            disabled={isProcessingOrderAction}
                            className="px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs sm:text-sm font-medium hover:brightness-95 transition-all disabled:opacity-60 whitespace-nowrap"
                          >
                            {isProcessingOrderAction ? "Processing..." : "Pay Now"}
                          </button>
                        )}
                        {tabStatus === "to_receive" && (
                          <button
                            onClick={() => handleConfirmReceived(order)}
                            disabled={isProcessingOrderAction}
                            className="px-3 py-1.5 rounded-full bg-green-600 text-white text-xs sm:text-sm font-medium hover:bg-green-700 transition-all disabled:opacity-60 whitespace-nowrap"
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
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs sm:text-sm font-medium hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-all"
                              >
                                <Star className="w-4 h-4" />
                                Write Review
                              </button>
                            )}
                            <button
                              onClick={() => handleRequestReturn(order)}
                              disabled={isProcessingOrderAction}
                              className="px-3 py-1.5 rounded-full border border-border text-foreground text-xs sm:text-sm font-medium hover:bg-muted transition-all disabled:opacity-60"
                            >
                              {isProcessingOrderAction ? "Submitting..." : "Request Return"}
                            </button>
                          </>
                        )}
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

      {/* Bottom sentinel — when this scrolls above the header the orders section is done */}
      <div ref={endSentinelRef} className="h-px" />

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
