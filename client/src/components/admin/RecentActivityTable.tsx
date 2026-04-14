import {
  Clock,
  Package,
  User,
  AlertTriangle,
  CheckCircle,
  Info,
} from "lucide-react";
import type { RecentActivity } from "../../types/admin";
import { cn } from "../../lib/utils";

interface RecentActivityTableProps {
  activities: RecentActivity[];
  onViewAll?: () => void;
}

const getActivityIcon = (type: string) => {
  switch (type) {
    case "order":
      return <Package className="w-4 h-4" />;
    case "product":
      return <Package className="w-4 h-4" />;
    case "user":
      return <User className="w-4 h-4" />;
    case "system":
      return <AlertTriangle className="w-4 h-4" />;
    default:
      return <Info className="w-4 h-4" />;
  }
};

const getStatusIcon = (status?: string) => {
  switch (status) {
    case "success":
      return <CheckCircle className="w-3 h-3 text-green-500" />;
    case "warning":
      return <AlertTriangle className="w-3 h-3 text-yellow-500" />;
    case "error":
      return <AlertTriangle className="w-3 h-3 text-red-500" />;
    default:
      return <Info className="w-3 h-3 text-blue-500" />;
  }
};

const getStatusColor = (status?: string) => {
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
};

export function RecentActivityTable({
  activities,
  onViewAll,
}: RecentActivityTableProps) {
  return (
    <div className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl">
      <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h3 className="text-2xl font-bold text-foreground flex items-center gap-3">
              <Clock className="w-6 h-6 text-primary" />
              Recent Activity
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Latest system activities and updates across your platform
            </p>
          </div>
        </div>
      </div>

      <div className="divide-y divide-border">
        {activities.map((activity) => (
          <div
            key={activity.id}
            className="p-4 hover:bg-muted/50 transition-colors"
          >
            <div className="flex items-start gap-4">
              <div
                className={cn(
                  "size-8 rounded-lg flex items-center justify-center",
                  getStatusColor(activity.status),
                  "bg-current/10",
                )}
              >
                {getActivityIcon(activity.type)}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-foreground line-clamp-2">
                      {activity.message}
                    </p>
                    {activity.user && (
                      <p className="text-xs text-muted-foreground mt-1">
                        by {activity.user}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {getStatusIcon(activity.status)}
                    <span className="text-xs text-muted-foreground">
                      {new Date(activity.timestamp).toLocaleDateString(
                        "en-US",
                        {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        },
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {onViewAll ? (
        <div className="p-4 border-t border-border">
          <button
            onClick={onViewAll}
            className="text-sm text-primary hover:text-primary/80 font-medium transition-colors"
          >
            View all activities →
          </button>
        </div>
      ) : null}
    </div>
  );
}
