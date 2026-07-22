import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  ShoppingCart,
  CreditCard,
  XCircle,
  RotateCcw,
  TrendingDown,
  AlertTriangle,
  UserPlus,
  Star,
  Info,
  X,
  KeyRound,
  Clock,
} from "lucide-react";
import { apiService } from "../../services/api";
import type { AdminNotificationItem } from "../../services/api";

interface AdminNotificationsPanelProps {
  onNavigate?: (section: string) => void;
  /** Sections the current admin role may open; targets outside it render non-clickable. */
  allowedSections?: Set<string>;
  /** Whether the current role can open the activities section (footer link). */
  canViewActivity?: boolean;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  order_new: ShoppingCart,
  preorder_new: Clock,
  order_status: Info,
  order_paid: CreditCard,
  order_cancelled: XCircle,
  order_refunded: RotateCcw,
  low_stock: TrendingDown,
  out_of_stock: AlertTriangle,
  new_user: UserPlus,
  new_review: Star,
  password_reset_request: KeyRound,
  system: Info,
};

const SEVERITY_STYLES: Record<string, string> = {
  success: "text-emerald-500 bg-emerald-500/10",
  warning: "text-amber-500 bg-amber-500/10",
  error: "text-red-500 bg-red-500/10",
  info: "text-blue-500 bg-blue-500/10",
};

const TARGET_SECTION_MAP: Record<string, string> = {
  Order: "orders",
  Product: "products",
  User: "staffs",
  Review: "reviews",
};

const NOTIFICATION_TYPE_SECTION_MAP: Record<string, string> = {
  password_reset_request: "staffs",
  new_user: "customers",
};

type NotificationTab = "all" | "unread";

