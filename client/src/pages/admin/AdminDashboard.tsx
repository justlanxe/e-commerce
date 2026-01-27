import { BarChart, TrendingUp, Users, DollarSign, Package } from "lucide-react";
import { StatCard } from "../../components/admin/StatCard";
import { SalesChart } from "../../components/admin/SalesChart";
import { RecentActivityTable } from "../../components/admin/RecentActivityTable";
import type {
  DashboardStats,
  SalesData,
  RecentActivity,
} from "../../types/admin";

interface AdminDashboardProps {
  stats: DashboardStats;
  salesData: SalesData[];
  recentActivity: RecentActivity[];
}

export function AdminDashboard({
  stats,
  salesData,
  recentActivity,
}: AdminDashboardProps) {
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
          value={stats.totalProducts.toLocaleString()}
          change={stats.productsGrowth}
          changeLabel="from last month"
          icon={<Package className="w-6 h-6" />}
        />
        <StatCard
          title="Total Sales"
          value={stats.totalSales.toLocaleString()}
          change={stats.salesGrowth}
          changeLabel="from last month"
          icon={<BarChart className="w-6 h-6" />}
        />
        <StatCard
          title="Revenue"
          value={`$${stats.revenue.toLocaleString()}`}
          change={stats.revenueGrowth}
          changeLabel="from last month"
          icon={<DollarSign className="w-6 h-6" />}
        />
        <StatCard
          title="Active Users"
          value={stats.activeUsers.toLocaleString()}
          change={stats.usersGrowth}
          changeLabel="from last month"
          icon={<Users className="w-6 h-6" />}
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
              <span className="text-sm text-foreground">Mugs</span>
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
    </div>
  );
}
