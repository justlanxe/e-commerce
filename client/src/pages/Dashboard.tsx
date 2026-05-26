import { useState, useEffect, useCallback } from "react";
import { reauthenticateWithCredential, EmailAuthProvider, updatePassword, linkWithPopup, GoogleAuthProvider, unlink } from "firebase/auth";
import { usePageTitle } from "../hooks/usePageTitle";
import {
  Edit3,
  LogOut,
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
  KeyRound,
  Eye,
  EyeOff,
  ChevronRight,
  MoreHorizontal,
} from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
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
  const [searchParams] = useSearchParams();
  const { user, signOut, resetPassword, loading } = useAuth();
  const { addToast } = useToast();
  type DashboardTab = "profile" | "orders" | "designs" | "account";
  const userId = user?.uid;
  const validTabs: DashboardTab[] = ["profile", "orders", "designs", "account"];
  const tabParam = searchParams.get("tab") as DashboardTab | null;
  const [activeTab, setActiveTab] = useState<DashboardTab>(
    tabParam && validTabs.includes(tabParam) ? tabParam : "profile"
  );
  const [designs, setDesigns] = useState<SavedDesign[]>([]);
  const [loadingDesigns, setLoadingDesigns] = useState(false);
  const [designsError, setDesignsError] = useState<string | null>(null);
  const [hasUnseenOrders, setHasUnseenOrders] = useState(false);
  const [hasUnseenDesigns, setHasUnseenDesigns] = useState(false);
  const [deletingDesignId, setDeletingDesignId] = useState<number | null>(null);
  const [deletingDesignLoading, setDeletingDesignLoading] = useState(false);
  const [sendingPasswordReset, setSendingPasswordReset] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [showOldPw, setShowOldPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [linkedProviders, setLinkedProviders] = useState<string[]>(
    () => auth.currentUser?.providerData.map((p) => p.providerId) ?? []
  );
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [showGoogleMenu, setShowGoogleMenu] = useState(false);

  const googleEmail = linkedProviders.includes("google.com")
    ? auth.currentUser?.providerData.find((p) => p.providerId === "google.com")?.email ?? null
    : null;

  // Scroll to top on page load
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Sync Google email to backend whenever it changes (covers already-linked accounts on mount)
  useEffect(() => {
    if (googleEmail) {
      void apiService.updateLinkedEmail(googleEmail);
    }
  }, [googleEmail]);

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
      const { seenSignatureKey } = getOrderNotificationKeys(userId);
      const storedSeenSignature = window.localStorage.getItem(seenSignatureKey);

      if (storedSeenSignature === null) {
        const signature = buildOrderSignature(orders);
        window.localStorage.setItem(seenSignatureKey, signature);
        setHasUnseenOrders(false);
        return;
      }

      // Per-order comparison so partial tab-clears are respected
      const seenSet = new Set(storedSeenSignature.split("|").filter(Boolean));
      const hasUnseen = orders.some((order) => {
        const entry = `${order.id}:${order.status}:${order.created_at || ""}:${order.paid_at || ""}:${order.shipped_at || ""}:${order.delivered_at || ""}`;
        return !seenSet.has(entry);
      });
      setHasUnseenOrders(hasUnseen);
    } catch (error) {
      console.error("Error loading orders notification state:", error);
    }
  }, [loading, userId]);

  useEffect(() => {
    fetchOrdersNotificationState();
    const handler = () => fetchOrdersNotificationState();
    window.addEventListener("orders-notification-updated", handler);
    return () => window.removeEventListener("orders-notification-updated", handler);
  }, [fetchOrdersNotificationState]);

  const fetchDesignsNotificationState = useCallback(() => {
    if (loading || !userId) {
      setHasUnseenDesigns(false);
      return;
    }

    const { unreadFlagKey } = getDesignNotificationKeys(userId);

    if (activeTab === "designs") {
      window.localStorage.removeItem(unreadFlagKey);
      window.localStorage.removeItem(`designs:unseenCount:${userId}`);
      setHasUnseenDesigns(false);
      window.dispatchEvent(new Event("designs-notification-updated"));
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

  const handleUnlinkGoogle = async () => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return;
    try {
      await unlink(firebaseUser, "google.com");
      setLinkedProviders(firebaseUser.providerData.map((p) => p.providerId));
      setShowGoogleMenu(false);
      const primaryEmail = firebaseUser.email;
      if (primaryEmail) {
        await apiService.updateLinkedEmail(primaryEmail).catch(() => {});
      }
      addToast("Google account removed.", "success");
    } catch {
      addToast("Failed to remove Google account. Please try again.", "error");
    }
  };

  const handleLinkGoogle = async () => {
    if (!auth.currentUser) return;
    setLinkingGoogle(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await linkWithPopup(auth.currentUser, provider);
      setLinkedProviders(auth.currentUser.providerData.map((p) => p.providerId));
      const googleEmail = result.user.providerData.find((p) => p.providerId === "google.com")?.email;
      if (googleEmail) {
        await apiService.updateLinkedEmail(googleEmail);
      }
      addToast("Google account connected successfully.", "success");
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      if (code === "auth/credential-already-in-use") {
        addToast("This Google account is already linked to another account.", "error");
      } else if (code === "auth/popup-closed-by-user") {
        // user cancelled, do nothing
      } else {
        addToast("Failed to connect Google account. Please try again.", "error");
      }
    } finally {
      setLinkingGoogle(false);
    }
  };

  const handleUpdatePassword = async () => {
    setPasswordError(null);
    if (!newPassword || !confirmPassword || !oldPassword) {
      setPasswordError("All fields are required.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("Password must be at least 8 characters.");
      return;
    }
    const firebaseUser = auth.currentUser;
    if (!firebaseUser || !firebaseUser.email) {
      setPasswordError("No authenticated user found.");
      return;
    }
    setUpdatingPassword(true);
    try {
      const credential = EmailAuthProvider.credential(firebaseUser.email, oldPassword);
      await reauthenticateWithCredential(firebaseUser, credential);
      await updatePassword(firebaseUser, newPassword);
      addToast("Password updated successfully.", "success");
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      if (code === "auth/wrong-password" || code === "auth/invalid-credential") {
        setPasswordError("Current password is incorrect.");
      } else {
        setPasswordError("Failed to update password. Please try again.");
      }
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleSendPasswordReset = async () => {
    const googleEmail = auth.currentUser?.providerData.find((p) => p.providerId === "google.com")?.email;
    const targetEmail = googleEmail ?? user?.email;

    if (!targetEmail) {
      addToast("No email address is available for this account.", "error");
      return;
    }

    setSendingPasswordReset(true);
    try {
      await resetPassword(targetEmail);
      addToast(`Password reset link sent to ${targetEmail}`, "success");
    } catch (error) {
      console.error("Password reset failed:", error);
      const msg = error instanceof Error ? error.message : "Failed to send password reset email. Please try again.";
      addToast(msg, "error");
    } finally {
      setSendingPasswordReset(false);
      setResetCooldown(60);
      const interval = setInterval(() => {
        setResetCooldown((prev) => {
          if (prev <= 1) { clearInterval(interval); return 0; }
          return prev - 1;
        });
      }, 1000);
    }
  };

  const tabs = [
    { id: "profile" as const, label: "Profile", icon: User },
    { id: "orders" as const, label: "Orders", icon: Package },
    { id: "designs" as const, label: "Designs", icon: Palette },
    { id: "account" as const, label: "Password", icon: Settings },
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
              <div className="flex items-center justify-between gap-4">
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
                          {googleEmail ?? user.email}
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
                  onClick={async () => { try { await signOut(); } catch { addToast("Failed to logout", "error"); } }}
                  className="flex-shrink-0 md:hidden size-9 rounded-full bg-red-100 dark:bg-red-900/20 hover:bg-red-200 dark:hover:bg-red-900/40 flex items-center justify-center transition-colors"
                  title="Logout"
                >
                  <LogOut className="w-4 h-4 text-red-500" />
                </button>
              </div>

              {/* Desktop logout button */}
              <button
                onClick={async () => { try { await signOut(); } catch { addToast("Failed to logout", "error"); } }}
                className="hidden md:inline-flex items-center gap-2 h-10 px-5 rounded-full bg-red-100 dark:bg-red-900/20 hover:bg-red-200 dark:hover:bg-red-900/40 text-red-500 font-semibold text-sm transition-all"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-border bg-card/50 backdrop-blur-sm lg:sticky lg:top-[72px] z-40">
          <div className="max-w-7xl mx-auto px-4 md:px-10">
            <div className="flex">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex-1 flex items-center justify-center gap-1.5 md:gap-2 px-2 md:px-6 py-4 font-medium border-b-2 transition-all whitespace-nowrap ${
                    activeTab === tab.id
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                  }`}
                >
                  <tab.icon className="w-4 h-4 flex-shrink-0" />
                  <span className="text-xs sm:text-sm">{tab.label}</span>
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
            <div>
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
                  className="inline-flex items-center gap-1.5 size-9 sm:h-10 sm:w-auto sm:px-5 sm:gap-2 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95 justify-center text-sm"
                >
                  <Plus className="w-4 h-4 flex-shrink-0" />
                  <span className="hidden sm:inline">New Design</span>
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
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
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
              <h2 className="text-2xl font-bold text-foreground mb-6">Sign in methods</h2>
              <div className="bg-card border border-border rounded-2xl divide-y divide-border">

                {/* Email row */}
                <div className="flex items-center gap-4 px-6 py-5">
                  <div className="size-10 rounded-xl bg-muted flex items-center justify-center flex-shrink-0">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-foreground">Google</p>
                    <p className="text-sm text-muted-foreground">
                      {linkedProviders.includes("google.com")
                        ? (auth.currentUser?.providerData.find((p) => p.providerId === "google.com")?.email
                            ?? "1 Google account connected")
                        : "No Google account connected"}
                    </p>
                  </div>
                  {linkedProviders.includes("google.com") ? (
                    <div className="flex items-center gap-2">
                      {/* 3-dot menu */}
                      <div className="relative">
                        <button
                          onClick={() => setShowGoogleMenu((v) => !v)}
                          className="size-9 rounded-lg border border-border flex items-center justify-center hover:bg-muted transition-colors"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                        {showGoogleMenu && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setShowGoogleMenu(false)} />
                            <div className="absolute right-0 top-10 z-20 w-56 bg-card border border-border rounded-xl shadow-lg overflow-hidden">
                              <button
                                onClick={() => { handleLinkGoogle(); setShowGoogleMenu(false); }}
                                className="w-full px-4 py-2.5 text-left text-sm text-foreground hover:bg-muted transition-colors"
                              >
                                Change Google
                              </button>
                              <button
                                onClick={handleUnlinkGoogle}
                                className="w-full px-4 py-2.5 text-left text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                              >
                                Delete
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={handleLinkGoogle}
                      disabled={linkingGoogle}
                      className="h-9 px-4 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted transition-colors flex items-center gap-2 disabled:opacity-50"
                    >
                      {linkingGoogle ? (
                        <Loader className="w-4 h-4 animate-spin" />
                      ) : (
                        <svg className="w-4 h-4" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                      )}
                      {linkingGoogle ? "Connecting..." : "Add Google"}
                    </button>
                  )}
                </div>

                {/* Password row */}
                <div>
                  <div className="flex items-center gap-4 px-6 py-5">
                    <div className="size-10 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                      <KeyRound className="w-5 h-5 text-muted-foreground" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-foreground">Password</p>
                      <p className="text-sm text-muted-foreground">Configured</p>
                    </div>
                    <button
                      onClick={() => { setShowPasswordForm((v) => !v); setPasswordError(null); }}
                      className="h-9 px-4 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted transition-colors flex items-center gap-1"
                    >
                      {showPasswordForm ? "Hide" : "Manage"}
                      <ChevronRight className={`w-4 h-4 transition-transform ${showPasswordForm ? "rotate-90" : ""}`} />
                    </button>
                  </div>

                  {/* Expandable password form */}
                  {showPasswordForm && (
                    <div className="px-6 pb-6 space-y-4 border-t border-border pt-5">
                      {/* Old password */}
                      <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-foreground">Old password</label>
                        <div className="relative">
                          <input
                            type={showOldPw ? "text" : "password"}
                            value={oldPassword}
                            onChange={(e) => setOldPassword(e.target.value)}
                            className="w-full h-10 px-3 pr-10 rounded-lg border border-border bg-muted/50 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                          />
                          <button type="button" onClick={() => setShowOldPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                            {showOldPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* New password */}
                      <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-foreground">New password</label>
                        <div className="relative">
                          <input
                            type={showNewPw ? "text" : "password"}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full h-10 px-3 pr-10 rounded-lg border border-border bg-muted/50 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                          />
                          <button type="button" onClick={() => setShowNewPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                            {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* Confirm new password */}
                      <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-foreground">Confirm new password</label>
                        <div className="relative">
                          <input
                            type={showConfirmPw ? "text" : "password"}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            className="w-full h-10 px-3 pr-10 rounded-lg border border-border bg-muted/50 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                          />
                          <button type="button" onClick={() => setShowConfirmPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                            {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* Error */}
                      {passwordError && (
                        <p className="text-sm text-red-500">{passwordError}</p>
                      )}

                      {/* Hint */}
                      <p className="text-xs text-muted-foreground">
                        Make sure it&apos;s at least 8 characters including a number and a lowercase letter.
                      </p>

                      {/* Actions */}
                      <div className="flex items-center gap-4 pt-1">
                        <button
                          onClick={handleUpdatePassword}
                          disabled={updatingPassword}
                          className="h-9 px-5 rounded-lg bg-foreground text-background text-sm font-semibold hover:opacity-90 transition-all disabled:opacity-50"
                        >
                          {updatingPassword ? "Updating..." : "Update password"}
                        </button>
                        <button
                          onClick={() => {
                            const hasGoogle = auth.currentUser?.providerData.some((p) => p.providerId === "google.com");
                            if (!user?.emailVerified && !hasGoogle) {
                              addToast("Please verify your email first before resetting your password.", "error");
                              return;
                            }
                            handleSendPasswordReset();
                          }}
                          disabled={sendingPasswordReset || !user?.email || resetCooldown > 0}
                          className="text-sm text-primary hover:underline disabled:opacity-50"
                        >
                          {sendingPasswordReset ? "Sending..." : resetCooldown > 0 ? `Resend in ${resetCooldown}s` : "I forgot my password"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

              </div>
            </div>
          )}
        </div>
      </main>

      <div className="hidden md:block"><Footer /></div>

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
