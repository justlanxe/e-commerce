import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Activity,
  BarChart,
  Package,
  Users,
  Settings,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Warehouse,
  LayoutTemplate,
  MessageSquareQuote,
  Palette,
  FolderOpen,
  LogOut,
  Star,
  ShoppingCart,
  ChevronDown,
  ExternalLink,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { useAuth } from "../../context/AuthContext";
import kstLogo from "../../assets/KST LOGO.png";
import type { AdminRole } from "../../types/admin";

interface SidebarProps {
  activeSection: string;
  onSectionChange: (section: string) => void;
  onCollapseChange?: (isCollapsed: boolean) => void;
  canAccessRecentlyDeleted?: boolean;
  adminRole?: AdminRole;
  allowedSectionIds?: string[];
  sectionBadges?: Record<string, number>;
}

const menuGroups = [
  {
    id: "core",
    label: "Core",
    items: [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { id: "sales-analytics", label: "Sales Analytics", icon: BarChart },
      { id: "orders", label: "Orders", icon: ShoppingCart },
    ],
  },
  {
    id: "catalog",
    label: "Catalog",
    items: [
      { id: "categories", label: "Categories", icon: FolderOpen },
      { id: "products", label: "Products", icon: Package },
      { id: "designs", label: "Design", icon: Palette },
      { id: "warehouses", label: "Warehouses", icon: Warehouse },
    ],
  },
  {
    id: "community",
    label: "Community",
    items: [
      { id: "users", label: "Users", icon: Users },
      { id: "reviews", label: "Reviews", icon: Star },
      { id: "testimonials", label: "Testimonials", icon: MessageSquareQuote },
    ],
  },
  {
    id: "system",
    label: "System",
    items: [
      { id: "activities", label: "System Activities", icon: Activity },
      { id: "storefront", label: "Storefront", icon: LayoutTemplate },
      { id: "settings", label: "Settings", icon: Settings },
    ],
  },
];

const roleLabel: Record<AdminRole, string> = {
  "super-admin": "Super Admin",
  "admin": "Admin",
  "warehouse-manager": "Warehouse Manager",
  "warehouse-staff": "Warehouse Staff",
  "graphic-designer": "Designer",
};

