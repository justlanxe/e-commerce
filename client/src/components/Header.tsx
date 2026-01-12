import React, { useState, useEffect } from "react";
import { ShoppingBag, Search, Moon, Sun, Trash2, X } from "lucide-react";
import { Link } from "react-router-dom";
import boatLogo from "../assets/KST LOGO.png";

interface HeaderProps {
  activeNav?: string;
}

const Header: React.FC<HeaderProps> = ({ activeNav }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [cartState, setCartState] = useState({ visible: false, active: false });
  const [itemsDropdownOpen, setItemsDropdownOpen] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    // Check localStorage or system preference
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("theme");
      if (stored) return stored === "dark";
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    }
    return false;
  });

  useEffect(() => {
    // Update HTML element and localStorage
    if (isDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  const toggleDarkMode = () => {
    setIsDark(!isDark);
  };

  const toggleCart = () => {
    setCartOpen((prev) => !prev);
  };

  const closeCart = () => setCartOpen(false);

  useEffect(() => {
    if (cartOpen) {
      requestAnimationFrame(() => {
        setCartState({ visible: true, active: false });
        // Defer activation to next frame so enter transitions run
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
          <div className="hidden lg:flex w-64 items-center bg-card rounded-full h-10 px-3 border border-gray-200 dark:border-gray-800 focus-within:border-primary transition-colors">
            <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent border-none focus:ring-0 focus:outline-none text-sm text-foreground placeholder:text-muted-foreground ml-2"
              placeholder="Search products..."
            />
          </div>

          {/* Dark Mode Toggle */}
          <button
            onClick={toggleDarkMode}
            className="flex items-center justify-center size-10 rounded-full bg-card hover:bg-primary/10 transition-colors border border-gray-200 dark:border-gray-800 hover:border-primary"
            aria-label="Toggle dark mode"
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
            aria-label="Open cart"
          >
            <ShoppingBag className="size-5" />
            <span className="absolute top-0 right-0 size-3 bg-primary rounded-full border-2 border-background"></span>
          </button>

          {/* Login Button */}
          <Link
            to="/login"
            className="hidden sm:flex h-10 px-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-bold hover:brightness-95 transition-all"
          >
            Log In
          </Link>

          {/* Mobile Menu */}
          <button className="md:hidden flex items-center justify-center size-10 rounded-full bg-card">
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
        </div>
      </div>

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
                  2 items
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

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {[
                { name: "Custom Tote", price: 29.99, qty: 1 },
                { name: "Personalized Mug", price: 19.99, qty: 1 },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-card/60 px-3 py-3"
                >
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-foreground">
                      {item.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Qty {item.qty}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    $ {(item.price * item.qty).toFixed(2)}
                  </p>
                  <button
                    className="text-muted-foreground hover:text-red-500 transition-colors p-1"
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
                <span className="font-semibold">$49.98</span>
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
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;
