import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  ShoppingBag,
  Search,
  Moon,
  Sun,
  Trash2,
  X,
  Menu,
  Heart,
  User,
  LogOut,
  ChevronDown,
  Shield,
  Plus,
  Minus,
  Clock,
  Check,
} from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { apiService } from "../services/api";
import type { Category } from "../services/api";
import { getCategoryIcon, sortStorefrontCategories } from "../lib/categoryDisplay";
import { useStorefrontSettings } from "../hooks/useStorefront";
import { useAutoCoupon } from "../hooks/useAutoCoupon";
import boatLogo from "../assets/KST LOGO.png";
import { ScrollArea } from "./ui/scroll-area";
import Avatar from "./Avatar";
import PromoBar from "./PromoBar";
import type { Product } from "../services/api";

interface HeaderProps {
  activeNav?: string;
  onNavigateAttempt?: (targetPath: string, proceed: () => void) => void;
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

const Header: React.FC<HeaderProps> = ({ activeNav, onNavigateAttempt }) => {
  const storefrontSettingsQuery = useStorefrontSettings();
  const siteName =
    storefrontSettingsQuery.data?.site_name?.trim() || "KST Merchandising";
  const siteLogo =
    storefrontSettingsQuery.data?.site_logo_url?.trim() || boatLogo;
  const {
    cartItems,
    selectedCartItemIds,
    removeFromCart,
    updateQuantity,
    toggleCartItemSelection,
    selectAllForCheckout,
    clearCheckoutSelection,
    getSelectedCheckoutTotal,
  } = useCart();
  const { wishlistItems } = useWishlist();
  const { addToast } = useToast();
  const { user, loading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [searchQuery, setSearchQuery] = useState("");
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartState, setCartState] = useState({ visible: false, active: false });
  const [itemsDropdownOpen, setItemsDropdownOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileMenuState, setMobileMenuState] = useState({ visible: false, active: false });
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const [unseenOrdersCount, setUnseenOrdersCount] = useState(0);
  const [unseenDesignsCount, setUnseenDesignsCount] = useState(0);
  const [updatingCartItems, setUpdatingCartItems] = useState<Set<string>>(new Set());
  const [drawerQuantityDrafts, setDrawerQuantityDrafts] = useState<Record<string, string>>({});
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("recentSearches") || "[]");
    } catch {
      return [];
    }
  });
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("theme");
      if (stored) return stored === "dark";
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }
    return false;
  });
  const [scrolled, setScrolled] = useState(false);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const itemsDropdownCloseTimeoutRef = useRef<number | null>(null);
  const savedScrollY = useRef(0);

  useEffect(() => {
    if (mobileSearchOpen) {
      const t = window.setTimeout(() => mobileSearchInputRef.current?.focus(), 80);
      return () => window.clearTimeout(t);
    }
  }, [mobileSearchOpen]);

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  useEffect(() => {
    const syncFromStorage = () => {
      const stored = localStorage.getItem("theme");
      if (stored) setIsDark(stored === "dark");
    };
    window.addEventListener("theme-preference-changed", syncFromStorage);
    return () => window.removeEventListener("theme-preference-changed", syncFromStorage);
  }, []);

  useEffect(() => {
    const loadCategories = async () => {
      try {
        setCategoriesLoading(true);
        const data = await apiService.getCategories();
        setCategories(data);
      } catch (error) {
        console.error("Error loading categories:", error);
      } finally {
        setCategoriesLoading(false);
      }
    };

    loadCategories();
  }, []);

  useEffect(() => {
    const loadProducts = async () => {
      try {
        const products = await apiService.getProducts({ page_size: 100 });
        setAllProducts(products);
      } catch (error) {
        console.error("Error loading products for search:", error);
      }
    };

    loadProducts();
  }, []);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    const uid = user?.uid;
    if (!uid) {
      setUnseenOrdersCount(0);
      setUnseenDesignsCount(0);
      return;
    }

    let cancelled = false;

    const syncUnreadOrders = async () => {
      try {
        const orders = await apiService.getOrders();
        if (cancelled) return;

        const { seenSignatureKey } = getOrderNotificationKeys(uid);

        // Always use signature-based detection to get the true changed count
        const signature = buildOrderSignature(orders);
        const seenSignature = window.localStorage.getItem(seenSignatureKey);
        if (seenSignature === null) {
          window.localStorage.setItem(seenSignatureKey, signature);
          setUnseenOrdersCount(0);
          return;
        }
        if (seenSignature === signature) {
          setUnseenOrdersCount(0);
          return;
        }
        // Count how many individual orders are new or changed
        const seenSet = new Set(seenSignature.split("|"));
        const changedCount = orders.filter((order) => {
          const entry = `${order.id}:${order.status}:${order.created_at || ""}:${order.paid_at || ""}:${order.shipped_at || ""}:${order.delivered_at || ""}`;
          return !seenSet.has(entry);
        }).length;
        setUnseenOrdersCount(changedCount);
      } catch (error) {
        if (!cancelled) {
          console.error("Error checking unread order notifications:", error);
        }
      }
    };

    const syncUnreadDesigns = () => {
      if (cancelled) return;
      const countKey = `designs:unseenCount:${uid}`;
      const { unreadFlagKey } = getDesignNotificationKeys(uid);
      const explicitCount = parseInt(window.localStorage.getItem(countKey) || "0", 10);
      if (explicitCount > 0) {
        setUnseenDesignsCount(explicitCount);
        return;
      }
      setUnseenDesignsCount(window.localStorage.getItem(unreadFlagKey) === "1" ? 1 : 0);
    };

    syncUnreadOrders();
    syncUnreadDesigns();

    const handleWindowFocus = () => {
      syncUnreadOrders();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncUnreadOrders();
      }
    };
    const handleOrdersNotificationUpdated = () => {
      syncUnreadOrders();
    };
    const handleDesignsNotificationUpdated = () => {
      syncUnreadDesigns();
    };

    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener(ORDERS_NOTIFICATION_EVENT, handleOrdersNotificationUpdated);
    window.addEventListener(DESIGNS_NOTIFICATION_EVENT, handleDesignsNotificationUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener(ORDERS_NOTIFICATION_EVENT, handleOrdersNotificationUpdated);
      window.removeEventListener(DESIGNS_NOTIFICATION_EVENT, handleDesignsNotificationUpdated);
    };
  }, [user?.uid, authLoading]);

  const unseenTotal = unseenOrdersCount + unseenDesignsCount;
  const hasUnseenDashboardActivity = unseenTotal > 0;

  useEffect(() => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    setSearchDropdownOpen(false);
  }, [location]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const clickedDesktop = desktopSearchRef.current?.contains(target);
      const clickedMobile = mobileSearchRef.current?.contains(target);

      if (!clickedDesktop && !clickedMobile) {
        setSearchDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (itemsDropdownCloseTimeoutRef.current !== null) {
        window.clearTimeout(itemsDropdownCloseTimeoutRef.current);
      }
    };
  }, []);

  const toggleDarkMode = () => {
    setIsDark(!isDark);
  };

  const runNavigationAction = (targetPath: string, action: () => void) => {
    if (onNavigateAttempt) {
      onNavigateAttempt(targetPath, action);
      return;
    }
    action();
  };

  const guardedNavigate = (targetPath: string) => {
    runNavigationAction(targetPath, () => navigate(targetPath));
  };

  const handleGuardedLinkClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    targetPath: string,
    beforeNavigate?: () => void,
  ) => {
    event.preventDefault();
    runNavigationAction(targetPath, () => {
      beforeNavigate?.();
      navigate(targetPath);
    });
  };

  const openItemsDropdown = () => {
    if (itemsDropdownCloseTimeoutRef.current !== null) {
      window.clearTimeout(itemsDropdownCloseTimeoutRef.current);
      itemsDropdownCloseTimeoutRef.current = null;
    }
    setItemsDropdownOpen(true);
  };

  const scheduleItemsDropdownClose = () => {
    if (itemsDropdownCloseTimeoutRef.current !== null) {
      window.clearTimeout(itemsDropdownCloseTimeoutRef.current);
    }

    itemsDropdownCloseTimeoutRef.current = window.setTimeout(() => {
      setItemsDropdownOpen(false);
      itemsDropdownCloseTimeoutRef.current = null;
    }, 140);
  };

  const toggleCart = () => {
    setCartOpen((prev) => {
      if (!prev) setMobileMenuOpen(false);
      return !prev;
    });
  };

  const closeCart = () => setCartOpen(false);

  useEffect(() => {
    const isLocked = cartOpen || mobileMenuOpen;
    if (isLocked) {
      savedScrollY.current = window.scrollY;
      document.body.style.overflow = "hidden";
      document.body.style.position = "fixed";
      document.body.style.top = `-${savedScrollY.current}px`;
      document.body.style.width = "100%";
    } else {
      document.body.style.overflow = "";
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.width = "";
      window.scrollTo(0, savedScrollY.current);
    }
    return () => {
      document.body.style.overflow = "";
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.width = "";
    };
  }, [cartOpen, mobileMenuOpen]);

  const saveRecentSearch = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setRecentSearches((prev) => {
      const updated = [trimmed, ...prev.filter((s) => s.toLowerCase() !== trimmed.toLowerCase())].slice(0, 10);
      localStorage.setItem("recentSearches", JSON.stringify(updated));
      return updated;
    });
  };

  const removeRecentSearch = (query: string) => {
    setRecentSearches((prev) => {
      const updated = prev.filter((s) => s !== query);
      localStorage.setItem("recentSearches", JSON.stringify(updated));
      return updated;
    });
  };

  const clearAllRecentSearches = () => {
    setRecentSearches([]);
    localStorage.removeItem("recentSearches");
  };

  const handleRecentSearchSelect = (query: string, beforeNavigate?: () => void) => {
    const targetPath = `/search?q=${encodeURIComponent(query)}`;
    runNavigationAction(targetPath, () => {
      beforeNavigate?.();
      setSearchQuery(query);
      setSearchDropdownOpen(false);
      navigate(targetPath);
    });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    saveRecentSearch(query);
    const targetPath = `/search?q=${encodeURIComponent(query)}`;
    runNavigationAction(targetPath, () => {
      setSearchDropdownOpen(false);
      navigate(targetPath);
    });
  };

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();

  const searchSuggestions = useMemo(() => {
    if (!normalizedSearchQuery) {
      return [];
    }

    return allProducts
      .filter((product) =>
      product.name.toLowerCase().startsWith(normalizedSearchQuery),
      )
      .slice(0, 8);
  }, [allProducts, normalizedSearchQuery]);

  const handleSearchInputChange = (value: string) => {
    setSearchQuery(value);
    setShowAllRecent(false);
    setSearchDropdownOpen(value.trim().length > 0 || recentSearches.length > 0);
  };

  const handleSuggestionSelect = (
    product: Product,
    beforeNavigate?: () => void,
  ) => {
    const targetPath = product.slug
      ? `/product/${product.slug}`
      : `/search?q=${encodeURIComponent(product.name)}`;

    saveRecentSearch(product.name);
    runNavigationAction(targetPath, () => {
      beforeNavigate?.();
      setSearchQuery(product.name);
      setSearchDropdownOpen(false);
      navigate(targetPath);
    });
  };

  const performLogout = async () => {
    try {
      await signOut();
      setUserMenuOpen(false);
      addToast("Logged out successfully", "success", 3000, "You have been signed out of your account.");
      navigate("/");
    } catch {
      addToast("Failed to logout", "error");
    }
  };

  const handleLogout = () => {
    runNavigationAction("/logout", () => {
      void performLogout();
    });
  };

  const handleQuickUpdateQuantity = async (id: string, nextQuantity: number) => {
    setUpdatingCartItems((prev) => new Set(prev).add(id));
    try {
      await updateQuantity(id, nextQuantity);
    } catch {
      addToast("Failed to update quantity", "error", 3000, "Please try again.");
    } finally {
      setUpdatingCartItems((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const getDrawerMaxAllowedQuantity = (
    availableStock?: number,
    isPreorder?: boolean,
  ) =>
    isPreorder
      ? Number.MAX_SAFE_INTEGER
      : typeof availableStock === "number"
        ? Math.max(1, availableStock)
        : Number.MAX_SAFE_INTEGER;

  const clearDrawerQuantityDraft = (id: string) => {
    setDrawerQuantityDrafts((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleDrawerQuantityDraftChange = (id: string, rawValue: string) => {
    if (!/^\d*$/.test(rawValue)) return;

    setDrawerQuantityDrafts((prev) => ({
      ...prev,
      [id]: rawValue,
    }));
  };

  const commitDrawerQuantityDraft = async (
    id: string,
    currentQuantity: number,
    availableStock?: number,
    isAvailable?: boolean,
    isPreorder?: boolean,
  ) => {
    if (isAvailable === false && !isPreorder) {
      clearDrawerQuantityDraft(id);
      return;
    }

    const draft = drawerQuantityDrafts[id];
    if (draft === undefined) return;

    if (draft.trim() === "") {
      clearDrawerQuantityDraft(id);
      return;
    }

    const parsed = Number.parseInt(draft, 10);
    if (Number.isNaN(parsed)) {
      clearDrawerQuantityDraft(id);
      return;
    }

    const clamped = Math.min(
      Math.max(parsed, 1),
      getDrawerMaxAllowedQuantity(availableStock, isPreorder),
    );

    clearDrawerQuantityDraft(id);

    if (clamped !== currentQuantity) {
      await handleQuickUpdateQuantity(id, clamped);
    }
  };

  const isDrawerItemCheckoutEligible = (item: (typeof cartItems)[number]) =>
    item.isPreorder ||
    !(
      item.isAvailable === false ||
      (typeof item.availableStock === "number" && item.quantity > item.availableStock)
    );

  const checkoutEligibleItems = cartItems.filter(isDrawerItemCheckoutEligible);
  const selectedEligibleItems = checkoutEligibleItems.filter((item) =>
    selectedCartItemIds.has(item.id),
  );
  const selectedCount = selectedEligibleItems.length;
  const selectedSubtotal = getSelectedCheckoutTotal();
  const unavailableCount = cartItems.length - checkoutEligibleItems.length;

  // Quote the same voucher checkout will apply, so the drawer total does not
  // read higher than what the customer ends up paying.
  const selectedBackendIds = selectedEligibleItems
    .map((item) => item.backendId)
    .filter((id): id is number => typeof id === "number");
  const { data: drawerCoupon } = useAutoCoupon(selectedBackendIds, cartOpen);
  const drawerDiscount = drawerCoupon?.discount_amount ?? 0;

  const handleDrawerCheckoutClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();

    if (selectedCount > 0) {
      runNavigationAction("/checkout", () => {
        closeCart();
        navigate("/checkout");
      });
      return;
    }

    addToast("Select at least one checkout-eligible item", "info");
  };

  const navCategories = sortStorefrontCategories(categories);

  const productMegaMenuColumns = useMemo(() => {
    if (navCategories.length === 0) {
      return [] as Category[][];
    }

    const columnCount = 3;
    const columnSize = Math.ceil(navCategories.length / columnCount);
    return Array.from({ length: columnCount }, (_, index) =>
      navCategories.slice(index * columnSize, (index + 1) * columnSize),
    ).filter((column) => column.length > 0);
  }, [navCategories]);

  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout>;
    if (cartOpen) {
      setCartState({ visible: true, active: false });
      timerId = setTimeout(() => {
        setCartState({ visible: true, active: true });
      }, 20);
    } else {
      setCartState((prev) => prev.visible ? { visible: true, active: false } : prev);
      timerId = setTimeout(() => {
        setCartState({ visible: false, active: false });
      }, 200);
    }
    return () => clearTimeout(timerId);
  }, [cartOpen]);

  useEffect(() => {
    let timerId: ReturnType<typeof setTimeout>;
    if (mobileMenuOpen) {
      setMobileMenuState({ visible: true, active: false });
      timerId = setTimeout(() => {
        setMobileMenuState({ visible: true, active: true });
      }, 20);
    } else {
      setMobileMenuState((prev) => prev.visible ? { visible: true, active: false } : prev);
      timerId = setTimeout(() => {
        setMobileMenuState({ visible: false, active: false });
      }, 200);
    }
    return () => clearTimeout(timerId);
  }, [mobileMenuOpen]);

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md border-b transition-all duration-300 ${scrolled ? "border-border/60 shadow-sm" : "border-transparent"}`}
      >
      <div className="px-4 md:px-10 py-3 flex items-center justify-between max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-8">
          {/* Logo */}
          <Link
            to="/"
            className="flex items-center gap-2 md:gap-4 shrink-0"
            onClick={(event) => {
              event.preventDefault();
              guardedNavigate("/");
            }}
          >
            <img
              src={siteLogo}
              alt={`${siteName} logo`}
              className="h-12 w-12 shrink-0 object-contain"
            />
            <h2 className="hidden md:block text-sm sm:text-lg md:text-xl font-bold tracking-tight">
              {siteName}
            </h2>
          </Link>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-8">
            <div
              className="static"
              onMouseEnter={openItemsDropdown}
              onMouseLeave={scheduleItemsDropdownClose}
            >
              <button className="relative flex items-center gap-1 text-sm font-medium text-foreground transition-colors">
                Products
                <span
                  className={`pointer-events-none absolute -bottom-1 left-0 h-[1.5px] bg-foreground transition-all duration-300 ${
                    itemsDropdownOpen ? "w-[58px]" : "w-0"
                  }`}
                  aria-hidden="true"
                />
                <ChevronDown
                  className={`size-3.5 transition-transform duration-200 ${itemsDropdownOpen ? "rotate-180" : ""}`}
                />
              </button>

              <div
                className={`absolute left-0 top-full z-40 w-screen transition-all duration-300 ${
                  itemsDropdownOpen
                    ? "pointer-events-auto translate-y-0 opacity-100"
                    : "pointer-events-none -translate-y-1 opacity-0"
                }`}
                onMouseEnter={openItemsDropdown}
                onMouseLeave={scheduleItemsDropdownClose}
              >
                <div className="mx-auto w-full max-w-[90rem] px-4 md:px-10 py-5">
                  <div className="rounded-lg border border-border bg-background p-6 text-foreground shadow-[0_4px_6px_-1px_rgba(0,0,0,0.07),0_16px_40px_-4px_rgba(0,0,0,0.12)] dark:shadow-[0_4px_6px_-1px_rgba(255,255,255,0.08),0_16px_40px_-4px_rgba(255,255,255,0.12)]">
                    <div className="grid grid-cols-4 gap-8">
                      <div className="border-r border-border pr-6">
                        <p className="text-lg font-semibold tracking-tight">New & Trending</p>
                        <div className="mt-4 space-y-2.5">
                          <Link
                            to="/category/all?sort=popular"
                            className="block text-muted-foreground transition-colors hover:text-foreground"
                            onClick={(event) =>
                              handleGuardedLinkClick(event, "/category/all?sort=popular")
                            }
                          >
                            Most Popular
                          </Link>
                          <Link
                            to="/category/all?sort=newest"
                            className="block text-muted-foreground transition-colors hover:text-foreground"
                            onClick={(event) =>
                              handleGuardedLinkClick(event, "/category/all?sort=newest")
                            }
                          >
                            New Arrivals
                          </Link>
                          <Link
                            to="/category/all"
                            className="block text-muted-foreground transition-colors hover:text-foreground"
                            onClick={(event) =>
                              handleGuardedLinkClick(event, "/category/all")
                            }
                          >
                            All Products
                          </Link>
                        </div>
                      </div>

                      {categoriesLoading || categories.length === 0 ? (
                        [1, 2, 3].map((col) => (
                          <div key={`skeleton-col-${col}`} className="space-y-4">
                            <p className="text-lg font-semibold tracking-tight">{col === 1 ? "Product Categories" : "\u00a0"}</p>
                            <div className="mt-4 space-y-3 animate-pulse">
                              {[1, 2, 3, 4].map((row) => (
                                <div key={row} className="h-4 w-24 rounded bg-muted/50" />
                              ))}
                            </div>
                          </div>
                        ))
                      ) : (
                        productMegaMenuColumns.map((column, columnIndex) => (
                          <div key={`products-column-${columnIndex}`}>
                            <p className="text-lg font-semibold tracking-tight">{columnIndex === 0 ? "Product Categories" : "\u00a0"}</p>
                            <div className="mt-4 space-y-2.5">
                              {column.map((cat) => (
                                <Link
                                  key={cat.slug}
                                  to={`/category/${cat.slug}`}
                                  className={`flex items-center gap-2.5 transition-colors ${
                                    activeNav === cat.slug
                                      ? "text-primary"
                                      : "text-muted-foreground hover:text-foreground"
                                  }`}
                                  onClick={(event) =>
                                    handleGuardedLinkClick(event, `/category/${cat.slug}`)
                                  }
                                >
                                  <img
                                    src={getCategoryIcon(cat)}
                                    alt={`${cat.name} icon`}
                                    className="size-4 rounded object-contain dark:invert"
                                    loading="lazy"
                                  />
                                  <span>{cat.name}</span>
                                </Link>
                              ))}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                  </div>
                </div>
              </div>
            </div>
            <Link
              to="/design"
              className="text-sm font-medium text-foreground hover:text-primary transition-colors"
              onClick={(event) => handleGuardedLinkClick(event, "/design")}
            >
              Design Your Own
            </Link>
          </nav>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 md:gap-3 shrink-0">
          {/* Search icon (mobile/tablet) */}
          <button
            className="lg:hidden flex items-center justify-center size-10 rounded-full bg-muted hover:bg-muted/80 transition-all hover:scale-105"
            onClick={() => setMobileSearchOpen(true)}
            aria-label="Search products"
            title="Search products"
          >
            <Search className="size-5" />
          </button>

          {/* Search bar (desktop) */}
          <div ref={desktopSearchRef} className="hidden lg:block relative w-64">
            <form
              onSubmit={handleSearch}
              className="flex w-full items-center bg-white dark:bg-zinc-900 rounded-full h-10 px-3 border border-zinc-300 dark:border-zinc-700 focus-within:border-zinc-900 dark:focus-within:border-zinc-300 focus-within:ring-2 focus-within:ring-zinc-900/10 dark:focus-within:ring-zinc-300/10 shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-all"
            >
              <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                onFocus={() => {
                  if (searchQuery.trim() || recentSearches.length > 0) setSearchDropdownOpen(true);
                }}
                className="w-full bg-transparent border-none focus:ring-0 focus:outline-none text-sm text-foreground placeholder:text-muted-foreground ml-2"
                placeholder="Search products..."
              />
            </form>

            {searchDropdownOpen && (normalizedSearchQuery || recentSearches.length > 0) && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-card border border-border rounded-2xl shadow-xl overflow-hidden z-50">
                {normalizedSearchQuery ? (
                  searchSuggestions.length > 0 ? (
                    <div className="py-2">
                      {searchSuggestions.map((product) => (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => handleSuggestionSelect(product)}
                          className="w-full px-4 py-3 text-left hover:bg-muted transition-colors flex items-center gap-3"
                        >
                          <div className="size-10 rounded-lg overflow-hidden bg-muted flex items-center justify-center shrink-0">
                            {product.image ? (
                              <img
                                src={product.image}
                                alt={product.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-sm font-bold text-primary">
                                {product.name.charAt(0).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">
                              {product.name}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="px-4 py-3 text-sm text-muted-foreground">
                      No products found for "{searchQuery.trim()}".
                    </div>
                  )
                ) : (
                  <div className="py-2">
                    <div className="flex items-center justify-between px-4 py-2">
                      <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Recent Searches</span>
                      <button
                        type="button"
                        onClick={clearAllRecentSearches}
                        className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                      >
                        Clear all
                      </button>
                    </div>
                    {(showAllRecent ? recentSearches : recentSearches.slice(0, 3)).map((term) => (
                      <div key={term} className="flex items-center gap-2 hover:bg-muted transition-colors group px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleRecentSearchSelect(term)}
                          className="flex items-center gap-3 flex-1 min-w-0 text-left"
                        >
                          <Clock className="size-4 text-muted-foreground shrink-0" />
                          <span className="text-sm text-foreground truncate">{term}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRecentSearch(term)}
                          className="opacity-0 group-hover:opacity-100 p-0.5 rounded-full hover:bg-muted-foreground/20 transition-all shrink-0"
                          aria-label={`Remove "${term}" from recent searches`}
                        >
                          <X className="size-3 text-muted-foreground" />
                        </button>
                      </div>
                    ))}
                    {!showAllRecent && recentSearches.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setShowAllRecent(true)}
                        className="w-full px-4 py-2.5 text-sm text-primary hover:bg-muted transition-colors font-medium text-center"
                      >
                        See all ({recentSearches.length})
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Dark Mode Toggle */}
          <button
            onClick={toggleDarkMode}
            className="flex items-center justify-center size-10 rounded-full bg-card hover:bg-primary/10 transition-all border border-border hover:border-primary hover:scale-105"
            aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
            title={`Switch to ${isDark ? "light" : "dark"} mode`}
          >
            {isDark ? (
              <Sun className="size-5 text-amber-500" />
            ) : (
              <Moon className="size-5 text-slate-700" />
            )}
          </button>

          {/* Cart */}
          <button
            className="relative flex items-center justify-center size-10 rounded-full bg-card hover:bg-accent transition-all hover:scale-105"
            onClick={toggleCart}
            aria-label={`Open cart (${cartItems.length} items)`}
            title={`${cartItems.length} items in cart`}
          >
            <ShoppingBag className="size-5" />
            {cartItems.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 bg-primary text-primary-foreground rounded-full border-2 border-background text-[10px] font-bold flex items-center justify-center">
                {cartItems.length > 9 ? "9+" : cartItems.length}
              </span>
            )}
          </button>

          {/* Wishlist */}
          <Link
            to="/wishlist"
            className="relative flex items-center justify-center size-10 rounded-full bg-card hover:bg-accent transition-all hover:scale-105"
            aria-label={`View wishlist (${wishlistItems.length} items)`}
            title={`${wishlistItems.length} items in wishlist`}
            onClick={(event) => {
              event.preventDefault();
              guardedNavigate("/wishlist");
            }}
          >
            <Heart className="size-5" />
            {wishlistItems.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 bg-red-500 text-white rounded-full border-2 border-background text-[10px] font-bold flex items-center justify-center">
                {wishlistItems.length > 9 ? "9+" : wishlistItems.length}
              </span>
            )}
          </Link>

          {/* User Menu / Login Button */}
          <div className="hidden sm:block relative">
            {authLoading ? (
              <div className="h-10 px-5 flex items-center justify-center rounded-full bg-card">
                <div className="size-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : user ? (
              <>
                <button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="h-10 px-4 flex items-center gap-2 rounded-full bg-card hover:bg-primary/10 transition-all border border-border hover:border-primary/50"
                >
                  <div className="size-6 rounded-full overflow-hidden ring-1 ring-border/50">
                    <Avatar src={user.photoURL} name={user.displayName || user.email?.split("@")[0] || "User"} size="size-6" />
                  </div>
                  <span className="text-sm font-medium max-w-[100px] truncate ml-2">
                    {user.displayName || user.email?.split("@")[0] || "User"}
                  </span>
                  <ChevronDown className="size-4" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-52 bg-card border border-border rounded-xl shadow-xl p-1.5 z-50">
                    <Link
                      to="/dashboard"
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted transition-colors"
                      onClick={(event) => {
                        event.preventDefault();
                        runNavigationAction("/dashboard?tab=orders", () => {
                          setUserMenuOpen(false);
                          navigate("/dashboard?tab=orders");
                        });
                      }}
                    >
                      <User className="size-4" />
                      <span className="text-sm font-medium">Dashboard</span>
                      {hasUnseenDashboardActivity && (
                        <span className="ml-auto size-2 rounded-full bg-red-500" />
                      )}
                    </Link>
                    {user.isAdmin && (
                    <Link
                      to="/admin"
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted transition-colors"
                      onClick={(event) => {
                        event.preventDefault();
                        runNavigationAction("/admin", () => {
                          setUserMenuOpen(false);
                          navigate("/admin");
                        });
                      }}
                    >
                      <Shield className="size-4" />
                      <span className="text-sm font-medium">Admin Panel</span>
                    </Link>
                    )}
                    <div className="my-1.5 border-t border-border" />
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors text-red-600 dark:text-red-400"
                    >
                      <LogOut className="size-4" />
                      <span className="text-sm font-medium">Logout</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <Link
                to="/login"
                className="flex h-10 px-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-bold hover:brightness-95 transition-all"
              >
                Log In
              </Link>
            )}
          </div>

          {/* Mobile Menu */}
          <button
            onClick={() => { setMobileMenuOpen(!mobileMenuOpen); if (!mobileMenuOpen) setCartOpen(false); }}
            className="relative md:hidden flex items-center justify-center size-10 rounded-full bg-card hover:bg-primary/10 transition-all"
            aria-label="Toggle mobile menu"
            title="Toggle menu"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
            {!mobileMenuOpen && hasUnseenDashboardActivity && (
              <span className="absolute -top-1 -right-1 size-5 bg-red-500 text-white rounded-full border-2 border-background text-xs font-bold flex items-center justify-center">
                {unseenTotal > 9 ? "9+" : unseenTotal}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuState.visible && (
        <div
          className={`md:hidden fixed inset-x-0 top-[72px] h-[calc(100dvh-72px)] z-[60] flex justify-end transition-opacity duration-200 ease-in-out ${
            mobileMenuState.active ? "opacity-100" : "opacity-0"
          } bg-black/30`}
          onClick={() => setMobileMenuOpen(false)}
        >
        <div
          className={`w-full max-w-sm h-full bg-background border-l border-border shadow-2xl flex flex-col overflow-y-auto overscroll-contain transform transition-transform duration-200 ease-in-out ${
            mobileMenuState.active ? "translate-x-0" : "translate-x-full"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-4 py-4 space-y-4">

            {/* Mobile Actions */}
            <div className="pt-1">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-4 mb-2">Account</p>
            <div className="flex flex-wrap gap-2">
              {authLoading ? (
                <div className="flex-1 h-9 px-4 flex items-center justify-center rounded-full bg-card">
                  <div className="size-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                </div>
              ) : user ? (
                <>
                  <Link
                    to="/dashboard"
                    className="relative flex-1 h-9 px-4 flex items-center justify-center gap-2 rounded-full bg-card border border-border text-sm font-medium hover:bg-primary/10 transition-colors"
                    onClick={(event) => {
                      event.preventDefault();
                      runNavigationAction("/dashboard?tab=orders", () => {
                        setMobileMenuOpen(false);
                        navigate("/dashboard?tab=orders");
                      });
                    }}
                  >
                    <User className="size-4" />
                    Dashboard
                    {hasUnseenDashboardActivity && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold border-2 border-background px-0.5 leading-none">
                        {unseenTotal > 9 ? "9+" : unseenTotal}
                      </span>
                    )}
                  </Link>
                  {user.isAdmin && (
                  <Link
                    to="/admin"
                    className="flex-1 h-9 px-4 flex items-center justify-center gap-2 rounded-full bg-card border border-border text-sm font-medium hover:bg-primary/10 transition-colors"
                    onClick={(event) => {
                      event.preventDefault();
                      runNavigationAction("/admin", () => {
                        setMobileMenuOpen(false);
                        navigate("/admin");
                      });
                    }}
                  >
                    <Shield className="size-4" />
                    Admin
                  </Link>
                  )}
                  <button
                    onClick={handleLogout}
                    className="flex-1 h-9 px-4 flex items-center justify-center gap-2 rounded-full bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-sm font-medium hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors"
                  >
                    <LogOut className="size-4" />
                    Logout
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  className="flex-1 h-9 px-4 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-bold hover:brightness-95 transition-all"
                >
                  Log In
                </Link>
              )}
            </div>
            </div>

            {/* Mobile Nav Links */}
            <div className="border-t border-border pt-3">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-4 mb-2">Browse</p>
              <nav className="space-y-1">
                <Link
                  to="/category/all"
                  className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-foreground hover:bg-primary/10 transition-colors text-sm font-medium"
                  onClick={(event) =>
                    handleGuardedLinkClick(event, "/category/all", () => {
                      setMobileMenuOpen(false);
                    })
                  }
                >
                  All Products
                </Link>
                {categoriesLoading || categories.length === 0 ? (
                  [1, 2, 3, 4, 5].map((i) => (
                    <div key={`mob-skel-${i}`} className="flex items-center gap-3 px-4 py-2.5 animate-pulse">
                      <div className="size-4 rounded bg-muted/50" />
                      <div className="h-4 w-24 rounded bg-muted/50" />
                    </div>
                  ))
                ) : (
                  navCategories.map((category) => (
                    <Link
                      key={category.slug}
                      to={`/category/${category.slug}`}
                      className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-foreground hover:bg-primary/10 transition-colors text-sm font-medium"
                      onClick={(event) =>
                        handleGuardedLinkClick(event, `/category/${category.slug}`, () => {
                          setMobileMenuOpen(false);
                        })
                      }
                    >
                      <img
                        src={getCategoryIcon(category)}
                        alt=""
                        className="size-4 rounded object-contain dark:invert"
                        loading="lazy"
                    />
                    {category.name}
                  </Link>
                )))
              }
              </nav>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* Cart Sidebar */}
      {cartState.visible && (
        <div
          className={`fixed inset-x-0 top-[72px] h-[calc(100dvh-72px)] z-[60] flex justify-end transition-opacity duration-200 ease-in-out ${
            cartState.active ? "opacity-100" : "opacity-0"
          } bg-black/30`}
          onClick={closeCart}
        >
          <div
            className={`w-full max-w-sm h-full bg-background border-l border-border shadow-2xl flex flex-col transform transition-transform duration-200 ease-in-out ${
              cartState.active ? "translate-x-0" : "translate-x-full"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div>
                <p className="text-sm text-muted-foreground">Your Cart</p>
                <h3 className="text-lg font-semibold text-foreground">
                  {cartItems.length} {cartItems.length === 1 ? "item" : "items"}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {selectedCount} selected for checkout
                </p>
              </div>
              <button
                onClick={closeCart}
                className="flex items-center justify-center size-10 rounded-full hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                aria-label="Close cart"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cartItems.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6">
                <div className="size-16 rounded-full bg-muted/50 flex items-center justify-center">
                  <ShoppingBag className="size-7 text-muted-foreground" />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-foreground mb-1">
                    Your cart is empty
                  </p>
                  <p className="text-muted-foreground text-sm">
                    Start adding items to see them here
                  </p>
                </div>
                <Link
                  to="/category/all"
                  onClick={(event) =>
                    handleGuardedLinkClick(event, "/category/all", closeCart)
                  }
                  className="h-9 px-5 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:brightness-95 transition-all"
                >
                  Browse Products
                </Link>
              </div>
            ) : (
              <>
                <ScrollArea className="flex-1">
                  <div className="px-5 py-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <button
                        onClick={selectAllForCheckout}
                        className="font-medium text-primary hover:underline"
                      >
                        Select all eligible
                      </button>
                      <button
                        onClick={clearCheckoutSelection}
                        className="font-medium text-muted-foreground hover:underline"
                      >
                        Clear selection
                      </button>
                    </div>

                    {cartItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border border-border bg-card/60 px-3 py-3 hover:border-primary/30 transition-colors"
                    >
                      <button
                        onClick={() => toggleCartItemSelection(item.id)}
                        className="self-start mt-1 disabled:opacity-50"
                        disabled={!isDrawerItemCheckoutEligible(item)}
                        aria-label={`Select ${item.name} for checkout`}
                      >
                        {selectedCartItemIds.has(item.id) ? (
                          <div className="flex items-center justify-center w-[1.125rem] h-[1.125rem] rounded bg-primary text-primary-foreground shadow-sm">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </div>
                        ) : (
                          <div className="flex items-center justify-center w-[1.125rem] h-[1.125rem] rounded border-2 border-muted-foreground/40 text-transparent transition-colors hover:border-primary/60">
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </button>

                      {/* Product Image */}
                      <div className="size-14 md:size-16 rounded-lg border border-border bg-muted overflow-hidden flex-shrink-0">
                        {item.designPreviewUrl || item.image ? (
                          <img
                            src={item.designPreviewUrl || item.image}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <span className="text-xl font-bold text-muted-foreground/30">
                              {item.name.charAt(0)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {item.name}
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {item.variant && (
                            <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {item.variant}
                            </span>
                          )}

                          {item.isPersonalized ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-900/30 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                              ✦ Personalized
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                              Default
                            </span>
                          )}
                          {item.isPreorder && (
                            <span className="inline-flex items-center rounded-full bg-amber-100 dark:bg-amber-900/30 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                              Pre-order
                            </span>
                          )}
                        </div>

                        {item.designName && (
                          <p className="text-[11px] text-muted-foreground mt-1 truncate">
                            Design: {item.designName}
                          </p>
                        )}

                        <div className="mt-1 flex items-center gap-2">
                          <button
                            onClick={() =>
                              handleQuickUpdateQuantity(item.id, item.quantity - 1)
                            }
                            disabled={
                              item.quantity <= 1 ||
                              updatingCartItems.has(item.id) ||
                              (item.isAvailable === false && !item.isPreorder)
                            }
                            className="size-6 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            aria-label={`Decrease ${item.name} quantity`}
                          >
                            <Minus className="w-3 h-3 mx-auto" />
                          </button>

                          <input
                            type="number"
                            min={1}
                            max={
                              !item.isPreorder && typeof item.availableStock === "number"
                                ? Math.max(1, item.availableStock)
                                : undefined
                            }
                            value={drawerQuantityDrafts[item.id] ?? String(item.quantity)}
                            disabled={
                              updatingCartItems.has(item.id) ||
                              (item.isAvailable === false && !item.isPreorder)
                            }
                            onChange={(e) =>
                              handleDrawerQuantityDraftChange(item.id, e.target.value)
                            }
                            onBlur={() => {
                              void commitDrawerQuantityDraft(
                                item.id,
                                item.quantity,
                                item.availableStock,
                                item.isAvailable,
                                item.isPreorder,
                              );
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.currentTarget.blur();
                              }

                              if (e.key === "Escape") {
                                clearDrawerQuantityDraft(item.id);
                                e.currentTarget.blur();
                              }
                            }}
                            aria-label={`Quantity for ${item.name}`}
                            title="Quantity"
                            className="h-6 w-14 rounded-full border border-border bg-transparent px-1 text-center text-xs font-medium text-foreground [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/60 disabled:opacity-40 disabled:cursor-not-allowed"
                          />

                          <button
                            onClick={() =>
                              handleQuickUpdateQuantity(item.id, item.quantity + 1)
                            }
                            disabled={
                              updatingCartItems.has(item.id) ||
                              (item.isAvailable === false && !item.isPreorder) ||
                              (!item.isPreorder &&
                                typeof item.availableStock === "number" &&
                                item.quantity >= item.availableStock)
                            }
                            className="size-6 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            aria-label={`Increase ${item.name} quantity`}
                          >
                            <Plus className="w-3 h-3 mx-auto" />
                          </button>
                        </div>

                        {item.isPreorder ? (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                            {item.preorderMessage || "Pre-order item"}
                          </p>
                        ) : (
                          (item.isAvailable === false ||
                            (typeof item.availableStock === "number" &&
                              item.quantity > item.availableStock)) && (
                            <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                              {item.isAvailable === false
                                ? "Out of stock"
                                : `Only ${item.availableStock} left`}
                            </p>
                          )
                        )}
                      </div>
                      <p className="text-sm font-semibold text-foreground whitespace-nowrap">
                        ₱{(item.price * item.quantity).toFixed(2)}
                      </p>
                      <button
                        onClick={() => {
                          removeFromCart(item.id);
                          addToast("Item removed from cart", "info", 3000, "The item has been removed from your cart.");
                        }}
                        className="text-muted-foreground hover:text-red-500 transition-colors p-1 flex-shrink-0"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  </div>
                </ScrollArea>

                <div className="px-5 py-4 border-t border-border space-y-3">
                  <div className="flex items-center justify-between text-sm text-foreground">
                    <span>Selected Subtotal</span>
                    <span className={drawerDiscount > 0 ? "font-medium" : "font-bold text-base"}>
                      ₱{selectedSubtotal.toFixed(2)}
                    </span>
                  </div>
                  {drawerDiscount > 0 && (
                    <>
                      <div className="flex items-start justify-between gap-3 text-sm">
                        <span className="text-muted-foreground">
                          Voucher
                          {drawerCoupon ? (
                            <span className="ml-1 font-mono text-xs">{drawerCoupon.code}</span>
                          ) : null}
                          <span className="block text-xs opacity-75">applied at checkout</span>
                        </span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          −₱{drawerDiscount.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-t border-border pt-2 text-sm text-foreground">
                        <span className="font-semibold">Estimated Total</span>
                        <span className="text-base font-bold">
                          ₱{Math.max(selectedSubtotal - drawerDiscount, 0).toFixed(2)}
                        </span>
                      </div>
                    </>
                  )}
                  {unavailableCount > 0 && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      {unavailableCount} unavailable item(s) are excluded from checkout subtotal.
                    </p>
                  )}
                  {selectedCount === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Select at least one eligible item to proceed to checkout.
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to="/cart"
                      className="h-10 rounded-full border-2 border-border text-center text-sm font-semibold text-foreground flex items-center justify-center gap-2 hover:border-primary hover:bg-primary/5 transition-all"
                      onClick={(event) =>
                        handleGuardedLinkClick(event, "/cart", closeCart)
                      }
                    >
                      <ShoppingBag className="w-4 h-4" />
                      View Cart
                    </Link>
                    <Link
                      to="/checkout"
                      className={`h-10 rounded-full text-sm font-bold transition-all flex items-center justify-center ${
                        selectedCount > 0
                          ? "bg-primary text-primary-foreground hover:brightness-95 hover:scale-105"
                          : "bg-muted text-muted-foreground cursor-not-allowed"
                      }`}
                      onClick={handleDrawerCheckoutClick}
                    >
                      Checkout
                    </Link>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </header>
    <div className="h-[72px] md:h-[80px]" aria-hidden="true" />
    {/* In normal flow below the fixed header, so it never fights the
        top-[72px] offsets the menus rely on. Renders nothing when no promo
        is live. */}
    <PromoBar />

    {/* Mobile Search Overlay */}
    {mobileSearchOpen && (
      <div className="lg:hidden fixed inset-0 z-[60] bg-background flex flex-col animate-in fade-in duration-150">
        {/* Search bar row */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-background">
          <button
            onClick={() => {
              setMobileSearchOpen(false);
              setSearchQuery("");
              setSearchDropdownOpen(false);
            }}
            className="flex items-center justify-center size-10 rounded-full hover:bg-muted transition-colors shrink-0"
            aria-label="Close search"
          >
            <X className="size-5" />
          </button>
          <form
            onSubmit={(e) => {
              handleSearch(e);
              setMobileSearchOpen(false);
            }}
            className="flex-1 flex items-center bg-white dark:bg-zinc-900 rounded-full h-10 px-4 gap-2 border border-zinc-300 dark:border-zinc-700 focus-within:border-zinc-900 dark:focus-within:border-zinc-300 focus-within:ring-2 focus-within:ring-zinc-900/10 dark:focus-within:ring-zinc-300/10 shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-all"
          >
            <Search className="size-4 text-muted-foreground shrink-0" />
            <input
              ref={mobileSearchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchInputChange(e.target.value)}
              placeholder="Search products..."
              className="flex-1 bg-transparent border-none focus:ring-0 focus:outline-none text-sm text-foreground placeholder:text-muted-foreground"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => { setSearchQuery(""); setSearchDropdownOpen(false); }}
                className="shrink-0"
              >
                <X className="size-4 text-muted-foreground" />
              </button>
            )}
          </form>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto">
          {searchQuery.trim() ? (
            searchSuggestions.length > 0 ? (
              <div className="py-2">
                {searchSuggestions.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => {
                      handleSuggestionSelect(product);
                      setMobileSearchOpen(false);
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-muted transition-colors flex items-center gap-3"
                  >
                    <div className="size-11 rounded-xl overflow-hidden bg-muted flex items-center justify-center shrink-0">
                      {product.image ? (
                        <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-sm font-bold text-primary">{product.name.charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-foreground truncate">{product.name}</p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="px-4 py-6 text-sm text-muted-foreground text-center">
                No products found for &quot;{searchQuery.trim()}&quot;.
              </div>
            )
          ) : recentSearches.length > 0 ? (
            <div className="py-2">
              <div className="flex items-center justify-between px-4 py-2">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Recent Searches</span>
                <button
                  type="button"
                  onClick={clearAllRecentSearches}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  Clear all
                </button>
              </div>
              {(showAllRecent ? recentSearches : recentSearches.slice(0, 3)).map((term) => (
                <div key={term} className="flex items-center gap-2 hover:bg-muted transition-colors group px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleRecentSearchSelect(term, () => setMobileSearchOpen(false))}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    <Clock className="size-4 text-muted-foreground shrink-0" />
                    <span className="text-sm text-foreground truncate">{term}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRecentSearch(term)}
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded-full hover:bg-muted-foreground/20 transition-all shrink-0"
                    aria-label={`Remove "${term}" from recent searches`}
                  >
                    <X className="size-3 text-muted-foreground" />
                  </button>
                </div>
              ))}
              {!showAllRecent && recentSearches.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllRecent(true)}
                  className="w-full px-4 py-2.5 text-sm text-primary hover:bg-muted transition-colors font-medium text-center"
                >
                  See all ({recentSearches.length})
                </button>
              )}
            </div>
          ) : (
            <div className="px-4 py-6 text-sm text-muted-foreground text-center">
              Start typing to search products…
            </div>
          )}
        </div>
      </div>
    )}
    </>
  );
};

export default Header;
