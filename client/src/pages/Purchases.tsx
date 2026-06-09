import { useSearchParams, useNavigate } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import { ArrowLeft } from "lucide-react";
import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  ChevronRight,
  Package,
  Star,
  Loader2,
  Search,
  X,
} from "lucide-react";
import OrderDetails from "../components/OrderDetails";
import ReviewModal from "../components/ReviewModal";
import { apiService } from "../services/api";
import type { OrderResponse, OrderItemResponse } from "../services/api";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import {
  CUSTOMER_TAB_LABELS,
  getTabStatusFromBackend,
  type CustomerOrderTabStatus,
} from "../lib/orderStatus";

export default function Purchases() {
  usePageTitle("Purchase History");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawStatus = searchParams.get("status") as CustomerOrderTabStatus | null;
  const initialStatus: CustomerOrderTabStatus =
    rawStatus && rawStatus in CUSTOMER_TAB_LABELS ? rawStatus : "to_pay";

  const { user } = useAuth();
  const { addToast } = useToast();
  const [activeStatus, setActiveStatus] = useState<CustomerOrderTabStatus>(initialStatus);
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<OrderResponse | null>(null);
  const [showOrderDetails, setShowOrderDetails] = useState(false);
  const [reviewingItem, setReviewingItem] = useState<OrderItemResponse | null>(null);
  const [processingOrderActionId, setProcessingOrderActionId] = useState<number | null>(null);
  const [seenSet, setSeenSet] = useState<Set<string>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const tabScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    const raw = window.localStorage.getItem(`orders:seenSignature:${uid}`) || "";
    setSeenSet(new Set(raw.split("|").filter(Boolean)));
  }, [user?.uid]);

  const fetchOrders = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) setIsLoading(true);
    setError(null);
    try {
      const data = await apiService.getOrders();
      setOrders(data);
    } catch {
      setError("Failed to load orders. Please try again.");
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
    const id = window.setInterval(() => fetchOrders({ silent: true }), 15000);
    const onFocus = () => fetchOrders({ silent: true });
    const onVisible = () => { if (document.visibilityState === "visible") fetchOrders({ silent: true }); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchOrders]);

  useEffect(() => {
    if (!selectedOrder) return;
    const updated = orders.find((o) => o.id === selectedOrder.id);
    if (updated) setSelectedOrder(updated);
  }, [orders, selectedOrder]);

  const unseenByTab = useMemo(() => {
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

  const getStatusCount = (status: CustomerOrderTabStatus) => {
    if (status === "all") return orders.length;
    return orders.filter((o) => getTabStatusFromBackend(o.status) === status).length;
  };

  const markTabAsSeen = useCallback((status: CustomerOrderTabStatus) => {
    const uid = user?.uid;
    if (!uid) return;
    const raw = window.localStorage.getItem(`orders:seenSignature:${uid}`) || "";
    const next = new Set(raw.split("|").filter(Boolean));
    orders.filter((o) => status === "all" || getTabStatusFromBackend(o.status) === status).forEach((order) => {
      next.add(`${order.id}:${order.status}:${order.created_at || ""}:${order.paid_at || ""}:${order.shipped_at || ""}:${order.delivered_at || ""}`);
    });
    setSeenSet(next);
    window.localStorage.setItem(`orders:seenSignature:${uid}`, Array.from(next).join("|"));
    window.dispatchEvent(new Event("orders-notification-updated"));
  }, [user?.uid, orders]);

  // Auto-mark the current tab as seen as soon as orders are loaded
  const markedInitialRef = useRef(false);
  useEffect(() => {
    if (isLoading || orders.length === 0 || markedInitialRef.current) return;
    markedInitialRef.current = true;
    markTabAsSeen(activeStatus);
  }, [isLoading, orders, activeStatus, markTabAsSeen]);

  const statusFiltered = activeStatus === "all"
    ? orders
    : orders.filter((o) => getTabStatusFromBackend(o.status) === activeStatus);

  const filteredOrders = searchQuery.trim()
    ? statusFiltered.filter((o) => {
        const q = searchQuery.toLowerCase();
        return (
          o.order_number?.toLowerCase().includes(q) ||
          o.items.some((i) => i.product_name?.toLowerCase().includes(q))
        );
      })
    : statusFiltered;

  const handlePayNow = async (order: OrderResponse) => {
    setProcessingOrderActionId(order.id);
    try {
      const result = await apiService.payOrderNow(order.id);
      if (result.checkout_url) { window.location.href = result.checkout_url; return; }
      addToast("Redirecting to payment...", "info");
    } catch {
      addToast("Unable to start payment. Please try again later.", "error");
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
    } catch {
      addToast("Unable to confirm this order as received.", "error");
    } finally {
      setProcessingOrderActionId(null);
    }
  };

  const { addToCart } = useCart();

  const handleBuyAgain = async (order: OrderResponse) => {
    const validItems = order.items.filter((item) => item.product_id !== null);
    if (validItems.length === 0) {
      addToast("Products from this order are no longer available.", "error");
      return;
    }
    try {
      await Promise.all(
        validItems.map((item) =>
          addToCart({
            id: "",
            productId: item.product_id as number,
            name: item.product_name,
            price: item.unit_price,
            quantity: item.quantity,
            image: item.product_image,
            variant: item.variant_info || undefined,
            isPersonalized: item.is_personalized,
            designName: item.design_name || undefined,
            designPreviewUrl: item.design_preview_url || undefined,
            designPayload: item.design_payload || undefined,
          }),
        ),
      );
      navigate("/checkout");
    } catch {
      addToast("Failed to add items to cart. Please try again.", "error");
    }
  };

  const tabs = (Object.keys(CUSTOMER_TAB_LABELS) as CustomerOrderTabStatus[]).filter((s) => s !== "all");

  useEffect(() => {
    const container = tabScrollRef.current;
    if (!container) return;
    const activeBtn = container.querySelector<HTMLElement>('[data-active="true"]');
    if (activeBtn) activeBtn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [activeStatus]);

  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 pt-3 pb-10">
        <div className="flex items-center justify-between mb-3">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 text-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="text-xl font-bold">Purchase History</span>
          </button>
          <button
            onClick={() => { setSearchOpen((v) => !v); setSearchQuery(""); }}
            className="flex items-center justify-center size-9 rounded-full border border-border hover:bg-muted transition-all"
            aria-label="Search orders"
          >
            {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>
        </div>

        {searchOpen && (
          <div className="mb-3">
            <input
              autoFocus
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by product or order number..."
              className="w-full h-10 px-4 rounded-full border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        )}

        {/* Status tabs */}
        <div ref={tabScrollRef} className="flex overflow-x-auto scrollbar-hide border-b border-border mb-5 -mx-4 px-4">
          {tabs.map((status) => {
            const tabUnseen = unseenByTab[status] || 0;
            const count = getStatusCount(status);
            return (
              <button
                key={status}
                data-active={activeStatus === status}
                onClick={() => { setActiveStatus(status); markTabAsSeen(status); }}
                className={`flex-shrink-0 px-5 py-3 text-sm font-medium border-b-2 transition-all ${
                  activeStatus === status
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {CUSTOMER_TAB_LABELS[status]}
                  {tabUnseen > 0 && activeStatus !== status ? (
                    <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-red-500 text-white font-bold">{tabUnseen}</span>
                  ) : count > 0 ? (
                    <span className={`px-1.5 py-0.5 text-[10px] rounded-full ${activeStatus === status ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{count}</span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16 gap-3 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading orders...</span>
          </div>
        ) : error ? (
          <div className="text-center py-16">
            <div className="size-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mx-auto mb-4">
              <Package className="w-8 h-8 text-red-500" />
            </div>
            <p className="text-muted-foreground mb-4">{error}</p>
            <button onClick={() => fetchOrders()} className="px-6 py-2 rounded-full bg-primary text-primary-foreground font-medium hover:brightness-95 transition-all">
              Try Again
            </button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="text-center py-12">
            <div className="size-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl">📦</span>
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">No orders found</h3>
            <p className="text-muted-foreground text-sm">
              {`No orders with status "${CUSTOMER_TAB_LABELS[activeStatus]}".`}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredOrders.map((order, idx) => {
              const tabStatus = getTabStatusFromBackend(order.status);
              const firstItem = order.items[0];
              const totalItems = order.items.reduce((sum, i) => sum + i.quantity, 0);
              const hasUnreviewedItems = order.items.some((i) => !i.has_review && i.product_id !== null);
              const isProcessing = processingOrderActionId === order.id;

              return (
                <div
                  key={order.id}
                  className="relative bg-card border border-border rounded-2xl p-4 hover:border-primary hover:shadow-md transition-all"
                  style={{ animation: `slideInUp 0.4s ease-out ${idx * 0.07}s backwards` }}
                >
                  {/* Status indicator at top right */}
                  <div className="absolute top-4 right-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                      tabStatus === 'to_pay' ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400' :
                      tabStatus === 'to_ship' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' :
                      tabStatus === 'to_receive' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' :
                      tabStatus === 'completed' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' :
                      'bg-gray-100 dark:bg-gray-900/30 text-gray-700 dark:text-gray-400'
                    }`}>
                      {tabStatus === 'to_pay' ? 'To Pay' :
                       tabStatus === 'to_ship' ? 'To Ship' :
                       tabStatus === 'to_receive' ? 'To Receive' :
                       tabStatus === 'completed' ? 'Completed' :
                       order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                    </span>
                  </div>

                  <div className="flex gap-3">
                    <div className="flex-shrink-0 flex sm:items-center sm:gap-1.5">
                      {/* Main image */}
                      <div className="size-20 rounded-xl overflow-hidden bg-muted flex-shrink-0">
                        {firstItem?.product_image ? (
                          <img src={firstItem.product_image} alt={firstItem.product_name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center"><span className="text-2xl">📦</span></div>
                        )}
                      </div>
                      {/* Additional thumbnails: desktop only (column to the right) */}
                      {order.items.length > 1 && (
                        <div className="hidden sm:flex sm:flex-col gap-1">
                          {order.items.slice(1, 3).map((item) => (
                            <div key={item.id} className="size-9 rounded-lg overflow-hidden bg-muted flex-shrink-0 border border-border">
                              {item.product_image ? (
                                <img src={item.product_image} alt={item.product_name} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-sm">📦</div>
                              )}
                            </div>
                          ))}
                          {order.items.length > 3 && (
                            <div className="size-9 rounded-lg bg-muted border border-border flex items-center justify-center text-[10px] font-semibold text-muted-foreground flex-shrink-0">
                              +{order.items.length - 3}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 pr-16 pb-10 sm:pb-0 sm:pr-0">
                      <h3 className="font-bold text-foreground text-sm mb-0.5 leading-tight">
                        {firstItem?.product_name || "Order"}
                        {order.items.length > 1 && <span className="text-muted-foreground font-normal"> +{order.items.length - 1} more</span>}
                      </h3>
                      <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                        <span>{order.order_number}</span>
                        <span>{new Date(order.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                        <span>• {totalItems} {totalItems === 1 ? "item" : "items"}</span>
                        {order.items.some(item => item.is_preorder) && (
                          <span className="text-amber-600 dark:text-amber-400 font-medium">• Pre-order</span>
                        )}
                      </div>

                      {/* Price - inline on desktop, absolute on mobile */}
                      <div className="text-sm sm:text-base font-bold text-foreground mt-2 mb-2 sm:mb-0 absolute bottom-12 right-4 sm:static">
                        ₱{parseFloat(String(order.total)).toFixed(2)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-3">
                    {/* Mobile-only thumbnails row */}
                    <div className="flex sm:hidden flex-row gap-1 flex-shrink-0">
                      {order.items.length > 1 && order.items.slice(1, 3).map((item) => (
                        <div key={item.id} className="size-9 rounded-lg overflow-hidden bg-muted flex-shrink-0 border border-border">
                          {item.product_image ? (
                            <img src={item.product_image} alt={item.product_name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-sm">📦</div>
                          )}
                        </div>
                      ))}
                      {order.items.length > 3 && (
                        <div className="size-9 rounded-lg bg-muted border border-border flex items-center justify-center text-[10px] font-semibold text-muted-foreground flex-shrink-0">
                          +{order.items.length - 3}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Desktop-only absolute positioned buttons in bottom right */}
                  <div className="hidden sm:flex absolute bottom-4 right-4 gap-2">
                    <button
                      onClick={() => { setSelectedOrder(order); setShowOrderDetails(true); }}
                      className="whitespace-nowrap flex items-center gap-1 px-3 py-1.5 rounded-full border border-border text-foreground text-xs font-medium hover:bg-muted transition-all"
                    >
                      Details <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    {tabStatus === "to_pay" && (
                      <button onClick={() => handlePayNow(order)} disabled={isProcessing || order.status === 'confirmed'}
                        className="whitespace-nowrap px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-medium hover:brightness-95 transition-all disabled:opacity-60">
                        {isProcessing ? "Processing..." : order.status === 'confirmed' ? "Payment Confirmed" : "Pay Now"}
                      </button>
                    )}
                    {tabStatus === "to_receive" && (
                      <button onClick={() => handleConfirmReceived(order)} disabled={isProcessing}
                        className="whitespace-nowrap px-3 py-1.5 rounded-full bg-green-600 text-white text-xs font-medium hover:bg-green-700 transition-all disabled:opacity-60">
                        {isProcessing ? "Processing..." : "Confirm Received"}
                      </button>
                    )}
                    {tabStatus === "completed" && hasUnreviewedItems && (
                      <button
                        onClick={() => {
                          const item = order.items.find((i) => !i.has_review && i.product_id !== null);
                          if (item) setReviewingItem(item);
                          else addToast("This product is no longer available and cannot be reviewed.", "error");
                        }}
                        className="whitespace-nowrap flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-medium hover:bg-amber-200 transition-all"
                      >
                        <Star className="w-3 h-3" /> Feedback
                      </button>
                    )}
                    {tabStatus === "completed" && (
                      <button
                        onClick={() => handleBuyAgain(order)}
                        className="whitespace-nowrap px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-medium hover:brightness-95 transition-all"
                      >
                        Buy Again
                      </button>
                    )}
                  </div>

                  {/* Mobile-only absolute positioned buttons in bottom right */}
                  <div className="flex sm:hidden absolute bottom-4 right-4 gap-2">
                    <button
                      onClick={() => { setSelectedOrder(order); setShowOrderDetails(true); }}
                      className="whitespace-nowrap flex items-center gap-1 px-3 py-1.5 rounded-full border border-border text-foreground text-xs font-medium hover:bg-muted transition-all"
                    >
                      Details <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    {tabStatus === "to_pay" && (
                      <button onClick={() => handlePayNow(order)} disabled={isProcessing || order.status === 'confirmed'}
                        className="whitespace-nowrap px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-medium hover:brightness-95 transition-all disabled:opacity-60">
                        {isProcessing ? "Processing..." : order.status === 'confirmed' ? "Payment Confirmed" : "Pay Now"}
                      </button>
                    )}
                    {tabStatus === "to_receive" && (
                      <button onClick={() => handleConfirmReceived(order)} disabled={isProcessing}
                        className="whitespace-nowrap px-3 py-1.5 rounded-full bg-green-600 text-white text-xs font-medium hover:bg-green-700 transition-all disabled:opacity-60">
                        {isProcessing ? "Processing..." : "Confirm Received"}
                      </button>
                    )}
                    {tabStatus === "completed" && hasUnreviewedItems && (
                      <button
                        onClick={() => {
                          const item = order.items.find((i) => !i.has_review && i.product_id !== null);
                          if (item) setReviewingItem(item);
                          else addToast("This product is no longer available and cannot be reviewed.", "error");
                        }}
                        className="whitespace-nowrap flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-medium hover:bg-amber-200 transition-all"
                      >
                        <Star className="w-3 h-3" /> Feedback
                      </button>
                    )}
                    {tabStatus === "completed" && (
                      <button
                        onClick={() => handleBuyAgain(order)}
                        className="whitespace-nowrap px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-medium hover:brightness-95 transition-all"
                      >
                        Buy Again
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {selectedOrder && (
        <OrderDetails
          order={selectedOrder}
          isOpen={showOrderDetails}
          onClose={() => { setShowOrderDetails(false); setSelectedOrder(null); }}
          onOrderUpdated={fetchOrders}
        />
      )}
      {reviewingItem && (
        <ReviewModal
          isOpen={!!reviewingItem}
          onClose={() => setReviewingItem(null)}
          orderItem={reviewingItem}
          onSuccess={async () => { await fetchOrders(); setReviewingItem(null); }}
        />
      )}
    </div>
  );
}
