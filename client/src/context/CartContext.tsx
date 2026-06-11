import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { useAuth } from "./AuthContext";
import { apiService } from "../services/api";
import { useQueryClient } from "@tanstack/react-query";
import type { CartItemResponse, LocalCartItem, Product } from "../services/api";

interface AxiosLikeError {
  response?: { status?: number; data?: Record<string, unknown> };
  message?: string;
}

const isAxiosLikeError = (err: unknown): err is AxiosLikeError =>
  typeof err === "object" && err !== null && "response" in err;

export interface CartItem {
  id: string;
  backendId?: number; // Backend cart item ID for authenticated users
  productId: number;
  variantId?: number;
  name: string;
  price: number;
  quantity: number;
  image?: string;
  variant?: string;
  isAvailable?: boolean;
  availableStock?: number;
  isPreorder?: boolean;
  preorderMessage?: string;
  isPersonalized?: boolean;
  designName?: string;
  designPreviewUrl?: string;
  designPayload?: Record<string, unknown>;
}

interface CartContextType {
  cartItems: CartItem[];
  selectedCartItemIds: Set<string>;
  addToCart: (item: CartItem) => Promise<void>;
  removeFromCart: (id: string) => Promise<void>;
  updateQuantity: (id: string, quantity: number) => Promise<void>;
  clearCart: () => Promise<void>;
  refreshCart: () => Promise<void>;
  toggleCartItemSelection: (id: string) => void;
  selectAllForCheckout: () => void;
  clearCheckoutSelection: () => void;
  getSelectedCheckoutItems: () => CartItem[];
  getSelectedCheckoutTotal: () => number;
  getCartTotal: () => number;
  isLoading: boolean;
  syncError: string | null;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = "kst_cart";

let personalizedIdSequence = 0;

const normalizeCartItem = (item: CartItem): CartItem => {
  const normalizedPrice =
    typeof item.price === "number" ? item.price : Number(item.price) || 0;
  const normalizedQuantity = Math.max(1, Number(item.quantity) || 1);
  const normalizedStock =
    typeof item.availableStock === "number"
      ? Math.max(0, Number(item.availableStock) || 0)
      : undefined;

  return {
    ...item,
    price: normalizedPrice,
    quantity: normalizedQuantity,
    availableStock: normalizedStock,
    isPreorder: Boolean(item.isPreorder),
    preorderMessage:
      typeof item.preorderMessage === "string" ? item.preorderMessage : undefined,
  };
};

const capQuantityForItem = (item: CartItem, quantity: number): number => {
  if (item.isPreorder) {
    return quantity;
  }

  if (typeof item.availableStock === "number") {
    return Math.min(quantity, item.availableStock);
  }

  return quantity;
};

const getDesignSignature = (item: CartItem) => {
  const normalizedName = (item.designName || "").trim();
  const normalizedPreview = (item.designPreviewUrl || "").trim();
  const payload =
    item.designPayload && typeof item.designPayload === "object"
      ? item.designPayload
      : {};

  return {
    normalizedName,
    normalizedPreview,
    payloadSignature: JSON.stringify(payload),
  };
};

const isSamePersonalizedDesign = (a: CartItem, b: CartItem): boolean => {
  if (!a.isPersonalized || !b.isPersonalized) return false;
  if (a.productId !== b.productId) return false;
  if ((a.variantId ?? null) !== (b.variantId ?? null)) return false;

  const signatureA = getDesignSignature(a);
  const signatureB = getDesignSignature(b);

  return (
    signatureA.normalizedName === signatureB.normalizedName &&
    signatureA.normalizedPreview === signatureB.normalizedPreview &&
    signatureA.payloadSignature === signatureB.payloadSignature
  );
};

// Helper to generate unique cart item ID for localStorage
const generateCartItemId = (
  productId: number,
  variantId?: number,
  isPersonalized?: boolean,
  backendId?: number,
): string => {
  const base = variantId ? `${productId}-${variantId}` : `${productId}`;

  // Backend cart items should use a stable identifier so updates/removals always target the same line item.
  if (typeof backendId === "number") {
    return `${base}-${isPersonalized ? "personalized" : "standard"}-b${backendId}`;
  }

  if (!isPersonalized) {
    return base;
  }

  // Personalized guest items are separate lines; use sequence + timestamp to avoid key collisions on rapid adds.
  personalizedIdSequence += 1;
  return `${base}-personalized-${Date.now()}-${personalizedIdSequence}`;
};

const ensureUniqueCartItemIds = (items: CartItem[]): CartItem[] => {
  const seen = new Set<string>();

  return items.map((item, index) => {
    let nextId = item.id;

    if (!nextId) {
      nextId = generateCartItemId(item.productId, item.variantId, item.isPersonalized);
    }

    while (seen.has(nextId)) {
      nextId = `${nextId}-dup-${index}`;
    }

    seen.add(nextId);
    return nextId === item.id ? item : { ...item, id: nextId };
  });
};

// Transform backend cart item to frontend format
const transformBackendCartItem = (item: CartItemResponse): CartItem => {
  const basePrice =
    typeof item.unit_price === "string"
      ? parseFloat(item.unit_price)
      : item.unit_price;
  const dp = item.design_payload;
  let surchargeAmount = 0;
  if (dp && typeof dp === "object") {
    // New format: oversizeSurcharges is a Record<layerId, {amount, label}>
    if ("oversizeSurcharges" in dp && dp.oversizeSurcharges && typeof dp.oversizeSurcharges === "object") {
      surchargeAmount += Object.values(dp.oversizeSurcharges as Record<string, { amount: number }>)
        .reduce((s, v) => s + (v?.amount ?? 0), 0);
    } else if ("oversizeSurcharge" in dp && dp.oversizeSurcharge &&
      typeof (dp.oversizeSurcharge as Record<string, unknown>).amount === "number") {
      surchargeAmount += (dp.oversizeSurcharge as { amount: number }).amount;
    }
    if ("multiElementSurcharge" in dp && dp.multiElementSurcharge &&
      typeof (dp.multiElementSurcharge as Record<string, unknown>).amount === "number") {
      surchargeAmount += (dp.multiElementSurcharge as { amount: number }).amount;
    }
    if ("multiTextPlacementSurcharge" in dp && dp.multiTextPlacementSurcharge &&
      typeof (dp.multiTextPlacementSurcharge as Record<string, unknown>).amount === "number") {
      surchargeAmount += (dp.multiTextPlacementSurcharge as { amount: number }).amount;
    }
    if ("elementTextComboSurcharge" in dp && dp.elementTextComboSurcharge &&
      typeof (dp.elementTextComboSurcharge as Record<string, unknown>).amount === "number") {
      surchargeAmount += (dp.elementTextComboSurcharge as { amount: number }).amount;
    }
    if ("largeFontSurcharge" in dp && dp.largeFontSurcharge &&
      typeof (dp.largeFontSurcharge as Record<string, unknown>).amount === "number") {
      surchargeAmount += (dp.largeFontSurcharge as { amount: number }).amount;
    }
  }
  return ({
  id: generateCartItemId(
    item.product_id,
    item.variant_id || undefined,
    item.is_personalized,
    item.id,
  ),
  backendId: item.id,
  productId: item.product_id,
  variantId: item.variant_id || undefined,
  name: item.product_name,
  price: basePrice + surchargeAmount,
  quantity: item.quantity,
  image: item.product_image,
  variant: item.variant_info || undefined,
  isAvailable: item.is_available,
  availableStock: item.available_stock,
  isPreorder: Boolean(item.is_preorder),
  preorderMessage: item.preorder_message || undefined,
  isPersonalized: item.is_personalized,
  designName: item.design_name || undefined,
  designPreviewUrl: item.design_preview_url || undefined,
  designPayload: item.design_payload || undefined,
});
};

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [selectedCartItemIds, setSelectedCartItemIds] = useState<Set<string>>(
    new Set(),
  );
  // Tracks cart item IDs we've already seen so we only auto-select genuinely new items.
  // This prevents re-selecting items the user has explicitly deselected when cartItems
  // changes (e.g., on refreshCart).
  const knownCartItemIdsRef = useRef<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const { user: currentUser, loading: authLoading } = useAuth();
  const currentUserId = currentUser?.uid || null;
  const hasMerged = useRef(false);
  const previousUserId = useRef<string | null>(null);
  const queryClient = useQueryClient();

