import React, { useState, useRef, useEffect } from "react";
import {
  X,
  MapPin,
  Truck,
  Clock,
  Phone,
  Package,
  CheckCircle,
  ChevronRight,
  CreditCard,
  Star,
  Wrench,
  Loader2,
  ChevronDown,
  XCircle,
  RotateCcw,
} from "lucide-react";
import type { OrderResponse, OrderItemResponse } from "../services/api";
import ReviewModal from "./ReviewModal";
import { apiService } from "../services/api";
import { useToast } from "../context/ToastContext";
import {
  getAdminStatusLabel,
  getBackendStatusLabel,
  getTabStatusFromBackend,
  type BackendOrderStatus,
} from "../lib/orderStatus";

interface OrderDetailsProps {
  order: OrderResponse;
  isOpen: boolean;
  onClose: () => void;
  onOrderUpdated?: () => void;
}

const paymentMethodLabels: Record<string, string> = {
  paymongo: "PayMongo",
  paymongo_gcash: "GCash (via PayMongo)",
  paymongo_grab_pay: "GrabPay (via PayMongo)",
  paymongo_paymaya: "Maya (via PayMongo)",
  paymongo_card: "Card (via PayMongo)",
  paymongo_dob: "BPI Online (via PayMongo)",
  paymongo_dob_ubp: "UnionBank (via PayMongo)",
  gcash: "GCash",
  paymaya: "PayMaya",
  bpi: "BPI Online",
  bdo: "BDO Online",
  unionbank: "UnionBank",
  card: "Credit/Debit Card",
};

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

