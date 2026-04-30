import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Filter,
  Info,
  Package,
  RefreshCw,
  Search,
  User,
  Download,
} from "lucide-react";
import { apiService } from "../../services/api";
import type { RecentActivity } from "../../types/admin";
import { cn } from "../../lib/utils";
import { Button } from "../../components/ui/button";

const activityTypes = ["all", "order", "product", "user", "system"] as const;
const activityStatuses = ["all", "success", "warning", "error", "info"] as const;

function getActivityIcon(type: string) {
  switch (type) {
    case "order":
    case "product":
      return <Package className="w-4 h-4" />;
    case "user":
      return <User className="w-4 h-4" />;
    case "system":
      return <AlertTriangle className="w-4 h-4" />;
    default:
      return <Info className="w-4 h-4" />;
  }
}

function getStatusColor(status?: string) {
  switch (status) {
    case "success":
      return "text-green-600";
    case "warning":
      return "text-yellow-600";
    case "error":
      return "text-red-600";
    default:
      return "text-blue-600";
  }
}

export default function AdminSystemActivities() {
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<(typeof activityTypes)[number]>("all");
  const [statusFilter, setStatusFilter] = useState<(typeof activityStatuses)[number]>("all");

  const fetchActivities = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);

      const nextActivities = await apiService.admin.activities.getAll({
        search: search.trim() || undefined,
        type: typeFilter === "all" ? undefined : typeFilter,
        status: statusFilter === "all" ? undefined : statusFilter,
      });

      setActivities(nextActivities);
    } catch (fetchError) {
      console.error("Error loading activities:", fetchError);
      setError("Failed to load activities. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, typeFilter]);

  useEffect(() => {
    void fetchActivities();
  }, [fetchActivities]);

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      await fetchActivities();
    } finally {
      setRefreshing(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ["Activity", "Type", "User", "Status", "Timestamp"];
    const rows = activities.map((activity) => [
      activity.message,
      activity.type,
      activity.user || "System",
      activity.status || "info",
      new Date(activity.timestamp).toLocaleString(),
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `system-activities-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const stats = useMemo(() => {
    const successful = activities.filter((item) => item.status === "success").length;
    const warnings = activities.filter((item) => item.status === "warning").length;
    const errors = activities.filter((item) => item.status === "error").length;

    return {
      total: activities.length,
      successful,
      warnings,
      errors,
    };
  }, [activities]);

  return (
    <div className="space-y-6">
      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
                <Activity className="w-6 h-6 text-primary" />
                System Activities
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Full activity stream for orders, products, users, and system events.
              </p>
            </div>
            <div className="flex items-center gap-2 lg:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={handleExportCsv}
                disabled={loading || activities.length === 0}
              >
                <Download className="w-4 h-4 mr-2" />
                Export CSV
              </Button>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-card border rounded-xl p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Total</p>
              <p className="text-2xl font-bold mt-1">{stats.total}</p>
            </div>
            <div className="bg-card border rounded-xl p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Success</p>
              <p className="text-2xl font-bold mt-1 text-green-600">{stats.successful}</p>
            </div>
            <div className="bg-card border rounded-xl p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Warnings</p>
              <p className="text-2xl font-bold mt-1 text-yellow-600">{stats.warnings}</p>
            </div>
            <div className="bg-card border rounded-xl p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Errors</p>
              <p className="text-2xl font-bold mt-1 text-red-600">{stats.errors}</p>
            </div>
          </div>

          <div className="bg-card border rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Filter className="w-4 h-4" />
              Filters
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="relative md:col-span-2">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search message, user, status..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <select
                value={typeFilter}
                onChange={(event) =>
                  setTypeFilter(event.target.value as (typeof activityTypes)[number])
                }
                title="Filter by activity type"
                className="px-3 py-2 text-sm border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {activityTypes.map((type) => (
                  <option key={type} value={type}>
                    {type === "all" ? "All Types" : type[0].toUpperCase() + type.slice(1)}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as (typeof activityStatuses)[number])
                  }
                  title="Filter by activity status"
                  className="w-full px-3 py-2 text-sm border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  {activityStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status === "all"
                        ? "All Statuses"
                        : status[0].toUpperCase() + status.slice(1)}
                    </option>
                  ))}
                </select>

                <button
                  onClick={handleRefresh}
                  className="px-3 py-2 rounded-lg border border-input hover:bg-muted/40 transition-colors"
                  title="Refresh activities"
                >
                  <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
                </button>
              </div>
            </div>
          </div>

          <div className="bg-card border rounded-xl overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center h-48">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
              </div>
            ) : error ? (
              <div className="h-48 flex items-center justify-center text-sm text-red-600">
                {error}
              </div>
            ) : activities.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-muted-foreground">
                <Activity className="w-10 h-10 mb-2 opacity-40" />
                <p className="text-sm">No activities found for current filters</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-3 text-left">Activity</th>
                      <th className="px-4 py-3 text-left">Type</th>
                      <th className="px-4 py-3 text-left">User</th>
                      <th className="px-4 py-3 text-left">Status</th>
                      <th className="px-4 py-3 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activities.map((activity) => (
                      <tr key={activity.id} className="border-b last:border-0 hover:bg-muted/20">
                        <td className="px-4 py-3 max-w-md">
                          <div className="flex items-start gap-3">
                            <div
                              className={cn(
                                "mt-0.5 size-7 rounded-md flex items-center justify-center bg-current/10",
                                getStatusColor(activity.status),
                              )}
                            >
                              {getActivityIcon(activity.type)}
                            </div>
                            <span className="text-foreground line-clamp-2">{activity.message}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-foreground capitalize">{activity.type}</td>
                        <td className="px-4 py-3 text-muted-foreground">{activity.user || "System"}</td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "text-xs px-2 py-1 rounded-full capitalize",
                              activity.status === "success" && "bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300",
                              activity.status === "warning" && "bg-yellow-100 text-yellow-700 dark:bg-yellow-950/50 dark:text-yellow-300",
                              activity.status === "error" && "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300",
                              (!activity.status || activity.status === "info") &&
                                "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
                            )}
                          >
                            {activity.status || "info"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-muted-foreground whitespace-nowrap">
                          {new Date(activity.timestamp).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
