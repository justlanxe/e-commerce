import React, { useState, useEffect } from "react";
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
} from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import boatLogo from "../assets/KST LOGO.png";

interface HeaderProps {
  activeNav?: string;
}

const Header: React.FC<HeaderProps> = ({ activeNav }) => {
  const { cartItems, removeFromCart } = useCart();
  const { wishlistItems } = useWishlist();
  const { addToast } = useToast();
  const { user, loading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [searchQuery, setSearchQuery] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [cartState, setCartState] = useState({ visible: false, active: false });
  const [itemsDropdownOpen, setItemsDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("theme");
      if (stored) return stored === "dark";
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }
    return false;
  });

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
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
  }, [location]);

  const toggleDarkMode = () => {
    setIsDark(!isDark);
  };

  const toggleCart = () => {
    setCartOpen((prev) => !prev);
  };

  const closeCart = () => setCartOpen(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchQuery)}`);
      setSearchQuery("");
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
      setUserMenuOpen(false);
      addToast("Logged out successfully", "success");
      navigate("/");
    } catch (error) {
      addToast("Failed to logout", "error");
    }
  };

  const cartTotal = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  useEffect(() => {
    if (cartOpen) {
      requestAnimationFrame(() => {
        setCartState({ visible: true, active: false });
        requestAnimationFrame(() => {
          setCartState({ visible: true, active: true });
        });
      });
      return;
    }
    requestAnimationFrame(() => {
      setCartState({ visible: false, active: false });
    });
  }, [cartOpen]);

  return (
    <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-800">
      <div className="px-4 md:px-10 py-4 flex items-center justify-between max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-8">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 md:gap-4 shrink-0">
            <img
              src={boatLogo}
              alt="KST Merchandising logo"
              className="h-12 w-12 shrink-0"
            />
            <h2 className="text-lg md:text-xl font-bold tracking-tight hidden sm:block">
              KST Merchandising
            </h2>
          </Link>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-8">
            <div
              className="relative group"
              onMouseEnter={() => setItemsDropdownOpen(true)}
              onMouseLeave={() => setItemsDropdownOpen(false)}
            >
              <button className="text-sm font-medium text-foreground hover:text-primary transition-colors">
                Products
              </button>

              {itemsDropdownOpen && (
                <div className="absolute top-full left-0 pt-2 mt-0 w-48">
                  <div className="bg-background border border-gray-200 dark:border-gray-800 rounded-lg shadow-lg z-50">
                    <Link
                      to="/category/tote-bags"
                      className={`block w-full text-left px-4 py-2 text-sm font-medium hover:bg-primary/10 transition-colors ${
                        activeNav === "tote-bags"
                          ? "text-primary font-bold"
                          : "text-foreground"
                      }`}
                    >
                      Tote Bags
                    </Link>
                    <Link
                      to="/category/mugs"
                      className={`block w-full text-left px-4 py-2 text-sm font-medium hover:bg-primary/10 transition-colors ${
                        activeNav === "mugs"
                          ? "text-primary font-bold"
                          : "text-foreground"
                      }`}
                    >
                      Mugs
                    </Link>
                    <Link
                      to="/category/shirts"
                      className={`block w-full text-left px-4 py-2 text-sm font-medium hover:bg-primary/10 transition-colors ${
                        activeNav === "shirts"
                          ? "text-primary font-bold"
                          : "text-foreground"
                      }`}
                    >
                      Shirts
                    </Link>
                  </div>
                </div>
              )}
            </div>
            <Link
              to="/design"
              className="text-sm font-medium text-foreground hover:text-primary transition-colors"
            >
              Design Your Own
            </Link>
          </nav>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 md:gap-4 shrink-0">
          {/* Search (Desktop) */}
          <form
            onSubmit={handleSearch}
            className="hidden lg:flex w-64 items-center bg-card rounded-full h-10 px-3 border border-gray-200 dark:border-gray-800 focus-within:border-primary transition-colors"
          >
            <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent border-none focus:ring-0 focus:outline-none text-sm text-foreground placeholder:text-muted-foreground ml-2"
              placeholder="Search products..."
            />
          </form>

          {/* Dark Mode Toggle */}
          <button
            onClick={toggleDarkMode}
            className="flex items-center justify-center size-10 rounded-full bg-card hover:bg-primary/10 transition-colors border border-gray-200 dark:border-gray-800 hover:border-primary"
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
            className="relative flex items-center justify-center size-10 rounded-full bg-card hover:bg-accent transition-colors"
            onClick={toggleCart}
            aria-label={`Open cart (${cartItems.length} items)`}
            title={`${cartItems.length} items in cart`}
          >
            <ShoppingBag className="size-5" />
            {cartItems.length > 0 && (
              <span className="absolute -top-1 -right-1 size-5 bg-primary text-primary-foreground rounded-full border-2 border-background text-xs font-bold flex items-center justify-center">
                {cartItems.length > 9 ? "9+" : cartItems.length}
              </span>
            )}
          </button>

          {/* Wishlist */}
          <Link
            to="/wishlist"
            className="relative flex items-center justify-center size-10 rounded-full bg-card hover:bg-accent transition-colors"
            aria-label={`View wishlist (${wishlistItems.length} items)`}
            title={`${wishlistItems.length} items in wishlist`}
          >
            <Heart className="size-5" />
            {wishlistItems.length > 0 && (
              <span className="absolute -top-1 -right-1 size-5 bg-red-500 text-white rounded-full border-2 border-background text-xs font-bold flex items-center justify-center">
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
                  className="h-10 px-4 flex items-center gap-2 rounded-full bg-card hover:bg-primary/10 transition-colors border border-gray-200 dark:border-gray-800"
                >
                  <div className="size-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold">
                    {user.displayName?.charAt(0)?.toUpperCase() ||
                      user.email?.charAt(0)?.toUpperCase() ||
                      "U"}
                  </div>
                  <span className="text-sm font-medium max-w-[100px] truncate">
                    {user.displayName || user.email?.split("@")[0] || "User"}
                  </span>
                  <ChevronDown className="size-4" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-48 bg-card border border-gray-200 dark:border-gray-800 rounded-lg shadow-lg overflow-hidden z-50">
                    <Link
                      to="/dashboard"
                      className="flex items-center gap-3 px-4 py-3 hover:bg-primary/10 transition-colors"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <User className="size-4" />
                      <span className="text-sm font-medium">Dashboard</span>
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors text-red-600 dark:text-red-400"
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
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden flex items-center justify-center size-10 rounded-full bg-card hover:bg-primary/10 transition-colors"
            aria-label="Toggle mobile menu"
            title="Toggle menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-gray-200 dark:border-gray-800 bg-background/95">
          <div className="px-4 py-4 space-y-3">
            {/* Mobile Search */}
            <form
              onSubmit={handleSearch}
              className="flex items-center bg-card rounded-full h-9 px-3 border border-gray-200 dark:border-gray-800"
            >
              <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent border-none focus:ring-0 focus:outline-none text-sm text-foreground placeholder:text-muted-foreground ml-2"
                placeholder="Search..."
              />
            </form>

            {/* Mobile Nav Links */}
            <nav className="space-y-2">
              <Link
                to="/category/tote-bags"
                className="block px-4 py-2 rounded-lg text-foreground hover:bg-primary/10 transition-colors text-sm font-medium"
              >
                Tote Bags
              </Link>
              <Link
                to="/category/mugs"
                className="block px-4 py-2 rounded-lg text-foreground hover:bg-primary/10 transition-colors text-sm font-medium"
              >
                Mugs
              </Link>
              <Link
                to="/category/shirts"
                className="block px-4 py-2 rounded-lg text-foreground hover:bg-primary/10 transition-colors text-sm font-medium"
              >
                Shirts
              </Link>
              <Link
                to="/design"
                className="block px-4 py-2 rounded-lg text-foreground hover:bg-primary/10 transition-colors text-sm font-medium"
              >
                Design Your Own
              </Link>
            </nav>

            {/* Mobile Actions */}
            <div className="flex gap-2 pt-2">
              {authLoading ? (
                <div className="flex-1 h-9 px-4 flex items-center justify-center rounded-full bg-card">
                  <div className="size-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                </div>
              ) : user ? (
                <>
                  <Link
                    to="/dashboard"
                    className="flex-1 h-9 px-4 flex items-center justify-center gap-2 rounded-full bg-card border border-gray-200 dark:border-gray-800 text-sm font-medium hover:bg-primary/10 transition-colors"
                  >
                    <User className="size-4" />
                    Dashboard
                  </Link>
                  <Link
                    to="/admin"
                    className="flex-1 h-9 px-4 flex items-center justify-center gap-2 rounded-full bg-card border border-gray-200 dark:border-gray-800 text-sm font-medium hover:bg-primary/10 transition-colors"
                  >
                    <Shield className="size-4" />
                    Admin
                  </Link>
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
        </div>
      )}

      {/* Cart Sidebar */}
      {cartState.visible && (
        <div
          className={`fixed inset-x-0 top-[72px] h-[calc(100vh-72px)] z-[60] flex justify-end transition-opacity duration-300 ease-out ${
            cartState.active ? "opacity-100" : "opacity-0"
          } bg-black/30`}
          onClick={closeCart}
        >
          <div
            className={`w-full max-w-sm h-full bg-background border-l border-gray-200 dark:border-gray-800 shadow-2xl flex flex-col transform transition-transform duration-300 ease-out ${
              cartState.active ? "translate-x-0" : "translate-x-full"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-800">
              <div>
                <p className="text-sm text-muted-foreground">Your Cart</p>
                <h3 className="text-lg font-semibold text-foreground">
                  {cartItems.length} {cartItems.length === 1 ? "item" : "items"}
                </h3>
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
              <div className="flex-1 flex items-center justify-center">
                <p className="text-muted-foreground text-sm">
                  Your cart is empty
                </p>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                  {cartItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-card/60 px-3 py-3"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {item.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Qty {item.quantity}
                        </p>
                        {item.variant && (
                          <p className="text-xs text-muted-foreground">
                            {item.variant}
                          </p>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-foreground whitespace-nowrap">
                        ${(item.price * item.quantity).toFixed(2)}
                      </p>
                      <button
                        onClick={() => {
                          removeFromCart(item.id);
                          addToast("Item removed from cart", "info");
                        }}
                        className="text-muted-foreground hover:text-red-500 transition-colors p-1 flex-shrink-0"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="px-5 py-4 border-t border-gray-200 dark:border-gray-800 space-y-3">
                  <div className="flex items-center justify-between text-sm text-foreground">
                    <span>Subtotal</span>
                    <span className="font-semibold">
                      ${cartTotal.toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to="/cart"
                      className="h-10 rounded-full border-2 border-gray-200 dark:border-gray-800 text-center text-sm font-semibold text-foreground flex items-center justify-center gap-2 hover:border-primary hover:bg-primary/5 transition-all"
                      onClick={closeCart}
                    >
                      <ShoppingBag className="w-4 h-4" />
                      View Cart
                    </Link>
                    <button className="h-10 rounded-full bg-primary text-primary-foreground text-sm font-bold hover:brightness-95 hover:scale-105 transition-all">
                      Checkout
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;
