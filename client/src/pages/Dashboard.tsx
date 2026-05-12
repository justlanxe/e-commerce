import { useState, useEffect, useCallback } from "react";
import { usePageTitle } from "../hooks/usePageTitle";
import {
  LogOut,
  Edit3,
  Download,
  Trash2,
  Plus,
  User,
  Package,
  Palette,
  ArrowLeft,
  Mail,
  Phone,
  Loader,
  AlertCircle,
  Settings,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import OrderTabs from "../components/OrderTabs";
import ProfileInfo from "../components/ProfileInfo";
import Avatar from "../components/Avatar";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { apiService } from "../services/api";
import { auth } from "../config/firebase";

interface SavedDesign {
  id: number;
  name: string;
  product_type: string;
  product?: number | null;
  thumbnail_url: string;
  created_at: string;
  updated_at: string;
  is_draft: boolean;
}

const getOrderNotificationKeys = (uid: string) => ({
  seenSignatureKey: `orders:seenSignature:${uid}`,
  unreadFlagKey: `dashboard:ordersUnread:${uid}`,
});

const getDesignNotificationKeys = (uid: string) => ({
  unreadFlagKey: `dashboard:designsUnread:${uid}`,
});

const ORDERS_NOTIFICATION_EVENT = "orders-notification-updated";
const DESIGNS_NOTIFICATION_EVENT = "designs-notification-updated";

const buildOrderSignature = (
  orders: Array<{
    id: number;
    status: string;
    created_at?: string;
    paid_at?: string | null;
    shipped_at?: string | null;
    delivered_at?: string | null;
  }>,
) =>
  orders
    .map(
      (order) =>
        `${order.id}:${order.status}:${order.created_at || ""}:${order.paid_at || ""}:${order.shipped_at || ""}:${order.delivered_at || ""}`,
    )
    .sort()
    .join("|");

export default function Dashboard() {
  usePageTitle("My Account");
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut, resetPassword, loading } = useAuth();
  const { addToast } = useToast();
  type DashboardTab = "profile" | "orders" | "designs" | "account";
  const userId = user?.uid;
  const [activeTab, setActiveTab] = useState<DashboardTab>("profile");
  const [designs, setDesigns] = useState<SavedDesign[]>([]);
  const [loadingDesigns, setLoadingDesigns] = useState(false);
  const [designsError, setDesignsError] = useState<string | null>(null);
  const [hasUnseenOrders, setHasUnseenOrders] = useState(false);
  const [hasUnseenDesigns, setHasUnseenDesigns] = useState(false);
  const [deletingDesignId, setDeletingDesignId] = useState<number | null>(null);
  const [deletingDesignLoading, setDeletingDesignLoading] = useState(false);
  const [sendingPasswordReset, setSendingPasswordReset] = useState(false);

  // Scroll to top on page load
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const fetchDesigns = useCallback(async () => {
    if (loading) {
      return;
    }

    if (!userId) {
      setDesigns([]);
      setDesignsError("Please log in again to load your saved designs.");
      return;
    }

    setLoadingDesigns(true);
    setDesignsError(null);
    try {
      const response = await apiService.designs.list();
      if (response.results) {
        setDesigns(response.results);
      } else if (Array.isArray(response)) {
        setDesigns(response);
      } else {
        setDesigns([]);
      }
    } catch (error: unknown) {
      console.error("Error loading designs:", error);

      const status =
        typeof error === "object" &&
        error !== null &&
        "response" in error &&
        typeof (error as { response?: { status?: number } }).response?.status ===
          "number"
          ? (error as { response?: { status?: number } }).response?.status
          : undefined;
      if (status === 401 || status === 403) {
        setDesignsError("Session expired. Please log in again, then retry.");
      } else {
        setDesignsError("Failed to load saved designs.");
      }

      setDesigns([]);
    } finally {
      setLoadingDesigns(false);
    }
  }, [loading, userId]);

  useEffect(() => {
    if (activeTab === "designs" && !loading) {
      fetchDesigns();
    }
  }, [activeTab, loading, fetchDesigns]);

  const fetchOrdersNotificationState = useCallback(async () => {
    if (loading || !userId) {
      setHasUnseenOrders(false);
      return;
    }

    try {
      const orders = await apiService.getOrders();
      const signature = buildOrderSignature(orders);
      const { seenSignatureKey, unreadFlagKey } = getOrderNotificationKeys(userId);

      if (activeTab === "orders") {
        window.localStorage.setItem(seenSignatureKey, signature);
        window.localStorage.removeItem(unreadFlagKey);
        setHasUnseenOrders(false);
        window.dispatchEvent(new Event(ORDERS_NOTIFICATION_EVENT));
        return;
      }

      const forcedUnread = window.localStorage.getItem(unreadFlagKey) === "1";
      if (forcedUnread) {
        setHasUnseenOrders(true);
        return;
      }

      const storedSeenSignature = window.localStorage.getItem(seenSignatureKey);

      if (storedSeenSignature === null) {
        // Initialize seen state for existing users to avoid a false unread badge.
        window.localStorage.setItem(seenSignatureKey, signature);
        setHasUnseenOrders(false);
        return;
      }

      setHasUnseenOrders(storedSeenSignature !== signature);
    } catch (error) {
      console.error("Error loading orders notification state:", error);
    }
  }, [loading, userId, activeTab]);

  useEffect(() => {
    fetchOrdersNotificationState();
  }, [fetchOrdersNotificationState]);

  useEffect(() => {
    if (activeTab === "orders") {
      setHasUnseenOrders(false);
      fetchOrdersNotificationState();
    }
  }, [activeTab, fetchOrdersNotificationState]);

  const fetchDesignsNotificationState = useCallback(() => {
    if (loading || !userId) {
      setHasUnseenDesigns(false);
      return;
    }

    const { unreadFlagKey } = getDesignNotificationKeys(userId);

    if (activeTab === "designs") {
      window.localStorage.removeItem(unreadFlagKey);
      setHasUnseenDesigns(false);
      window.dispatchEvent(new Event(DESIGNS_NOTIFICATION_EVENT));
      return;
    }

    setHasUnseenDesigns(window.localStorage.getItem(unreadFlagKey) === "1");
  }, [activeTab, loading, userId]);

  useEffect(() => {
    fetchDesignsNotificationState();
  }, [fetchDesignsNotificationState]);

  useEffect(() => {
    if (activeTab === "designs") {
      setHasUnseenDesigns(false);
      fetchDesignsNotificationState();
    }
  }, [activeTab, fetchDesignsNotificationState]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tab = params.get("tab");
    if (tab === "profile" || tab === "orders" || tab === "designs" || tab === "account") {
      setActiveTab(tab);
    }
  }, [location.search]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("emailChanged") !== "success") {
      return;
    }

    const updatedEmail = params.get("email");

    const refreshEmailState = async () => {
      try {
        if (auth.currentUser) {
          await auth.currentUser.reload();
          await auth.currentUser.getIdToken(true);
        }
        addToast(
          updatedEmail
            ? `Email changed and verified: ${updatedEmail}`
            : "Email changed and verified successfully.",
          "success",
        );
      } catch {
        addToast("Email was changed, but profile refresh failed. Please reload.", "error");
      } finally {
        navigate("/dashboard", { replace: true });
      }
    };

    refreshEmailState();
  }, [location.search, addToast, navigate]);

  const handleLogout = async () => {
    try {
      await signOut();
      addToast("Logged out successfully", "success");
      navigate("/login");
    } catch {
      addToast("Failed to logout", "error");
    }
  };

  const handleEditDesign = (design: SavedDesign) => {
    const params = new URLSearchParams({ design: String(design.id) });
    if (design.product) params.set("productId", String(design.product));
    navigate(`/design?${params.toString()}`);
  };

  const handleDeleteDesign = async () => {
    if (!deletingDesignId) return;
    setDeletingDesignLoading(true);
    try {
      await apiService.designs.delete(deletingDesignId);
      setDesigns((prev) => prev.filter((design) => design.id !== deletingDesignId));
      addToast("Design deleted successfully", "success");
      setDeletingDesignId(null);
    } catch (error) {
      console.error("Failed to delete design:", error);
      addToast("Failed to delete design", "error");
    } finally {
      setDeletingDesignLoading(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!user?.email) {
      addToast("No email address is available for this account.", "error");
      return;
    }

    setSendingPasswordReset(true);
    try {
      await resetPassword(user.email);
      addToast(`Password reset link sent to ${user.email}`, "success");
    } catch (error) {
      console.error("Password reset failed:", error);
      addToast("Failed to send password reset email. Please try again.", "error");
    } finally {
      setSendingPasswordReset(false);
    }
  };

  const tabs = [
    { id: "profile" as const, label: "Profile", icon: User },
    { id: "orders" as const, label: "Orders", icon: Package },
    { id: "designs" as const, label: "Designs", icon: Palette },
    { id: "account" as const, label: "Account Management", icon: Settings },
  ];

  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <Header />

      <main className="flex-1">
        {/* Hero Section */}
        <div className="bg-gradient-to-br from-primary/10 via-background to-background border-b border-border">
          <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-6"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Link>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="size-16 md:size-20 rounded-full overflow-hidden shadow-lg ring-1 ring-border/50">
<Avatar src={user?.photoURL ?? undefined} name={user?.displayName ?? undefined} size="size-16 md:size-20" />
                </div>
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                    {user?.displayName || "Welcome"}
                  </h1>
                  <div className="flex flex-col gap-1 mt-1">
                    {user?.email && (
                      <p className="text-sm text-muted-foreground flex items-center gap-2">
                        <Mail className="w-4 h-4" />
                        {user.email}
                      </p>
                    )}
                    {user?.phoneNumber && (
                      <p className="text-sm text-muted-foreground flex items-center gap-2">
                        <Phone className="w-4 h-4" />
                        {user.phoneNumber}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <button
                onClick={handleLogout}
                className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-red-500 hover:bg-red-600 text-white font-semibold transition-all hover:scale-105 active:scale-95"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-[72px] z-40">
          <div className="max-w-7xl mx-auto px-4 md:px-10">
            <div className="flex gap-1 md:gap-2 overflow-x-auto">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex items-center gap-2 px-4 md:px-6 py-4 font-medium border-b-2 transition-all whitespace-nowrap ${
                    activeTab === tab.id
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                  }`}
                >
                  <tab.icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  {tab.id === "orders" && hasUnseenOrders && (
                    <span
                      className="absolute top-3 right-2 size-2 rounded-full bg-red-500"
                      aria-label="New orders"
                    />
                  )}
                  {tab.id === "designs" && hasUnseenDesigns && (
                    <span
                      className="absolute top-3 right-2 size-2 rounded-full bg-red-500"
                      aria-label="New saved designs"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12">
          {/* Profile Tab */}
          {activeTab === "profile" && (
            <div className="animate-fadeIn">
              <ProfileInfo />
            </div>
          )}

          {/* Orders Tab */}
          {activeTab === "orders" && (
            <div className="animate-fadeIn">
              <OrderTabs />
            </div>
          )}

          {/* Designs Tab */}
          {activeTab === "designs" && (
            <div className="animate-fadeIn space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-foreground">
                  Saved Designs
                </h2>
                <button
                  onClick={() => navigate("/design")}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  New Design
                </button>
              </div>

              {loadingDesigns && (
                <div className="bg-card border border-border rounded-2xl p-12 text-center">
                  <div className="flex items-center justify-center gap-3 text-muted-foreground">
                    <Loader className="w-5 h-5 animate-spin" />
                    Loading your saved designs...
                  </div>
                </div>
              )}

              {!loadingDesigns && designsError && (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-6">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
                    <div>
                      <p className="text-sm text-red-700">{designsError}</p>
                      <button
                        onClick={fetchDesigns}
                        className="mt-3 px-4 py-2 rounded-md bg-red-100 text-red-700 text-sm font-medium hover:bg-red-200 transition-colors"
                      >
                        Retry
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {!loadingDesigns && !designsError && designs.length === 0 ? (
                <div className="bg-card border border-border rounded-2xl p-12 text-center">
                  <div className="size-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                    <Palette className="w-8 h-8 text-primary" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    No designs yet
                  </h3>
                  <p className="text-muted-foreground mb-6">
                    Create your first design to see it here.
                  </p>
                  <button
                    onClick={() => navigate("/design")}
                    className="inline-flex h-11 px-6 items-center justify-center rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all"
                  >
                    Create Design
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {designs.map((design) => (
                    <div
                      key={design.id}
                      className="bg-card border border-border rounded-2xl overflow-hidden hover:border-primary hover:shadow-lg transition-all group"
                    >
                      {/* Thumbnail */}
                      <div className="relative aspect-square overflow-hidden bg-muted">
                        {design.thumbnail_url ? (
                          <img
                            src={design.thumbnail_url}
                            alt={design.name}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-muted">
                            <Palette className="w-8 h-8 text-muted-foreground" />
                          </div>
                        )}

                        {/* Action Buttons Overlay */}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/50 transition-all duration-300 flex items-center justify-center gap-3 opacity-0 group-hover:opacity-100">
                          <button
                            onClick={() => handleEditDesign(design)}
                            className="size-10 rounded-full bg-white hover:bg-gray-100 transition-all flex items-center justify-center hover:scale-110"
                            title="Edit design"
                          >
                            <Edit3 className="w-4 h-4 text-primary" />
                          </button>
                          <button
                            className="size-10 rounded-full bg-white hover:bg-gray-100 transition-all flex items-center justify-center hover:scale-110"
                            title="Download design"
                          >
                            <Download className="w-4 h-4 text-green-600" />
                          </button>
                          <button
                            onClick={() => setDeletingDesignId(design.id)}
                            className="size-10 rounded-full bg-white hover:bg-gray-100 transition-all flex items-center justify-center hover:scale-110"
                            title="Delete design"
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </button>
                        </div>
                      </div>

                      {/* Design Info */}
                      <div className="p-4">
                        <h3 className="font-semibold text-foreground line-clamp-1">
                          {design.name}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-1">
                          {design.product_type} •
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Modified:{" "}
                          {new Date(design.updated_at).toLocaleDateString(
                            "en-US",
                            {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            },
                          )}
                        </p>
                        {design.is_draft && (
                          <span className="inline-flex mt-2 rounded-full bg-amber-100 text-amber-700 px-2.5 py-0.5 text-xs font-medium">
                            Draft
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {/* Account Tab */}
          {activeTab === "account" && (
            <div className="animate-fadeIn">
              <div className="bg-card border border-border rounded-2xl p-12 text-center">
                <Settings className="w-16 h-16 text-muted-foreground mx-auto mb-6 opacity-50" />
                <h3 className="text-2xl font-bold text-foreground mb-4">Account Management</h3>
                <p className="text-muted-foreground max-w-md mx-auto mb-8">
                  Send a secure password reset link to your email address and finish changing
                  your password from your inbox.
                </p>
                {user?.email && (
                  <p className="text-sm text-muted-foreground mb-6">
                    Reset link destination: <span className="font-medium text-foreground">{user.email}</span>
                  </p>
                )}
                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  <button
                    onClick={handleSendPasswordReset}
                    disabled={sendingPasswordReset || !user?.email}
                    className="h-12 px-8 rounded-xl border-2 border-primary bg-primary/5 hover:bg-primary/10 text-primary font-semibold transition-all hover:shadow-md flex items-center gap-2"
                  >
                    {sendingPasswordReset ? "Sending Reset Link..." : "Change Password"}
                  </button>
                  <button className="h-12 px-8 rounded-xl bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all">
                    Email Preferences
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />

      {/* Delete Confirmation Modal */}
      {deletingDesignId && (
        <div className="fixed inset-0 !m-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <div className="bg-card border border-border rounded-2xl p-6 md:p-8 max-w-sm w-full animate-scaleIn">
            <div className="size-12 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6 text-red-500" />
            </div>
            <h3 className="text-xl font-bold text-foreground text-center mb-2">
              Delete Design?
            </h3>
            <p className="text-muted-foreground text-center mb-6">
              Are you sure you want to delete this design? This action cannot be
              undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeletingDesignId(null)}
                disabled={deletingDesignLoading}
                className="flex-1 h-11 rounded-full border border-border font-semibold text-foreground hover:bg-muted transition-all disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteDesign}
                disabled={deletingDesignLoading}
                className="flex-1 h-11 rounded-full bg-red-500 hover:bg-red-600 text-white font-semibold transition-all disabled:opacity-50"
              >
                {deletingDesignLoading ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