  const isItemCheckoutEligible = useCallback((item: CartItem) => {
    if (item.isPreorder) {
      return true;
    }

    return !(
      item.isAvailable === false ||
      (typeof item.availableStock === "number" && item.quantity > item.availableStock)
    );
  }, []);

  // Load cart from localStorage (for guests)
  const loadLocalCart = useCallback((): CartItem[] => {
    const stored = localStorage.getItem(CART_STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        return Array.isArray(parsed)
          ? ensureUniqueCartItemIds(
              parsed.map((item) => normalizeCartItem(item as CartItem)),
            )
          : [];
      } catch (error) {
        console.error("Failed to load cart from storage:", error);
      }
    }
    return [];
  }, []);

  // Save cart to localStorage
  const saveLocalCart = useCallback((items: CartItem[]) => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  }, []);

  // Fetch cart from backend
  const fetchBackendCart = useCallback(async (): Promise<CartItem[]> => {
    if (!currentUserId) return [];

    setIsLoading(true);
    setSyncError(null);
    try {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      const response = await queryClient.fetchQuery({
        queryKey: ["cart"],
        queryFn: () => apiService.getCart(),
        staleTime: 0,
      });
      const transformedItems = ensureUniqueCartItemIds(
        response.items.map(transformBackendCartItem),
      );
      setCartItems(transformedItems);
      return transformedItems;
    } catch (error: unknown) {
      console.error("[CartContext] Failed to fetch cart:", error);
      // Only show sync error for non-auth issues
      if (!isAxiosLikeError(error) || error.response?.status !== 401) {
        setSyncError("Failed to load cart");
      } else {
        // For auth errors, load local cart as fallback
        const localItems = loadLocalCart();
        setCartItems(localItems);
      }
      return [];
    } finally {
      setIsLoading(false);
    }
    return [];
  }, [currentUserId, loadLocalCart, queryClient]);

  // Revalidate guest cart stock against live product/variant data
  const refreshGuestCart = useCallback(async () => {
    const localItems = loadLocalCart();

    if (localItems.length === 0) {
      setCartItems([]);
      return;
    }

    const uniqueIds = [...new Set(localItems.map((item) => item.productId))];
    let batchProducts: Product[] = [];
    try {
      batchProducts = await apiService.getProductsByIds(uniqueIds);
      for (const p of batchProducts) {
        queryClient.setQueryData(["product", p.id], p);
      }
    } catch {
      const unavailableItems = localItems.map((item) =>
        normalizeCartItem({
          ...item,
          isAvailable: false,
          availableStock: 0,
          isPreorder: false,
          preorderMessage: undefined,
        }),
      );
      setCartItems(unavailableItems);
      saveLocalCart(unavailableItems);
      return;
    }

    const productMap = new Map(batchProducts.map((p) => [Number(p.id), p]));

    const refreshedItems = localItems.map((item) => {
      const product = productMap.get(item.productId);
      if (!product) {
        return normalizeCartItem({
          ...item,
          isAvailable: false,
          availableStock: 0,
          isPreorder: false,
          preorderMessage: undefined,
        });
      }

      let availableStock: number | undefined =
        typeof product.totalStock === "number" ? product.totalStock : undefined;
      let isAvailable = product.inStock;

      if (item.variantId && product.variants && product.variants.length > 0) {
        const matchedVariant = product.variants.find((v) => v.id === item.variantId);
        if (matchedVariant) {
          availableStock = matchedVariant.stock_quantity;
          isAvailable =
            matchedVariant.is_available && matchedVariant.stock_quantity > 0;
        } else {
          availableStock = 0;
          isAvailable = false;
        }
      }

      const isPreorder =
        Boolean(item.isPreorder) ||
        (Boolean(product.allowPreorder) &&
          (typeof availableStock === "number" ? availableStock <= 0 : !isAvailable));

      return normalizeCartItem({
        ...item,
        name: product.name || item.name,
        price: item.isPersonalized ? item.price : (product.price ?? item.price),
        image: product.image || item.image,
        isAvailable: isAvailable || isPreorder,
        availableStock,
        isPreorder,
        preorderMessage: product.preorderMessage || undefined,
        quantity: Math.max(1, item.quantity || 1),
      });
    });

    setCartItems(refreshedItems);
    saveLocalCart(refreshedItems);
  }, [loadLocalCart, saveLocalCart, queryClient]);

  const refreshCart = useCallback(async () => {
    if (currentUserId) {
      await fetchBackendCart();
      return;
    }

    setIsLoading(true);
    setSyncError(null);
    try {
      await refreshGuestCart();
    } catch {
      setSyncError("Failed to refresh cart");
    } finally {
      setIsLoading(false);
    }
  }, [currentUserId, fetchBackendCart, refreshGuestCart]);

  // Merge localStorage cart with backend cart on login
  const mergeCartsOnLogin = useCallback(async () => {
    if (!currentUserId || hasMerged.current) return;

    const localItems = loadLocalCart();

    if (localItems.length === 0) {
      // No local items to merge, just fetch backend cart
      await fetchBackendCart();
      hasMerged.current = true;
      return;
    }

    setIsLoading(true);
    setSyncError(null);
    // Convert to backend format
    const itemsToMerge: LocalCartItem[] = localItems.map((item) => {
      // Sanitize design_payload to ensure it's serializable
      let sanitizedPayload: Record<string, unknown> | undefined;
      if (item.designPayload) {
        try {
          // Test serialization and remove any non-serializable values
          JSON.stringify(item.designPayload);
          sanitizedPayload = item.designPayload;
        } catch {
          console.warn("[CartContext] design_payload not serializable, omitting:", item.designPayload);
          sanitizedPayload = undefined;
        }
      }
      return {
        product_id: item.productId,
        variant_id: item.variantId,
        quantity: item.quantity,
        is_personalized: item.isPersonalized,
        design_name: item.designName,
        design_preview_url: item.designPreviewUrl,
        design_payload: sanitizedPayload,
      };
    });

    try {
      const response = await queryClient.fetchQuery({
        queryKey: ["cart", "merge"],
        queryFn: () => apiService.mergeCart(itemsToMerge),
        staleTime: 0,
      });
      const transformedItems = ensureUniqueCartItemIds(
        response.items.map(transformBackendCartItem),
      );
      setCartItems(transformedItems);

      // Clear localStorage after successful merge
      localStorage.removeItem(CART_STORAGE_KEY);
      hasMerged.current = true;
    } catch (error: unknown) {
      const axiosError = isAxiosLikeError(error);
      const backendDetail = axiosError && error.response?.data
        ? JSON.stringify(error.response.data)
        : "no response data";
      const errorMessage = axiosError ? (error.message ?? "unknown error") : String(error);
      const status = axiosError ? error.response?.status : undefined;
      console.error("[CartContext] Failed to merge cart:", {
        message: errorMessage,
        status,
        backendDetail,
        itemsToMerge,
      });
      // Only show sync error for non-auth issues
      if (!axiosError || status !== 401) {
        setSyncError("Failed to sync cart");
      }
      // Fallback: keep local cart
      setCartItems(localItems);
    } finally {
      setIsLoading(false);
    }
  }, [currentUserId, loadLocalCart, fetchBackendCart, queryClient]);

  // Handle auth state changes
  useEffect(() => {
    if (authLoading) return;

    // User just logged in
    if (currentUserId && !previousUserId.current) {
      hasMerged.current = false;
      mergeCartsOnLogin();
    }
    // User just logged out
    else if (!currentUserId && previousUserId.current) {
      hasMerged.current = false;
      // Load local cart for guest
      const localItems = loadLocalCart();
      setCartItems(localItems);
      setIsLoading(false);
    }
    // Initial load when not authenticated
    else if (!currentUserId && !previousUserId.current) {
      const localItems = loadLocalCart();
      setCartItems(localItems);
      setIsLoading(false);
    }
    previousUserId.current = currentUserId;
  }, [
    currentUserId,
    authLoading,
    mergeCartsOnLogin,
    loadLocalCart,
  ]);

  // Save to localStorage when cart changes (for guests only)
  useEffect(() => {
    if (!currentUserId && !authLoading && cartItems.length >= 0) {
      saveLocalCart(cartItems);
    }
  }, [cartItems, currentUserId, authLoading, saveLocalCart]);

  useEffect(() => {
    const allCurrentIds = cartItems.map((item) => item.id);
    const eligibleIds = cartItems
      .filter(isItemCheckoutEligible)
      .map((item) => item.id);

    setSelectedCartItemIds((prev) => {
      const next = new Set<string>();

      // Keep explicit user selections that are still valid.
      for (const id of prev) {
        if (eligibleIds.includes(id)) {
          next.add(id);
        }
      }

      // Auto-select only genuinely new eligible items (not seen before).
      // This prevents re-selecting items the user has previously deselected.
      for (const id of eligibleIds) {
        if (!knownCartItemIdsRef.current.has(id)) {
          next.add(id);
        }
      }

      return next;
    });

    // Update the known set AFTER computing selections so the next run treats
    // current items as already-seen.
    knownCartItemIdsRef.current = new Set(allCurrentIds);
  }, [cartItems, isItemCheckoutEligible]);

  const addToCart = async (item: CartItem) => {
    const normalizedItem = normalizeCartItem(item);

    if (currentUser) {
      // Authenticated: sync with backend
      setIsLoading(true);
      setSyncError(null);
      try {
        const prevIds = new Set(cartItems.map((i) => i.id));
        await apiService.addToCart(
          normalizedItem.productId,
          normalizedItem.quantity,
          normalizedItem.variantId,
          normalizedItem.isPreorder,
          normalizedItem.isPersonalized,
          normalizedItem.designName,
          normalizedItem.designPreviewUrl,
          normalizedItem.designPayload,
        );
        const freshItems = await fetchBackendCart();
        // Select ONLY the newly added item(s) so checkout shows just this product
        const newIds = freshItems
          .filter((i) => !prevIds.has(i.id) && isItemCheckoutEligible(i))
          .map((i) => i.id);
        if (newIds.length > 0) {
          setSelectedCartItemIds(new Set(newIds));
        }
      } catch (error: unknown) {
        console.error("Failed to add to cart:", error);
        const axErr = isAxiosLikeError(error) ? error : undefined;
        if (!axErr || axErr.response?.status !== 401) {
          setSyncError("Failed to add item");
        } else {
          // For auth errors, fall back to local storage
          const itemId = generateCartItemId(
            normalizedItem.productId,
            normalizedItem.variantId,
            normalizedItem.isPersonalized,
          );
          if (normalizedItem.isPersonalized) {
            const personalizedItem = { ...normalizedItem, id: itemId };

            setCartItems((prev) => {
              const existing = prev.find((entry) =>
                isSamePersonalizedDesign(entry, personalizedItem),
              );

              if (!existing) {
                return [...prev, personalizedItem];
              }

              const nextQuantity = existing.quantity + normalizedItem.quantity;
              const cappedQuantity = capQuantityForItem(normalizedItem, nextQuantity);

              return prev.map((entry) =>
                entry.id === existing.id
                  ? { ...entry, quantity: Math.max(1, cappedQuantity) }
                  : entry,
              );
            });
          } else {
            const existing = cartItems.find((i) => i.id === itemId);
            if (existing) {
              const nextQuantity = existing.quantity + normalizedItem.quantity;
              const cappedQuantity = capQuantityForItem(normalizedItem, nextQuantity);
              setCartItems((prev) =>
                prev.map((i) =>
                  i.id === itemId
                    ? { ...i, quantity: cappedQuantity }
                    : i,
                ),
              );
            } else {
              const initialQuantity = capQuantityForItem(
                normalizedItem,
                normalizedItem.quantity,
              );
              setCartItems((prev) => [
                ...prev,
                { ...normalizedItem, id: itemId, quantity: Math.max(1, initialQuantity) },
              ]);
            }
          }
        }
        throw error;
      } finally {
        setIsLoading(false);
      }
    } else {
      // Guest: update localStorage
      setCartItems((prev) => {
        const itemId = generateCartItemId(
          normalizedItem.productId,
          normalizedItem.variantId,
          normalizedItem.isPersonalized,
        );
        if (normalizedItem.isPersonalized) {
          const personalizedItem = { ...normalizedItem, id: itemId };
          const existing = prev.find((entry) =>
            isSamePersonalizedDesign(entry, personalizedItem),
          );

          if (!existing) {
            return [...prev, personalizedItem];
          }

          const nextQuantity = existing.quantity + normalizedItem.quantity;
          const cappedQuantity = capQuantityForItem(normalizedItem, nextQuantity);

          return prev.map((entry) =>
            entry.id === existing.id
              ? { ...entry, quantity: Math.max(1, cappedQuantity) }
              : entry,
          );
        }
        // For non-personalized items, merge quantities
        const existing = prev.find((i) => i.id === itemId);
        if (existing) {
          const nextQuantity = existing.quantity + normalizedItem.quantity;
          const cappedQuantity = capQuantityForItem(normalizedItem, nextQuantity);
          return prev.map((i) =>
            i.id === itemId
              ? { ...i, quantity: Math.max(1, cappedQuantity) }
              : i,
          );
        }
        const initialQuantity = capQuantityForItem(
          normalizedItem,
          normalizedItem.quantity,
        );
        return [
          ...prev,
          { ...normalizedItem, id: itemId, quantity: Math.max(1, initialQuantity) },
        ];
      });
    }
  };

  const removeFromCart = async (id: string) => {
    if (currentUser) {
      // Authenticated: sync with backend
      const item = cartItems.find((i) => i.id === id);
      if (!item) return;
      if (!item.backendId) {
        setCartItems((prev) => prev.filter((entry) => entry.id !== id));
        return;
      }

      setIsLoading(true);
      setSyncError(null);
      try {
        await apiService.removeCartItem(item.backendId);
        setCartItems((prev) => prev.filter((item) => item.id !== id));
      } catch (error: unknown) {
        console.error("Failed to remove from cart:", error);
        const axErr = isAxiosLikeError(error) ? error : undefined;
        if (axErr?.response?.status === 404) {
          setCartItems((prev) => prev.filter((entry) => entry.id !== id));
          return;
        }
        // Only show sync error for non-auth issues
        if (!axErr || axErr.response?.status !== 401) {
          setSyncError("Failed to remove item");
          throw error;
        } else {
          // For auth errors, remove locally
          setCartItems((prev) => prev.filter((item) => item.id !== id));
        }
      } finally {
        setIsLoading(false);
      }
    } else {
      // Guest: update localStorage
      setCartItems((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const updateQuantity = async (id: string, quantity: number) => {
    if (quantity <= 0) {
      await removeFromCart(id);
      return;
    }

    const localItem = cartItems.find((i) => i.id === id);
    const cappedQuantity =
      localItem
        ? capQuantityForItem(localItem, quantity)
        : quantity;

    if (currentUser) {
      // Authenticated: sync with backend
      const item = cartItems.find((i) => i.id === id);
      if (!item) return;
      if (!item.backendId) {
        setCartItems((prev) =>
          prev.map((entry) =>
            entry.id === id ? { ...entry, quantity: cappedQuantity } : entry,
          ),
        );
        return;
      }

      setIsLoading(true);
      setSyncError(null);
      try {
        await apiService.updateCartItem(item.backendId, cappedQuantity);
        setCartItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, quantity: cappedQuantity } : item,
          ),
        );
      } catch (error: unknown) {
        console.error("Failed to update quantity:", error);
        const axErr = isAxiosLikeError(error) ? error : undefined;
        if (axErr?.response?.status === 404) {
          setCartItems((prev) =>
            prev.map((entry) =>
              entry.id === id ? { ...entry, quantity: cappedQuantity } : entry,
            ),
          );
          return;
        }
        if (!axErr || axErr.response?.status !== 401) {
          setSyncError("Failed to update quantity");
        } else {
          // For auth errors, update locally
          setCartItems((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, quantity: cappedQuantity } : item,
            ),
          );
        }
        throw error;
      } finally {
        setIsLoading(false);
      }
    } else {
      // Guest: update localStorage
      setCartItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, quantity: cappedQuantity } : item,
        ),
      );
    }
  };

  const clearCart = async () => {
    if (currentUser) {
      // Authenticated: sync with backend
      setIsLoading(true);
      setSyncError(null);
      try {
        await apiService.clearCart();
        setCartItems([]);
      } catch (error: unknown) {
        console.error("Failed to clear cart:", error);
        const axErr = isAxiosLikeError(error) ? error : undefined;
        // Only show sync error for non-auth issues
        if (!axErr || axErr.response?.status !== 401) {
          setSyncError("Failed to clear cart");
          throw error;
        } else {
          // For auth errors, clear locally
          setCartItems([]);
        }
      } finally {
        setIsLoading(false);
      }
    } else {
      // Guest: clear localStorage
      setCartItems([]);
    }
  };

  const getCartTotal = () => {
    return cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  };

  const toggleCartItemSelection = (id: string) => {
    const item = cartItems.find((i) => i.id === id);
    if (!item || !isItemCheckoutEligible(item)) return;

    setSelectedCartItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectAllForCheckout = () => {
    const eligibleIds = cartItems
      .filter(isItemCheckoutEligible)
      .map((item) => item.id);
    setSelectedCartItemIds(new Set(eligibleIds));
  };

  const clearCheckoutSelection = () => {
    setSelectedCartItemIds(new Set());
  };

  const getSelectedCheckoutItems = () => {
    return cartItems.filter(
      (item) => selectedCartItemIds.has(item.id) && isItemCheckoutEligible(item),
    );
  };

  const getSelectedCheckoutTotal = () => {
    return getSelectedCheckoutItems().reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
  };

  return (
    <CartContext.Provider
      value={{
        cartItems,
        selectedCartItemIds,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        refreshCart,
        toggleCartItemSelection,
        selectAllForCheckout,
        clearCheckoutSelection,
        getSelectedCheckoutItems,
        getSelectedCheckoutTotal,
        getCartTotal,
        isLoading,
        syncError,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within CartProvider");
  }
  return context;
};
