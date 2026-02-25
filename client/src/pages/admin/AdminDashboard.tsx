import { useState, useEffect } from "react";
import {
  BarChart,
  TrendingUp,
  Users,
  DollarSign,
  Package,
  X,
} from "lucide-react";
import { StatCard } from "../../components/admin/StatCard";
import { SalesChart } from "../../components/admin/SalesChart";
import { RecentActivityTable } from "../../components/admin/RecentActivityTable";
import type {
  DashboardStats,
  SalesData,
  RecentActivity,
} from "../../types/admin";

type ModalType = "products" | "sales" | "revenue" | "users" | null;

interface AdminDashboardProps {
  stats: DashboardStats;
  salesData: SalesData[];
  recentActivity: RecentActivity[];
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

export function AdminDashboard({
  stats,
  salesData,
  recentActivity,
}: AdminDashboardProps) {
  const [activeModal, setActiveModal] = useState<ModalType>(null);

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

  // Mock detailed data - in real app, this would come from API
  const detailedStats: DetailedStats = {
    products: {
      byCategory: [
        { name: "Chopping Board", count: 3, percentage: 37.5 },
        { name: "Kitchen Knives", count: 2, percentage: 25 },
        { name: "Can Opener", count: 2, percentage: 25 },
        { name: "Cheese Tags", count: 1, percentage: 12.5 },
      ],
      recent: [
        {
          name: "Bamboo Chopping Board",
          createdAt: "2026-01-28",
          status: "active",
        },
        {
          name: "Chef's Kitchen Knife",
          createdAt: "2026-01-25",
          status: "active",
        },
        {
          name: "Stainless Can Opener",
          createdAt: "2026-01-22",
          status: "draft",
        },
      ],
    },
    sales: {
      byMonth: [
        { month: "January", sales: 0, growth: 0 },
        { month: "December", sales: 45, growth: 12 },
        { month: "November", sales: 38, growth: -5 },
      ],
      topProducts: [
        { name: "Chopping Board", sales: 25, revenue: 625 },
        { name: "Kitchen Knife", sales: 15, revenue: 375 },
        { name: "Can Opener", sales: 5, revenue: 175 },
      ],
    },
    revenue: {
      breakdown: [
        { source: "Product Sales", amount: 0, percentage: 0 },
        { source: "Shipping", amount: 0, percentage: 0 },
      ],
      trends: [
        { period: "This Month", amount: 0, change: 0 },
        { period: "Last Month", amount: 1250, change: -100 },
        { period: "3 Months Ago", amount: 980, change: 15 },
      ],
    },
    users: {
      byStatus: [
        { status: "Active", count: 0, percentage: 0 },
        { status: "Inactive", count: 0, percentage: 0 },
        { status: "Suspended", count: 0, percentage: 0 },
      ],
      recent: [
        {
          name: "John Doe",
          email: "john@example.com",
          joinedAt: "2026-01-25",
          status: "active",
        },
        {
          name: "Jane Smith",
          email: "jane@example.com",
          joinedAt: "2026-01-20",
          status: "active",
        },
      ],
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
                        <span className="text-sm font-semibold text-primary">
                          ₱{product.revenue}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ),
          };
        case "revenue":
          return {
            title: "Revenue Breakdown",
            icon: <DollarSign className="w-6 h-6" />,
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
          return {
            title: "User Analytics",
            icon: <Users className="w-6 h-6" />,
            content: (
              <div className="space-y-6">
                <div>
                  <h4 className="font-semibold text-foreground mb-3">
                    User Status
                  </h4>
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
        className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={(e) => {
          // Close modal when clicking on backdrop
          if (e.target === e.currentTarget) {
            setActiveModal(null);
          }
        }}
        onWheel={(e) => e.preventDefault()} // Prevent scroll events from propagating
        onTouchMove={(e) => e.preventDefault()} // Prevent touch scroll on mobile
      >
        <div
          className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()} // Prevent modal from closing when clicking inside
        >
          <div className="flex items-center justify-between p-6 border-b border-border">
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
              className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-6">{modalContent.content}</div>
        </div>
      </div>
    );
  };
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground">
          Welcome back! Here's what's happening with your store.
        </p>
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
          sparklineData={[12, 18, 15, 22, 19, 28, stats.totalProducts]}
          onClick={() => setActiveModal("products")}
        />
        <StatCard
          title="Total Sales"
          value={stats.totalSales}
          change={stats.salesGrowth}
          changeLabel="from last month"
          subtitle="Completed orders"
          icon={<BarChart className="w-7 h-7" />}
          sparklineData={[35, 42, 38, 51, 45, 58, stats.totalSales]}
          onClick={() => setActiveModal("sales")}
        />
        <StatCard
          title="Revenue"
          value={`$${stats.revenue.toLocaleString()}`}
          change={stats.revenueGrowth}
          changeLabel="from last month"
          subtitle="Total earnings"
          icon={<DollarSign className="w-7 h-7" />}
          sparklineData={[800, 1100, 950, 1350, 1180, 1450, stats.revenue]}
          onClick={() => setActiveModal("revenue")}
        />
        <StatCard
          title="Active Users"
          value={stats.activeUsers}
          change={stats.usersGrowth}
          changeLabel="from last month"
          subtitle="Registered customers"
          icon={<Users className="w-7 h-7" />}
          sparklineData={[65, 78, 72, 85, 80, 95, stats.activeUsers]}
          onClick={() => setActiveModal("users")}
        />
      </div>

      {/* Charts and Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <SalesChart data={salesData} />
        </div>
        <div>
          <RecentActivityTable activities={recentActivity} />
        </div>
      </div>

      {/* Additional Insights */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground">Top Categories</h3>
            <TrendingUp className="w-5 h-5 text-muted-foreground" />
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-foreground">Electronics</span>
              <div className="flex items-center gap-2">
                <div className="w-16 h-2 bg-muted rounded-full">
                  <div className="w-12 h-2 bg-primary rounded-full"></div>
                </div>
                <span className="text-xs text-muted-foreground">75%</span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-foreground">Kitchen Knives</span>
              <div className="flex items-center gap-2">
                <div className="w-16 h-2 bg-muted rounded-full">
                  <div className="w-10 h-2 bg-blue-500 rounded-full"></div>
                </div>
                <span className="text-xs text-muted-foreground">60%</span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-foreground">Bags</span>
              <div className="flex items-center gap-2">
                <div className="w-16 h-2 bg-muted rounded-full">
                  <div className="w-8 h-2 bg-green-500 rounded-full"></div>
                </div>
                <span className="text-xs text-muted-foreground">45%</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground">Order Status</h3>
            <Package className="w-5 h-5 text-muted-foreground" />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Pending</span>
              <span className="font-medium text-yellow-600">12</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Processing</span>
              <span className="font-medium text-blue-600">28</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Shipped</span>
              <span className="font-medium text-purple-600">45</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Delivered</span>
              <span className="font-medium text-green-600">156</span>
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground">Quick Actions</h3>
          </div>
          <div className="space-y-3">
            <button className="w-full p-3 text-left bg-primary/10 hover:bg-primary/20 rounded-lg transition-colors">
              <div className="font-medium text-primary text-sm">
                Add New Product
              </div>
              <div className="text-xs text-muted-foreground">
                Create a new product listing
              </div>
            </button>
            <button className="w-full p-3 text-left bg-muted hover:bg-muted/80 rounded-lg transition-colors">
              <div className="font-medium text-foreground text-sm">
                Export Data
              </div>
              <div className="text-xs text-muted-foreground">
                Download sales report
              </div>
            </button>
            <button className="w-full p-3 text-left bg-muted hover:bg-muted/80 rounded-lg transition-colors">
              <div className="font-medium text-foreground text-sm">
                Manage Users
              </div>
              <div className="text-xs text-muted-foreground">
                View customer accounts
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Detailed View Modal */}
      {renderDetailModal()}
    </div>
  );
}
