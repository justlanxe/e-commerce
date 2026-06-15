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

import type { Product, WishlistItem } from "../services/api";

interface WishlistContextType {
  wishlistItems: WishlistItem[];
  addToWishlist: (productId: number, productInfo?: Partial<WishlistItem>) => Promise<WishlistItem | void>;
  removeFromWishlist: (itemId: number) => Promise<void>;
  isInWishlist: (productId: number) => boolean;
  isLoading: boolean;
  error: string | null;
}

const WishlistContext = createContext<WishlistContextType | undefined>(
  undefined,
);

const LOCAL_KEY = "local_wishlist";

const normalizeLocalItem = (it: WishlistItem): WishlistItem => {
  const rec = it as unknown as Record<string, unknown>;
  return {
    ...it,
    product_price: Number(rec.product_price) || 0,
    product_description: (rec.product_description as string) || undefined,
    product_in_stock:
      typeof rec.product_in_stock === "boolean"
        ? rec.product_in_stock
        : undefined,
    product_total_stock:
      typeof rec.product_total_stock === "number"
        ? rec.product_total_stock
        : undefined,
  };
};

const loadLocalWishlist = (): WishlistItem[] => {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return (parsed as WishlistItem[]).map(normalizeLocalItem);
    }
    if (parsed && typeof parsed === "object" && Array.isArray(parsed.items)) {
      return (parsed.items as WishlistItem[]).map(normalizeLocalItem);
    }
    return [];
  } catch {
    return [];
  }
};

const saveLocalWishlist = (items: WishlistItem[]) => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(items));
  } catch (e) {
    console.error("Error saving local wishlist:", e);
  }
};