const OrderDetails: React.FC<OrderDetailsProps> = ({
  order,
  isOpen,
  onClose,
  onOrderUpdated,
}) => {
  const [reviewingItem, setReviewingItem] = useState<OrderItemResponse | null>(
    null,
  );
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [processingOrderAction, setProcessingOrderAction] = useState(false);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const { addToast } = useToast();

  // Close status menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        statusMenuRef.current &&
        !statusMenuRef.current.contains(event.target as Node)
      ) {
        setShowStatusMenu(false);
      }
    };

    if (showStatusMenu) {
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showStatusMenu]);

  if (!isOpen) return null;

  const handleStatusChange = async (newStatus: string) => {
    setUpdatingStatus(true);
    setShowStatusMenu(false);
    try {
      await apiService.updateOrderStatus(order.id, newStatus);
      const statusLabel = getAdminStatusLabel(newStatus);
      addToast(`Order status updated to ${statusLabel}`, "success");
      if (onOrderUpdated) {
        onOrderUpdated();
      }
      onClose();
    } catch (err) {
      console.error("Failed to update order status:", err);
      addToast("Failed to update order status", "error");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleReviewSuccess = () => {
    if (onOrderUpdated) {
      onOrderUpdated();
    }
    setReviewingItem(null);
  };

  const handlePayNow = async () => {
    setProcessingOrderAction(true);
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
      setProcessingOrderAction(false);
    }
  };

  const handleRequestReturn = async () => {
    setProcessingOrderAction(true);
    try {
      await apiService.requestOrderReturn(order.id);
      addToast("Return request submitted. Order moved to Return/Refund.", "success");
      if (onOrderUpdated) {
        onOrderUpdated();
      }
      onClose();
    } catch (err) {
      console.error("Failed to request return:", err);
      addToast("Unable to submit return request for this order.", "error");
    } finally {
      setProcessingOrderAction(false);
    }
  };

  const handleConfirmReceived = async () => {
    setProcessingOrderAction(true);
    try {
      await apiService.confirmOrderReceived(order.id);
      addToast("Order marked as received successfully.", "success");
      if (onOrderUpdated) {
        onOrderUpdated();
      }
      onClose();
    } catch (err) {
      console.error("Failed to confirm received order:", err);
      addToast("Unable to confirm this order as received.", "error");
    } finally {
      setProcessingOrderAction(false);
    }
  };

  const tabStatus = getTabStatusFromBackend(order.status);
  const canRequestReturn = tabStatus === "completed";
  const showMap =
    tabStatus === "to_receive" ||
    tabStatus === "completed" ||
    tabStatus === "cancelled";
  const preorderItemsCount = Number(order.preorder_items_count || 0);
  const inStockItemsCount = Number(order.in_stock_items_count || 0);

  const renderMap = () => {
    const isCompleted = tabStatus === "completed";
    const isCancelled = tabStatus === "cancelled";

    return (
      <div className="relative h-64 bg-gray-100 dark:bg-gray-800 rounded-xl overflow-hidden">
        <div
          className={`absolute inset-0 bg-gradient-to-br ${isCancelled ? "from-red-50 to-red-100 dark:from-red-900/20 dark:to-red-800/20" : "from-blue-50 to-green-50 dark:from-blue-900/20 dark:to-green-900/20"}`}
        >
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              {isCancelled ? (
                <X className="w-12 h-12 text-red-500 mx-auto mb-2" />
              ) : isCompleted ? (
                <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-2" />
              ) : (
                <MapPin className="w-12 h-12 text-primary mx-auto mb-2" />
              )}
              <p className="text-sm font-medium text-foreground">
                {isCancelled
                  ? "Order Cancelled"
                  : isCompleted
                    ? "Delivery Completed"
                    : "Package Location"}
              </p>
              <p className="text-xs text-muted-foreground">
                {isCancelled
                  ? "Order was cancelled before delivery"
                  : isCompleted
                    ? "Package delivered successfully"
                    : "Out for delivery"}
              </p>
            </div>
          </div>

          <svg className="absolute inset-0 w-full h-full">
            <path
              d="M50 200 Q150 120 200 180 T250 160"
              stroke={
                isCancelled
                  ? "rgb(239 68 68)"
                  : isCompleted
                    ? "rgb(34 197 94)"
                    : "rgb(59 130 246)"
              }
              strokeWidth="3"
              fill="none"
              strokeDasharray={isCancelled ? "10,5" : isCompleted ? "0" : "5,5"}
            />
          </svg>

          <div className="absolute top-12 left-12">
            <div
              className={`w-6 h-6 ${isCancelled ? "bg-red-500" : isCompleted ? "bg-green-500" : "bg-blue-500"} rounded-full flex items-center justify-center`}
            >
              {isCancelled ? (
                <X className="w-3 h-3 text-white" />
              ) : isCompleted ? (
                <CheckCircle className="w-3 h-3 text-white" />
              ) : (
                <Truck className="w-3 h-3 text-white" />
              )}
            </div>
          </div>
          <div className="absolute bottom-16 right-16">
            <div
              className={`w-6 h-6 ${isCancelled ? "bg-red-500" : "bg-green-500"} rounded-full flex items-center justify-center`}
            >
              {isCancelled ? (
                <X className="w-3 h-3 text-white" />
              ) : isCompleted ? (
                <CheckCircle className="w-3 h-3 text-white" />
              ) : (
                <MapPin className="w-3 h-3 text-white" />
              )}
            </div>
          </div>
        </div>

        <div className="absolute bottom-4 left-4 bg-white dark:bg-gray-800 rounded-lg px-3 py-2 shadow-lg">
          <p
            className={`text-sm font-medium ${isCancelled ? "text-red-600" : isCompleted ? "text-green-600" : "text-blue-600"}`}
          >
            {isCancelled
              ? "Cancelled"
              : isCompleted
                ? "Delivered"
                : "On the way"}
          </p>
        </div>
      </div>
    );
  };

  const renderTrackingSteps = () => {
    const isCompleted = tabStatus === "completed";
    const isCancelled = tabStatus === "cancelled";

    const steps = [
      {
        label: "Shipped",
        completed: !isCancelled,
        icon: Package,
        cancelled: isCancelled,
      },
      {
        label: "Out for Delivery",
        completed: (tabStatus === "to_receive" || isCompleted) && !isCancelled,
        icon: Truck,
        current: tabStatus === "to_receive" && !isCompleted && !isCancelled,
        cancelled: isCancelled,
      },
      {
        label: isCancelled ? "Cancelled" : "Delivered",
        completed: isCompleted,
        icon: isCancelled ? X : CheckCircle,
        current: isCompleted || isCancelled,
        cancelled: isCancelled,
      },
    ];

    return (
      <div className="flex justify-between items-center mb-6">
        {steps.map((step, index) => (
          <div key={index} className="flex flex-col items-center flex-1">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center mb-2 ${
                step.cancelled
                  ? "bg-red-500 text-white"
                  : step.completed
                    ? "bg-green-500 text-white"
                    : step.current
                      ? "bg-blue-500 text-white"
                      : "bg-gray-200 dark:bg-gray-700 text-gray-500"
              }`}
            >
              <step.icon className="w-5 h-5" />
            </div>
            <p
              className={`text-xs font-medium ${
                step.cancelled
                  ? "text-red-600"
                  : step.completed || step.current
                    ? "text-foreground"
                    : "text-muted-foreground"
              }`}
            >
              {step.label}
            </p>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-xl font-semibold text-foreground">
                Order Details
              </h2>
              <p className="text-sm text-muted-foreground">
                {order.order_number}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {order.has_preorder_items && (
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                {order.fulfillment_split === "mixed"
                  ? "Split Fulfillment"
                  : "Pre-order"}
              </span>
            )}
            <span
              className={`px-3 py-1 rounded-full text-xs font-medium ${
                tabStatus === "completed"
                  ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
                  : tabStatus === "cancelled"
                    ? "bg-gray-100 dark:bg-gray-900/30 text-gray-700 dark:text-gray-400"
                    : tabStatus === "to_pay"
                      ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                      : "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400"
              }`}
            >
              {getBackendStatusLabel(order.status)}
            </span>
            <button
              onClick={onClose}
              title="Close order details"
              aria-label="Close order details"
              className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
          {/* Estimated Delivery Banner -- only for shipped/in-transit */}
          {(tabStatus === "to_ship" || tabStatus === "to_receive") && (
            <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 mb-6">
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-green-600" />
                <div>
                  <p className="font-medium text-green-700 dark:text-green-400">
                    {tabStatus === "to_receive"
                      ? "Your order is on its way!"
                      : "Your order is being prepared for shipping."}
                  </p>
                  <p className="text-sm text-green-600/80 dark:text-green-400/80">
                    Placed on{" "}
                    {new Date(order.created_at).toLocaleDateString("en-US", {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Delivered Banner */}
          {tabStatus === "completed" && order.delivered_at && (
            <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 mb-6">
              <div className="flex items-center gap-3">
                <CheckCircle className="w-5 h-5 text-green-600" />
                <div>
                  <p className="font-medium text-green-700 dark:text-green-400">
                    Delivered on{" "}
                    {new Date(order.delivered_at).toLocaleDateString("en-US", {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Cancelled Banner */}
          {tabStatus === "cancelled" && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mb-6">
              <div className="flex items-center gap-3">
                <X className="w-5 h-5 text-red-600" />
                <p className="font-medium text-red-700 dark:text-red-400">
                  This order has been cancelled.
                </p>
              </div>
            </div>
          )}

          {/* Map Section */}
          {showMap && (
            <div className="mb-6">
              {renderMap()}
              {renderTrackingSteps()}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Shipping Information */}
            <div className="space-y-4">
              {order.has_preorder_items && (
                <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-4">
                  <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                    Pre-order Fulfillment
                  </p>
                  <p className="text-xs text-amber-700/90 dark:text-amber-200/90 mt-1">
                    {order.fulfillment_split === "mixed"
                      ? `Split shipment: ${inStockItemsCount} in-stock and ${preorderItemsCount} pre-order item(s).`
                      : `This order includes ${preorderItemsCount} pre-order item(s).`}
                  </p>
                </div>
              )}

              {/* Delivery Address */}
              <div>
                <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                  <MapPin className="w-5 h-5" />
                  Delivery Address
                </h3>
                <div className="bg-muted/30 rounded-lg p-4">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-muted-foreground mt-1" />
                    <div>
                      <p className="font-medium text-foreground">
                        {order.shipping_recipient_name}
                        {order.shipping_phone && (
                          <span className="text-muted-foreground ml-2">
                            {order.shipping_phone}
                          </span>
                        )}
                      </p>
                      <p className="text-sm text-muted-foreground mt-1">
                        {order.shipping_full_address}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Method */}
              <div>
                <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                  <CreditCard className="w-5 h-5" />
                  Payment Method
                </h3>
                <div className="bg-muted/30 rounded-lg p-4">
                  <p className="font-medium text-foreground">
                    {paymentMethodLabels[order.payment_method] ||
                      order.payment_method ||
                      "Not specified"}
                  </p>
                </div>
              </div>

              {/* Customer Notes */}
              {order.customer_notes && (
                <div>
                  <h3 className="font-semibold text-foreground mb-3">
                    Order Notes
                  </h3>
                  <div className="bg-muted/30 rounded-lg p-4">
                    <p className="text-sm text-muted-foreground">
                      {order.customer_notes}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Order Items */}
            <div>
              <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                <Package className="w-5 h-5" />
                Order Items ({order.items.length})
              </h3>

              <div className="space-y-3">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="bg-card border border-border rounded-lg p-4"
                  >
                    <div className="flex gap-4">
                      <div className="w-16 h-16 bg-muted rounded-lg overflow-hidden flex-shrink-0">
                        {item.product_image ? (
                          <img
                            src={item.product_image}
                            alt={item.product_name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Package className="w-6 h-6 text-muted-foreground" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-medium text-foreground text-sm truncate">
                          {item.product_name}
                        </h4>
                        {item.variant_info && (
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {item.variant_info}
                          </p>
                        )}
                        {item.is_personalized && (
                          <span className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-medium">
                            ✦ Personalized
                          </span>
                        )}
                        {item.is_preorder && (
                          <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-medium">
                            Pre-order
                          </span>
                        )}
                        {item.design_name && (
                          <p className="text-xs text-muted-foreground mt-1 truncate">
                            Design: {item.design_name}
                          </p>
                        )}
                        {item.design_preview_url && (
                          <div className="mt-2">
                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">
                              Design Preview
                            </p>
                            <img
                              src={item.design_preview_url}
                              alt={item.design_name || `${item.product_name} custom preview`}
                              className="w-16 h-16 rounded-md object-cover border border-border"
                            />
                          </div>
                        )}
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-sm text-muted-foreground">
                            x{item.quantity}
                          </span>
                          <div className="text-right">
                            <p className="font-medium text-foreground">
                              ₱{parseFloat(String(item.line_total)).toFixed(2)}
                            </p>
                            {item.quantity > 1 && (
                              <p className="text-xs text-muted-foreground">
                                ₱
                                {parseFloat(String(item.unit_price)).toFixed(2)}{" "}
                                each
                              </p>
                            )}
                            {item.is_preorder && (
                              <p className="text-xs text-amber-700 dark:text-amber-300">
                                Queue #{item.preorder_queue_position || "-"}
                              </p>
                            )}
                          </div>
                        </div>
                        {item.is_preorder && item.preorder_message && (
                          <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                            {item.preorder_message}
                          </p>
                        )}

                        {/* Review status and button */}
                        {order.status === "delivered" && (
                          <div className="mt-3 pt-3 border-t border-border">
                            {item.has_review ? (
                              <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400">
                                <CheckCircle className="w-4 h-4" />
                                <span>Reviewed</span>
                              </div>
                            ) : item.product_id === null ? (
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <XCircle className="w-4 h-4" />
                                <span>Product no longer available for review</span>
                              </div>
                            ) : (
                              <button
                                onClick={() => setReviewingItem(item)}
                                className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-sm font-medium hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-all"
                              >
                                <Star className="w-4 h-4" />
                                Write Review
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Order Totals */}
              <div className="mt-4 p-4 bg-muted/30 rounded-lg space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="text-foreground">
                    ₱{parseFloat(String(order.subtotal)).toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="text-foreground">
                    ₱{parseFloat(String(order.shipping_cost)).toFixed(2)}
                  </span>
                </div>
                <div className="border-t border-border pt-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">
                      Order Total
                    </span>
                    <span className="text-lg font-bold text-primary">
                      ₱{parseFloat(String(order.total)).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Support Center */}
          <div className="mt-6 pt-6 border-t border-border">
            <h3 className="font-semibold text-foreground mb-3">
              Support Center
            </h3>
            <button
              type="button"
              onClick={handleRequestReturn}
              disabled={!canRequestReturn || processingOrderAction}
              className="w-full flex items-center justify-between p-4 bg-muted/30 rounded-lg hover:bg-muted/50 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-red-500 rounded-full flex items-center justify-center">
                  <Phone className="w-4 h-4 text-white" />
                </div>
                <span className="font-medium text-foreground">
                  {processingOrderAction
                    ? "Submitting return request..."
                    : "Request for Return/Refund"}
                </span>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>
            {!canRequestReturn && (
              <p className="text-xs text-muted-foreground mt-2">
                Return requests are available once the order is delivered.
              </p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 mt-6">
            {/* Dev-only Status Change Menu */}
            {import.meta.env.DEV && (
              <div className="relative" ref={statusMenuRef}>
                <button
                  onClick={() => setShowStatusMenu(!showStatusMenu)}
                  disabled={updatingStatus}
                  className="flex items-center gap-2 py-3 px-4 rounded-lg bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 font-medium hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-all disabled:opacity-50 whitespace-nowrap"
                >
                  {updatingStatus ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    <>
                      <Wrench className="w-4 h-4" />
                      Change Status
                      <ChevronDown className="w-4 h-4" />
                    </>
                  )}
                </button>

                {/* Status Dropdown Menu */}
                {showStatusMenu && (
                  <div className="absolute bottom-full left-0 mb-2 w-56 bg-card border border-border rounded-xl shadow-xl overflow-hidden z-50 animate-scaleIn">
                    <div className="p-2 border-b border-border bg-muted/50">
                      <p className="text-xs font-medium text-muted-foreground px-2 py-1">
                        DEV: Change Order Status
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
                            onClick={() =>
                              handleStatusChange(statusOption.value)
                            }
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

            {tabStatus === "to_receive" && (
              <button
                onClick={handleConfirmReceived}
                disabled={processingOrderAction}
                className="flex-1 py-3 px-4 rounded-lg bg-green-600 text-white font-medium hover:bg-green-700 transition-colors disabled:opacity-60"
              >
                {processingOrderAction ? "Processing..." : "Order Received"}
              </button>
            )}
            {tabStatus === "to_pay" && (
              <button
                onClick={handlePayNow}
                disabled={processingOrderAction}
                className="flex-1 py-3 px-4 rounded-lg bg-primary text-primary-foreground font-medium hover:brightness-95 transition-all disabled:opacity-60"
              >
                {processingOrderAction ? "Processing..." : "Pay Now"}
              </button>
            )}
            <button
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-lg border border-border text-foreground font-medium hover:bg-muted transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>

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
};

export default OrderDetails;
