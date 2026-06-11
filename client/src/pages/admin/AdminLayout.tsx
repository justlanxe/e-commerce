import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { usePageTitle } from "../../hooks/usePageTitle";
import { Search, Moon, Sun, MessageCircleQuestion, X, Plus, UserPlus, Star, LayoutGrid, Warehouse, Type, Layers, Quote, Download, PackagePlus } from "lucide-react";
import AdminNotificationsPanel from "../../components/admin/AdminNotificationsPanel";
import { AdminSidebar } from "../../components/admin/AdminSidebar";
import { AdminDashboard } from "./AdminDashboard";
import { AdminProducts } from "./AdminProducts";
import { AdminUsers } from "./AdminUsers";
import AdminWarehousesOverview from "./AdminWarehousesOverview";
import AdminWarehousesOperatingFlow from "./AdminWarehousesOperatingFlow";
import AdminWarehousesInventory from "./AdminWarehousesInventory";
import AdminWarehousesActivity from "./AdminWarehousesActivity";
import AdminTestimonials from "./AdminTestimonials";
import AdminReviews from "./AdminReviews";
import AdminSettings from "./AdminSettings";
import AdminDesigns from "./AdminDesigns";
import AdminOrders from "./AdminOrders";
import AdminSalesAnalytics from "./AdminSalesAnalytics";
import AdminSystemActivities from "./AdminSystemActivities";
import AddProductForm from "./AddProductForm";
import AddVariantForm from "./AddVariantForm.tsx";
import AdminRecentlyDeletedProducts from "./AdminRecentlyDeletedProducts";
import AllCategoriesPage from "./AllCategoriesPage";
import AdminUserUploadedDesigns from "./AdminUserUploadedDesigns";
import AdminPersonalizationLayout from "./AdminPersonalizationLayout.tsx";
import AdminFonts from "./AdminFonts";
import { apiService } from "../../services/api";
import api from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import type { AdminOrderResponse, ReviewResponse } from "../../services/api";
import type {
  AdminRole,
  DashboardStats,
  Product,
  ProductFormData,
  User,
  UserFormData,
  Testimonial,
  Review,
  RecentlyDeletedProductEntry,
} from "../../types/admin";

const RECENTLY_DELETED_PRODUCTS_STORAGE_KEY =
  "admin_recently_deleted_products_v1";
const RECENTLY_DELETED_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

type GlobalSearchSection = "products" | "orders" | "users" | "customers";

interface AdminPermissions {
  allowedSections: Set<string>;
  defaultSection: string;
  canDeleteProducts: boolean;
  canEditProducts: boolean;
  canAccessRecentlyDeleted: boolean;
  canManageUsers: boolean;
  canAddUsers: boolean;
  canDeleteUsers: boolean;
  canAccessUsers: boolean;
  canAccessActivities: boolean;
  canAccessSettings: boolean;
  canViewSpendData: boolean;
}

interface GlobalSearchResult {
  id: string;
  section: GlobalSearchSection;
  entityLabel: "Product" | "Order" | "Customer";
  title: string;
  subtitle: string;
}

const matchesPrefix = (value: string | undefined | null, query: string): boolean => {
  if (!value || !query) {
    return false;
  }

  const normalizedValue = value.toLowerCase().trim();
  if (!normalizedValue) {
    return false;
  }

  return normalizedValue.startsWith(query);
};

const readRecentlyDeletedProducts = (): RecentlyDeletedProductEntry[] => {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const stored = window.localStorage.getItem(
      RECENTLY_DELETED_PRODUCTS_STORAGE_KEY,
    );
    if (!stored) {
      return [];
    }

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter((entry): entry is RecentlyDeletedProductEntry => {
      if (!entry || typeof entry !== "object") {
        return false;
      }

      const typedEntry = entry as Record<string, unknown>;
      const product = typedEntry.product;

      return (
        product !== null &&
        typeof product === "object" &&
        typeof (product as { id?: unknown }).id === "string" &&
        typeof typedEntry.deletedAt === "string" &&
        typeof typedEntry.purgeAt === "string"
      );
    });
  } catch (error) {
    console.error("Failed to read recently deleted products from storage:", error);
    return [];
  }
};