export const WishlistProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.uid || null;
  const previousUserId = useRef<string | null>(null);
  const hasMerged = useRef(false);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const fetchBackendWishlist = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    setError(null);
    try {
      queryClient.invalidateQueries({ queryKey: ["wishlist"] });
      const items = await queryClient.fetchQuery({
        queryKey: ["wishlist"],
        queryFn: () => apiService.getWishlist(),
        staleTime: 0,
      });
      setWishlistItems(items);
    } catch (err) {
      console.error("Error fetching wishlist:", err);
      setError("Failed to load wishlist");
    } finally {
      setIsLoading(false);
    }
  }, [userId, queryClient]);

  const mergeWishlistOnLogin = useCallback(async () => {
    if (!userId || hasMerged.current) return;

    const localItems = loadLocalWishlist();
    if (localItems.length === 0) {
      await fetchBackendWishlist();
      hasMerged.current = true;
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const itemsToMerge = localItems.map((item) => ({
        product_id: item.product_id,
      }));
      const mergedItems = await apiService.mergeWishlist(itemsToMerge);
      setWishlistItems(mergedItems);
      localStorage.removeItem(LOCAL_KEY);
      hasMerged.current = true;
    } catch (err) {
      console.error("Failed to merge wishlist:", err);
      setError("Failed to sync wishlist");
      setWishlistItems(localItems);
    } finally {
      setIsLoading(false);
    }
  }, [userId, fetchBackendWishlist]);

  // Load and hydrate guest wishlist from localStorage
  const loadGuestWishlist = useCallback(async () => {
    const localItems = loadLocalWishlist();
    if (localItems.length === 0) {
      setWishlistItems([]);
      return;
    }

    const itemsNeedingHydration = localItems.filter(
      (item) =>
        !item.product_image ||
        !item.product_description ||
        Number(item.product_price) <= 0 ||
        typeof item.product_in_stock !== "boolean" ||
        typeof item.product_total_stock !== "number",
    );

    if (itemsNeedingHydration.length === 0) {
      setWishlistItems(localItems);
      return;
    }

    const hydrationIds = itemsNeedingHydration.map((item) => item.product_id);
    let batchProducts: Product[] = [];
    try {
      batchProducts = await apiService.getProductsByIds(hydrationIds);
      for (const p of batchProducts) {
        queryClient.setQueryData(["product", p.id], p);
      }
    } catch (batchError) {
      console.warn("Unable to batch-hydrate wishlist products", batchError);
    }
    const productMap = new Map(batchProducts.map((p) => [Number(p.id), p]));

    const hydrated = localItems.map((item) => {
      const needsHydration =
        !item.product_image ||
        !item.product_description ||
        Number(item.product_price) <= 0 ||
        typeof item.product_in_stock !== "boolean" ||
        typeof item.product_total_stock !== "number";

      if (!needsHydration) return item;

      const product = productMap.get(item.product_id);
      if (!product) return item;

      return {
        ...item,
        product_name: item.product_name || product.name,
        product_price:
          Number(item.product_price) > 0
            ? item.product_price
            : Number(product.price) || 0,
        product_image: item.product_image || product.image || undefined,
        product_description:
          item.product_description || product.description || undefined,
        product_category: item.product_category || product.category || undefined,
        product_in_stock: product.inStock,
        product_total_stock:
          typeof product.totalStock === "number"
            ? product.totalStock
            : undefined,
      };
    });

    saveLocalWishlist(hydrated);
    setWishlistItems(hydrated);
  }, [queryClient]);

  // Handle auth state changes (login merge, logout reset, initial load)
  useEffect(() => {
    if (authLoading) return;

    // User just logged in → merge guest items into backend
    if (userId && !previousUserId.current) {
      hasMerged.current = false;
      mergeWishlistOnLogin();
    }
    // User just logged out → load local guest wishlist
    else if (!userId && previousUserId.current) {
      hasMerged.current = false;
      loadGuestWishlist();
    }
    // Initial load (no user) → load local guest wishlist
    else if (!userId && !previousUserId.current) {
      loadGuestWishlist();
    }

    previousUserId.current = userId;
  }, [userId, authLoading, mergeWishlistOnLogin, loadGuestWishlist]);

  // Add item to wishlist
  const addToWishlist = useCallback(
    async (productId: number, productInfo?: Partial<WishlistItem>) => {
      // Guest user: persist locally
      if (!userId) {
        setIsLoading(true);
        setError(null);
        try {
          let hydratedProductInfo = { ...productInfo };

          if (
            typeof hydratedProductInfo.product_in_stock !== "boolean" ||
            typeof hydratedProductInfo.product_total_stock !== "number"
          ) {
            try {
              const product = await queryClient.fetchQuery({
                queryKey: ["product", String(productId)],
                queryFn: () => apiService.getProductById(productId),
                staleTime: 30_000,
              });
              hydratedProductInfo = {
                ...hydratedProductInfo,
                product_name: hydratedProductInfo.product_name || product.name,
                product_price:
                  Number(hydratedProductInfo.product_price) > 0
                    ? hydratedProductInfo.product_price
                    : Number(product.price) || 0,
                product_image: hydratedProductInfo.product_image || product.image || undefined,
                product_description:
                  hydratedProductInfo.product_description || product.description || undefined,
                product_category: hydratedProductInfo.product_category || product.category || undefined,
                product_in_stock: product.inStock,
                product_total_stock:
                  typeof product.totalStock === "number"
                    ? product.totalStock
                    : undefined,
              };
            } catch (hydrateError) {
              console.warn(
                `Unable to hydrate stock fields for wishlist product ${productId}`,
                hydrateError,
              );
            }
          }

          const newItem: WishlistItem = {
            id: Date.now(),
            product_id: productId,
            product_name: hydratedProductInfo?.product_name || "Unknown Product",
            product_price: Number(hydratedProductInfo?.product_price) || 0,
            product_image: hydratedProductInfo?.product_image || undefined,
            product_category: hydratedProductInfo?.product_category || undefined,
            product_description: hydratedProductInfo?.product_description || undefined,
            product_in_stock: hydratedProductInfo?.product_in_stock,
            product_total_stock: hydratedProductInfo?.product_total_stock,
            added_at: new Date().toISOString(),
          };

          setWishlistItems((prev) => {
            if (prev.some((it) => it.product_id === productId)) return prev;
            const updated = [...prev, newItem];
            saveLocalWishlist(updated);
            return updated;
          });

          return newItem;
        } catch (err) {
          console.error("Error adding to local wishlist:", err);
          setError("Failed to add to wishlist.");
          throw err;
        } finally {
          setIsLoading(false);
        }
      }

      // Authenticated user: call backend
      setIsLoading(true);
      setError(null);
      try {
        const newItem = await apiService.addToWishlist(productId);
        setWishlistItems((prev) => [...prev, newItem]);
        return newItem;
      } catch (err: unknown) {
        console.error("Error adding to wishlist:", err);
        setError(
          (err as { response?: { data?: { error?: string } } })?.response?.data
            ?.error || "Failed to add to wishlist",
        );
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [userId, queryClient],
  );

  // Remove item from wishlist
  const removeFromWishlist = useCallback(
    async (itemId: number) => {
      if (!userId) {
        setIsLoading(true);
        setError(null);
        try {
          setWishlistItems((prev) => {
            const updated = prev.filter((item) => item.id !== itemId);
            saveLocalWishlist(updated);
            return updated;
          });
          return;
        } catch (err) {
          console.error("Error removing from local wishlist:", err);
          setError("Failed to remove from wishlist");
          throw err;
        } finally {
          setIsLoading(false);
        }
      }

      setIsLoading(true);
      setError(null);
      try {
        await apiService.removeFromWishlist(itemId);
        setWishlistItems((prev) => prev.filter((item) => item.id !== itemId));
      } catch (err) {
        console.error("Error removing from wishlist:", err);
        setError("Failed to remove from wishlist");
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [userId],
  );

  // Check if product is in wishlist
  const isInWishlist = useCallback(
    (productId: number) => {
      return wishlistItems.some((item) => item.product_id === productId);
    },
    [wishlistItems],
  );

  return (
    <WishlistContext.Provider
      value={{
        wishlistItems,
        addToWishlist,
        removeFromWishlist,
        isInWishlist,
        isLoading,
        error,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useWishlist = () => {
  const context = useContext(WishlistContext);
  if (context === undefined) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return context;
};
