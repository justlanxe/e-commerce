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
import type { CartItemResponse, LocalCartItem } from "../services/api";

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
  isPersonalized?: boolean;
  designName?: string;
  designPreviewUrl?: string;
  designPayload?: Record<string, unknown>;
}

interface CartContextType {
  cartItems: CartItem[];
  addToCart: (item: CartItem) => Promise<void>;
  removeFromCart: (id: string) => Promise<void>;
  updateQuantity: (id: string, quantity: number) => Promise<void>;
  clearCart: () => Promise<void>;
  getCartTotal: () => number;
  isLoading: boolean;
  syncError: string | null;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = "kst_cart";

// Helper to generate unique cart item ID for localStorage
const generateCartItemId = (
  productId: number,
  variantId?: number,
  isPersonalized?: boolean,
): string => {
  const base = variantId ? `${productId}-${variantId}` : `${productId}`;
  // For personalized items, append timestamp to ensure uniqueness (each add creates separate entry)
  return isPersonalized ? `${base}-personalized-${Date.now()}` : base;
};

// Transform backend cart item to frontend format
const transformBackendCartItem = (item: CartItemResponse): CartItem => ({
  id: generateCartItemId(
    item.product_id,
    item.variant_id || undefined,
    item.is_personalized,
  ),
  backendId: item.id,
  productId: item.product_id,
  variantId: item.variant_id || undefined,
  name: item.product_name,
  price:
    typeof item.unit_price === "string"
      ? parseFloat(item.unit_price)
      : item.unit_price,
  quantity: item.quantity,
  image: item.product_image,
  variant: item.variant_info || undefined,
  isPersonalized: item.is_personalized,
  designName: item.design_name || undefined,
  designPreviewUrl: item.design_preview_url || undefined,
  designPayload: item.design_payload || undefined,
});

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const { user: currentUser, loading: authLoading } = useAuth();
  const hasMerged = useRef(false);
  const previousUserId = useRef<string | null>(null);