function timeAgo(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffSec = Math.max(0, Math.floor((now - then) / 1000));

  if (diffSec < 60) return "just now";
  const minutes = Math.floor(diffSec / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function dateGroupLabel(dateStr: string): string {
  const date = new Date(dateStr);
  const today = new Date();
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.floor(
    (startOfDay(today) - startOfDay(date)) / 86_400_000,
  );
  if (dayDiff <= 0) return "Today";
  if (dayDiff === 1) return "Yesterday";
  if (dayDiff < 7) return "This week";
  return "Earlier";
}

function targetSection(notification: AdminNotificationItem): string | null {
  return (
    NOTIFICATION_TYPE_SECTION_MAP[notification.notification_type] ||
    TARGET_SECTION_MAP[notification.target_type] ||
    null
  );
}

export default function AdminNotificationsPanel({
  onNavigate,
  allowedSections,
  canViewActivity = true,
}: AdminNotificationsPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationTab>("all");
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>(
    [],
  );
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const fetchNotifications = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setIsLoading(true);
      const data = await apiService.admin.notifications.getAll({ limit: 50 });
      setNotifications(data.results);
      setUnreadCount(data.unread_count);
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
    } finally {
      if (showSpinner) setIsLoading(false);
    }
  }, []);

  // Poll every 30 seconds: unread count always, full list too while open.
  useEffect(() => {
    const poll = async () => {
      if (isOpenRef.current) {
        await fetchNotifications(false);
        return;
      }
      try {
        const count = await apiService.admin.notifications.getUnreadCount();
        setUnreadCount(count);
      } catch {
        // Silently ignore polling errors
      }
    };

    poll();
    const interval = setInterval(poll, 30_000);

    // Browsers throttle setInterval heavily in background/hidden tabs (Chrome
    // can drop to ~once a minute or slower), so a badge relying only on the
    // interval goes stale while the admin is looking at another tab/window —
    // it then only catches up once they click back in. Re-poll immediately
    // whenever the tab regains visibility/focus so the count is fresh the
    // moment they look at it, not just after they interact with it.
    const handleVisible = () => {
      if (document.visibilityState === "visible") poll();
    };
    document.addEventListener("visibilitychange", handleVisible);
    window.addEventListener("focus", handleVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("focus", handleVisible);
    };
  }, [fetchNotifications]);

  // Fetch full list when panel opens
  useEffect(() => {
    if (isOpen) {
      void fetchNotifications();
    }
  }, [isOpen, fetchNotifications]);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleMarkRead = async (id: number) => {
    try {
      await apiService.admin.notifications.markRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (error) {
      console.error("Failed to mark notification as read:", error);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiService.admin.notifications.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (error) {
      console.error("Failed to mark all as read:", error);
    }
  };

  const canNavigateTo = useCallback(
    (section: string | null): section is string => {
      if (!section || !onNavigate) return false;
      // Without explicit permissions, preserve the old always-navigate behavior.
      return allowedSections ? allowedSections.has(section) : true;
    },
    [allowedSections, onNavigate],
  );

  const handleNotificationClick = (notification: AdminNotificationItem) => {
    if (!notification.is_read) {
      void handleMarkRead(notification.id);
    }

    const section = targetSection(notification);
    if (canNavigateTo(section)) {
      onNavigate?.(section);
      setIsOpen(false);
    }
  };

  const visibleNotifications = useMemo(
    () =>
      activeTab === "unread"
        ? notifications.filter((n) => !n.is_read)
        : notifications,
    [notifications, activeTab],
  );

  // Group into Today / Yesterday / This week / Earlier, preserving order.
  const groupedNotifications = useMemo(() => {
    const groups: { label: string; items: AdminNotificationItem[] }[] = [];
    for (const notification of visibleNotifications) {
      const label = dateGroupLabel(notification.created_at);
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push(notification);
      } else {
        groups.push({ label, items: [notification] });
      }
    }
    return groups;
  }, [visibleNotifications]);

  const displayCount = unreadCount > 99 ? "99+" : unreadCount;

  return (
    <div ref={panelRef} className="relative">
      {/* Bell button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 hover:bg-muted/50 rounded-lg transition-all duration-200 group"
        aria-label="Notifications"
      >
        <Bell className="w-5 h-5 text-muted-foreground group-hover:text-blue-500 transition-colors" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 bg-red-500 text-white text-xs rounded-full flex items-center justify-center font-semibold">
            {displayCount}
          </span>
        )}
      </button>

      {/* Dropdown panel */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-96 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
          {/* Header */}
          <div className="px-4 pt-3 border-b border-border">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-foreground text-sm">
                  Notifications
                </h3>
                {unreadCount > 0 && (
                  <span className="text-[11px] bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400 px-2 py-0.5 rounded-full font-medium">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="p-1.5 hover:bg-muted/50 rounded-md transition-colors text-muted-foreground hover:text-foreground"
                    title="Mark all as read"
                  >
                    <CheckCheck className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 hover:bg-muted/50 rounded-md transition-colors text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-4 mt-2">
              {(["all", "unread"] as NotificationTab[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`pb-2 text-xs font-medium border-b-2 -mb-px transition-colors capitalize ${
                    activeTab === tab
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab === "unread" && unreadCount > 0
                    ? `Unread (${unreadCount})`
                    : tab}
                </button>
              ))}
            </div>
          </div>

          {/* Notification list */}
          <div className="max-h-[420px] overflow-y-auto">
            {isLoading && notifications.length === 0 ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
              </div>
            ) : visibleNotifications.length === 0 ? (
              <div className="py-8 text-center">
                <Bell className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">
                  {activeTab === "unread"
                    ? "You're all caught up"
                    : "No notifications yet"}
                </p>
              </div>
            ) : (
              groupedNotifications.map((group) => (
                <div key={group.label}>
                  <div className="px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground/70 bg-muted/10 sticky top-0 backdrop-blur-sm">
                    {group.label}
                  </div>
                  {group.items.map((notification) => {
                    const IconComponent =
                      ICON_MAP[notification.notification_type] || Info;
                    const severityStyle =
                      SEVERITY_STYLES[notification.severity] ||
                      SEVERITY_STYLES.info;
                    const clickable = canNavigateTo(
                      targetSection(notification),
                    );

                    return (
                      <div
                        key={notification.id}
                        role={clickable ? "button" : undefined}
                        tabIndex={clickable ? 0 : undefined}
                        onClick={() => handleNotificationClick(notification)}
                        onKeyDown={(e) => {
                          if (
                            clickable &&
                            (e.key === "Enter" || e.key === " ")
                          ) {
                            e.preventDefault();
                            handleNotificationClick(notification);
                          }
                        }}
                        className={`w-full text-left px-4 py-3 border-b border-border/30 last:border-0 transition-colors ${
                          clickable
                            ? "hover:bg-muted/30 cursor-pointer"
                            : "cursor-default"
                        } ${!notification.is_read ? "bg-primary/[0.03]" : ""}`}
                      >
                        <div className="flex items-start gap-3">
                          {/* Icon */}
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${severityStyle}`}
                          >
                            <IconComponent className="w-4 h-4" />
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p
                                className={`text-sm truncate ${
                                  !notification.is_read
                                    ? "font-semibold text-foreground"
                                    : "font-medium text-foreground/80"
                                }`}
                              >
                                {notification.title}
                              </p>
                              <span className="text-[11px] text-muted-foreground whitespace-nowrap shrink-0">
                                {timeAgo(notification.created_at)}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                              {notification.message}
                            </p>
                          </div>

                          {/* Unread indicator */}
                          {!notification.is_read && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleMarkRead(notification.id);
                              }}
                              className="p-1 hover:bg-muted/50 rounded-md transition-colors shrink-0 mt-0.5"
                              title="Mark as read"
                            >
                              <Check className="w-3.5 h-3.5 text-blue-500" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && canViewActivity && onNavigate && (
            <div className="px-4 py-2.5 border-t border-border bg-muted/20">
              <button
                type="button"
                onClick={() => {
                  onNavigate("activities");
                  setIsOpen(false);
                }}
                className="text-xs text-primary hover:text-primary/80 font-medium transition-colors"
              >
                View all activity →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
