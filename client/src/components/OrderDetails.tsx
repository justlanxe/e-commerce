import React from "react";
import {
  X,
  ArrowLeft,
  MapPin,
  Truck,
  Clock,
  Phone,
  Package,
  CheckCircle,
  ChevronRight,
} from "lucide-react";

interface Order {
  id: string;
  date: string;
  total: number;
  status:
    | "all"
    | "to_pay"
    | "to_ship"
    | "to_receive"
    | "completed"
    | "cancelled"
    | "return_refund";
  items: number;
  productName?: string;
  productImage?: string;
  trackingNumber?: string;
  estimatedDelivery?: string;
  shippingAddress?: {
    name: string;
    phone: string;
    address: string;
    city: string;
  };
  products?: Array<{
    name: string;
    image: string;
    price: number;
    quantity: number;
    variant?: string;
  }>;
  shippingStatus?: {
    current: "shipped" | "out_for_delivery" | "delivered";
    timestamp: string;
  };
}

interface OrderDetailsProps {
  order: Order;
  isOpen: boolean;
  onClose: () => void;
}

const OrderDetails: React.FC<OrderDetailsProps> = ({
  order,
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  const showMap =
    order.status === "to_receive" ||
    order.status === "completed" ||
    order.status === "cancelled";

  const renderMap = () => {
    const isCompleted = order.status === "completed";
    const isCancelled = order.status === "cancelled";

    return (
      <div className="relative h-64 bg-gray-100 dark:bg-gray-800 rounded-xl overflow-hidden">
        {/* Placeholder map - in real implementation, use Google Maps or similar */}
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

          {/* Simulated delivery route */}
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

          {/* Delivery markers */}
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

        {/* Status overlay */}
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
    const isCompleted = order.status === "completed";
    const isCancelled = order.status === "cancelled";

    const steps = [
      {
        label: "Shipped",
        completed: !isCancelled,
        icon: Package,
        cancelled: isCancelled,
      },
      {
        label: "Out for Delivery",
        completed:
          (order.status === "to_receive" || isCompleted) && !isCancelled,
        icon: Truck,
        current: order.status === "to_receive" && !isCompleted && !isCancelled,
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
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <ArrowLeft className="w-5 h-5 text-muted-foreground" />
            <h2 className="text-xl font-semibold text-foreground">
              Order Details
            </h2>
          </div>
          <button
            onClick={onClose}
            className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
          {/* Estimated Delivery Banner */}
          <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 mb-6">
            <div className="flex items-center gap-3">
              <Clock className="w-5 h-5 text-green-600" />
              <div>
                <p className="font-medium text-green-700 dark:text-green-400">
                  Estimated delivery date: {order.estimatedDelivery || "30 Jan"}
                </p>
                <p className="text-sm text-green-600/80 dark:text-green-400/80">
                  Guaranteed On-Time Delivery: Get a ₱50 voucher if no delivery
                  was attempted by {order.estimatedDelivery || "30-01-2026"}.
                  <span className="text-blue-500 hover:text-blue-600 cursor-pointer ml-1">
                    View More
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Map Section - Only show for 'to_receive' status */}
          {showMap && (
            <div className="mb-6">
              {renderMap()}
              {renderTrackingSteps()}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Shipping Information */}
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                  <Truck className="w-5 h-5" />
                  Shipping Information
                </h3>
                <div className="bg-muted/30 rounded-lg p-4">
                  <p className="text-sm font-medium text-foreground">
                    SPX Express: {order.trackingNumber || "PH263277173859I"}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    <p className="text-sm text-green-600 font-medium">
                      Parcel is out for delivery.
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {order.shippingStatus?.timestamp || "30-01-2026 06:52"}
                  </p>
                </div>
              </div>

              {/* Delivery Information */}
              <div>
                <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                  <MapPin className="w-5 h-5" />
                  Delivery Information
                </h3>
                <div className="bg-muted/30 rounded-lg p-4">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-muted-foreground mt-1" />
                    <div>
                      <p className="font-medium text-foreground">
                        {order.shippingAddress?.name || "Ledon Bautista"}
                        <span className="text-muted-foreground ml-2">
                          {order.shippingAddress?.phone || "(+63) 976 250 1411"}
                        </span>
                      </p>
                      <p className="text-sm text-muted-foreground mt-1">
                        {order.shippingAddress?.address ||
                          "Pagoso Apartment #1 sa dulo ng Camia Street..."}
                        <span className="text-blue-500 hover:text-blue-600 cursor-pointer ml-1">
                          more
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Product Details */}
            <div>
              <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                <Package className="w-5 h-5" />
                Order Items
              </h3>

              {/* Store Info */}
              <div className="flex items-center gap-3 mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
                <div className="w-8 h-8 bg-red-500 rounded text-white flex items-center justify-center text-xs font-bold">
                  Mall
                </div>
                <div>
                  <p className="font-medium text-foreground">
                    Popcorn Philippines
                  </p>
                  <div className="flex items-center gap-1">
                    <ChevronRight className="w-3 h-3 text-muted-foreground" />
                  </div>
                </div>
              </div>

              {/* Product Item */}
              <div className="bg-card border border-border rounded-lg p-4">
                <div className="flex gap-4">
                  <div className="w-16 h-16 bg-muted rounded-lg overflow-hidden">
                    <img
                      src={
                        order.productImage ||
                        "https://images.unsplash.com/photo-1583394838336-acd977736f90?w=100&h=100&fit=crop"
                      }
                      alt={order.productName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-medium text-foreground text-sm">
                      {order.productName ||
                        "Popcorn Bass X9 Pro Metal Dynamic..."}
                    </h4>
                    <p className="text-xs text-muted-foreground mt-1">
                      CARBON BLACK 3.5MM
                    </p>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-sm text-muted-foreground">
                        x{order.items}
                      </span>
                      <div className="text-right">
                        <span className="text-xs text-muted-foreground line-through">
                          ₱938
                        </span>
                        <p className="font-medium text-foreground">
                          ₱{order.total.toFixed(0)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Order Total */}
              <div className="mt-4 p-4 bg-muted/30 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-foreground">
                    Order Total:
                  </span>
                  <span className="text-lg font-bold text-foreground">
                    ₱{Math.round(order.total * 15)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Support Center */}
          <div className="mt-6 pt-6 border-t border-border">
            <h3 className="font-semibold text-foreground mb-3">
              Support Center
            </h3>
            <div className="flex items-center justify-between p-4 bg-muted/30 rounded-lg">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-red-500 rounded-full flex items-center justify-center">
                  <Phone className="w-4 h-4 text-white" />
                </div>
                <span className="font-medium text-foreground">
                  Request for Return/Refund
                </span>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 mt-6">
            <button className="flex-1 py-3 px-4 rounded-lg border border-border text-foreground font-medium hover:bg-muted transition-colors">
              Order Received
            </button>
            <button className="flex-1 py-3 px-4 rounded-lg bg-primary text-primary-foreground font-medium hover:brightness-95 transition-all">
              Track Order
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderDetails;
