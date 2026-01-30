import { useState } from "react";
import { ChevronRight } from "lucide-react";
import OrderDetails from "./OrderDetails";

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
}

const mockOrders: Order[] = [
  {
    id: "ORD-001",
    date: "2024-01-15",
    total: 129.99,
    status: "completed",
    items: 3,
    productName: "Custom Mug Design",
    productImage:
      "https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=200&h=200&fit=crop",
  },
  {
    id: "ORD-002",
    date: "2024-01-18",
    total: 79.99,
    status: "to_ship",
    items: 2,
    productName: "Tote Bag Collection",
    productImage:
      "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=200&h=200&fit=crop",
  },
  {
    id: "ORD-003",
    date: "2024-01-20",
    total: 249.5,
    status: "to_pay",
    items: 5,
    productName: "Design Bundle Pack",
    productImage:
      "https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=200&h=200&fit=crop",
  },
  {
    id: "ORD-004",
    date: "2024-01-22",
    total: 159.99,
    status: "to_receive",
    items: 1,
    productName: "Premium T-Shirt",
    productImage:
      "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=200&h=200&fit=crop",
  },
  {
    id: "ORD-005",
    date: "2024-01-10",
    total: 89.99,
    status: "cancelled",
    items: 2,
    productName: "Custom Stickers",
    productImage:
      "https://images.unsplash.com/photo-1558618047-3c8c76ca7d13?w=200&h=200&fit=crop",
  },
];

const statusStyles = {
  completed:
    "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400",
  to_pay: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400",
  to_ship: "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400",
  to_receive:
    "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400",
  cancelled: "bg-gray-100 dark:bg-gray-900/30 text-gray-700 dark:text-gray-400",
  return_refund:
    "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400",
  all: "bg-primary/10 text-primary",
};

const statusLabels = {
  all: "All",
  to_pay: "To Pay",
  to_ship: "To Ship",
  to_receive: "To Receive",
  completed: "Completed",
  cancelled: "Cancelled",
  return_refund: "Return Refund",
};

type OrderStatus = keyof typeof statusLabels;

export default function OrderTabs() {
  const [activeStatus, setActiveStatus] = useState<OrderStatus>("all");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [showOrderDetails, setShowOrderDetails] = useState(false);

  const handleViewDetails = (order: Order) => {
    // Add additional properties for the detailed view
    const orderWithDetails = {
      ...order,
      trackingNumber: "PH263277173859I",
      estimatedDelivery: "30 Jan",
      shippingAddress: {
        name: "Ledon Bautista",
        phone: "(+63) 976 250 1411",
        address: "Pagoso Apartment #1 sa dulo ng Camia Street...",
        city: "Manila",
      },
      shippingStatus: {
        current: "out_for_delivery" as const,
        timestamp: "30-01-2026 06:52",
      },
    };
    setSelectedOrder(orderWithDetails);
    setShowOrderDetails(true);
  };

  const closeOrderDetails = () => {
    setShowOrderDetails(false);
    setSelectedOrder(null);
  };

  const getFilteredOrders = () => {
    if (activeStatus === "all") {
      return mockOrders;
    }
    return mockOrders.filter((order) => order.status === activeStatus);
  };

  const getStatusCount = (status: OrderStatus) => {
    if (status === "all") {
      return mockOrders.length;
    }
    return mockOrders.filter((order) => order.status === status).length;
  };

  const filteredOrders = getFilteredOrders();

  return (
    <div className="w-full">
      {/* Status Tabs */}
      <div className="border-b border-gray-200 dark:border-gray-800 mb-6">
        <div className="flex overflow-x-auto scrollbar-hide">
          {(Object.keys(statusLabels) as OrderStatus[]).map((status) => (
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
                ? "You haven't placed any orders yet."
                : `No orders with status "${statusLabels[activeStatus]}".`}
            </p>
          </div>
        ) : (
          filteredOrders.map((order, idx) => (
            <div
              key={order.id}
              className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 hover:border-primary hover:shadow-lg transition-all group"
              style={{
                animation: `slideInUp 0.4s ease-out ${idx * 0.1}s backwards`,
              }}
            >
              <div className="flex flex-col lg:flex-row gap-6">
                {/* Product Image */}
                <div className="flex-shrink-0">
                  <div className="size-20 lg:size-24 rounded-xl overflow-hidden bg-muted">
                    {order.productImage ? (
                      <img
                        src={order.productImage}
                        alt={order.productName}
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
                        {order.productName || "Order"}
                      </h3>
                      <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                        <span>Order {order.id}</span>
                        <span>•</span>
                        <span>
                          {new Date(order.date).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                        <span>•</span>
                        <span>
                          {order.items} {order.items === 1 ? "item" : "items"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <span
                        className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                          statusStyles[order.status]
                        }`}
                      >
                        {statusLabels[order.status]}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-lg font-bold text-foreground">
                      ${order.total.toFixed(2)}
                    </div>

                    <div className="flex gap-3">
                      {order.status === "to_pay" && (
                        <button className="px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:brightness-95 transition-all">
                          Pay Now
                        </button>
                      )}
                      {order.status === "to_receive" && (
                        <button className="px-4 py-2 rounded-full bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition-all">
                          Confirm Received
                        </button>
                      )}
                      {order.status === "completed" && (
                        <button className="px-4 py-2 rounded-full border border-gray-200 dark:border-gray-800 text-foreground text-sm font-medium hover:bg-muted transition-all">
                          Buy Again
                        </button>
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
          ))
        )}
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <OrderDetails
          order={selectedOrder}
          isOpen={showOrderDetails}
          onClose={closeOrderDetails}
        />
      )}
    </div>
  );
}