  // Load cart from localStorage (for guests)
  const loadLocalCart = useCallback((): CartItem[] => {
    const stored = localStorage.getItem(CART_STORAGE_KEY);
    if (stored) {
      try {
        return JSON.parse(stored);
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
  const fetchBackendCart = useCallback(async () => {
    if (!currentUser) return;

    setIsLoading(true);
    setSyncError(null);
    try {
      const response = await apiService.getCart();
      const transformedItems = response.items.map(transformBackendCartItem);
      setCartItems(transformedItems);
    } catch (error: any) {
      console.error("[CartContext] Failed to fetch cart:", error);
      // Only show sync error for non-auth issues
      if (error.response?.status !== 401) {
        setSyncError("Failed to load cart");
      } else {
        // For auth errors, load local cart as fallback
        const localItems = loadLocalCart();
        setCartItems(localItems);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  // Merge localStorage cart with backend cart on login
  const mergeCartsOnLogin = useCallback(async () => {
    if (!currentUser || hasMerged.current) return;

    const localItems = loadLocalCart();

    if (localItems.length === 0) {
      // No local items to merge, just fetch backend cart
      await fetchBackendCart();
      hasMerged.current = true;
      return;
    }

    setIsLoading(true);
    setSyncError(null);
    try {
      // Convert to backend format
      const itemsToMerge: LocalCartItem[] = localItems.map((item) => ({
        product_id: item.productId,
        variant_id: item.variantId,
        quantity: item.quantity,
        is_personalized: item.isPersonalized,
        design_name: item.designName,
        design_preview_url: item.designPreviewUrl,
        design_payload: item.designPayload,
      }));

      const response = await apiService.mergeCart(itemsToMerge);
      const transformedItems = response.items.map(transformBackendCartItem);
      setCartItems(transformedItems);

      // Clear localStorage after successful merge
      localStorage.removeItem(CART_STORAGE_KEY);
      hasMerged.current = true;
    } catch (error: any) {
      console.error("[CartContext] Failed to merge cart:", error);
      // Only show sync error for non-auth issues
      if (error.response?.status !== 401) {
        setSyncError("Failed to sync cart");
      }
      // Fallback: keep local cart
      setCartItems(localItems);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, loadLocalCart, fetchBackendCart]);

  // Handle auth state changes
  useEffect(() => {
    if (authLoading) return;

    const currentUserId = currentUser?.uid || null;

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
    // User remained authenticated
    else if (currentUserId && previousUserId.current === currentUserId) {
      fetchBackendCart();
    }

    previousUserId.current = currentUserId;
  }, [
    currentUser,
    authLoading,
    mergeCartsOnLogin,
    loadLocalCart,
    fetchBackendCart,
  ]);

  // Save to localStorage when cart changes (for guests only)
  useEffect(() => {
    if (!currentUser && !authLoading && cartItems.length >= 0) {
      saveLocalCart(cartItems);
    }
  }, [cartItems, currentUser, authLoading, saveLocalCart]);

  const addToCart = async (item: CartItem) => {
    if (currentUser) {
      // Authenticated: sync with backend
      setIsLoading(true);
      setSyncError(null);
      try {
        await apiService.addToCart(
          item.productId,
          item.quantity,
          item.variantId,
          item.isPersonalized,
          item.designName,
          item.designPreviewUrl,
          item.designPayload,
        );
        await fetchBackendCart(); // Refresh cart from backend
      } catch (error: any) {
        console.error("Failed to add to cart:", error);
        // Check for minimum quantity error
        if (error.response?.data?.minimum_quantity) {
          setSyncError(
            `Minimum quantity: ${error.response.data.minimum_quantity}`,
          );
        } else if (error.response?.status !== 401) {
          setSyncError("Failed to add item");
        } else {
          // For auth errors, fall back to local storage
          const itemId = generateCartItemId(
            item.productId,
            item.variantId,
            item.isPersonalized,
          );
          // For personalized items, always create new entry
          if (item.isPersonalized) {
            setCartItems((prev) => [...prev, { ...item, id: itemId }]);
          } else {
            const existing = cartItems.find((i) => i.id === itemId);
            if (existing) {
              setCartItems((prev) =>
                prev.map((i) =>
                  i.id === itemId
                    ? { ...i, quantity: i.quantity + item.quantity }
                    : i,
                ),
              );
            } else {
              setCartItems((prev) => [...prev, { ...item, id: itemId }]);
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
          item.productId,
          item.variantId,
          item.isPersonalized,
        );
        // For personalized items, always create new entry (don't merge)
        if (item.isPersonalized) {
          return [...prev, { ...item, id: itemId }];
        }
        // For non-personalized items, merge quantities
        const existing = prev.find((i) => i.id === itemId);
        if (existing) {
          return prev.map((i) =>
            i.id === itemId
              ? { ...i, quantity: i.quantity + item.quantity }
              : i,
          );
        }
        return [...prev, { ...item, id: itemId }];
      });
    }
  };

  const removeFromCart = async (id: string) => {
    if (currentUser) {
      // Authenticated: sync with backend
      const item = cartItems.find((i) => i.id === id);
      if (!item?.backendId) return;

      setIsLoading(true);
      setSyncError(null);
      try {
        await apiService.removeCartItem(item.backendId);
        setCartItems((prev) => prev.filter((item) => item.id !== id));
      } catch (error: any) {
        console.error("Failed to remove from cart:", error);
        // Only show sync error for non-auth issues
        if (error.response?.status !== 401) {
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

    if (currentUser) {
      // Authenticated: sync with backend
      const item = cartItems.find((i) => i.id === id);
      if (!item?.backendId) return;

      setIsLoading(true);
      setSyncError(null);
      try {
        await apiService.updateCartItem(item.backendId, quantity);
        setCartItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, quantity } : item)),
        );
      } catch (error: any) {
        console.error("Failed to update quantity:", error);
        // Check for minimum quantity error
        if (error.response?.data?.minimum_quantity) {
          setSyncError(
            `Minimum quantity: ${error.response.data.minimum_quantity}`,
          );
        } else if (error.response?.status !== 401) {
          setSyncError("Failed to update quantity");
        } else {
          // For auth errors, update locally
          setCartItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, quantity } : item)),
          );
        }
        throw error;
      } finally {
        setIsLoading(false);
      }
    } else {
      // Guest: update localStorage
      setCartItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, quantity } : item)),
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
      } catch (error: any) {
        console.error("Failed to clear cart:", error);
        // Only show sync error for non-auth issues
        if (error.response?.status !== 401) {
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

  return (
    <CartContext.Provider
      value={{
        cartItems,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        getCartTotal,
        isLoading,
        syncError,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within CartProvider");
  }
  return context;
};
