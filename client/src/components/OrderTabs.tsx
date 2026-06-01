import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  ChevronRight,
  ChevronLeft,
  Loader2,
  Package,
  Star,
  RefreshCw,
  Wallet,
  PackageCheck,
  Truck,
} from "lucide-react";
import OrderDetails from "./OrderDetails";
import ReviewModal from "./ReviewModal";
import { apiService } from "../services/api";
import type { OrderResponse, OrderItemResponse, Product } from "../services/api";
import { Link, useNavigate } from "react-router-dom";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import {
  CUSTOMER_TAB_LABELS,
  getTabStatusFromBackend,
  type CustomerOrderTabStatus,
} from "../lib/orderStatus";



export default function OrderTabs({ initialStatus, preorderOnly = false }: { initialStatus?: CustomerOrderTabStatus; preorderOnly?: boolean } = {}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeStatus, setActiveStatus] =
    useState<CustomerOrderTabStatus>(initialStatus ?? "to_pay");
  const [suggestedProducts, setSuggestedProducts] = useState<Product[]>([]);

  const [isStuck, setIsStuck] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const endSentinelRef = useRef<HTMLDivElement>(null);

  const tabScrollRef = useRef<HTMLDivElement>(null);
  const stickyTabScrollRef = useRef<HTMLDivElement>(null);
  const [showSwipeHint, setShowSwipeHint] = useState(false);

  useEffect(() => {
    const key = "orders:swipeHintShown";
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      const show = setTimeout(() => setShowSwipeHint(true), 400);
      const hide = setTimeout(() => setShowSwipeHint(false), 3200);
      return () => { clearTimeout(show); clearTimeout(hide); };
    }
  }, []);

  useEffect(() => {
    const scrollActiveIntoView = (container: HTMLDivElement | null) => {
      if (!container) return;
      const activeBtn = container.querySelector<HTMLElement>('[data-active="true"]');
      if (activeBtn) {
        activeBtn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
      }
    };
    scrollActiveIntoView(tabScrollRef.current);
    scrollActiveIntoView(stickyTabScrollRef.current);
  }, [activeStatus]);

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

  useEffect(() => {
    if (isLoading) return;

    apiService.getProducts({ page_size: 100 }).then((allProducts) => {
      if (orders.length === 0) {
        setSuggestedProducts(allProducts.slice(0, 8));
        return;
      }

      const productMap = new Map(allProducts.map((p) => [p.id, p]));
      const orderedIds = new Set(
        orders.flatMap((o) => o.items.map((i) => String(i.product_id))).filter(Boolean)
      );

      const categoryCounts: Record<string, number> = {};
      orders.forEach((order) => {
        order.items.forEach((item) => {
          const p = productMap.get(String(item.product_id));
          if (p?.category) {
            categoryCounts[p.category] = (categoryCounts[p.category] || 0) + item.quantity;
          }
        });
      });

      const sortedCategories = Object.entries(categoryCounts)
        .sort((a, b) => b[1] - a[1])
        .map(([slug]) => slug);

      const suggestions: Product[] = [];
      for (const slug of sortedCategories) {
        const fromCategory = allProducts.filter(
          (p) => p.category === slug && !orderedIds.has(p.id)
        );
        suggestions.push(...fromCategory);
        if (suggestions.length >= 8) break;
      }

      if (suggestions.length >= 4) {
        setSuggestedProducts(suggestions.slice(0, 8));
      } else {
        const fallback = allProducts.filter((p) => !orderedIds.has(p.id));
        setSuggestedProducts((fallback.length > 0 ? fallback : allProducts).slice(0, 8));
      }
    }).catch(() => {});
  }, [orders, isLoading]);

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

  const baseOrders = preorderOnly ? orders.filter((o) => o.has_preorder_items) : orders;

  const getFilteredOrders = () => {
    if (activeStatus === "all") return baseOrders;
    return baseOrders.filter(
      (order) => getTabStatusFromBackend(order.status) === activeStatus,
    );
  };

  const getStatusCount = (status: CustomerOrderTabStatus) => {
    if (status === "all") return baseOrders.length;
    return baseOrders.filter((o) => getTabStatusFromBackend(o.status) === status)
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

  const myPurchasesItems = [
    { label: "To Pay",     status: "to_pay" as CustomerOrderTabStatus,     icon: Wallet },
    { label: "To Ship",    status: "to_ship" as CustomerOrderTabStatus,    icon: PackageCheck },
    { label: "To Receive", status: "to_receive" as CustomerOrderTabStatus, icon: Truck },
    { label: "To Rate",    status: "completed" as CustomerOrderTabStatus,  icon: Star },
  ];

  return (
    <div className="w-full">
      {/* Shopee-style My Purchases widget — mobile only */}
      <div className="md:hidden mb-6 rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <span className="font-bold text-base text-foreground">My Purchases</span>
          <button
            onClick={() => navigate("/purchases")}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors"
          >
            View Purchase History
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-4 divide-x divide-border">
          {myPurchasesItems.map(({ label, status, icon: Icon }) => {
            const count = getStatusCount(status);
            const unseen = unseenByTab[status] || 0;
            return (
              <button
                key={status}
                onClick={() => navigate(`/purchases?status=${status}`)}
                className="flex flex-col items-center gap-1.5 py-4 hover:bg-primary/5 transition-colors relative"
              >
                <div className="relative">
                  <Icon className="w-7 h-7 text-foreground" strokeWidth={1.5} />
                  {unseen > 0 ? (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold px-0.5">
                      {unseen > 9 ? "9+" : unseen}
                    </span>
                  ) : count > 0 ? (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-muted text-muted-foreground text-[10px] font-bold px-0.5">
                      {count > 9 ? "9+" : count}
                    </span>
                  ) : null}
                </div>
                <span className="text-[11px] text-muted-foreground leading-tight">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* You May Also Like — mobile only (horizontal scroll) */}
      {suggestedProducts.length > 0 && (
        <div className="md:hidden mt-5">
          <div className="flex items-center justify-between mb-3">
            <span className="font-bold text-base text-foreground">You May Also Like</span>
            <Link to="/category/all" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors">
              See All <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-2">
            {suggestedProducts.map((product) => (
              <Link
                key={product.id}
                to={`/product/${product.slug}`}
                className="flex-shrink-0 w-32 group"
              >
                <div className="w-32 h-32 rounded-2xl overflow-hidden bg-muted border border-border group-hover:border-primary/50 transition-all">
                  {product.image ? (
                    <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-2xl">📦</div>
                  )}
                </div>
                <p className="mt-1.5 text-xs font-medium text-foreground leading-tight line-clamp-2">{product.name}</p>
                <p className="text-xs text-primary font-semibold mt-0.5">₱{parseFloat(String(product.price)).toFixed(2)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Tab list + orders — desktop only; on mobile users go to /purchases */}
      <div className="hidden md:block">
      {/* Sentinel — at the TOP of the tab bar to detect when it reaches the header */}
      <div ref={sentinelRef} className="h-px" />

      {/* Fixed copy shown only when stuck on mobile */}
      {isStuck && (
        <div className="fixed top-[72px] left-0 right-0 z-[45] bg-background border-b border-border lg:hidden px-4 md:px-10">
          <div className="relative">
          <div ref={stickyTabScrollRef} className="flex overflow-x-auto scrollbar-hide">
            {(Object.keys(CUSTOMER_TAB_LABELS) as CustomerOrderTabStatus[]).filter((s) => s !== "all").map((status) => {
              const tabUnseen = unseenByTab[status] || 0;
              return (
                <button
                  key={status}
                  data-active={activeStatus === status}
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
          {/* Scroll hint gradient */}
          <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-20 bg-gradient-to-l from-background via-background/80 to-transparent" />
          </div>
        </div>
      )}

      {/* Status Tabs (in-flow, always rendered — invisible when fixed clone is active to prevent dual view) */}
      <div className={`bg-background border-b border-border mb-6 ${isStuck ? "lg:visible invisible" : ""}`}>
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

        <div className="relative">
        {showSwipeHint && (
          <>
            <style>{`
              @keyframes swipeSlide {
                0%   { transform: translateX(12px); opacity: 0.2; }
                50%  { transform: translateX(-12px); opacity: 1; }
                100% { transform: translateX(12px); opacity: 0.2; }
              }
              @keyframes hintFadeOut {
                0%,80% { opacity: 1; }
                100%   { opacity: 0; }
              }
              .swipe-slide { animation: swipeSlide 1s ease-in-out infinite; }
              .hint-fadeout { animation: hintFadeOut 3.2s ease-in-out forwards; }
            `}</style>
            <div className="hint-fadeout pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-background/75 backdrop-blur-[1px] rounded-sm lg:hidden">
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-0 text-foreground">
                  <ChevronLeft className="swipe-slide w-5 h-5" style={{ animationDelay: "0.2s" }} />
                  <ChevronLeft className="swipe-slide w-5 h-5" style={{ animationDelay: "0.1s" }} />
                  <ChevronLeft className="swipe-slide w-5 h-5" />
                  <span className="text-xs font-bold tracking-widest ml-1 uppercase">Swipe</span>
                </div>
                <span className="text-2xl swipe-slide" style={{ animationDelay: "0.1s" }}>☜</span>
              </div>
            </div>
          </>
        )}
        <div ref={tabScrollRef} className="flex overflow-x-auto scrollbar-hide">
          {(Object.keys(CUSTOMER_TAB_LABELS) as CustomerOrderTabStatus[]).filter((s) => s !== "all").map((status) => {
            const tabUnseen = unseenByTab[status] || 0;
            return (
            <button
              key={status}
              data-active={activeStatus === status}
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
        {/* Scroll hint gradient */}
        <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-20 bg-gradient-to-l from-background via-background/80 to-transparent" />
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
                {/* Status indicator at top right */}
                <div className="absolute top-4 right-4">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                    tabStatus === 'to_pay' ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400' :
                    tabStatus === 'to_receive' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400' :
                    tabStatus === 'completed' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' :
                    order.status === 'paid' ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400' :
                    'bg-gray-100 dark:bg-gray-900/30 text-gray-700 dark:text-gray-400'
                  }`}>
                    {tabStatus === 'to_pay' ? 'To Pay' :
                     tabStatus === 'to_receive' ? 'To Receive' :
                     tabStatus === 'completed' ? 'Completed' :
                     order.status === 'paid' ? 'Paid' :
                     order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                  </span>
                </div>

                <div className="flex flex-row gap-3 sm:gap-6">
                  {/* Product Image */}
                  <div className="flex-shrink-0 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-1.5">
                    {/* Main large image */}
                    <div className="size-20 sm:size-20 lg:size-24 rounded-xl overflow-hidden bg-muted flex-shrink-0">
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
                    {/* Additional item thumbnails: desktop column only */}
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

                  {/* Order Details */}
                  <div className="flex-1 min-w-0 pb-10 sm:pb-0">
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

                    {/* Price - inline on desktop, absolute on mobile */}
                    <div className="text-sm sm:text-base font-bold text-foreground mb-2 sm:mb-0 absolute bottom-12 right-4 sm:static">
                      ₱{parseFloat(String(order.total)).toFixed(2)}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-2">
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
                  </div>
                </div>

                {/* Desktop-only absolute positioned buttons in bottom right */}
                <div className="hidden sm:flex absolute bottom-4 right-4 gap-2">
                  <button
                    onClick={() => handleViewDetails(order)}
                    className="whitespace-nowrap flex items-center gap-1 px-3 py-1.5 rounded-full border border-border text-foreground text-xs sm:text-sm font-medium hover:bg-muted transition-all group-hover:border-primary"
                  >
                    Details
                    <ChevronRight className="w-3.5 h-3.5" />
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
                          className="whitespace-nowrap flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs sm:text-sm font-medium hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-all"
                        >
                          <Star className="w-3.5 h-3.5" />
                          Feedback
                        </button>
                      )}
                      <button
                        onClick={() => handleBuyAgain(order)}
                        className="whitespace-nowrap px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs sm:text-sm font-medium hover:brightness-95 transition-all"
                      >
                        Buy Again
                      </button>
                    </>
                  )}
                </div>

                {/* Mobile-only absolute positioned buttons in bottom right */}
                <div className="flex sm:hidden absolute bottom-4 right-4 gap-2">
                  <button
                    onClick={() => handleViewDetails(order)}
                    className="whitespace-nowrap flex items-center gap-1 px-3 py-1.5 rounded-full border border-border text-foreground text-xs font-medium hover:bg-muted transition-all"
                  >
                    Details
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  {tabStatus === "to_pay" && (
                    <button
                      onClick={() => handlePayNow(order)}
                      disabled={isProcessingOrderAction}
                      className="px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-medium hover:brightness-95 transition-all disabled:opacity-60 whitespace-nowrap"
                    >
                      {isProcessingOrderAction ? "Processing..." : "Pay Now"}
                    </button>
                  )}
                  {tabStatus === "to_receive" && (
                    <button
                      onClick={() => handleConfirmReceived(order)}
                      disabled={isProcessingOrderAction}
                      className="px-3 py-1.5 rounded-full bg-green-600 text-white text-xs font-medium hover:bg-green-700 transition-all disabled:opacity-60 whitespace-nowrap"
                    >
                      {isProcessingOrderAction ? "Processing..." : "Confirm Received"}
                    </button>
                  )}
                  {tabStatus === "completed" && hasUnreviewedItems && (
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
                      className="whitespace-nowrap flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-medium hover:bg-amber-200 transition-all"
                    >
                      <Star className="w-3.5 h-3.5" />
                      Feedback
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
      {/* You May Also Like — desktop grid */}
      {suggestedProducts.length > 0 && (
        <div className="mt-10 pt-8 border-t border-border">
          <div className="flex items-center justify-between mb-5">
            <span className="font-bold text-lg text-foreground">You May Also Like</span>
            <Link to="/category/all" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors">
              See All <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-4 gap-4">
            {suggestedProducts.slice(0, 8).map((product) => (
              <Link
                key={product.id}
                to={`/product/${product.slug}`}
                className="group"
              >
                <div className="aspect-square rounded-2xl overflow-hidden bg-muted border border-border group-hover:border-primary/50 group-hover:shadow-md transition-all">
                  {product.image ? (
                    <img src={product.image} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-3xl">📦</div>
                  )}
                </div>
                <p className="mt-2 text-sm font-medium text-foreground leading-tight line-clamp-2">{product.name}</p>
                <p className="text-sm text-primary font-semibold mt-0.5">₱{parseFloat(String(product.price)).toFixed(2)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
      </div>{/* end hidden md:block */}
    </div>
  );
}
