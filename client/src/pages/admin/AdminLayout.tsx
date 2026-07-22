import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { usePageTitle } from "../../hooks/usePageTitle";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Moon, Sun, MessageCircleQuestion, X, Plus, UserPlus, Star, LayoutGrid, Warehouse, Type, Layers, Download, PackagePlus } from "lucide-react";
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
import AdminStorefront from "./AdminStorefront";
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
import { AdminTourContext } from "../../components/tutorial/adminTour";
import { apiService } from "../../services/api";
import { useAdminMe, useAdminOrders } from "../../hooks/useAdmin";
import { useAuth } from "../../context/AuthContext";
import type { AdminOrderResponse } from "../../services/api";
import type {
  AdminRole,
  Product,
  User,
  RecentlyDeletedProductEntry,
} from "../../types/admin";

const RECENTLY_DELETED_PRODUCTS_STORAGE_KEY =
  "admin_recently_deleted_products_v1";
const RECENTLY_DELETED_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const EMPTY_PRODUCTS_ARRAY: Product[] = [];
const EMPTY_ORDERS_ARRAY: AdminOrderResponse[] = [];

const createDeletedEntry = (product: Product): RecentlyDeletedProductEntry => {
  const now = Date.now();
  return {
    product: { ...product, status: "deleted" },
    deletedAt: new Date(now).toISOString(),
    purgeAt: new Date(now + RECENTLY_DELETED_RETENTION_MS).toISOString(),
  };
};

type GlobalSearchSection = "products" | "orders" | "users" | "customers";

interface AdminPermissions {
  allowedSections: Set<string>;
  defaultSection: string;
  canDeleteProducts: boolean;
  canEditProducts: boolean;
  canEditCustomizableImages: boolean;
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
  const queryClient = useQueryClient();
  const { user: authUser } = useAuth();
  const { data: adminMe } = useAdminMe();
  const resolvedAdminInfo = useMemo(() => {
    if (!authUser?.email) {
      return { role: "admin" as AdminRole, assignedIds: [] as string[], resolved: true };
    }
    if (!adminMe) {
      return { role: "admin" as AdminRole, assignedIds: [] as string[], resolved: false };
    }
    const resolvedRole = adminMe.role as AdminRole | undefined;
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
    const assignedIds = Array.isArray(adminMe.assignedWarehouseIds)
      ? adminMe.assignedWarehouseIds.map((id: string | number) => String(id))
      : [];
    return { role: normalizedRole, assignedIds, resolved: true };
  }, [authUser?.email, adminMe]);