export function AdminSidebar({
  activeSection,
  onSectionChange,
  onCollapseChange,
  canAccessRecentlyDeleted = false,
  adminRole,
  allowedSectionIds,
  sectionBadges = {},
}: SidebarProps) {
  const allowedSectionSet = useMemo(
    () => (allowedSectionIds ? new Set(allowedSectionIds) : null),
    [allowedSectionIds],
  );

  const isSectionAllowed = useCallback(
    (sectionId: string) => !allowedSectionSet || allowedSectionSet.has(sectionId),
    [allowedSectionSet],
  );

  const productSections = useMemo(
    () => [
      ...(isSectionAllowed("products")
        ? ([{ id: "products", label: "Overview" }] as const)
        : []),
      ...(isSectionAllowed("add-product")
        ? ([{ id: "add-product", label: "Add Product" }] as const)
        : []),
      ...(isSectionAllowed("add-variant")
        ? ([{ id: "add-variant", label: "Add Variant" }] as const)
        : []),
      ...(canAccessRecentlyDeleted
        && isSectionAllowed("recently-deleted")
        ? ([{ id: "recently-deleted", label: "Recently Deleted" }] as const)
        : []),
    ],
    [canAccessRecentlyDeleted, isSectionAllowed],
  );

  const productSectionIds = useMemo(
    () => productSections.map((section) => section.id),
    [productSections],
  );
  
  const designElementsSections = useMemo(
    () => [
      ...(isSectionAllowed("system-fonts")
        ? ([{ id: "system-fonts", label: "Fonts" }] as const)
        : []),
      ...(isSectionAllowed("designs")
        ? ([{ id: "designs", label: "Elements" }] as const)
        : []),
      ...(isSectionAllowed("personalization-layout")
        ? ([{ id: "personalization-layout", label: "Product Layouts" }] as const)
        : []),
      ...(isSectionAllowed("user-uploaded-designs")
        ? ([{ id: "user-uploaded-designs", label: "Customer Uploads" }] as const)
        : []),
    ],
    [isSectionAllowed],
  );

  const designElementsSectionIds = useMemo(
    () => designElementsSections.map((section) => section.id),
    [designElementsSections],
  );
  
  const usersSections = useMemo(
    () => [
      ...(isSectionAllowed("customers")
        ? ([{ id: "customers", label: "Customers" }] as const)
        : []),
      ...(isSectionAllowed("staffs")
        ? ([{ id: "staffs", label: "Staffs" }] as const)
        : []),
    ],
    [isSectionAllowed],
  );
  const usersSectionIds = useMemo(
    () => usersSections.map((section) => section.id),
    [usersSections],
  );

  const warehouseSections = useMemo(
    () => [
      ...(isSectionAllowed("warehouses-overview")
        ? ([{ id: "warehouses-overview", label: "Overview" }] as const)
        : []),
      ...(isSectionAllowed("warehouses-operating-flow")
        ? ([{ id: "warehouses-operating-flow", label: "Operating Flow" }] as const)
        : []),
      ...(isSectionAllowed("warehouses-inventory")
        ? ([{ id: "warehouses-inventory", label: "Inventory" }] as const)
        : []),
      ...(isSectionAllowed("warehouses-activity")
        ? ([{ id: "warehouses-activity", label: "Activity" }] as const)
        : []),
    ],
    [isSectionAllowed],
  );
  const warehouseSectionIds = useMemo(
    () => warehouseSections.map((section) => section.id),
    [warehouseSections],
  );

  const ordersSections = useMemo(
    () => [
      ...(isSectionAllowed("orders")
        ? ([{ id: "orders", label: "Orders" }] as const)
        : []),
      ...(isSectionAllowed("preorders")
        ? ([{ id: "preorders", label: "Pre-orders" }] as const)
        : []),
    ],
    [isSectionAllowed],
  );
  const ordersSectionIds = useMemo(
    () => ordersSections.map((section) => section.id),
    [ordersSections],
  );

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isProductsOpen, setIsProductsOpen] = useState(() =>
    productSectionIds.some((id) => id === activeSection),
  );
  const [isDesignElementsOpen, setIsDesignElementsOpen] = useState(() =>
    designElementsSectionIds.some((id) => id === activeSection),
  );
  const [isWarehousesOpen, setIsWarehousesOpen] = useState(() =>
    warehouseSectionIds.some((id) => id === activeSection),
  );
  const [isUsersOpen, setIsUsersOpen] = useState(() =>
    usersSectionIds.some((id) => id === activeSection),
  );
  const [isOrdersOpen, setIsOrdersOpen] = useState(() =>
    ordersSectionIds.some((id) => id === activeSection),
  );

  const filteredMenuGroups = useMemo(
    () =>
      menuGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => isSectionAllowed(item.id)),
        }))
        .filter((group) => group.items.length > 0),
    [isSectionAllowed],
  );

  const navigate = useNavigate();
  const { signOut } = useAuth();

  // Keep accordion sections open when the active section changes into them.
  // Derived from props/memos — no effect needed.
  if (productSectionIds.some((id) => id === activeSection) && !isProductsOpen) {
    setIsProductsOpen(true);
  }
  if (designElementsSectionIds.some((id) => id === activeSection) && !isDesignElementsOpen) {
    setIsDesignElementsOpen(true);
  }
  if (warehouseSectionIds.some((id) => id === activeSection) && !isWarehousesOpen) {
    setIsWarehousesOpen(true);
  }
  if (usersSectionIds.some((id) => id === activeSection) && !isUsersOpen) {
    setIsUsersOpen(true);
  }
  if (ordersSectionIds.some((id) => id === activeSection) && !isOrdersOpen) {
    setIsOrdersOpen(true);
  }

  const handleToggleCollapse = () => {
    setIsCollapsed((prev) => !prev);
  };

  // Notify parent of collapse state changes after render to avoid
  // updating AdminLayout while AdminSidebar is rendering.
  useEffect(() => {
    onCollapseChange?.(isCollapsed);
  }, [isCollapsed, onCollapseChange]);

  const handleLogout = async () => {
    try {
      await signOut();
      navigate("/login");
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <>
      {/* Mobile Menu Button */}
      <button
        onClick={() => setIsMobileOpen(true)}
        title="Open admin menu"
        className="lg:hidden fixed top-4 left-4 z-40 p-2.5 bg-card/95 backdrop-blur-md border border-border rounded-lg shadow-lg hover:shadow-xl transition-all duration-200 hover:scale-105"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 !m-0 bg-black/50 backdrop-blur-sm z-40 transition-opacity"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed top-0 left-0 h-screen bg-card/95 backdrop-blur-md border-r border-border/50 shadow-xl transition-all duration-300 overflow-hidden z-40",
          isCollapsed ? "w-20" : "w-64",
          isMobileOpen
            ? "translate-x-0 z-50"
            : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
            {!isCollapsed && (
              <div className="flex items-center gap-4">
                <div className="size-10 rounded-xl overflow-hidden shadow-lg flex items-center justify-center bg-[#1e2235]">
                  <img src={kstLogo} alt="KST Logo" className="size-8 object-contain" />
                </div>
                <div>
                  <h2 className="font-bold text-foreground text-lg">
                    {adminRole ? roleLabel[adminRole] : "KST Admin"}
                  </h2>
                  <p className="text-xs text-muted-foreground font-medium">
                    Management Portal
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2">
              {/* Mobile Close Button */}
              <button
                onClick={() => setIsMobileOpen(false)}
                title="Close menu"
                className="lg:hidden p-2 hover:bg-muted/80 rounded-xl transition-all duration-200 hover:scale-105"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Desktop Collapse Button */}
              <button
                onClick={handleToggleCollapse}
                title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="hidden lg:block p-2 hover:bg-muted/80 rounded-xl transition-all duration-200 hover:scale-105"
              >
                {isCollapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4 overflow-y-auto flex flex-col">
            <ul className="space-y-3 flex-1">
              {filteredMenuGroups.map((group) => (
                <li key={group.id}>
                  {!isCollapsed && (
                    <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground/80">
                      {group.label}
                    </p>
                  )}

                  <ul className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeSection === item.id;

                      if (item.id === "orders") {
                        const isOrdersSectionActive = ordersSections.some(
                          (section) => section.id === activeSection,
                        );

                        if (ordersSections.length <= 1) {
                          return (
                            <li key={item.id}>
                              <button
                                onClick={() => {
                                  onSectionChange("orders");
                                  setIsMobileOpen(false);
                                }}
                                className={cn(
                                  "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ease-out",
                                  isOrdersSectionActive
                                    ? "bg-primary text-primary-foreground shadow-md"
                                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                                  isCollapsed && "justify-center px-2",
                                )}
                                title={isCollapsed ? item.label : undefined}
                              >
                                <Icon className={cn("flex-shrink-0", isCollapsed ? "w-5 h-5" : "w-4 h-4")} />
                                {!isCollapsed && (
                                  <span className="font-medium text-sm truncate flex-1 text-left">{item.label}</span>
                                )}
                              </button>
                            </li>
                          );
                        }

                        {
                          const totalOrdersBadge = (sectionBadges['orders'] || 0) + (sectionBadges['preorders'] || 0);
                          return (
                          <li key={item.id}>
                            <button
                              onClick={() => {
                                if (isCollapsed) {
                                  onSectionChange("orders");
                                  setIsMobileOpen(false);
                                  return;
                                }
                                setIsOrdersOpen((prev) => !prev);
                              }}
                              className={cn(
                                "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ease-out",
                                isOrdersSectionActive
                                  ? "bg-primary text-primary-foreground shadow-md"
                                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                                isCollapsed && "justify-center px-2",
                              )}
                              title={isCollapsed ? item.label : undefined}
                            >
                              <div className="relative flex-shrink-0">
                                <Icon className={cn(isCollapsed ? "w-5 h-5" : "w-4 h-4")} />
                                {totalOrdersBadge > 0 && (
                                  <span className="absolute -top-1.5 -right-1.5 w-2 h-2 bg-red-500 rounded-full" />
                                )}
                              </div>
                              {!isCollapsed && (
                                <>
                                  <span className="font-medium text-sm truncate flex-1 text-left">{item.label}</span>
                                  {totalOrdersBadge > 0 && (
                                    <span className="ml-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold leading-none">
                                      {totalOrdersBadge > 99 ? '99+' : totalOrdersBadge}
                                    </span>
                                  )}
                                  <ChevronDown
                                    className={cn(
                                      "w-4 h-4 transition-transform duration-200",
                                      isOrdersOpen && "rotate-180",
                                    )}
                                  />
                                </>
                              )}
                            </button>

                            {!isCollapsed && isOrdersOpen && (
                              <ul className="mt-1 space-y-1 pl-10 pr-2 pb-1">
                                {ordersSections.map((section) => {
                                  const badge = sectionBadges[section.id] || 0;
                                  return (
                                  <li key={section.id}>
                                    <button
                                      onClick={() => {
                                        onSectionChange(section.id);
                                        setIsMobileOpen(false);
                                      }}
                                      className={cn(
                                        "w-full text-left px-3 py-1.5 rounded-md text-sm transition-all duration-200 flex items-center justify-between",
                                        activeSection === section.id
                                          ? "bg-primary/15 text-primary font-semibold"
                                          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                                      )}
                                    >
                                      <span>{section.label}</span>
                                      {badge > 0 && (
                                        <span className="min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold leading-none">
                                          {badge > 99 ? '99+' : badge}
                                        </span>
                                      )}
                                    </button>
                                  </li>
                                  );
                                })}
                              </ul>
                            )}
                          </li>
                          );
                        }
                      }

                      if (item.id === "products") {
                        const isProductsSectionActive = productSections.some(
                          (section) => section.id === activeSection,
                        );

                        // If only one sub-section (Overview), skip the accordion
                        if (productSections.length <= 1) {
                          return (
                            <li key={item.id}>
                              <button
                                onClick={() => {
                                  onSectionChange("products");
                                  setIsMobileOpen(false);
                                }}
                                className={cn(
                                  "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ease-out",
                                  isProductsSectionActive
                                    ? "bg-primary text-primary-foreground shadow-md"
                                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                                  isCollapsed && "justify-center px-2",
                                )}
                                title={isCollapsed ? item.label : undefined}
                              >
                                <Icon
                                  className={cn(
                                    "flex-shrink-0",
                                    isCollapsed ? "w-5 h-5" : "w-4 h-4",
                                  )}
                                />
                                {!isCollapsed && (
                                  <span className="font-medium text-sm truncate flex-1 text-left">
                                    {item.label}
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        }

                        return (
                          <li key={item.id}>
                            <button
                              onClick={() => {
                                if (isCollapsed) {
                                  onSectionChange("products");
                                  setIsMobileOpen(false);
                                  return;
                                }
                                setIsProductsOpen((prev) => !prev);
                              }}
                              className={cn(
                                "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ease-out",
                                isProductsSectionActive
                                  ? "bg-primary text-primary-foreground shadow-md"
                                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                                isCollapsed && "justify-center px-2",
                              )}
                              title={isCollapsed ? item.label : undefined}
                            >
                              <Icon
                                className={cn(
                                  "flex-shrink-0",
                                  isCollapsed ? "w-5 h-5" : "w-4 h-4",
                                )}
                              />
                              {!isCollapsed && (
                                <>
                                  <span className="font-medium text-sm truncate flex-1 text-left">
                                    {item.label}
                                  </span>
                                  <ChevronDown
                                    className={cn(
                                      "w-4 h-4 transition-transform duration-200",
                                      isProductsOpen && "rotate-180",
                                    )}
                                  />
                                </>
                              )}
                            </button>

                            {!isCollapsed && isProductsOpen && (
                              <ul className="mt-1 space-y-1 pl-10 pr-2 pb-1">
                                {productSections.map((section) => {
                                  const isSubItemActive =
                                    activeSection === section.id;

                                  return (
                                    <li key={section.id}>
                                      <button
                                        onClick={() => {
                                          onSectionChange(section.id);
                                          setIsMobileOpen(false);
                                        }}
                                        className={cn(
                                          "w-full text-left px-3 py-1.5 rounded-md text-sm transition-all duration-200",
                                          isSubItemActive
                                            ? "bg-primary/15 text-primary font-semibold"
                                            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                                        )}
                                      >
                                        {section.label}
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </li>
                        );
                      }

                      if (item.id === "warehouses") {
                        const isWarehousesSectionActive = warehouseSections.some(
                          (section) => section.id === activeSection,
                        );

                        return (
                          <li key={item.id}>
                            <button
                              onClick={() => {
                                if (isCollapsed) {
                                  onSectionChange("warehouses-overview");
                                  setIsMobileOpen(false);
                                  return;
                                }
                                setIsWarehousesOpen((prev) => !prev);
                              }}
                              className={cn(
                                "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ease-out",
                                isWarehousesSectionActive
                                  ? "bg-primary text-primary-foreground shadow-md"
                                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                                isCollapsed && "justify-center px-2",
                              )}
                              title={isCollapsed ? item.label : undefined}
                            >
                              <Icon
                                className={cn(
                                  "flex-shrink-0",
                                  isCollapsed ? "w-5 h-5" : "w-4 h-4",
                                )}
                              />
                              {!isCollapsed && (
                                <>
                                  <span className="font-medium text-sm truncate flex-1 text-left">
                                    {item.label}
                                  </span>
                                  <ChevronDown
                                    className={cn(
                                      "w-4 h-4 transition-transform duration-200",
                                      isWarehousesOpen && "rotate-180",
                                    )}
                                  />
                                </>
                              )}
                            </button>

                            {!isCollapsed && isWarehousesOpen && (
                              <ul className="mt-1 space-y-1 pl-10 pr-2 pb-1">
                                {warehouseSections.map((section) => {
                                  const isSubItemActive =
                                    activeSection === section.id;

                                  return (
                                    <li key={section.id}>
                                      <button
                                        onClick={() => {
                                          onSectionChange(section.id);
                                          setIsMobileOpen(false);
                                        }}
                                        className={cn(
                                          "w-full text-left px-3 py-1.5 rounded-md text-sm transition-all duration-200",
                                          isSubItemActive
                                            ? "bg-primary/15 text-primary font-semibold"
                                            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                                        )}
                                      >
                                        {section.label}
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </li>
                        );
                      }

                      if (item.id === "users") {
                        const isUsersSectionActive = usersSections.some(
                          (section) => section.id === activeSection,
                        );

                        return (
                          <li key={item.id}>
                            <button
                              onClick={() => {
                                if (isCollapsed) {
                                  onSectionChange("customers");
                                  setIsMobileOpen(false);
                                  return;
                                }
                                setIsUsersOpen((prev) => !prev);
                              }}
                              className={cn(
                                "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ease-out",
                                isUsersSectionActive
                                  ? "bg-primary text-primary-foreground shadow-md"
                                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                                isCollapsed && "justify-center px-2",
                              )}
                              title={isCollapsed ? item.label : undefined}
                            >
                              <Icon
                                className={cn(
                                  "flex-shrink-0",
                                  isCollapsed ? "w-5 h-5" : "w-4 h-4",
                                )}
                              />
                              {!isCollapsed && (
                                <>
                                  <span className="font-medium text-sm truncate flex-1 text-left">
                                    {item.label}
                                  </span>
                                  <ChevronDown
                                    className={cn(
                                      "w-4 h-4 transition-transform duration-200",
                                      isUsersOpen && "rotate-180",
                                    )}
                                  />
                                </>
                              )}
                            </button>

                            {!isCollapsed && isUsersOpen && (
                              <ul className="mt-1 space-y-1 pl-10 pr-2 pb-1">
                                {usersSections.map((section) => {
                                  const isSubItemActive =
                                    activeSection === section.id;

                                  return (
                                    <li key={section.id}>
                                      <button
                                        onClick={() => {
                                          onSectionChange(section.id);
                                          setIsMobileOpen(false);
                                        }}
                                        className={cn(
                                          "w-full text-left px-3 py-1.5 rounded-md text-sm transition-all duration-200",
                                          isSubItemActive
                                            ? "bg-primary/15 text-primary font-semibold"
                                            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                                        )}
                                      >
                                        {section.label}
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </li>
                        );
                      }

                      if (item.id === "designs") {
                        const isDesignElementsSectionActive = designElementsSections.some(
                          (section) => section.id === activeSection,
                        );

                        return (
                          <li key={item.id}>
                            <button
                              onClick={() => {
                                if (isCollapsed) {
                                  onSectionChange("designs");
                                  setIsMobileOpen(false);
                                  return;
                                }
                                setIsDesignElementsOpen((prev) => !prev);
                              }}
                              className={cn(
                                "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ease-out",
                                isDesignElementsSectionActive
                                  ? "bg-primary text-primary-foreground shadow-md"
                                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                                isCollapsed && "justify-center px-2",
                              )}
                              title={isCollapsed ? item.label : undefined}
                            >
                              <Icon
                                className={cn(
                                  "flex-shrink-0",
                                  isCollapsed ? "w-5 h-5" : "w-4 h-4",
                                )}
                              />
                              {!isCollapsed && (
                                <>
                                  <span className="font-medium text-sm truncate flex-1 text-left">
                                    {item.label}
                                  </span>
                                  <ChevronDown
                                    className={cn(
                                      "w-4 h-4 transition-transform duration-200",
                                      isDesignElementsOpen && "rotate-180",
                                    )}
                                  />
                                </>
                              )}
                            </button>

                            {!isCollapsed && isDesignElementsOpen && (
                              <ul className="mt-1 space-y-1 pl-10 pr-2 pb-1">
                                {designElementsSections.map((section) => {
                                  const isSubItemActive =
                                    activeSection === section.id;

                                  return (
                                    <li key={section.id}>
                                      <button
                                        onClick={() => {
                                          onSectionChange(section.id);
                                          setIsMobileOpen(false);
                                        }}
                                        className={cn(
                                          "w-full text-left px-3 py-1.5 rounded-md text-sm transition-all duration-200",
                                          isSubItemActive
                                            ? "bg-primary/15 text-primary font-semibold"
                                            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                                        )}
                                      >
                                        {section.label}
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </li>
                        );
                      }

                      return (
                        <li key={item.id}>
                          <button
                            onClick={() => {
                              onSectionChange(item.id);
                              setIsMobileOpen(false);
                            }}
                            className={cn(
                              "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ease-out",
                              isActive
                                ? "bg-primary text-primary-foreground shadow-md"
                                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                              isCollapsed && "justify-center px-2",
                            )}
                            title={isCollapsed ? item.label : undefined}
                          >
                            <Icon
                              className={cn(
                                "flex-shrink-0",
                                isCollapsed ? "w-5 h-5" : "w-4 h-4",
                              )}
                            />
                            {!isCollapsed && (
                              <span className="font-medium text-sm truncate">
                                {item.label}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>

            {/* View Store Button */}
            <div className="mt-4 pt-4 border-t border-border/50">
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ease-out text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  isCollapsed && "justify-center px-2",
                )}
                title={isCollapsed ? "View Store" : undefined}
              >
                <ExternalLink
                  className={cn(
                    "flex-shrink-0",
                    isCollapsed ? "w-5 h-5" : "w-4 h-4",
                  )}
                />
                {!isCollapsed && (
                  <span className="font-medium text-sm truncate">View Store</span>
                )}
              </a>
            </div>

            {/* Logout Button */}
            <div className="pt-2">
              <button
                onClick={handleLogout}
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ease-out text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30",
                  isCollapsed && "justify-center px-2",
                )}
                title={isCollapsed ? "Logout" : undefined}
              >
                <LogOut
                  className={cn(
                    "flex-shrink-0",
                    isCollapsed ? "w-5 h-5" : "w-4 h-4",
                  )}
                />
                {!isCollapsed && (
                  <span className="font-medium text-sm truncate">Logout</span>
                )}
              </button>
            </div>
          </nav>
        </div>
      </aside>
    </>
  );
}
