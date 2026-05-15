import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart,
  TrendingUp,
  Users,
  Package,
  X,
} from "lucide-react";
import { StatCard } from "../../components/admin/StatCard";
import { SalesChart } from "../../components/admin/SalesChart";
import { RecentActivityTable } from "../../components/admin/RecentActivityTable";
import { Button } from "../../components/ui/button";
import { apiService } from "../../services/api";
import {
  mockAdminOrders,
  mockConnectedRecentActivity,
  mockConnectedUsers,
  mockProducts,
} from "../../data/mockAdminData";
import type { AdminOrderResponse } from "../../services/api";
import type {
  DashboardStats,
  SalesData,
  RecentActivity,
  Product as AdminProduct,
  User as AdminUser,
} from "../../types/admin";

type ModalType = "products" | "sales" | "revenue" | "users" | null;

interface AdminDashboardProps {
  stats: DashboardStats;
  canViewSpendData?: boolean;
  canAccessUsers?: boolean;
  canAccessActivities?: boolean;
}

interface DetailedStats {
  products: {
    byCategory: { name: string; count: number; percentage: number }[];
    recent: { name: string; createdAt: string; status: string }[];
  };
  sales: {
    byMonth: { month: string; sales: number; growth: number }[];
    topProducts: { name: string; sales: number; revenue: number }[];
  };
  revenue: {
    breakdown: { source: string; amount: number; percentage: number }[];
    trends: { period: string; amount: number; change: number }[];
  };
  users: {
    byStatus: { status: string; count: number; percentage: number }[];
    recent: { name: string; email: string; joinedAt: string; status: string }[];
  };
}

const DASHBOARD_RECENT_ACTIVITY_LIMIT = 4;