  const currentAdminRole = resolvedAdminInfo.role;
  const currentAssignedWarehouseIds = resolvedAdminInfo.assignedIds;
  const hasResolvedAdminRole = resolvedAdminInfo.resolved;
  const [recentlyDeletedProducts, setRecentlyDeletedProducts] = useState<
    RecentlyDeletedProductEntry[]
  >(readRecentlyDeletedProducts);
  const [seenOrderIds, setSeenOrderIds] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('admin_seen_order_ids') || '[]')); } catch { return new Set(); }
  });
  const [seenPreorderIds, setSeenPreorderIds] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('admin_seen_preorder_ids') || '[]')); } catch { return new Set(); }
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const isGlobalSearchLoading = false;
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

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();

  // Spotlight tours inside the design tools — any admin role, once the role has resolved
  const tourEnabled = hasResolvedAdminRole;
  const adminTourContextValue = useMemo(() => ({ enabled: tourEnabled }), [tourEnabled]);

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
          "storefront",
          "settings",
        ]),
        defaultSection: "dashboard",
        canDeleteProducts: true,
        canEditProducts: true,
        canEditCustomizableImages: true,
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
        canEditCustomizableImages: true,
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
        canEditCustomizableImages: false,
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
        canEditCustomizableImages: false,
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
        canEditCustomizableImages: true,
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

    return {
      allowedSections: new Set(["dashboard"]),
      defaultSection: "dashboard",
      canDeleteProducts: false,
      canEditProducts: false,
      canEditCustomizableImages: false,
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

  const activeSection = useMemo(() => {
    const pathSegment = location.pathname.split("/")[2] || "dashboard";
    const requestedSection = ["dashboard","sales-analytics","sales-inventory","add-product","add-variant","recently-deleted","activities","products","categories","users","customers","staffs","orders","preorders","warehouses","warehouses-overview","warehouses-operating-flow","warehouses-inventory","warehouses-activity","designs","user-uploaded-designs","personalization-layout","system-fonts","testimonials","reviews","storefront","settings"].includes(pathSegment)
      ? pathSegment : "dashboard";
    const normalizedRequestedSection =
      requestedSection === "sales-inventory" ? "sales-analytics"
      : requestedSection === "warehouses" ? "warehouses-overview"
      : requestedSection === "users" ? "customers"
      : requestedSection;
    return permissions.allowedSections.has(normalizedRequestedSection)
      ? normalizedRequestedSection
      : permissions.defaultSection;
  }, [location.pathname, permissions]);

  // Global search — reads from React Query cache
  const cachedProducts = queryClient.getQueryData<Product[]>(["admin", "products"]) ?? EMPTY_PRODUCTS_ARRAY;
  // Subscribed via the hook (not a one-off cache read) so the sidebar's "new
  // order" badge updates live: this keeps the 30s poll running regardless of
  // which admin section is active, and re-renders this layout when it lands,
  // instead of only refreshing whenever something else happens to re-render it.
  const { data: cachedOrders = EMPTY_ORDERS_ARRAY } = useAdminOrders();
  const cachedUsers = !permissions.canAccessUsers
    ? []
    : (queryClient.getQueryData(["admin", "users"]) as User[] | undefined) ?? [];

  const recentlyDeletedProductIds = useMemo(
    () => new Set(recentlyDeletedProducts.map((entry) => entry.product.id)),
    [recentlyDeletedProducts],
  );

  const visibleProducts = useMemo(
    () => cachedProducts.filter((product) => !recentlyDeletedProductIds.has(product.id)),
    [cachedProducts, recentlyDeletedProductIds],
  );

  const globalSearchResults: GlobalSearchResult[] = !normalizedSearchQuery ? [] : (() => {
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

    const orderResults = cachedOrders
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
      ? cachedUsers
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
  })();

  const [isPersonalizationDirty, setIsPersonalizationDirty] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [pendingSectionChange, setPendingSectionChange] = useState<string | null>(null);

  const markOrdersSeen = (sectionId: string) => {
    if (sectionId === 'orders') {
      const ids = cachedOrders.filter(o => !o.has_preorder_items).map(o => o.id);
      const next = new Set([...seenOrderIds, ...ids]);
      setSeenOrderIds(next);
      localStorage.setItem('admin_seen_order_ids', JSON.stringify([...next]));
    } else if (sectionId === 'preorders') {
      const ids = cachedOrders.filter(o => o.has_preorder_items).map(o => o.id);
      const next = new Set([...seenPreorderIds, ...ids]);
      setSeenPreorderIds(next);
      localStorage.setItem('admin_seen_preorder_ids', JSON.stringify([...next]));
    }
  };

  const handleSectionChange = (section: string) => {
    const nextSection = permissions.allowedSections.has(section)
      ? section
      : permissions.defaultSection;

    if (activeSection === "personalization-layout" && isPersonalizationDirty && nextSection !== activeSection) {
      setPendingSectionChange(nextSection);
      setShowUnsavedModal(true);
      return;
    }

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
      if (pendingSectionChange === "dashboard") {
        navigate("/admin");
      } else {
        navigate(`/admin/${pendingSectionChange}`);
      }
      setPendingSectionChange(null);
    }
  };

  // Recently deleted products
  const handleDeleteProduct = async (productId: string) => {
    if (!permissions.canDeleteProducts) {
      throw new Error("Only super admins can delete products.");
    }

    try {
      const updatedProduct = await apiService.admin.updateProduct(productId, {
        status: "deleted",
      });

      const deletedEntry = createDeletedEntry(updatedProduct);
      setRecentlyDeletedProducts((prev) => {
        const withoutExisting = prev.filter(
          (entry) => entry.product.id !== productId,
        );
        return [deletedEntry, ...withoutExisting];
      });

      queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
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
        status: "active",
      });

      setRecentlyDeletedProducts((prev) =>
        prev.filter((entry) => entry.product.id !== productId),
      );

      queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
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
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
    } catch (error) {
      console.error("Error permanently deleting product:", error);
      throw error;
    }
  };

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
      setRecentlyDeletedProducts((prev) => {
        const now = Date.now();
        const expired = prev.filter(
          (entry) => new Date(entry.purgeAt).getTime() <= now,
        );
        if (expired.length === 0) return prev;
        expired.forEach((entry) => {
          apiService.admin.deleteProduct(entry.product.id).catch((error) => {
            console.error(`Failed to auto-delete expired product ${entry.product.id}:`, error);
          });
        });
        const expiredIds = new Set(expired.map((e) => e.product.id));
        return prev.filter((entry) => !expiredIds.has(entry.product.id));
      });
    }, 60_000);

    return () => window.clearInterval(intervalId);
  }, []);

  const handleThemeToggle = () => {
    setIsDarkMode(!isDarkMode);
  };

  const [showQuickActions, setShowQuickActions] = useState(false);

  const qaColor = "bg-muted/50 text-foreground hover:bg-muted dark:bg-muted/30 dark:hover:bg-muted/60";
  const quickActions = useMemo(() => {
    const exportData = () => {
      const headers = ["Name", "SKU", "Category", "Price", "Stock", "Status"];
      const rows = visibleProducts.map((p) =>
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
    };

    return [
      { label: "Add Product", icon: Plus, section: "add-product", onClick: undefined as (() => void) | undefined },
      { label: "Add Stock", icon: PackagePlus, section: "products", onClick: undefined as (() => void) | undefined },
      { label: "Add User", icon: UserPlus, section: "staffs", onClick: undefined as (() => void) | undefined },
      { label: "Add Element", icon: Layers, section: "designs", onClick: undefined as (() => void) | undefined },
      { label: "Add Font", icon: Type, section: "system-fonts", onClick: undefined as (() => void) | undefined },
      { label: "Add Review", icon: Star, section: "reviews", onClick: undefined as (() => void) | undefined },
      { label: "Add Warehouse", icon: Warehouse, section: "warehouses-overview", onClick: undefined as (() => void) | undefined },
      { label: "Set Placement", icon: LayoutGrid, section: "personalization-layout", onClick: undefined as (() => void) | undefined },
      { label: "Export Data", icon: Download, section: "", onClick: exportData },
    ].filter((action) => action.onClick != null || permissions.allowedSections.has(action.section));
  }, [permissions.allowedSections, visibleProducts, setShowQuickActions]);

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

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDarkMode]);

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

    if (!hasResolvedAdminRole) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      );
    }

    if (!permissions.allowedSections.has(activeSection)) {
      return (
        <AdminDashboard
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
            canViewSpendData={permissions.canViewSpendData}
            canAccessUsers={permissions.canAccessUsers}
            canAccessActivities={permissions.canAccessActivities}
          />
        );
      case "sales-analytics":
        return <AdminSalesAnalytics />;
      case "activities":
        return <AdminSystemActivities />;
      case "products":
        return (
          <AdminProducts
            onDeleteProduct={handleDeleteProduct}
            canDeleteProducts={permissions.canDeleteProducts}
            canEditProducts={permissions.canEditProducts}
            canEditCustomizableImages={permissions.canEditCustomizableImages}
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
              onDeleteProduct={handleDeleteProduct}
              canDeleteProducts={false}
              canEditProducts={false}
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
            canManageUsers={permissions.canManageUsers}
            canAddUsers={permissions.canAddUsers}
            canViewSpendData={permissions.canViewSpendData}
          />
        );
      case "staffs":
        return (
          <AdminUsers
            mode="staffs"
            canManageUsers={permissions.canManageUsers}
            canAddUsers={permissions.canAddUsers}
            canViewSpendData={permissions.canViewSpendData}
          />
        );
      case "orders":
        return <AdminOrders />;
      case "preorders":
        return <AdminOrders isPreorder />;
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
        return <AdminTestimonials />;
      case "reviews":
        return <AdminReviews />;
      case "storefront":
        return <AdminStorefront />;
      case "settings":
        return <AdminSettings />;
      default:
        return null;
    }
  };

  return (
    <div className="h-screen bg-background overflow-hidden">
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
          orders: cachedOrders.filter(o => !o.has_preorder_items && !seenOrderIds.has(o.id)).length,
          preorders: cachedOrders.filter(o => o.has_preorder_items && !seenPreorderIds.has(o.id)).length,
        }}
      />

      <div
        className={`flex-1 flex flex-col min-w-0 h-full ${
          isSidebarCollapsed ? "lg:ml-20" : "lg:ml-64"
        }`}
      >
        <div className="h-16 bg-background border-b border-border/50 flex items-center justify-between px-6">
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

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowQuickActions(true)}
              className="p-2 hover:bg-muted/50 rounded-lg transition-all duration-200 group"
              title="Quick Actions"
            >
              <MessageCircleQuestion className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-colors" />
            </button>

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

            <AdminNotificationsPanel
              onNavigate={handleSectionChange}
              allowedSections={permissions.allowedSections}
              canViewActivity={permissions.canAccessActivities}
            />
          </div>
        </div>

        <main className="flex-1 p-6 overflow-y-auto overflow-x-hidden">
          <AdminTourContext.Provider value={adminTourContextValue}>
            {renderContent()}
          </AdminTourContext.Provider>
        </main>
      </div>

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
        <div className="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-2">
            <MessageCircleQuestion className="w-5 h-5 text-muted-foreground" />
            <h2 className="text-base font-semibold text-foreground">Quick Actions</h2>
          </div>
          <button
            onClick={() => setShowQuickActions(false)}
            className="p-1.5 hover:bg-muted rounded-lg transition-colors"
            aria-label="Close quick actions"
          >
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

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
