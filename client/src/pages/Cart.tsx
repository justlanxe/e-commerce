import React, { useState, useEffect } from "react";
import Header from "../components/Header";
import { usePageTitle } from "../hooks/usePageTitle";
import { Link, useNavigate } from "react-router-dom";
import {
  Trash2,
  Plus,
  Minus,
  ArrowLeft,
  ShoppingBag,
  Grid,
  List,
  Loader2,
  Check,
} from "lucide-react";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";

const Cart: React.FC = () => {
  usePageTitle("Cart");
  const navigate = useNavigate();
  const {
    cartItems,
    selectedCartItemIds,
    updateQuantity,
    removeFromCart,
    refreshCart,
    toggleCartItemSelection,
    selectAllForCheckout,
    clearCheckoutSelection,
    getSelectedCheckoutItems,
    getSelectedCheckoutTotal,
    isLoading,
  } = useCart();
  const { user } = useAuth();
  const { addToast } = useToast();
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");
  const [updatingItems, setUpdatingItems] = useState<Set<string>>(new Set());
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({});
  const [referrerPath, setReferrerPath] = useState<string | null>(null);

  // Scroll to top on page load and get referrer
  useEffect(() => {
    window.scrollTo(0, 0);
    const referrer = localStorage.getItem("cartReferrer");
    if (referrer) {
      setReferrerPath(referrer);
      localStorage.removeItem("cartReferrer");
    }
  }, []);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  const isCheckoutEligible = (item: (typeof cartItems)[number]) =>
    item &&
    (item.isPreorder ||
      !(
        item.isAvailable === false ||
        (typeof item.availableStock === "number" && item.quantity > item.availableStock)
      ));

  const invalidCartItems = cartItems.filter((item) => item && !isCheckoutEligible(item));
  const hasInvalidItems = invalidCartItems.length > 0;
  const selectedItems = getSelectedCheckoutItems();
  const selectedCount = selectedItems.length;
  const selectedPreorderCount = selectedItems.filter((item) => item.isPreorder).length;
  const selectedSubtotal = getSelectedCheckoutTotal();
  const selectedShipping = selectedSubtotal > 50 ? 0 : 5.99;
  const selectedTotal = selectedSubtotal + selectedShipping;

  const handleRemove = async (id: string) => {
    setUpdatingItems((prev) => new Set(prev).add(id));
    try {
      await removeFromCart(id);
      addToast("Item removed from cart", "info", 3000, "The item has been removed from your cart.");
    } catch (error: unknown) {
      // Only show error if user is authenticated (to avoid guest user errors)
      const axiosError = error as { response?: { status?: number } };
      if (user && axiosError.response?.status !== 401) {
        addToast("Failed to remove item", "error", 3000, "Please try again.");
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
        addToast("Failed to update quantity", "error", 3000, "Please try again.");
      }
    } finally {
      setUpdatingItems((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const getMaxAllowedQuantity = (availableStock?: number, isPreorder?: boolean) =>
    isPreorder
      ? Number.MAX_SAFE_INTEGER
      : typeof availableStock === "number"
        ? Math.max(1, availableStock)
        : Number.MAX_SAFE_INTEGER;

  const getItemStatusText = (item: (typeof cartItems)[number]) => {
    if (item.isPreorder) {
      return {
        text: item.preorderMessage || "Pre-order item",
        className: "text-amber-700 dark:text-amber-300",
      };
    }

    if (item.isAvailable === false) {
      return {
        text: "Out of stock",
        className: "text-red-600 dark:text-red-400",
      };
    }

    if (typeof item.availableStock === "number" && item.quantity > item.availableStock) {
      return {
        text: `Only ${item.availableStock} left in stock`,
        className: "text-red-600 dark:text-red-400",
      };
    }

    return null;
  };

  const getCartItemImage = (item: (typeof cartItems)[number]) => {
    const personalizedPreview = (item.designPreviewUrl || "").trim();
    if (item.isPersonalized && personalizedPreview) {
      return personalizedPreview;
    }
    return item.image;
  };

  const clearQuantityDraft = (id: string) => {
    setQuantityDrafts((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleQuantityDraftChange = (id: string, rawValue: string) => {
    if (!/^\d*$/.test(rawValue)) return;

    setQuantityDrafts((prev) => ({
      ...prev,
      [id]: rawValue,
    }));
  };

  const commitQuantityDraft = async (
    id: string,
    currentQuantity: number,
    availableStock?: number,
    isAvailable?: boolean,
    isPreorder?: boolean,
  ) => {
    if (isAvailable === false && !isPreorder) {
      clearQuantityDraft(id);
      return;
    }

    const draft = quantityDrafts[id];
    if (draft === undefined) return;

    if (draft.trim() === "") {
      clearQuantityDraft(id);
      return;
    }

    const parsed = Number.parseInt(draft, 10);
    if (Number.isNaN(parsed)) {
      clearQuantityDraft(id);
      return;
    }

    const clamped = Math.min(
      Math.max(parsed, 1),
      getMaxAllowedQuantity(availableStock, isPreorder),
    );

    clearQuantityDraft(id);

    if (clamped !== currentQuantity) {
      await handleUpdateQuantity(id, clamped);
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
            <button
              type="button"
              onClick={() => navigate(referrerPath || "/category/all")}
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-4"
            >
              <ArrowLeft className="w-4 h-4" />
              Continue Shopping
            </button>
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

        <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12 pb-32 md:pb-12">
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
              <button
                type="button"
                onClick={() => navigate(referrerPath || "/category/all")}
                className="px-8 h-12 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 transition-all"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Cart Items */}
              <div className="lg:col-span-2">
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    {selectedCount} selected for checkout
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={selectAllForCheckout}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Select all eligible
                    </button>
                    <span className="text-muted-foreground">|</span>
                    <button
                      onClick={clearCheckoutSelection}
                      className="text-xs font-medium text-muted-foreground hover:underline"
                    >
                      Clear selection
                    </button>
                  </div>
                </div>
                {viewMode === "list" ? (
                  /* List View */
                  <div className="space-y-4">
                    {cartItems.map((item, idx) => {
                      if (!item) return null; // Safety check
                      const itemPrice = Number(item.price) || 0;
                      const displayImage = getCartItemImage(item);
                      return (
                        <div
                          key={item.id}
                          className="bg-card border border-border rounded-2xl p-3 md:p-6 hover:border-primary hover:shadow-lg transition-all"
                          style={{
                            animation: `slideInUp 0.4s ease-out ${
                              idx * 0.1
                            }s backwards`,
                          }}
                        >
                          <div className="flex gap-3 md:gap-6">
                            <button
                              onClick={() => toggleCartItemSelection(item.id)}
                              className="self-start mt-1 disabled:opacity-50"
                              disabled={!isCheckoutEligible(item)}
                              aria-label={`Select ${item.name} for checkout`}
                            >
                              {selectedCartItemIds.has(item.id) ? (
                                <div className="flex items-center justify-center w-5 h-5 rounded-[4px] bg-primary text-primary-foreground shadow-sm">
                                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                                </div>
                              ) : (
                                <div className="flex items-center justify-center w-5 h-5 rounded-[4px] border-2 border-muted-foreground/40 text-transparent transition-colors hover:border-primary/60">
                                  <Check className="w-3.5 h-3.5" />
                                </div>
                              )}
                            </button>
                            {/* Product Image */}
                            <div className="relative w-16 h-16 md:w-28 md:h-28 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex-shrink-0 overflow-hidden group">
                              {displayImage ? (
                                <img
                                  src={displayImage}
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
                                    to={`/product/${item.productId}`}
                                    className="text-sm md:text-base font-semibold text-foreground hover:text-primary transition-colors"
                                  >
                                    {item.name}
                                  </Link>
                                  {item.variant && (
                                    <p className="text-sm text-muted-foreground mt-1">
                                      {item.variant}
                                    </p>
                                  )}
                                  {item.isPreorder && (
                                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-xs font-medium">
                                      Pre-order
                                    </span>
                                  )}
                                  {(() => {
                                    const status = getItemStatusText(item);
                                    if (!status) return null;

                                    return (
                                      <p className={`text-xs mt-1 font-medium ${status.className}`}>
                                        {status.text}
                                      </p>
                                    );
                                  })()}
                                  {item.isPersonalized && (
                                    <span className="inline-flex w-fit self-start items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-medium">
                                      ✦ Personalized
                                    </span>
                                  )}
                                  {item.designName && (
                                    <p className="text-xs text-muted-foreground mt-1">
                                      Design: {item.designName}
                                    </p>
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
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() =>
                                      handleUpdateQuantity(
                                        item.id,
                                        item.quantity - 1,
                                      )
                                    }
                                    disabled={
                                      item.quantity <= 1 ||
                                      updatingItems.has(item.id)
                                    }
                                    className="w-7 h-7 md:w-9 md:h-9 rounded-full border border-border hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                                    aria-label="Decrease quantity"
                                  >
                                    <Minus className="w-3 h-3 md:w-4 md:h-4" />
                                  </button>
                                  <input
                                    type="number"
                                    min={1}
                                    max={
                                      !item.isPreorder && typeof item.availableStock === "number"
                                        ? Math.max(1, item.availableStock)
                                        : undefined
                                    }
                                    value={quantityDrafts[item.id] ?? String(item.quantity)}
                                    disabled={
                                      updatingItems.has(item.id) ||
                                      (item.isAvailable === false && !item.isPreorder)
                                    }
                                    onChange={(e) =>
                                      handleQuantityDraftChange(item.id, e.target.value)
                                    }
                                    onBlur={() => {
                                      void commitQuantityDraft(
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
                                        clearQuantityDraft(item.id);
                                        e.currentTarget.blur();
                                      }
                                    }}
                                    aria-label="Quantity"
                                    title="Quantity"
                                    className="w-10 h-7 md:w-14 md:h-9 rounded-full border border-border bg-transparent px-1 text-center text-sm font-semibold text-foreground [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/60 disabled:opacity-50 disabled:cursor-not-allowed"
                                  />
                                  <button
                                    onClick={() =>
                                      handleUpdateQuantity(
                                        item.id,
                                        item.quantity + 1,
                                      )
                                    }
                                    disabled={
                                      updatingItems.has(item.id) ||
                                      (!item.isPreorder &&
                                        typeof item.availableStock === "number" &&
                                        item.quantity >= item.availableStock)
                                    }
                                    className="w-7 h-7 md:w-9 md:h-9 rounded-full border border-border hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                                    aria-label="Increase quantity"
                                  >
                                    <Plus className="w-3 h-3 md:w-4 md:h-4" />
                                  </button>
                                </div>

                                {/* Price */}
                                <div className="text-right">
                                  <p className="text-sm md:text-base font-bold text-primary">
                                    ₱{(itemPrice * item.quantity).toFixed(2)}
                                  </p>
                                  {item.quantity > 1 && (
                                    <p className="text-sm text-muted-foreground">
                                      ₱{itemPrice.toFixed(2)} each
                                    </p>
                                  )}
                                  {(() => {
                                    if (!item.isPersonalized || !item.designPayload || typeof item.designPayload !== "object") return null;
                                    const dp = item.designPayload as Record<string, unknown>;
                                    const overSurcharges: { amount: number; label: string }[] = [];
                                    if (dp.oversizeSurcharges && typeof dp.oversizeSurcharges === "object") {
                                      overSurcharges.push(...Object.values(dp.oversizeSurcharges as Record<string, { amount: number; label: string }>));
                                    } else if (dp.oversizeSurcharge && typeof dp.oversizeSurcharge === "object") {
                                      overSurcharges.push(dp.oversizeSurcharge as { amount: number; label: string });
                                    }
                                    const multiS = dp.multiElementSurcharge as { amount: number; label: string } | undefined;
                                    const multiTextS = dp.multiTextPlacementSurcharge as { amount: number; label: string } | undefined;
                                    const comboS = dp.elementTextComboSurcharge as { amount: number; label: string } | undefined;
                                    const largeFontS = dp.largeFontSurcharge as { amount: number; label: string } | undefined;
                                    const totalSurcharge = overSurcharges.reduce((s, v) => s + v.amount, 0) + (multiS?.amount ?? 0) + (multiTextS?.amount ?? 0) + (comboS?.amount ?? 0) + (largeFontS?.amount ?? 0);
                                    if (overSurcharges.length === 0 && !multiS && !multiTextS && !comboS && !largeFontS) return null;
                                    return (
                                      <div className="mt-1 text-right text-[11px] text-muted-foreground space-y-0.5">
                                        <p>₱{(itemPrice - totalSurcharge).toFixed(2)} base</p>
                                        {overSurcharges.map((s, i) => (
                                          <p key={i} className="text-orange-500 font-medium">+₱{s.amount}.00 · {s.label}</p>
                                        ))}
                                        {multiS && <p className="text-orange-500 font-medium">+₱{multiS.amount}.00 · {multiS.label}</p>}
                                        {multiTextS && <p className="text-orange-500 font-medium">+₱{multiTextS.amount}.00 · {multiTextS.label}</p>}
                                        {comboS && <p className="text-orange-500 font-medium">+₱{comboS.amount}.00 · {comboS.label}</p>}
                                        {largeFontS && <p className="text-orange-500 font-medium">+₱{largeFontS.amount}.00 · {largeFontS.label}</p>}
                                      </div>
                                    );
                                  })()}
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
                      if (!item) return null; // Safety check
                      const itemPrice = Number(item.price) || 0;
                      const displayImage = getCartItemImage(item);
                      return (
                        <div
                          key={item.id}
                          className="bg-card border border-border rounded-2xl p-5 hover:border-primary hover:shadow-lg transition-all h-full flex flex-col"
                          style={{
                            animation: `slideInUp 0.4s ease-out ${
                              idx * 0.1
                            }s backwards`,
                          }}
                        >
                          <button
                            onClick={() => toggleCartItemSelection(item.id)}
                            className="disabled:opacity-50"
                            disabled={!isCheckoutEligible(item)}
                            aria-label={`Select ${item.name} for checkout`}
                          >
                            {selectedCartItemIds.has(item.id) ? (
                              <div className="flex items-center justify-center w-5 h-5 rounded-[4px] bg-primary text-primary-foreground shadow-sm">
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </div>
                            ) : (
                              <div className="flex items-center justify-center w-5 h-5 rounded-[4px] border-2 border-muted-foreground/40 text-transparent transition-colors hover:border-primary/60">
                                <Check className="w-3.5 h-3.5" />
                              </div>
                            )}
                          </button>
                          {/* Product Image */}
                          <div className="relative w-full aspect-square rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 overflow-hidden mb-4 group">
                            {displayImage ? (
                              <img
                                src={displayImage}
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
                          <div className="flex-1 flex flex-col">
                            <Link
                              to={`/product/${item.productId}`}
                              className="text-base font-semibold text-foreground hover:text-primary transition-colors line-clamp-2 mb-1"
                            >
                              {item.name}
                            </Link>
                            {item.variant && (
                              <p className="text-xs text-muted-foreground mb-2">
                                {item.variant}
                              </p>
                            )}
                            {item.isPreorder && (
                              <span className="inline-flex w-fit self-start items-center gap-1 mb-2 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-xs font-medium">
                                Pre-order
                              </span>
                            )}
                            {(() => {
                              const status = getItemStatusText(item);
                              if (!status) return null;

                              return (
                                <p className={`text-xs mb-2 font-medium ${status.className}`}>
                                  {status.text}
                                </p>
                              );
                            })()}
                            {item.isPersonalized && (
                              <span className="inline-flex w-fit self-start items-center gap-1 mb-2 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-medium">
                                ✦ Personalized
                              </span>
                            )}
                            {item.designName && (
                              <p className="text-xs text-muted-foreground mb-2 line-clamp-1">
                                Design: {item.designName}
                              </p>
                            )}

                            {/* Price + Quantity Footer */}
                            <div className="mt-auto pt-3 border-t border-border/60">
                              <p className="text-xl font-bold text-primary">
                                ₱{(itemPrice * item.quantity).toFixed(2)}
                              </p>
                              {item.quantity > 1 && (
                                <p className="text-xs text-muted-foreground mb-3">
                                  ₱{itemPrice.toFixed(2)} each
                                </p>
                              )}

                              {/* Quantity Controls */}
                              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                                <button
                                  onClick={() =>
                                    handleUpdateQuantity(
                                      item.id,
                                      item.quantity - 1,
                                    )
                                  }
                                  disabled={
                                    item.quantity <= 1 ||
                                    updatingItems.has(item.id)
                                  }
                                  className="h-9 rounded-lg border border-border hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                                  aria-label="Decrease quantity"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <input
                                  type="number"
                                  min={1}
                                  max={
                                    !item.isPreorder && typeof item.availableStock === "number"
                                      ? Math.max(1, item.availableStock)
                                      : undefined
                                  }
                                  value={quantityDrafts[item.id] ?? String(item.quantity)}
                                  disabled={
                                    updatingItems.has(item.id) ||
                                    (item.isAvailable === false && !item.isPreorder)
                                  }
                                  onChange={(e) =>
                                    handleQuantityDraftChange(item.id, e.target.value)
                                  }
                                  onBlur={() => {
                                    void commitQuantityDraft(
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
                                      clearQuantityDraft(item.id);
                                      e.currentTarget.blur();
                                    }
                                  }}
                                  aria-label="Quantity"
                                  title="Quantity"
                                  className="h-9 w-14 rounded-lg border border-border bg-transparent px-1 text-center font-semibold text-foreground [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/60 disabled:opacity-50 disabled:cursor-not-allowed"
                                />
                                <button
                                  onClick={() =>
                                    handleUpdateQuantity(
                                      item.id,
                                      item.quantity + 1,
                                    )
                                  }
                                  disabled={
                                    updatingItems.has(item.id) ||
                                    (!item.isPreorder &&
                                      typeof item.availableStock === "number" &&
                                      item.quantity >= item.availableStock)
                                  }
                                  className="h-9 rounded-lg border border-border hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                                  aria-label="Increase quantity"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Order Summary */}
              <div className="hidden lg:block lg:col-span-1">
                <div
                  className="bg-card border border-border rounded-2xl overflow-hidden sticky top-24"
                  style={{
                    animation: "slideInUp 0.4s ease-out 0.2s backwards",
                  }}
                >
                  {/* Header */}
                  <div className="px-5 py-4 border-b border-border/60">
                    <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                      Order Summary
                    </h2>
                  </div>

                  <div className="px-5 py-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Subtotal</span>
                      <span className="text-sm font-semibold text-foreground">₱{selectedSubtotal.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Shipping</span>
                      <span className="text-sm font-semibold">
                        {selectedShipping === 0 ? (
                          <span className="text-emerald-500 font-bold">FREE</span>
                        ) : (
                          `₱${selectedShipping.toFixed(2)}`
                        )}
                      </span>
                    </div>

                    {selectedShipping > 0 && (
                      <div className="bg-primary/8 border border-primary/20 rounded-lg px-3 py-2">
                        <p className="text-xs text-foreground">
                          Add <span className="font-bold text-primary">₱{Math.max(0, 50 - selectedSubtotal).toFixed(2)}</span> more for FREE shipping!
                        </p>
                      </div>
                    )}

                    <div className="border-t border-border/60 pt-3 flex items-center justify-between">
                      <span className="text-base font-bold text-foreground">Total</span>
                      <span className="text-xl font-bold text-foreground">₱{selectedTotal.toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="px-5 pb-5 space-y-2.5">
                    {hasInvalidItems && (
                      <p className="text-xs text-red-500 dark:text-red-400 text-center font-medium">
                        Some items are unavailable and excluded from checkout.
                      </p>
                    )}

                    {selectedPreorderCount > 0 && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 text-center font-medium">
                        {selectedPreorderCount} selected item(s) are pre-orders.
                      </p>
                    )}

                    <Link
                      to={selectedCount === 0 ? "#" : "/checkout"}
                      onClick={(e) => {
                        if (selectedCount === 0) {
                          e.preventDefault();
                          addToast(
                            "Select at least one checkout-eligible item",
                            "error",
                          );
                        }
                      }}
                      className={`w-full h-12 rounded-full text-sm font-bold transition-all flex items-center justify-center ${
                        selectedCount === 0
                          ? "bg-muted text-muted-foreground cursor-not-allowed"
                          : "bg-primary text-primary-foreground hover:brightness-95 hover:scale-[1.02] shadow-sm"
                      }`}
                    >
                      Proceed to Checkout
                    </Link>

                    <button
                      type="button"
                      onClick={() => navigate(referrerPath || "/category/all")}
                      className="w-full h-11 rounded-full border border-border text-sm text-foreground font-medium hover:border-primary hover:bg-primary/5 transition-all flex items-center justify-center"
                    >
                      Continue Shopping
                    </button>

                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Mobile sticky bottom checkout bar */}
      {cartItems.length > 0 && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-card border-t border-border px-4 py-3 shadow-2xl">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <p className="text-xs text-muted-foreground">
                {selectedCount > 0 ? `${selectedCount} item${selectedCount > 1 ? "s" : ""} selected` : "Selected Subtotal"}
              </p>
              <p className="text-lg font-bold text-foreground">₱{selectedSubtotal.toFixed(2)}</p>
            </div>
            {selectedCount === 0 && (
              <p className="text-xs text-muted-foreground text-right max-w-[160px]">
                Select at least one eligible item to proceed.
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <Link
              to="/"
              className="h-11 px-4 rounded-full border border-border text-sm text-foreground font-medium hover:border-primary transition-all flex items-center justify-center flex-shrink-0"
            >
              Shop
            </Link>
            <Link
              to={selectedCount === 0 ? "#" : "/checkout"}
              onClick={(e) => {
                if (selectedCount === 0) {
                  e.preventDefault();
                  addToast("Select at least one checkout-eligible item", "error");
                }
              }}
              className={`flex-1 h-11 rounded-full text-sm font-bold transition-all flex items-center justify-center ${
                selectedCount === 0
                  ? "bg-muted text-muted-foreground cursor-not-allowed"
                  : "bg-primary text-primary-foreground hover:brightness-95 shadow-sm"
              }`}
            >
              Proceed to Checkout
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

export default Cart;
