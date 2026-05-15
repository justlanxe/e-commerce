import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
  Package,
  RefreshCw,
  User,
  Download,
  Warehouse,
  Star,
  Tag,
} from "lucide-react";
import { apiService } from "../../services/api";
import type { RecentActivity } from "../../types/admin";
import { cn } from "../../lib/utils";
import { Button } from "../../components/ui/button";
import AdminSearchFilterBar from "../../components/admin/AdminSearchFilterBar";
import type { FilterRow } from "../../components/admin/AdminSearchFilterBar";
import AdminPagination from "../../components/admin/AdminPagination";

const activityTypes = ["all", "order", "product", "user", "warehouse", "review", "category", "system"] as const;
const activityStatuses = ["all", "success", "warning", "error", "info"] as const;

function getActivityIcon(type: string) {
  switch (type) {
    case "order":
    case "product":
      return <Package className="w-4 h-4" />;
    case "user":
      return <User className="w-4 h-4" />;
    case "warehouse":
      return <Warehouse className="w-4 h-4" />;
    case "review":
      return <Star className="w-4 h-4" />;
    case "category":
      return <Tag className="w-4 h-4" />;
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
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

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
    setCurrentPage(1);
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
              <div className="flex items-center gap-2 mt-1">
                <Activity className="w-4 h-4 text-muted-foreground" />
                <p className="text-2xl font-bold text-foreground">{stats.total}</p>
              </div>
            </div>
            <div className="bg-card border rounded-xl p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Success</p>
              <div className="flex items-center gap-2 mt-1">
                <CheckCircle2 className="w-4 h-4 text-green-500" />
                <p className="text-2xl font-bold text-green-600 dark:text-green-400">{stats.successful}</p>
              </div>
            </div>
            <div className="bg-card border rounded-xl p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Warnings</p>
              <div className="flex items-center gap-2 mt-1">
                <AlertTriangle className="w-4 h-4 text-yellow-500" />
                <p className={`text-2xl font-bold ${stats.warnings > 0 ? "text-yellow-600 dark:text-yellow-400" : "text-foreground"}`}>{stats.warnings}</p>
              </div>
            </div>
            <div className="bg-card border rounded-xl p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Errors</p>
              <div className="flex items-center gap-2 mt-1">
                <XCircle className="w-4 h-4 text-red-500" />
                <p className={`text-2xl font-bold ${stats.errors > 0 ? "text-red-600 dark:text-red-400" : "text-foreground"}`}>{stats.errors}</p>
              </div>
            </div>
          </div>

          <div className="bg-card border rounded-xl overflow-hidden">
            <AdminSearchFilterBar
              searchQuery={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search message, user, status…"
              title="Activity Log"
              titleIcon={<Activity className="w-4 h-4 text-primary" />}
              countLabel={`${activities.length} activit${activities.length !== 1 ? "ies" : "y"}`}
              filters={[
                {
                  key: "type",
                  label: "Type",
                  options: activityTypes.map((t) => ({
                    value: t,
                    label: t === "all" ? "All Types" : t[0].toUpperCase() + t.slice(1),
                  })),
                  value: typeFilter,
                  onChange: (v) => setTypeFilter(v as (typeof activityTypes)[number]),
                  resetValue: "all",
                },
                {
                  key: "status",
                  label: "Status",
                  options: activityStatuses.map((s) => ({
                    value: s,
                    label: s === "all" ? "All Statuses" : s[0].toUpperCase() + s.slice(1),
                  })),
                  value: statusFilter,
                  onChange: (v) => setStatusFilter(v as (typeof activityStatuses)[number]),
                  resetValue: "all",
                },
              ] satisfies FilterRow[]}
              trailing={
                <button
                  onClick={handleRefresh}
                  className="p-2 rounded-lg border border-input hover:bg-muted/40 transition-colors"
                  title="Refresh activities"
                >
                  <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
                </button>
              }
            />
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
              <>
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
                    {activities.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage).map((activity) => (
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
              <AdminPagination
                currentPage={currentPage}
                totalPages={Math.ceil(activities.length / itemsPerPage)}
                totalItems={activities.length}
                onPageChange={setCurrentPage}
                itemsPerPage={itemsPerPage}
                noun="activities"
              />
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
