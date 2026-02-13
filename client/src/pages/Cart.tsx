import React, { useState, useEffect } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { Link } from "react-router-dom";
import {
  Trash2,
  Plus,
  Minus,
  ArrowLeft,
  ShoppingBag,
  Grid,
  List,
  Loader2,
} from "lucide-react";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { getProductById } from "../services/products";

const Cart: React.FC = () => {
  const { cartItems, updateQuantity, removeFromCart, isLoading } = useCart();
  const { user } = useAuth();
  const { addToast } = useToast();
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");
  const [updatingItems, setUpdatingItems] = useState<Set<string>>(new Set());

  // Scroll to top on page load
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Debug log to check cart items
  useEffect(() => {
    console.log("Cart items:", cartItems);
    console.log("Is loading:", isLoading);
  }, [cartItems, isLoading]);

  const subtotal = cartItems.reduce((sum, item) => {
    if (
      !item ||
      typeof item.price !== "number" ||
      typeof item.quantity !== "number"
    ) {
      console.warn("Invalid cart item:", item);
      return sum;
    }
    return sum + item.price * item.quantity;
  }, 0);
  const shipping = subtotal > 50 ? 0 : 5.99;
  const total = subtotal + shipping;

  const handleRemove = async (id: string) => {
    setUpdatingItems((prev) => new Set(prev).add(id));
    try {
      await removeFromCart(id);
      addToast("Item removed from cart", "info");
    } catch (error: unknown) {
      // Only show error if user is authenticated (to avoid guest user errors)
      const axiosError = error as { response?: { status?: number } };
      if (user && axiosError.response?.status !== 401) {
        addToast("Failed to remove item", "error");
      }
    } finally {
      setUpdatingItems((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleUpdateQuantity = async (id: string, quantity: number) => {
    setUpdatingItems((prev) => new Set(prev).add(id));
    try {
      await updateQuantity(id, quantity);
    } catch (error: unknown) {
      // Only show error if user is authenticated (to avoid guest user errors)
      const axiosError = error as { response?: { status?: number } };
      if (user && axiosError.response?.status !== 401) {
        addToast("Failed to update quantity", "error");
      }
    } finally {
      setUpdatingItems((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <main className="flex-1 bg-background relative">
        {/* Loading overlay for initial cart sync */}
        {isLoading && cartItems.length === 0 && (
          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-10">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-muted-foreground">Loading your cart...</p>
            </div>
          </div>
        )}

        {/* Hero */}
        <section className="relative bg-gradient-to-br from-primary/5 via-background to-background border-b border-border overflow-hidden">
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-0 right-0 w-96 h-96 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
          </div>
          <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12 relative z-10">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-4"
            >
              <ArrowLeft className="w-4 h-4" />
              Continue Shopping
            </Link>
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl md:text-4xl font-bold text-foreground">
                  Shopping Cart
                </h1>
                <p className="text-muted-foreground mt-1">
                  {cartItems.length} {cartItems.length === 1 ? "item" : "items"}{" "}
                  in your cart
                </p>
              </div>

              {/* View Toggle */}
              {cartItems.length > 0 && (
                <div className="flex items-center gap-1 bg-card border border-border rounded-full p-1">
                  <button
                    onClick={() => setViewMode("list")}
                    className={`p-2 rounded-full transition-all ${
                      viewMode === "list"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    aria-label="List view"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setViewMode("grid")}
                    className={`p-2 rounded-full transition-all ${
                      viewMode === "grid"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    aria-label="Grid view"
                  >
                    <Grid className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12">
          {cartItems.length === 0 ? (
            /* Empty Cart */
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-24 h-24 rounded-full bg-primary/10 flex items-center justify-center mb-6">
                <ShoppingBag className="w-12 h-12 text-primary" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">
                Your cart is empty
              </h2>
              <p className="text-muted-foreground mb-6 max-w-md">
                Looks like you haven't added any items to your cart yet. Start
                shopping to fill it up!
              </p>
              <Link
                to="/category/all"
                className="px-8 h-12 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 transition-all"
              >
                Continue Shopping
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Cart Items */}
              <div className="lg:col-span-2">
                {viewMode === "list" ? (
                  /* List View */
                  <div className="space-y-4">
                    {cartItems.map((item, idx) => {
                      const product = getProductById(String(item.productId));
                      if (!item) return null; // Safety check
                      return (
                        <div
                          key={item.id}
                          className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 hover:border-primary hover:shadow-lg transition-all"
                          style={{
                            animation: `slideInUp 0.4s ease-out ${
                              idx * 0.1
                            }s backwards`,
                          }}
                        >
                          <div className="flex gap-6">
                            {/* Product Image */}
                            <div className="relative w-32 h-32 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex-shrink-0 overflow-hidden group">
                              {product?.image ? (
                                <img
                                  src={product.image}
                                  alt={item.name}
                                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <ShoppingBag className="w-12 h-12 text-primary/40" />
                                </div>
                              )}
                            </div>

                            {/* Product Details */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between mb-2">
                                <div className="flex-1">
                                  <Link
                                    to={`/product/₱{product?.slug || item.productId}`}
                                    className="text-lg font-semibold text-foreground hover:text-primary transition-colors"
                                  >
                                    {item.name}
                                  </Link>
                                  {item.variant && (
                                    <p className="text-sm text-muted-foreground mt-1">
                                      {item.variant}
                                    </p>
                                  )}
                                  {item.isPersonalized && (
                                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-medium">
                                      ✦ Personalized
                                    </span>
                                  )}
                                  {product && (
                                    <div className="flex items-center gap-2 mt-2">
                                      {product.inStock ? (
                                        <span className="inline-flex items-center gap-1 text-xs font-medium text-green-600 dark:text-green-400">
                                          <span className="w-1.5 h-1.5 rounded-full bg-green-600 dark:bg-green-400"></span>
                                          In Stock
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400">
                                          <span className="w-1.5 h-1.5 rounded-full bg-red-600 dark:bg-red-400"></span>
                                          Out of Stock
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                                <button
                                  onClick={() => handleRemove(item.id)}
                                  className="text-muted-foreground hover:text-red-500 transition-colors p-2 -m-2 rounded-full hover:bg-red-50 dark:hover:bg-red-950"
                                  aria-label="Remove item"
                                >
                                  <Trash2 className="w-5 h-5" />
                                </button>
                              </div>

                              <div className="flex items-center justify-between mt-4">
                                {/* Quantity Controls */}
                                <div className="flex items-center gap-3">
                                  <button
                                    onClick={() =>
                                      handleUpdateQuantity(
                                        item.id,
                                        item.quantity - 1,
                                      )
                                    }
                                    disabled={
                                      item.quantity <=
                                        Math.max(
                                          1,
                                          product?.minimumQuantity || 1,
                                        ) || updatingItems.has(item.id)
                                    }
                                    className="w-9 h-9 rounded-full border border-gray-200 dark:border-gray-800 hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                                    aria-label="Decrease quantity"
                                  >
                                    <Minus className="w-4 h-4" />
                                  </button>
                                  <span className="w-12 text-center font-semibold text-foreground">
                                    {updatingItems.has(item.id) ? (
                                      <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                                    ) : (
                                      item.quantity
                                    )}
                                  </span>
                                  <button
                                    onClick={() =>
                                      handleUpdateQuantity(
                                        item.id,
                                        item.quantity + 1,
                                      )
                                    }
                                    disabled={updatingItems.has(item.id)}
                                    className="w-9 h-9 rounded-full border border-gray-200 dark:border-gray-800 hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                                    aria-label="Increase quantity"
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </div>
                                {product?.minimumQuantity &&
                                  product.minimumQuantity > 1 && (
                                    <div className="text-xs text-muted-foreground">
                                      Min: {product.minimumQuantity}
                                    </div>
                                  )}

                                {/* Price */}
                                <div className="text-right">
                                  <p className="text-xl font-bold text-primary">
                                    ₱{(item.price * item.quantity).toFixed(2)}
                                  </p>
                                  {item.quantity > 1 && (
                                    <p className="text-sm text-muted-foreground">
                                      ${item.price.toFixed(2)} each
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Grid View */
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {cartItems.map((item, idx) => {
                      const product = getProductById(String(item.productId));
                      if (!item) return null; // Safety check
                      return (
                        <div
                          key={item.id}
                          className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-5 hover:border-primary hover:shadow-lg transition-all"
                          style={{
                            animation: `slideInUp 0.4s ease-out ${
                              idx * 0.1
                            }s backwards`,
                          }}
                        >
                          {/* Product Image */}
                          <div className="relative w-full aspect-square rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 overflow-hidden mb-4 group">
                            {product?.image ? (
                              <img
                                src={product.image}
                                alt={item.name}
                                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <ShoppingBag className="w-16 h-16 text-primary/40" />
                              </div>
                            )}
                            <button
                              onClick={() => handleRemove(item.id)}
                              className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm text-muted-foreground hover:text-red-500 hover:bg-white dark:hover:bg-gray-900 transition-all flex items-center justify-center shadow-lg"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Product Details */}
                          <div>
                            <Link
                              to={`/product/₱{product?.slug || item.productId}`}
                              className="text-base font-semibold text-foreground hover:text-primary transition-colors line-clamp-2 mb-1"
                            >
                              {item.name}
                            </Link>
                            {item.variant && (
                              <p className="text-xs text-muted-foreground mb-2">
                                {item.variant}
                              </p>
                            )}
                            {item.isPersonalized && (
                              <span className="inline-flex items-center gap-1 mb-2 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-medium">
                                ✦ Personalized
                              </span>
                            )}
                            {product && (
                              <div className="mb-3">
                                {product.inStock ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-medium text-green-600 dark:text-green-400">
                                    <span className="w-1.5 h-1.5 rounded-full bg-green-600 dark:bg-green-400"></span>
                                    In Stock
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400">
                                    <span className="w-1.5 h-1.5 rounded-full bg-red-600 dark:bg-red-400"></span>
                                    Out of Stock
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Price */}
                            <div className="mb-3">
                              <p className="text-xl font-bold text-primary">
                                ₱{(item.price * item.quantity).toFixed(2)}
                              </p>
                              {item.quantity > 1 && (
                                <p className="text-xs text-muted-foreground">
                                  ${item.price.toFixed(2)} each
                                </p>
                              )}
                            </div>

                            {/* Quantity Controls */}
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() =>
                                  handleUpdateQuantity(
                                    item.id,
                                    item.quantity - 1,
                                  )
                                }
                                disabled={
                                  item.quantity <=
                                    Math.max(
                                      1,
                                      product?.minimumQuantity || 1,
                                    ) || updatingItems.has(item.id)
                                }
                                className="flex-1 h-9 rounded-lg border border-gray-200 dark:border-gray-800 hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <span className="flex-1 text-center font-semibold text-foreground">
                                {updatingItems.has(item.id) ? (
                                  <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                                ) : (
                                  item.quantity
                                )}
                              </span>
                              <button
                                onClick={() =>
                                  handleUpdateQuantity(
                                    item.id,
                                    item.quantity + 1,
                                  )
                                }
                                disabled={updatingItems.has(item.id)}
                                className="w-9 h-9 rounded-full border border-gray-200 dark:border-gray-800 hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                            {product?.minimumQuantity &&
                              product.minimumQuantity > 1 && (
                                <div className="text-xs text-muted-foreground text-center mt-1">
                                  Min: {product.minimumQuantity}
                                </div>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Order Summary */}
              <div className="lg:col-span-1">
                <div
                  className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 sticky top-24"
                  style={{
                    animation: "slideInUp 0.4s ease-out 0.2s backwards",
                  }}
                >
                  <h2 className="text-xl font-bold text-foreground mb-6">
                    Order Summary
                  </h2>

                  <div className="space-y-4 mb-6">
                    <div className="flex items-center justify-between text-foreground">
                      <span>Subtotal</span>
                      <span className="font-semibold">
                        ${subtotal.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-foreground">
                      <span>Shipping</span>
                      <span className="font-semibold">
                        {shipping === 0 ? (
                          <span className="text-green-500">FREE</span>
                        ) : (
                          `$${shipping.toFixed(2)}`
                        )}
                      </span>
                    </div>

                    {shipping > 0 && (
                      <div className="bg-primary/10 rounded-lg p-3">
                        <p className="text-sm text-foreground">
                          Add{" "}
                          <span className="font-bold">
                            ₱{(50 - subtotal).toFixed(2)}
                          </span>{" "}
                          more for FREE shipping!
                        </p>
                      </div>
                    )}

                    <div className="h-px bg-gray-200 dark:bg-gray-800"></div>

                    <div className="flex items-center justify-between text-foreground">
                      <span className="text-lg font-bold">Total</span>
                      <span className="text-2xl font-bold text-primary">
                        ${total.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <Link
                    to="/checkout"
                    className="w-full h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all mb-3 flex items-center justify-center"
                  >
                    Proceed to Checkout
                  </Link>

                  <Link
                    to="/"
                    className="w-full h-12 rounded-full border-2 border-gray-200 dark:border-gray-800 text-foreground font-semibold hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center"
                  >
                    Continue Shopping
                  </Link>

                  <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-800">
                    <p className="text-xs text-muted-foreground text-center">
                      Secure checkout powered by Stripe
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Cart;