export function AdminDashboard({
  stats,
  canViewSpendData = true,
  canAccessUsers = true,
  canAccessActivities = true,
}: AdminDashboardProps) {
  const useMockData = import.meta.env.VITE_USE_MOCK_DATA === "true";
  const navigate = useNavigate();
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [modalProducts, setModalProducts] = useState<AdminProduct[]>([]);
  const [modalOrders, setModalOrders] = useState<AdminOrderResponse[]>([]);
  const [modalUsers, setModalUsers] = useState<AdminUser[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);
  const [modalDataError, setModalDataError] = useState<string | null>(null);

  // Lock/unlock body scroll when modal opens/closes
  useEffect(() => {
    const body = document.body;
    const originalOverflow = body.style.overflow;
    const originalPaddingRight = body.style.paddingRight;

    if (activeModal) {
      // Get scrollbar width to prevent layout shift
      const scrollbarWidth =
        window.innerWidth - document.documentElement.clientWidth;

      // Lock scroll and add padding to prevent layout shift
      body.style.overflow = "hidden";
      body.style.paddingRight = `${scrollbarWidth}px`;
    } else {
      // Restore original overflow and padding
      body.style.overflow = originalOverflow;
      body.style.paddingRight = originalPaddingRight;
    }

    // Cleanup function to restore scroll when component unmounts
    return () => {
      body.style.overflow = originalOverflow;
      body.style.paddingRight = originalPaddingRight;
    };
  }, [activeModal]);

  // Handle keyboard events for modal
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && activeModal) {
        setActiveModal(null);
      }

      // Prevent scrolling with arrow keys, space, etc. when modal is open
      if (
        activeModal &&
        [
          "ArrowUp",
          "ArrowDown",
          "Space",
          "PageUp",
          "PageDown",
          "Home",
          "End",
        ].includes(event.code)
      ) {
        event.preventDefault();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [activeModal]);

  // Close modal if permissions are revoked — derived from state, no effect needed.
  if (
    (activeModal === "revenue" && !canViewSpendData) ||
    (activeModal === "users" && !canAccessUsers)
  ) {
    setActiveModal(null);
  }

  useEffect(() => {
    const fetchModalData = async () => {
      try {
        setModalDataError(null);
        if (useMockData) {
          setModalProducts(mockProducts);
          setModalOrders(mockAdminOrders);
          setModalUsers(mockConnectedUsers);
          setRecentActivity(
            mockConnectedRecentActivity.slice(0, DASHBOARD_RECENT_ACTIVITY_LIMIT),
          );
          return;
        }

        const usersPromise = canAccessUsers
          ? apiService.admin.users.getAll()
          : Promise.resolve([] as AdminUser[]);
        const [products, orders, users, activities] = await Promise.all([
          apiService.admin.getAllProducts(),
          apiService.admin.orders.getAll(),
          usersPromise,
          apiService.admin.activities.getRecent(DASHBOARD_RECENT_ACTIVITY_LIMIT),
        ]);

        setModalProducts(products);
        setModalOrders(orders);
        setModalUsers(users);
        setRecentActivity(activities.slice(0, DASHBOARD_RECENT_ACTIVITY_LIMIT));
      } catch (error) {
        console.error("Error fetching dashboard modal data:", error);
        setModalDataError("Failed to load complete dashboard analytics.");
      }
    };

    fetchModalData();
  }, [canAccessUsers, useMockData]);

  const formatDate = (isoDate: string) => {
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) {
      return "-";
    }
    return date.toISOString().slice(0, 10);
  };

  const toLocalDateKey = (value: Date | string) => {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const monthName = (date: Date) =>
    date.toLocaleDateString("en-US", { month: "long" });

  const getGrowth = (current: number, previous: number) => {
    if (previous <= 0) {
      return current > 0 ? 100 : 0;
    }
    return Number((((current - previous) / previous) * 100).toFixed(1));
  };

  const completedStatuses = new Set(["delivered"]);
  const completedOrders = modalOrders.filter((order) =>
    completedStatuses.has(String(order.status || "").toLowerCase()),
  );

  const now = new Date();
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const twoMonthsAgoStart = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const inRange = (value: string, start: Date, end: Date) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return false;
    }
    return date >= start && date < end;
  };

  const revenueThisMonth = completedOrders
    .filter((order) => inRange(order.created_at, currentMonthStart, nextMonthStart))
    .reduce((sum, order) => sum + order.total, 0);

  const revenueLastMonth = completedOrders
    .filter((order) => inRange(order.created_at, lastMonthStart, currentMonthStart))
    .reduce((sum, order) => sum + order.total, 0);

  const revenueTwoMonthsAgo = completedOrders
    .filter((order) => inRange(order.created_at, twoMonthsAgoStart, lastMonthStart))
    .reduce((sum, order) => sum + order.total, 0);

  const byCategoryMap = modalProducts.reduce<Record<string, number>>(
    (acc, product) => {
      const category = product.category || "Uncategorized";
      acc[category] = (acc[category] || 0) + 1;
      return acc;
    },
    {},
  );

  const totalProducts = modalProducts.length;
  const productsByCategory = Object.entries(byCategoryMap)
    .map(([name, count]) => ({
      name,
      count,
      percentage:
        totalProducts > 0
          ? Number(((count / totalProducts) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const recentProducts = [...modalProducts]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 5)
    .map((product) => ({
      name: product.name,
      createdAt: formatDate(product.createdAt),
      status: product.status,
    }));

  const monthlySales = [
    {
      month: monthName(now),
      sales: completedOrders.filter((order) =>
        inRange(order.created_at, currentMonthStart, nextMonthStart),
      ).length,
    },
    {
      month: monthName(lastMonthStart),
      sales: completedOrders.filter((order) =>
        inRange(order.created_at, lastMonthStart, currentMonthStart),
      ).length,
    },
    {
      month: monthName(twoMonthsAgoStart),
      sales: completedOrders.filter((order) =>
        inRange(order.created_at, twoMonthsAgoStart, lastMonthStart),
      ).length,
    },
  ];

  const salesByMonth = monthlySales.map((entry, index) => {
    const previous = monthlySales[index + 1]?.sales ?? 0;
    return {
      month: entry.month,
      sales: entry.sales,
      growth: getGrowth(entry.sales, previous),
    };
  });

  const productSalesMap = completedOrders.reduce<
    Record<string, { sales: number; revenue: number }>
  >((acc, order) => {
    order.items.forEach((item) => {
      const key = item.product_name || "Unknown Product";
      if (!acc[key]) {
        acc[key] = { sales: 0, revenue: 0 };
      }
      acc[key].sales += item.quantity;
      acc[key].revenue += item.line_total;
    });
    return acc;
  }, {});

  const topProducts = Object.entries(productSalesMap)
    .map(([name, value]) => ({
      name,
      sales: value.sales,
      revenue: Number(value.revenue.toFixed(2)),
    }))
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 5);

  const totalRevenue = completedOrders.reduce((sum, order) => sum + order.total, 0);
  const shippingRevenue = completedOrders.reduce(
    (sum, order) => sum + order.shipping_cost,
    0,
  );
  const productRevenue = totalRevenue - shippingRevenue;

  const revenueBreakdown = [
    {
      source: "Product Sales",
      amount: Number(productRevenue.toFixed(2)),
      percentage:
        totalRevenue > 0
          ? Number(((productRevenue / totalRevenue) * 100).toFixed(1))
          : 0,
    },
    {
      source: "Shipping",
      amount: Number(shippingRevenue.toFixed(2)),
      percentage:
        totalRevenue > 0
          ? Number(((shippingRevenue / totalRevenue) * 100).toFixed(1))
          : 0,
    },
  ];

  const revenueTrends = [
    {
      period: "This Month",
      amount: Number(revenueThisMonth.toFixed(2)),
      change: getGrowth(revenueThisMonth, revenueLastMonth),
    },
    {
      period: "Last Month",
      amount: Number(revenueLastMonth.toFixed(2)),
      change: getGrowth(revenueLastMonth, revenueTwoMonthsAgo),
    },
    {
      period: "2 Months Ago",
      amount: Number(revenueTwoMonthsAgo.toFixed(2)),
      change: 0,
    },
  ];

  const statusBase = ["active", "inactive", "suspended"];
  const usersByStatus = statusBase.map((status) => {
    const count = modalUsers.filter(
      (user) => String(user.status || "").toLowerCase() === status,
    ).length;

    return {
      status: status.charAt(0).toUpperCase() + status.slice(1),
      count,
      percentage:
        modalUsers.length > 0
          ? Number(((count / modalUsers.length) * 100).toFixed(1))
          : 0,
    };
  });

  const recentUsers = [...modalUsers]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 5)
    .map((user) => ({
      name: user.name || user.email,
      email: user.email,
      joinedAt: formatDate(user.createdAt),
      status: user.status,
    }));

  const topCategoryInsights = productsByCategory.slice(0, 3);

  const getDailySalesData = (days: number): SalesData[] => {
    const safeDays = Math.max(1, days);
    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - (safeDays - 1));
    start.setHours(0, 0, 0, 0);

    const dayKeys = Array.from({ length: safeDays }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      return toLocalDateKey(day);
    });

    const dayMap = new Map<string, { sales: number; revenue: number }>();
    dayKeys.forEach((key) => {
      dayMap.set(key, { sales: 0, revenue: 0 });
    });

    completedOrders.forEach((order) => {
      const orderDate = new Date(order.created_at);
      if (Number.isNaN(orderDate.getTime())) {
        return;
      }

      const key = toLocalDateKey(orderDate);
      const existing = dayMap.get(key);
      if (!existing) {
        return;
      }

      dayMap.set(key, {
        sales: existing.sales + 1,
        revenue: Number((existing.revenue + order.total).toFixed(2)),
      });
    });

    return dayKeys.map((key) => {
      const entry = dayMap.get(key) || { sales: 0, revenue: 0 };
      return {
        date: key,
        sales: entry.sales,
        revenue: entry.revenue,
      };
    });
  };

  const liveSalesData = getDailySalesData(14);

  const handleAddNewProduct = () => {
    navigate("/admin/add-product");
  };

  const handleManageUsers = () => {
    navigate("/admin/users");
  };

  const handleExportData = () => {
    const headers = [
      "order_number",
      "status",
      "total",
      "shipping_cost",
      "created_at",
      "customer_name",
      "customer_email",
    ];

    const rows = modalOrders.map((order) => [
      order.order_number,
      order.status,
      order.total,
      order.shipping_cost,
      order.created_at,
      order.user_name || "",
      order.user_email || "",
    ]);

    const csvContent = [headers, ...rows]
      .map((row) =>
        row
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(","),
      )
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sales-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const orderStatusInsights = Object.entries(
    modalOrders.reduce<Record<string, number>>((acc, order) => {
      const status = String(order.status || "unknown").toLowerCase();
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {}),
  )
    .map(([status, count]) => ({
      status,
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const getStatusClassName = (status: string) => {
    const normalized = status.toLowerCase();

    if (normalized === "delivered") {
      return "text-green-600";
    }
    if (normalized === "shipped") {
      return "text-purple-600";
    }
    if (normalized === "processing" || normalized === "paid") {
      return "text-blue-600";
    }
    if (normalized === "pending" || normalized === "confirmed") {
      return "text-yellow-600";
    }
    if (normalized === "cancelled" || normalized === "refunded") {
      return "text-red-600";
    }

    return "text-muted-foreground";
  };

  const detailedStats: DetailedStats = {
    products: {
      byCategory: productsByCategory,
      recent: recentProducts,
    },
    sales: {
      byMonth: salesByMonth,
      topProducts,
    },
    revenue: {
      breakdown: revenueBreakdown,
      trends: revenueTrends,
    },
    users: {
      byStatus: usersByStatus,
      recent: recentUsers,
    },
  };

  const renderDetailModal = () => {
    if (!activeModal) return null;

    const getModalContent = () => {
      switch (activeModal) {
        case "products":
          return {
            title: "Product Details",
            icon: <Package className="w-6 h-6" />,
            content: (
              <div className="space-y-6">
                <div>
                  <h4 className="font-semibold text-foreground mb-3">
                    By Category
                  </h4>
                  <div className="space-y-3">
                    {detailedStats.products.byCategory.map((cat, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-muted/30 rounded-lg"
                      >
                        <span className="text-sm font-medium">{cat.name}</span>
                        <div className="flex items-center gap-3">
                          <div className="w-20 h-2 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-primary rounded-full transition-all"
                              style={{ width: `${cat.percentage}%` }}
                            />
                          </div>
                          <span className="text-sm text-muted-foreground min-w-[3rem] text-right">
                            {cat.count}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold text-foreground mb-3">
                    Recent Products
                  </h4>
                  <div className="space-y-2">
                    {detailedStats.products.recent.map((product, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-muted/20 rounded-lg"
                      >
                        <div>
                          <p className="text-sm font-medium">{product.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {product.createdAt}
                          </p>
                        </div>
                        <span
                          className={`text-xs px-2 py-1 rounded-full ${
                            product.status === "active"
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400"
                          }`}
                        >
                          {product.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ),
          };
        case "sales":
          return {
            title: "Sales Analytics",
            icon: <BarChart className="w-6 h-6" />,
            content: (
              <div className="space-y-6">
                <div>
                  <h4 className="font-semibold text-foreground mb-3">
                    Monthly Trends
                  </h4>
                  <div className="space-y-3">
                    {detailedStats.sales.byMonth.map((month, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-muted/30 rounded-lg"
                      >
                        <span className="text-sm font-medium">
                          {month.month}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-semibold">
                            {month.sales}
                          </span>
                          <span
                            className={`text-xs px-2 py-1 rounded-full ${
                              month.growth > 0
                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                : month.growth < 0
                                  ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                                  : "bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400"
                            }`}
                          >
                            {month.growth > 0 ? "+" : ""}
                            {month.growth}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold text-foreground mb-3">
                    Top Products
                  </h4>
                  <div className="space-y-2">
                    {detailedStats.sales.topProducts.map((product, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-muted/20 rounded-lg"
                      >
                        <div>
                          <p className="text-sm font-medium">{product.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {product.sales} sales
                          </p>
                        </div>
                        {canViewSpendData ? (
                          <span className="text-sm font-semibold text-primary">
                            ₱{product.revenue}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ),
          };
        case "revenue":
          if (!canViewSpendData) {
            return { title: "", icon: null, content: null };
          }

          return {
            title: "Revenue Breakdown",
            icon: <span className="text-2xl font-bold">₱</span>,
            content: (
              <div className="space-y-6">
                <div>
                  <h4 className="font-semibold text-foreground mb-3">
                    Revenue Sources
                  </h4>
                  <div className="space-y-3">
                    {detailedStats.revenue.breakdown.map((source, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-muted/30 rounded-lg"
                      >
                        <span className="text-sm font-medium">
                          {source.source}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-semibold">
                            ${source.amount}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {source.percentage}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold text-foreground mb-3">
                    Historical Trends
                  </h4>
                  <div className="space-y-2">
                    {detailedStats.revenue.trends.map((trend, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-muted/20 rounded-lg"
                      >
                        <span className="text-sm font-medium">
                          {trend.period}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-semibold">
                            ${trend.amount}
                          </span>
                          <span
                            className={`text-xs px-2 py-1 rounded-full ${
                              trend.change > 0
                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                : trend.change < 0
                                  ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                                  : "bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400"
                            }`}
                          >
                            {trend.change > 0 ? "+" : ""}
                            {trend.change}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ),
          };
        case "users":
          if (!canAccessUsers) {
            return { title: "", icon: null, content: null };
          }

          return {
            title: "User Analytics",
            icon: <Users className="w-6 h-6" />,
            content: (
              <div className="space-y-6">
                <div>
                  <h4 className="font-semibold text-foreground mb-3">
                    User Status
                  </h4>
                  {modalDataError && (
                    <p className="text-xs text-red-500 mb-3">{modalDataError}</p>
                  )}
                  <div className="space-y-3">
                    {detailedStats.users.byStatus.map((status, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-muted/30 rounded-lg"
                      >
                        <span className="text-sm font-medium">
                          {status.status}
                        </span>
                        <div className="flex items-center gap-3">
                          <div className="w-20 h-2 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-primary rounded-full transition-all"
                              style={{ width: `${status.percentage}%` }}
                            />
                          </div>
                          <span className="text-sm text-muted-foreground min-w-[3rem] text-right">
                            {status.count}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold text-foreground mb-3">
                    Recent Users
                  </h4>
                  <div className="space-y-2">
                    {detailedStats.users.recent.map((user, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-muted/20 rounded-lg"
                      >
                        <div>
                          <p className="text-sm font-medium">{user.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {user.email}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Joined: {user.joinedAt}
                          </p>
                        </div>
                        <span
                          className={`text-xs px-2 py-1 rounded-full ${
                            user.status === "active"
                              ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                              : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                          }`}
                        >
                          {user.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ),
          };
        default:
          return { title: "", icon: null, content: null };
      }
    };

    const modalContent = getModalContent();

    return (
      <div
        className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={(e) => {
          // Close modal when clicking on backdrop
          if (e.target === e.currentTarget) {
            setActiveModal(null);
          }
        }}
      >
        <div
          className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()} // Prevent modal from closing when clicking inside
        >
          <div className="flex items-center justify-between p-6 border-b border-border shrink-0">
            <div className="flex items-center gap-3">
              <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                {modalContent.icon}
              </div>
              <h2 className="text-xl font-semibold text-foreground">
                {modalContent.title}
              </h2>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              title="Close modal"
              aria-label="Close modal"
              className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="min-h-0 overflow-y-auto p-6 pb-8">{modalContent.content}</div>
        </div>
      </div>
    );
  };
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome back! Here's what's happening with your store.
          </p>
        </div>
        <Button
          variant="ghost"
          className="self-start border border-foreground/80 hover:border-foreground"
          onClick={() => navigate("/")}
        >
          View Store
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Products"
          value={stats.totalProducts}
          change={stats.productsGrowth}
          changeLabel="from last month"
          subtitle="Active inventory items"
          icon={<Package className="w-7 h-7" />}
          onClick={() => setActiveModal("products")}
        />
        <StatCard
          title="Total Sales"
          value={stats.totalSales}
          change={stats.salesGrowth}
          changeLabel="from last month"
          subtitle="Completed orders"
          icon={<BarChart className="w-7 h-7" />}
          onClick={() => setActiveModal("sales")}
        />
        {canViewSpendData ? (
          <StatCard
            title="Revenue"
            value={`₱${stats.revenue.toLocaleString()}`}
            change={stats.revenueGrowth}
            changeLabel="from last month"
            subtitle="Total earnings"
            icon={<span className="text-3xl font-bold">₱</span>}
            onClick={() => setActiveModal("revenue")}
          />
        ) : null}
        {canAccessUsers ? (
          <StatCard
            title="Active Users"
            value={stats.activeUsers}
            change={stats.usersGrowth}
            changeLabel="from last month"
            subtitle="Registered customers"
            icon={<Users className="w-7 h-7" />}
            onClick={() => setActiveModal("users")}
          />
        ) : null}
      </div>

      {/* Charts and Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 min-w-0">
          <SalesChart data={liveSalesData} showRevenueData={canViewSpendData} />
        </div>
        <div className="h-full">
          <RecentActivityTable
            activities={recentActivity}
            onViewAll={
              canAccessActivities ? () => navigate("/admin/activities") : undefined
            }
          />
        </div>
      </div>

      {/* Additional Insights */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground">Top Categories</h3>
            <TrendingUp className="w-5 h-5 text-muted-foreground" />
          </div>
          {topCategoryInsights.length === 0 ? (
            <p className="text-sm text-muted-foreground">No category data yet.</p>
          ) : (
            <div className="space-y-3">
              {topCategoryInsights.map((category) => (
                <div
                  key={category.name}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="text-sm text-foreground truncate">
                    {category.name}
                  </span>
                  <div className="flex items-center gap-2 min-w-[9rem]">
                    <progress
                      className="w-16 h-2 [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-value]:bg-primary [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:bg-primary [&::-moz-progress-bar]:rounded-full"
                      max={100}
                      value={category.percentage}
                    />
                    <span className="text-xs text-muted-foreground min-w-[2.5rem] text-right">
                      {category.percentage}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground">Order Status</h3>
            <Package className="w-5 h-5 text-muted-foreground" />
          </div>
          {orderStatusInsights.length === 0 ? (
            <p className="text-sm text-muted-foreground">No orders yet.</p>
          ) : (
            <div className="space-y-2">
              {orderStatusInsights.map((item) => (
                <div key={item.status} className="flex justify-between text-sm">
                  <span className="text-muted-foreground capitalize">
                    {item.status}
                  </span>
                  <span className={`font-medium ${getStatusClassName(item.status)}`}>
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground">Quick Actions</h3>
          </div>
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleAddNewProduct}
              className="w-full p-3 text-left bg-primary/10 hover:bg-primary/20 rounded-lg transition-colors"
            >
              <div className="font-medium text-primary text-sm">
                Add New Product
              </div>
              <div className="text-xs text-muted-foreground">
                Create a new product listing
              </div>
            </button>
            {canViewSpendData ? (
              <button
                type="button"
                onClick={handleExportData}
                className="w-full p-3 text-left bg-muted hover:bg-muted/80 rounded-lg transition-colors"
              >
                <div className="font-medium text-foreground text-sm">
                  Export Data
                </div>
                <div className="text-xs text-muted-foreground">
                  Download sales report
                </div>
              </button>
            ) : null}
            {canAccessUsers ? (
              <button
                type="button"
                onClick={handleManageUsers}
                className="w-full p-3 text-left bg-muted hover:bg-muted/80 rounded-lg transition-colors"
              >
                <div className="font-medium text-foreground text-sm">
                  Manage Users
                </div>
                <div className="text-xs text-muted-foreground">
                  View customer accounts
                </div>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Detailed View Modal */}
      {renderDetailModal()}
    </div>
  );
}