export function AdminLayout() {
  usePageTitle("Admin Dashboard");
  const location = useLocation();
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const [activeSection, setActiveSection] = useState("dashboard");
  const [currentAdminRole, setCurrentAdminRole] = useState<AdminRole>("admin");
  const [currentAssignedWarehouseIds, setCurrentAssignedWarehouseIds] =
    useState<string[]>([]);
  const [hasResolvedAdminRole, setHasResolvedAdminRole] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [recentlyDeletedProducts, setRecentlyDeletedProducts] = useState<
    RecentlyDeletedProductEntry[]
  >(readRecentlyDeletedProducts);
  const [recentlyDeletedPurgeTick, setRecentlyDeletedPurgeTick] = useState(0);
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [orders, setOrders] = useState<AdminOrderResponse[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [seenOrderIds, setSeenOrderIds] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('admin_seen_order_ids') || '[]')); } catch { return new Set(); }
  });
  const [seenPreorderIds, setSeenPreorderIds] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('admin_seen_preorder_ids') || '[]')); } catch { return new Set(); }
  });
  const [dashboardStats, setDashboardStats] = useState<DashboardStats>({
    totalProducts: 0,
    totalSales: 0,
    revenue: 0,
    activeUsers: 0,
    salesGrowth: 0,
    revenueGrowth: 0,
    productsGrowth: 0,
    usersGrowth: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isGlobalSearchLoading, setIsGlobalSearchLoading] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [selectedWarehouseContextId, setSelectedWarehouseContextId] =
    useState<string | null>(null);
  const globalSearchRef = useRef<HTMLDivElement | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const stored = localStorage.getItem("theme");
    if (stored) {
      return stored === "dark";
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  const mapReviewToAdminReview = (review: ReviewResponse): Review => ({
    id: review.id.toString(),
    userId: review.user,
    userName: review.user_display_name,
    userAvatarUrl: review.user_avatar_url || undefined,
    productId: review.product,
    productName: review.product_name,
    orderItemId: review.order_item,
    orderNumber: review.order_number,
    rating: review.rating as 1 | 2 | 3 | 4 | 5,
    title: review.title,
    comment: review.comment,
    imageUrl: review.image_url,
    imageUrls: Array.isArray(review.image_urls) ? review.image_urls : [],
    isApproved: review.is_approved,
    showOnLanding: Boolean(review.show_on_landing),
    createdAt: review.created_at,
    updatedAt: review.updated_at,
  });

  const testimonials = useMemo<Testimonial[]>(
    () =>
      reviews.map((review) => ({
        id: review.id,
        customerName: review.userName,
        customerEmail: `User #${review.userId}`,
        customerAvatar: review.userAvatarUrl || undefined,
        rating: review.rating,
        title: review.title || "Customer Review",
        comment: review.comment,
        productId: review.productId ? String(review.productId) : undefined,
        productName: review.productName,
        imageUrl: review.imageUrl || undefined,
        imageUrls: review.imageUrls?.length ? review.imageUrls : undefined,
        isApproved: review.isApproved,
        showOnLandingPage: Boolean(review.showOnLanding),
        createdAt: review.createdAt,
        updatedAt: review.updatedAt,
        status: review.isApproved ? "approved" : "pending",
      })),
    [reviews],
  );

  const recentlyDeletedProductIds = useMemo(
    () => new Set(recentlyDeletedProducts.map((entry) => entry.product.id)),
    [recentlyDeletedProducts],
  );

  const visibleProducts = useMemo(
    () =>
      products.filter((product) => !recentlyDeletedProductIds.has(product.id)),
    [products, recentlyDeletedProductIds],
  );

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();

  const permissions = useMemo<AdminPermissions>(() => {
    if (currentAdminRole === "super-admin") {
      return {
        allowedSections: new Set([
          "dashboard",
          "sales-analytics",
          "orders",
          "preorders",
          "activities",
          "products",
          "add-product",
          "add-variant",
          "recently-deleted",
          "categories",
          "designs",
          "user-uploaded-designs",
          "personalization-layout",
          "system-fonts",
          "warehouses",
          "warehouses-overview",
          "warehouses-operating-flow",
          "warehouses-inventory",
          "warehouses-activity",
          "users",
          "customers",
          "staffs",
          "reviews",
          "testimonials",
          "settings",
        ]),
        defaultSection: "dashboard",
        canDeleteProducts: true,
        canEditProducts: true,
        canAccessRecentlyDeleted: true,
        canManageUsers: true,
        canAddUsers: true,
        canDeleteUsers: true,
        canAccessUsers: true,
        canAccessActivities: true,
        canAccessSettings: true,
        canViewSpendData: true,
      };
    }

    if (currentAdminRole === "admin") {
      return {
        allowedSections: new Set([
          "dashboard",
          "sales-analytics",
          "orders",
          "preorders",
          "activities",
          "products",
          "add-product",
          "add-variant",
          "categories",
          "designs",
          "user-uploaded-designs",
          "personalization-layout",
          "system-fonts",
          "warehouses",
          "warehouses-overview",
          "warehouses-operating-flow",
          "warehouses-inventory",
          "warehouses-activity",
          "reviews",
          "testimonials",
        ]),
        defaultSection: "dashboard",
        canDeleteProducts: false,
        canEditProducts: true,
        canAccessRecentlyDeleted: false,
        canManageUsers: false,
        canAddUsers: false,
        canDeleteUsers: false,
        canAccessUsers: false,
        canAccessActivities: true,
        canAccessSettings: false,
        canViewSpendData: true,
      };
    }

    if (currentAdminRole === "warehouse-manager") {
      return {
        allowedSections: new Set([
          "dashboard",
          "orders",
          "preorders",
          "sales-analytics",
          "products",
          "warehouses",
          "warehouses-overview",
          "warehouses-operating-flow",
          "warehouses-inventory",
          "warehouses-activity",
        ]),
        defaultSection: "dashboard",
        canDeleteProducts: false,
        canEditProducts: false,
        canAccessRecentlyDeleted: false,
        canManageUsers: false,
        canAddUsers: false,
        canDeleteUsers: false,
        canAccessUsers: false,
        canAccessActivities: false,
        canAccessSettings: false,
        canViewSpendData: true,
      };
    }

    if (currentAdminRole === "warehouse-staff") {
      return {
        allowedSections: new Set([
          "dashboard",
          "orders",
          "preorders",
          "products",
          "warehouses",
          "warehouses-overview",
          "warehouses-inventory",
          "warehouses-activity",
        ]),
        defaultSection: "dashboard",
        canDeleteProducts: false,
        canEditProducts: false,
        canAccessRecentlyDeleted: false,
        canManageUsers: false,
        canAddUsers: false,
        canDeleteUsers: false,
        canAccessUsers: false,
        canAccessActivities: false,
        canAccessSettings: false,
        canViewSpendData: false,
      };
    }

    if (currentAdminRole === "graphic-designer") {
      return {
        allowedSections: new Set([
          "designs",
          "system-fonts",
          "user-uploaded-designs",
          "personalization-layout",
          "products",
        ]),
        defaultSection: "designs",
        canDeleteProducts: false,
        canEditProducts: false,
        canAccessRecentlyDeleted: false,
        canManageUsers: false,
        canAddUsers: false,
        canDeleteUsers: false,
        canAccessUsers: false,
        canAccessActivities: false,
        canAccessSettings: false,
        canViewSpendData: false,
      };
    }

    // Fallback (should not happen) — minimal access
    return {
      allowedSections: new Set(["dashboard"]),
      defaultSection: "dashboard",
      canDeleteProducts: false,
      canEditProducts: false,
      canAccessRecentlyDeleted: false,
      canManageUsers: false,
      canAddUsers: false,
      canDeleteUsers: false,
      canAccessUsers: false,
      canAccessActivities: false,
      canAccessSettings: false,
      canViewSpendData: false,
    };
  }, [currentAdminRole]);

  const globalSearchResults = useMemo<GlobalSearchResult[]>(() => {
    if (!normalizedSearchQuery) {
      return [];
    }

    const productResults = visibleProducts
      .filter((product) =>
        [product.name, product.sku, product.category].some((field) =>
          matchesPrefix(field, normalizedSearchQuery),
        ),
      )
      .slice(0, 5)
      .map((product) => ({
        id: `product-${product.id}`,
        section: "products" as const,
        entityLabel: "Product" as const,
        title: product.name,
        subtitle: `SKU: ${product.sku}`,
      }));

    const orderResults = orders
      .filter((order) =>
        [
          order.order_number,
          order.user_name,
          order.user_email,
          order.shipping_recipient_name,
          order.shipping_city,
        ].some((field) => matchesPrefix(field, normalizedSearchQuery)),
      )
      .slice(0, 5)
      .map((order) => ({
        id: `order-${order.id}`,
        section: "orders" as const,
        entityLabel: "Order" as const,
        title: order.order_number,
        subtitle: `${order.user_name} • ${order.shipping_city}`,
      }));

    const userResults = permissions.canAccessUsers
      ? users
          .filter((user) =>
            [user.name, user.email].some((field) =>
              matchesPrefix(field, normalizedSearchQuery),
            ),
          )
          .slice(0, 5)
          .map((user) => ({
            id: `user-${user.id}`,
            section: "customers" as const,
            entityLabel: "Customer" as const,
            title: user.name,
            subtitle: user.email,
          }))
      : [];

    return [...productResults, ...orderResults, ...userResults].slice(0, 12);
  }, [normalizedSearchQuery, visibleProducts, orders, users, permissions.canAccessUsers]);

  const filteredProducts = useMemo(() => {
    if (!normalizedSearchQuery) {
      return visibleProducts;
    }

    return visibleProducts.filter((product) =>
      [product.name, product.sku, product.category].some((field) =>
        matchesPrefix(field, normalizedSearchQuery),
      ),
    );
  }, [visibleProducts, normalizedSearchQuery]);

  const filteredUsers = useMemo(() => {
    if (!permissions.canAccessUsers) {
      return [];
    }

    if (!normalizedSearchQuery) {
      return users;
    }

    return users.filter((user) =>
      [user.name, user.email].some((field) =>
        matchesPrefix(field, normalizedSearchQuery),
      ),
    );
  }, [users, normalizedSearchQuery, permissions.canAccessUsers]);

  const filteredOrders = useMemo(() => {
    if (!normalizedSearchQuery) {
      return orders;
    }

    return orders.filter((order) =>
      [
        order.order_number,
        order.user_name,
        order.user_email,
        order.shipping_recipient_name,
        order.shipping_city,
      ].some((field) => matchesPrefix(field, normalizedSearchQuery)),
    );
  }, [orders, normalizedSearchQuery]);

  useEffect(() => {
    if (!authUser?.email) {
      setCurrentAdminRole("admin");
      setHasResolvedAdminRole(true);
      return;
    }

    let isCancelled = false;

    const resolveCurrentAdminRole = async () => {
      setHasResolvedAdminRole(false);
      try {
        const me = await apiService.admin.me();
        const resolvedRole = me.role as AdminRole | undefined;
        const VALID_ROLES: AdminRole[] = [
          "super-admin",
          "admin",
          "warehouse-manager",
          "warehouse-staff",
          "graphic-designer",
        ];
        const normalizedRole: AdminRole =
          resolvedRole && VALID_ROLES.includes(resolvedRole)
            ? resolvedRole
            : "admin";
        const assignedIds = Array.isArray(me.assignedWarehouseIds)
          ? me.assignedWarehouseIds.map((id: string | number) => String(id))
          : [];

        if (!isCancelled) {
          setCurrentAdminRole(normalizedRole);
          setCurrentAssignedWarehouseIds(assignedIds);
        }
      } catch (error) {
        console.error("Failed to resolve current admin role:", error);
        if (!isCancelled) {
          setCurrentAdminRole("admin");
          setCurrentAssignedWarehouseIds([]);
        }
      } finally {
        if (!isCancelled) {
          setHasResolvedAdminRole(true);
        }
      }
    };

    void resolveCurrentAdminRole();

    return () => {
      isCancelled = true;
    };
  }, [authUser?.email]);

  // Sync URL with activeSection
  useEffect(() => {
    const pathSegment = location.pathname.split("/")[2] || "dashboard";
    const requestedSection = [
      "dashboard",
      "sales-analytics",
      "sales-inventory",
      "add-product",
      "add-variant",
      "recently-deleted",
      "activities",
      "products",
      "categories",
      "users",
      "customers",
      "staffs",
      "orders",
      "preorders",
      "warehouses",
      "warehouses-overview",
      "warehouses-operating-flow",
      "warehouses-inventory",
      "warehouses-activity",
      "designs",
      "user-uploaded-designs",
      "personalization-layout",
      "system-fonts",
      "testimonials",
      "reviews",
      "settings",
    ].includes(pathSegment)
      ? pathSegment
      : "dashboard";

    const normalizedRequestedSection =
      requestedSection === "sales-inventory"
        ? "sales-analytics"
        : requestedSection === "warehouses"
          ? "warehouses-overview"
        : requestedSection === "users"
          ? "customers"
        : requestedSection;

    const nextSection = permissions.allowedSections.has(normalizedRequestedSection)
      ? normalizedRequestedSection
      : permissions.defaultSection;

    setActiveSection(nextSection);

    if (requestedSection === "sales-inventory") {
      navigate("/admin/sales-analytics", { replace: true });
      return;
    }

    if (nextSection !== requestedSection) {
      if (nextSection === "dashboard") {
        navigate("/admin", { replace: true });
      } else {
        navigate(`/admin/${nextSection}`, { replace: true });
      }
    }
  }, [location.pathname, permissions, navigate, hasResolvedAdminRole]);

  // Personalization layout dirty state tracking
  const [isPersonalizationDirty, setIsPersonalizationDirty] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [pendingSectionChange, setPendingSectionChange] = useState<string | null>(null);

  // Navigate when activeSection changes
  const markOrdersSeen = useCallback((sectionId: string) => {
    if (sectionId === 'orders') {
      const ids = orders.filter(o => !o.has_preorder_items).map(o => o.id);
      const next = new Set([...seenOrderIds, ...ids]);
      setSeenOrderIds(next);
      localStorage.setItem('admin_seen_order_ids', JSON.stringify([...next]));
    } else if (sectionId === 'preorders') {
      const ids = orders.filter(o => o.has_preorder_items).map(o => o.id);
      const next = new Set([...seenPreorderIds, ...ids]);
      setSeenPreorderIds(next);
      localStorage.setItem('admin_seen_preorder_ids', JSON.stringify([...next]));
    }
  }, [orders, seenOrderIds, seenPreorderIds]);

  const handleSectionChange = (section: string) => {
    const nextSection = permissions.allowedSections.has(section)
      ? section
      : permissions.defaultSection;

    // Block navigation if personalization layout has unsaved changes
    if (activeSection === "personalization-layout" && isPersonalizationDirty && nextSection !== activeSection) {
      setPendingSectionChange(nextSection);
      setShowUnsavedModal(true);
      return;
    }

    setActiveSection(nextSection);
    markOrdersSeen(nextSection);
    if (nextSection === "dashboard") {
      navigate("/admin");
    } else {
      navigate(`/admin/${nextSection}`);
    }
  };

  const handleConfirmLeaveSection = () => {
    setShowUnsavedModal(false);
    setIsPersonalizationDirty(false);
    if (pendingSectionChange) {
      setActiveSection(pendingSectionChange);
      if (pendingSectionChange === "dashboard") {
        navigate("/admin");
      } else {
        navigate(`/admin/${pendingSectionChange}`);
      }
      setPendingSectionChange(null);
    }
  };

  // Fetch initial data
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);

        const [productsData, statsData] = await Promise.all([
          apiService.admin.getAllProducts(),
          apiService.admin.getDashboardStats(),
        ]);

        console.log("Fetched products:", productsData);
        console.log("Fetched stats:", statsData);

        setProducts(productsData);
        setDashboardStats(statsData);
      } catch (error) {
        console.error("Error fetching admin data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Fetch reviews
  const fetchReviews = async () => {
    try {
      setReviewsLoading(true);
      const reviewsData = await apiService.admin.reviews.getAll();
      const transformedReviews: Review[] = reviewsData.map(mapReviewToAdminReview);
      setReviews(transformedReviews);
    } catch (error) {
      console.error("Error fetching reviews:", error);
    } finally {
      setReviewsLoading(false);
    }
  };

  const fetchOrders = async () => {
    try {
      setOrdersLoading(true);

      const ordersData = await apiService.admin.orders.getAll();
      setOrders(ordersData);
    } catch (error) {
      console.error("Error fetching orders:", error);
    } finally {
      setOrdersLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      setUsersLoading(true);
      setUsersError(null);

      const usersData = await apiService.admin.users.getAll();
      setUsers(usersData);
    } catch (error: unknown) {
      console.error("Error fetching users:", error);
      const status =
        error && typeof error === "object" && "response" in error
          ? (error as { response?: { status?: number } }).response?.status
          : undefined;

      if (status === 401 || status === 403) {
        setUsersError(
          "You are signed in, but this account does not have admin permissions to view users.",
        );
      } else {
        setUsersError("Failed to load users. Please try again.");
      }
      setUsers([]);
    } finally {
      setUsersLoading(false);
    }
  };

  const refreshDashboardStats = async () => {
    try {
      const statsData = await apiService.admin.getDashboardStats();
      setDashboardStats(statsData);
    } catch (error) {
      console.error("Error refreshing dashboard stats:", error);
    }
  };

  // Fetch reviews when navigating to reviews/testimonials section
  useEffect(() => {
    if (activeSection === "reviews" || activeSection === "testimonials") {
      void fetchReviews();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchReviews is stable, only re-fetch on section change
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === "orders" || activeSection === "preorders" || activeSection === "sales-analytics") {
      fetchOrders();
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === "customers" || activeSection === "staffs") {
      if (permissions.canAccessUsers) {
        void fetchUsers();
      }
    }
  }, [activeSection, permissions.canAccessUsers]);

  useEffect(() => {
    if (activeSection === "dashboard") {
      void refreshDashboardStats();
    }
  }, [activeSection]);

  useEffect(() => {
    if (!normalizedSearchQuery) {
      setIsGlobalSearchLoading(false);
      return;
    }

    const shouldFetchUsers =
      permissions.canAccessUsers &&
      users.length === 0 &&
      !usersLoading &&
      !usersError;
    const shouldFetchOrders = orders.length === 0 && !ordersLoading;

    if (!shouldFetchUsers && !shouldFetchOrders) {
      setIsGlobalSearchLoading(false);
      return;
    }

    let isCancelled = false;

    const hydrateGlobalSearchData = async () => {
      setIsGlobalSearchLoading(true);
      try {
        await Promise.all([
          shouldFetchUsers ? fetchUsers() : Promise.resolve(),
          shouldFetchOrders ? fetchOrders() : Promise.resolve(),
        ]);
      } finally {
        if (!isCancelled) {
          setIsGlobalSearchLoading(false);
        }
      }
    };

    void hydrateGlobalSearchData();

    return () => {
      isCancelled = true;
    };
  }, [
    normalizedSearchQuery,
    users.length,
    usersLoading,
    usersError,
    orders.length,
    ordersLoading,
    permissions.canAccessUsers,
  ]);

  useEffect(() => {
    const handleDocumentMouseDown = (event: MouseEvent) => {
      if (
        globalSearchRef.current &&
        !globalSearchRef.current.contains(event.target as Node)
      ) {
        setIsSearchFocused(false);
      }
    };

    document.addEventListener("mousedown", handleDocumentMouseDown);
    return () => {
      document.removeEventListener("mousedown", handleDocumentMouseDown);
    };
  }, []);

  // Theme management
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDarkMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        RECENTLY_DELETED_PRODUCTS_STORAGE_KEY,
        JSON.stringify(recentlyDeletedProducts),
      );
    } catch (error) {
      console.error("Failed to persist recently deleted products:", error);
    }
  }, [recentlyDeletedProducts]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setRecentlyDeletedPurgeTick((tick) => tick + 1);
    }, 60_000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const now = Date.now();
    const expiredEntries = recentlyDeletedProducts.filter(
      (entry) => new Date(entry.purgeAt).getTime() <= now,
    );

    if (expiredEntries.length === 0) {
      return;
    }

    const expiredIds = new Set(expiredEntries.map((entry) => entry.product.id));
    setRecentlyDeletedProducts((prev) =>
      prev.filter((entry) => !expiredIds.has(entry.product.id)),
    );
    setProducts((prev) => prev.filter((product) => !expiredIds.has(product.id)));

    void (async () => {
      await Promise.all(
        expiredEntries.map(async (entry) => {
          try {
            await apiService.admin.deleteProduct(entry.product.id);
          } catch (error) {
            console.error(
              `Failed to auto-delete expired product ${entry.product.id}:`,
              error,
            );
          }
        }),
      );
    })();
  }, [recentlyDeletedProducts, recentlyDeletedPurgeTick]);

  // Refetch products when navigating to product management sections
  useEffect(() => {
    if (
      activeSection === "products" ||
      activeSection === "add-variant" ||
      activeSection === "recently-deleted"
    ) {
      const refetchProducts = async () => {
        try {
          const productsData = await apiService.admin.getAllProducts();
          setProducts(productsData);
        } catch (error) {
          console.error("Error refetching products:", error);
        }
      };
      refetchProducts();
    }
  }, [activeSection]);

  const handleThemeToggle = () => {
    setIsDarkMode(!isDarkMode);
  };

  const [showQuickActions, setShowQuickActions] = useState(false);

  const handleExportData = useCallback(() => {
    const headers = ["Name", "SKU", "Category", "Price", "Stock", "Status"];
    const rows = products.map((p) =>
      [p.name, p.sku, p.category, p.price, p.stock ?? "", p.status].map(
        (v) => `"${String(v ?? "").replace(/"/g, '""')}"`
      ).join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `products-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setShowQuickActions(false);
  }, [products]);

  const qaColor = "bg-muted/50 text-foreground hover:bg-muted dark:bg-muted/30 dark:hover:bg-muted/60";
  const quickActions = useMemo(() => [
    { label: "Add Product", icon: Plus, section: "add-product", onClick: undefined as (() => void) | undefined },
    { label: "Add Stock", icon: PackagePlus, section: "products", onClick: undefined as (() => void) | undefined },
    { label: "Add User", icon: UserPlus, section: "staffs", onClick: undefined as (() => void) | undefined },
    { label: "Add Element", icon: Layers, section: "designs", onClick: undefined as (() => void) | undefined },
    { label: "Add Font", icon: Type, section: "system-fonts", onClick: undefined as (() => void) | undefined },
    { label: "Add Review", icon: Star, section: "reviews", onClick: undefined as (() => void) | undefined },
    { label: "Add Warehouse", icon: Warehouse, section: "warehouses-overview", onClick: undefined as (() => void) | undefined },
    { label: "Set Placement", icon: LayoutGrid, section: "personalization-layout", onClick: undefined as (() => void) | undefined },
    { label: "Set Testimonials", icon: Quote, section: "testimonials", onClick: undefined as (() => void) | undefined },
    { label: "Export Data", icon: Download, section: "", onClick: handleExportData },
  ].filter((action) => action.onClick != null || permissions.allowedSections.has(action.section)), [permissions.allowedSections, handleExportData]);

  const showSearchDropdown =
    isSearchFocused && normalizedSearchQuery.length > 0;

  const handleGlobalSearchSelect = (result: GlobalSearchResult) => {
    handleSectionChange(result.section);
    setSearchQuery(result.title);
    setIsSearchFocused(false);
  };

  const handleGlobalSearchSubmit = () => {
    if (!normalizedSearchQuery) {
      return;
    }

    const firstMatch = globalSearchResults[0];
    if (firstMatch) {
      handleGlobalSearchSelect(firstMatch);
    }
  };

  // Product management handlers
  const handleAddProduct = async (productData: ProductFormData) => {
    try {
      const parsedCategoryId = Number(productData.category);
      const categoryId = Number.isFinite(parsedCategoryId) && parsedCategoryId > 0
        ? parsedCategoryId
        : undefined;
      const categorySlug = categoryId ? undefined : productData.category;

      if (!categoryId && !categorySlug) {
        console.error("Error adding product: category is required");
        return;
      }

      const newProduct = await apiService.admin.createProduct({
        name: productData.name,
        description: productData.description,
        category_id: categoryId,
        category_slug: categorySlug,
        base_price: productData.price,
        image_url: productData.image || "",
        is_active: productData.status === "active",
        allow_preorder: Boolean(productData.allowPreorder),
        preorder_message: productData.allowPreorder
          ? (productData.preorderMessage || "")
          : "",
        total_sold: Number(productData.totalSold || 0),
      });
      setProducts((prev) => [...prev, newProduct]);
      // Navigate back to products after successful creation
      setTimeout(() => {
        navigate("/admin/products");
      }, 500);
    } catch (error) {
      console.error("Error adding product:", error);
      throw error;
    }
  };

  const handleUpdateProduct = async (
    productId: string,
    productData: ProductFormData,
  ) => {
    try {
      const parsedCategoryId = Number(productData.category);
      const categoryId = Number.isFinite(parsedCategoryId) && parsedCategoryId > 0
        ? parsedCategoryId
        : undefined;
      const categorySlug = categoryId ? undefined : productData.category;

      await apiService.admin.updateProduct(productId, {
        name: productData.name,
        description: productData.description,
        category_id: categoryId,
        category_slug: categorySlug,
        base_price: productData.price,
        image_url: productData.image || "",
        image_urls: productData.images || [],
        is_active: productData.status === "active",
        allow_preorder: Boolean(productData.allowPreorder),
        preorder_message: productData.allowPreorder
          ? (productData.preorderMessage || "")
          : "",
        variant_attributes: productData.variantAttributes,
        is_customizable: Boolean(productData.isCustomizable),
        customization_product_type: productData.customizationProductType || undefined,
        customization_display_name: productData.customizationDisplayName || "",
        customization_preview_image_url:
          productData.customizationPreviewImageUrl || "",
        customization_supports_3d: Boolean(productData.customizationSupports3d),
        customization_3d_model_url: productData.customizationSupports3d
          ? (productData.customization3dModelUrl || "")
          : "",
        customization_available_images: productData.customizationAvailableImages || [],
        total_sold: Number(productData.totalSold || 0),
      });

      const desiredStock = Number(productData.stock);
      if (Number.isFinite(desiredStock) && desiredStock >= 0) {
        try {
          const variantsResponse = await api.get("/variants/", {
            params: { product: productId },
          });

          const rawVariantData = variantsResponse.data;
          const variants = Array.isArray(rawVariantData)
            ? rawVariantData
            : Array.isArray(rawVariantData?.results)
              ? rawVariantData.results
              : [];

          if (variants.length === 1) {
            const patchRes = await api.patch(`/variants/${variants[0].id}/`, {
              stock_quantity: desiredStock,
              is_available: desiredStock > 0,
            });
            const actualStock = patchRes.data?.stock_quantity ?? desiredStock;
            const reserved = patchRes.data?.reserved_stock ?? 0;
            if (actualStock < desiredStock) {
              const fulfilled = desiredStock - actualStock - reserved;
              addToast(
                `Product updated. ${fulfilled} pre-order(s) auto-fulfilled from new stock.${reserved > 0 ? ` ${reserved} unit(s) reserved for the next queued order.` : ""}`,
                "success",
              );
            } else {
              addToast("Product updated successfully.", "success");
            }
          } else if (variants.length === 0 && desiredStock > 0) {
            await api.post("/variants/", {
              product: Number(productId),
              attributes: {},
              stock_quantity: desiredStock,
              price_adjustment: 0,
              is_available: desiredStock > 0,
            });
            addToast("Product updated successfully.", "success");
          } else {
            addToast("Product updated successfully.", "success");
          }
        } catch (stockSyncError) {
          // Keep product update successful even if stock sync fails.
          console.warn("Stock sync failed after product update:", stockSyncError);
          addToast("Product updated, but stock sync failed.", "error");
        }
      } else {
        addToast("Product updated successfully.", "success");
      }

      // Refetch to keep total stock and category display in sync with backend.
      const refreshedProducts = await apiService.admin.getAllProducts();
      setProducts(refreshedProducts);
    } catch (error) {
      console.error("Error updating product:", error);
      addToast("Failed to update product. Please try again.", "error");
      throw error;
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!permissions.canDeleteProducts) {
      throw new Error("Only super admins can delete products.");
    }

    const productToDelete = products.find((product) => product.id === productId);
    if (!productToDelete) {
      throw new Error("Product not found.");
    }

    const now = Date.now();
    const deletedEntry: RecentlyDeletedProductEntry = {
      product: {
        ...productToDelete,
        status: "inactive",
      },
      deletedAt: new Date(now).toISOString(),
      purgeAt: new Date(now + RECENTLY_DELETED_RETENTION_MS).toISOString(),
    };

    try {
      await apiService.admin.updateProduct(productId, {
        is_active: false,
      });

      setProducts((prev) =>
        prev.map((product) =>
          product.id === productId
            ? { ...product, status: "inactive" }
            : product,
        ),
      );
      setRecentlyDeletedProducts((prev) => {
        const withoutExisting = prev.filter(
          (entry) => entry.product.id !== productId,
        );
        return [deletedEntry, ...withoutExisting];
      });
    } catch (error) {
      console.error("Error deleting product:", error);
      throw error;
    }
  };

  const handleRestoreDeletedProduct = async (productId: string) => {
    if (!permissions.canDeleteProducts) {
      throw new Error("Only super admins can restore deleted products.");
    }

    try {
      await apiService.admin.updateProduct(productId, {
        is_active: true,
      });

      setRecentlyDeletedProducts((prev) =>
        prev.filter((entry) => entry.product.id !== productId),
      );

      const refreshedProducts = await apiService.admin.getAllProducts();
      setProducts(refreshedProducts);
    } catch (error) {
      console.error("Error restoring product:", error);
      throw error;
    }
  };

  const handlePermanentlyDeleteProduct = async (productId: string) => {
    if (!permissions.canDeleteProducts) {
      throw new Error("Only super admins can permanently delete products.");
    }

    try {
      await apiService.admin.deleteProduct(productId);
      setRecentlyDeletedProducts((prev) =>
        prev.filter((entry) => entry.product.id !== productId),
      );
      setProducts((prev) => prev.filter((product) => product.id !== productId));
    } catch (error) {
      console.error("Error permanently deleting product:", error);
      throw error;
    }
  };

  const handleTogglePersonalized = async (
    productId: string,
    isPersonalized: boolean,
  ) => {
    try {
      const updatedProduct = await apiService.admin.updateProduct(productId, {
        is_personalized: isPersonalized,
      });
      setProducts((prev) =>
        prev.map((product) =>
          product.id === productId ? updatedProduct : product,
        ),
      );
    } catch (error) {
      console.error("Error toggling personalized status:", error);
      throw error; // Re-throw to handle in UI
    }
  };

  // User management handlers
  const handleAddUser = (userData: UserFormData) => {
    if (!permissions.canAddUsers) {
      return;
    }

    void (async () => {
      try {
        const createdUser = await apiService.admin.users.create(userData);
        setUsers((prev) => [createdUser, ...prev]);
      } catch (error) {
        console.error("Error adding user:", error);
      }
    })();
  };

  const handleUpdateUser = (userId: string, userData: UserFormData) => {
    if (!permissions.canManageUsers) {
      return;
    }

    void (async () => {
      try {
        const updatedUser = await apiService.admin.users.update(userId, userData);
        setUsers((prev) =>
          prev.map((user) => (user.id === userId ? updatedUser : user)),
        );
      } catch (error) {
        console.error("Error updating user:", error);
      }
    })();
  };

  const handleDeleteUser = (userId: string) => {
    if (!permissions.canManageUsers) {
      return;
    }

    void (async () => {
      try {
        await apiService.admin.users.delete(userId);
        setUsers((prev) => prev.filter((user) => user.id !== userId));
      } catch (error) {
        console.error("Error deleting user:", error);
      }
    })();
  };

  // Testimonial management handlers
  const handleToggleShowOnLanding = async (testimonialId: string) => {
    try {
      const updatedReview = await apiService.admin.reviews.toggleLanding(Number(testimonialId));
      setReviews((prev) =>
        prev.map((review) =>
          review.id === testimonialId
            ? mapReviewToAdminReview(updatedReview)
            : review,
        ),
      );
    } catch (error) {
      console.error("Error toggling landing visibility:", error);
    }
  };

  const handleApproveTestimonial = async (testimonialId: string) => {
    try {
      const updatedReview = await apiService.admin.reviews.approve(Number(testimonialId));
      setReviews((prev) =>
        prev.map((review) =>
          review.id === testimonialId
            ? mapReviewToAdminReview(updatedReview)
            : review,
        ),
      );
    } catch (error) {
      console.error("Error approving testimonial:", error);
    }
  };

  const handleRejectTestimonial = async (testimonialId: string) => {
    try {
      const updatedReview = await apiService.admin.reviews.reject(Number(testimonialId));
      setReviews((prev) =>
        prev.map((review) =>
          review.id === testimonialId
            ? mapReviewToAdminReview(updatedReview)
            : review,
        ),
      );
    } catch (error) {
      console.error("Error rejecting testimonial:", error);
    }
  };

  const handleDeleteTestimonial = (testimonialId: string) => {
    if (window.confirm("Are you sure you want to delete this testimonial?")) {
      void (async () => {
        try {
          await apiService.admin.reviews.delete(Number(testimonialId));
          setReviews((prev) => prev.filter((review) => review.id !== testimonialId));
        } catch (error) {
          console.error("Error deleting testimonial:", error);
        }
      })();
    }
  };

  // Review management handlers
  const handleApproveReview = async (reviewId: string) => {
    try {
      const updatedReview = await apiService.admin.reviews.approve(Number(reviewId));
      setReviews((prev) =>
        prev.map((review) =>
          review.id === reviewId
            ? mapReviewToAdminReview(updatedReview)
            : review,
        ),
      );
    } catch (error) {
      console.error("Error approving review:", error);
    }
  };

  const handleRejectReview = async (reviewId: string) => {
    try {
      const updatedReview = await apiService.admin.reviews.reject(Number(reviewId));
      setReviews((prev) =>
        prev.map((review) =>
          review.id === reviewId
            ? mapReviewToAdminReview(updatedReview)
            : review,
        ),
      );
    } catch (error) {
      console.error("Error rejecting review:", error);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (window.confirm("Are you sure you want to delete this review?")) {
      try {
        await apiService.admin.reviews.delete(Number(reviewId));
        setReviews((prev) => prev.filter((review) => review.id !== reviewId));
      } catch (error) {
        console.error("Error deleting review:", error);
      }
    }
  };

  const handleAddReview = async (data: {
    rating: number;
    productName: string;
    userName: string;
    title?: string;
    comment: string;
    imageUrls?: string[];
  }) => {
    try {
      const newReview = await apiService.admin.reviews.createExternal({
        rating: data.rating,
        product_name: data.productName,
        user_name: data.userName,
        title: data.title,
        comment: data.comment,
        image_urls: data.imageUrls,
      });
      const transformedReview = mapReviewToAdminReview(newReview);
      setReviews((prev) => [transformedReview, ...prev]);
    } catch (error) {
      console.error("Error adding review:", error);
    }
  };

  const { addToast } = useToast();

  const handleUpdateOrderStatus = async (
    orderId: number,
    status: string,
    adminNotes?: string,
  ) => {
    try {
      const updatedOrder = await apiService.admin.orders.updateStatus(orderId, {
        status,
        admin_notes: adminNotes,
      });

      setOrders((prev) =>
        prev.map((order) => (order.id === orderId ? updatedOrder : order)),
      );
      addToast("Order status updated successfully.", "success");
    } catch (error: unknown) {
      console.error("Error updating order status:", error);
      const errData = (error as { response?: { data?: { error?: string } } })?.response?.data;
      const msg = errData?.error || "Failed to update order status. Please try again.";
      addToast(msg, "error");
      throw error;
    }
  };

  const renderContent = () => {
    if (activeSection === "add-product") {
      return (
        <AddProductForm
          onProductAdded={() => handleSectionChange("products")}
          currentAdminRole={currentAdminRole}
          assignedWarehouseIds={currentAssignedWarehouseIds}
        />
      );
    }

    if (activeSection === "add-variant") {
      return (
        <AddVariantForm products={visibleProducts} />
      );
    }

    if (loading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      );
    }

    if (!permissions.allowedSections.has(activeSection)) {
      return (
        <AdminDashboard
          stats={dashboardStats}
          canViewSpendData={permissions.canViewSpendData}
          canAccessUsers={permissions.canAccessUsers}
          canAccessActivities={permissions.canAccessActivities}
        />
      );
    }

    switch (activeSection) {
      case "dashboard":
        return (
          <AdminDashboard
            stats={dashboardStats}
            canViewSpendData={permissions.canViewSpendData}
            canAccessUsers={permissions.canAccessUsers}
            canAccessActivities={permissions.canAccessActivities}
          />
        );
      case "sales-analytics":
        return (
          <AdminSalesAnalytics
            orders={filteredOrders}
            isOrdersLoading={ordersLoading}
            onRefreshOrders={fetchOrders}
          />
        );
      case "activities":
        return <AdminSystemActivities />;
      case "products":
        console.log("Rendering products section with:", { filteredProducts, loading });
        return (
          <AdminProducts
            products={filteredProducts}
            onAddProduct={handleAddProduct}
            onUpdateProduct={handleUpdateProduct}
            onDeleteProduct={handleDeleteProduct}
            onTogglePersonalized={handleTogglePersonalized}
            canDeleteProducts={permissions.canDeleteProducts}
            canEditProducts={permissions.canEditProducts}
          />
        );
      case "recently-deleted":
        if (!hasResolvedAdminRole) {
          return (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
            </div>
          );
        }

        if (!permissions.canAccessRecentlyDeleted) {
          return (
            <AdminProducts
              products={filteredProducts}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
              onTogglePersonalized={handleTogglePersonalized}
              canDeleteProducts={false}
            />
          );
        }

        return (
          <AdminRecentlyDeletedProducts
            recentlyDeletedProducts={recentlyDeletedProducts}
            onRestoreProduct={handleRestoreDeletedProduct}
            onPermanentlyDeleteProduct={handlePermanentlyDeleteProduct}
          />
        );
      case "categories":
        return <AllCategoriesPage />;
      case "customers":
        return (
          <AdminUsers
            mode="customers"
            users={filteredUsers}
            isLoading={usersLoading}
            errorMessage={usersError}
            onAddUser={handleAddUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
            canManageUsers={permissions.canManageUsers}
            canAddUsers={permissions.canAddUsers}
            canViewSpendData={permissions.canViewSpendData}
          />
        );
      case "staffs":
        return (
          <AdminUsers
            mode="staffs"
            users={filteredUsers}
            isLoading={usersLoading}
            errorMessage={usersError}
            onAddUser={handleAddUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
            canManageUsers={permissions.canManageUsers}
            canAddUsers={permissions.canAddUsers}
            canViewSpendData={permissions.canViewSpendData}
          />
        );
      case "orders":
        return (
          <AdminOrders
            orders={filteredOrders}
            isLoading={ordersLoading}
            onRefresh={fetchOrders}
            onUpdateStatus={handleUpdateOrderStatus}
          />
        );
      case "preorders":
        return (
          <AdminOrders
            orders={filteredOrders.filter((o) => o.has_preorder_items)}
            isLoading={ordersLoading}
            isPreorder
            onRefresh={fetchOrders}
            onUpdateStatus={handleUpdateOrderStatus}
          />
        );
      case "warehouses":
      case "warehouses-overview":
        return (
          <AdminWarehousesOverview
            canEditOperatingFlow={currentAdminRole === "super-admin" || currentAdminRole === "admin"}
            selectedWarehouseId={selectedWarehouseContextId}
            onSelectedWarehouseChange={setSelectedWarehouseContextId}
          />
        );
      case "warehouses-operating-flow":
        return (
          <AdminWarehousesOperatingFlow
            canEditOperatingFlow={currentAdminRole === "super-admin" || currentAdminRole === "admin"}
            selectedWarehouseId={selectedWarehouseContextId}
            onSelectedWarehouseChange={setSelectedWarehouseContextId}
          />
        );
      case "warehouses-inventory":
        return (
          <AdminWarehousesInventory
            canEditOperatingFlow={currentAdminRole === "super-admin" || currentAdminRole === "admin"}
            currentAdminRole={currentAdminRole}
            assignedWarehouseIds={currentAssignedWarehouseIds}
            selectedWarehouseId={selectedWarehouseContextId}
            onSelectedWarehouseChange={setSelectedWarehouseContextId}
          />
        );
      case "warehouses-activity":
        return (
          <AdminWarehousesActivity
            canEditOperatingFlow={currentAdminRole === "super-admin" || currentAdminRole === "admin"}
            selectedWarehouseId={selectedWarehouseContextId}
            onSelectedWarehouseChange={setSelectedWarehouseContextId}
          />
        );
      case "designs":
        return <AdminDesigns />;
      case "user-uploaded-designs":
        return <AdminUserUploadedDesigns />;
      case "personalization-layout":
        return <AdminPersonalizationLayout onDirtyChange={setIsPersonalizationDirty} />;
      case "system-fonts":
        return <AdminFonts />;
      case "testimonials":
        return (
          <AdminTestimonials
            testimonials={testimonials}
            onToggleShowOnLanding={handleToggleShowOnLanding}
            onApprove={handleApproveTestimonial}
            onReject={handleRejectTestimonial}
            onDelete={handleDeleteTestimonial}
          />
        );
      case "reviews":
        return (
          <AdminReviews
            reviews={reviews}
            products={products}
            isLoading={reviewsLoading}
            onApprove={handleApproveReview}
            onReject={handleRejectReview}
            onDelete={handleDeleteReview}
            onAddReview={handleAddReview}
          />
        );
      case "settings":
        return <AdminSettings />;
      default:
        return null;
    }
  };

  return (
    <div className="h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <AdminSidebar
        activeSection={activeSection}
        onSectionChange={handleSectionChange}
        onCollapseChange={setIsSidebarCollapsed}
        canAccessRecentlyDeleted={
          hasResolvedAdminRole && permissions.canAccessRecentlyDeleted
        }
        allowedSectionIds={Array.from(permissions.allowedSections)}
        adminRole={currentAdminRole}
        sectionBadges={{
          orders: orders.filter(o => !o.has_preorder_items && !seenOrderIds.has(o.id)).length,
          preorders: orders.filter(o => o.has_preorder_items && !seenPreorderIds.has(o.id)).length,
        }}
      />

      {/* Main Content */}
      <div
        className={`flex-1 flex flex-col min-w-0 h-full ${
          isSidebarCollapsed ? "lg:ml-20" : "lg:ml-64"
        }`}
      >
        {/* Top Bar */}
        <div className="h-16 bg-background border-b border-border/50 flex items-center justify-between px-6">
          {/* Left side - Search */}
          <div className="flex items-center gap-6">
            <div ref={globalSearchRef} className="relative w-80 z-40">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search products, orders, customers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    handleGlobalSearchSubmit();
                  }
                }}
                className="w-full pl-10 pr-4 py-2 border border-input/30 rounded-lg bg-background text-sm focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary transition-all duration-200 placeholder:text-muted-foreground/50"
              />

              {showSearchDropdown && (
                <div className="absolute top-full left-0 right-0 mt-2 rounded-xl border border-border/60 bg-card shadow-xl overflow-hidden">
                  {isGlobalSearchLoading && globalSearchResults.length === 0 ? (
                    <div className="px-4 py-3 text-sm text-muted-foreground">
                      Searching...
                    </div>
                  ) : globalSearchResults.length === 0 ? (
                    <div className="px-4 py-3 text-sm text-muted-foreground">
                      No matches found for "{searchQuery.trim()}".
                    </div>
                  ) : (
                    <div className="max-h-80 overflow-y-auto py-1">
                      {globalSearchResults.map((result) => (
                        <button
                          key={result.id}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => handleGlobalSearchSelect(result)}
                          className="w-full text-left px-4 py-2.5 hover:bg-muted/50 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-foreground truncate">
                              {result.title}
                            </p>
                            <span className="text-[11px] uppercase tracking-wide text-muted-foreground shrink-0">
                              {result.entityLabel}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground truncate">
                            {result.subtitle}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right side - Quick Actions, Theme Toggle and Notifications */}
          <div className="flex items-center gap-3">
            {/* Quick Actions */}
            <button
              onClick={() => setShowQuickActions(true)}
              className="p-2 hover:bg-muted/50 rounded-lg transition-all duration-200 group"
              title="Quick Actions"
            >
              <MessageCircleQuestion className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-colors" />
            </button>

            {/* Theme Toggle */}
            <button
              onClick={handleThemeToggle}
              className="p-2 hover:bg-muted/50 rounded-lg transition-all duration-200 group"
              title={
                isDarkMode ? "Switch to light mode" : "Switch to dark mode"
              }
            >
              {isDarkMode ? (
                <Sun className="w-5 h-5 text-muted-foreground group-hover:text-amber-500 transition-colors" />
              ) : (
                <Moon className="w-5 h-5 text-muted-foreground group-hover:text-blue-500 transition-colors" />
              )}
            </button>

            {/* Notifications */}
            <AdminNotificationsPanel onNavigate={handleSectionChange} />
          </div>
        </div>

        {/* Content */}
        <main className="flex-1 p-6 overflow-y-auto overflow-x-hidden">
          {renderContent()}
        </main>
      </div>

      {/* Unsaved changes modal */}
      {showUnsavedModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowUnsavedModal(false)} />
          <div className="relative bg-background rounded-xl border border-border shadow-2xl p-6 w-full max-w-sm mx-4">
            <h3 className="text-lg font-semibold text-foreground">Leave without saving?</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Unsaved design will be deleted if you don&apos;t save it.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowUnsavedModal(false)}
                className="px-4 py-2 text-sm font-medium text-foreground border border-border rounded-lg hover:bg-muted transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLeaveSection}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
              >
                Leave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Actions Right Drawer */}
      {showQuickActions && (
        <div
          className="fixed inset-0 !m-0 z-50"
          onClick={() => setShowQuickActions(false)}
        />
      )}
      <div
        className={`fixed top-0 right-0 h-full w-72 bg-card border-l border-border shadow-2xl z-50 flex flex-col transition-transform duration-300 ease-in-out ${
          showQuickActions ? "translate-x-0" : "translate-x-full"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-2">
            <MessageCircleQuestion className="w-5 h-5 text-muted-foreground" />
            <h2 className="text-base font-semibold text-foreground">Quick Actions</h2>
          </div>
          <button
            onClick={() => setShowQuickActions(false)}
            className="p-1.5 hover:bg-muted rounded-lg transition-colors"
          >
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        {/* Actions list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={`${action.label}-${action.section}`}
                onClick={() => {
                  if (action.onClick) {
                    action.onClick();
                  } else {
                    handleSectionChange(action.section);
                    setShowQuickActions(false);
                  }
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 font-medium text-sm ${qaColor}`}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                <span>{action.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
