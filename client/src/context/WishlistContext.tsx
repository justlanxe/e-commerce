import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { useAuth } from "./AuthContext";
import { apiService } from "../services/api";

import type { WishlistItem } from "../services/api";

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

export const WishlistProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user } = useAuth();
  const userId = user?.uid || null;
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch wishlist from backend or localStorage
  const LOCAL_KEY = "local_wishlist";
  const fetchWishlist = useCallback(async () => {
    if (!userId) {
      // Load wishlist from localStorage for guest users (normalize older shapes)
      try {
        const raw = localStorage.getItem(LOCAL_KEY);
        if (raw) {
          const parsedRaw = JSON.parse(raw);
          // Ensure parsed value is an array
          if (Array.isArray(parsedRaw)) {
            const normalized = (parsedRaw as WishlistItem[]).map((it) => {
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
            });
            const itemsNeedingHydration = normalized.filter(
              (item) =>
                !item.product_image ||
                !item.product_description ||
                Number(item.product_price) <= 0 ||
                typeof item.product_in_stock !== "boolean" ||
                typeof item.product_total_stock !== "number",
            );

            if (itemsNeedingHydration.length > 0) {
              const hydrated = await Promise.all(
                normalized.map(async (item) => {
                  const needsHydration =
                    !item.product_image ||
                    !item.product_description ||
                    Number(item.product_price) <= 0 ||
                    typeof item.product_in_stock !== "boolean" ||
                    typeof item.product_total_stock !== "number";

                  if (!needsHydration) {
                    return item;
                  }

                  try {
                    const product = await apiService.getProductById(item.product_id);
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
                  } catch (hydrateError) {
                    console.warn(
                      `Unable to hydrate wishlist product ${item.product_id}`,
                      hydrateError,
                    );
                    return item;
                  }
                }),
              );

              try {
                localStorage.setItem(LOCAL_KEY, JSON.stringify(hydrated));
              } catch (storageError) {
                console.error("Error saving hydrated wishlist:", storageError);
              }

              setWishlistItems(hydrated);
            } else {
              setWishlistItems(normalized);
            }
          } else if (
            parsedRaw &&
            typeof parsedRaw === "object" &&
            Array.isArray((parsedRaw as Record<string, unknown>).items)
          ) {
            // older shape { items: [...] }
            const rawItems = (parsedRaw as Record<string, unknown>).items as Record<string, unknown>[];
            const normalized = rawItems.map((it) => ({
              ...it,
              product_price: Number(it.product_price) || 0,
              product_description: it.product_description || undefined,
              product_in_stock:
                typeof it.product_in_stock === "boolean"
                  ? it.product_in_stock
                  : undefined,
              product_total_stock:
                typeof it.product_total_stock === "number"
                  ? it.product_total_stock
                  : undefined,
            }));
            setWishlistItems(normalized as WishlistItem[]);
          } else {
            // Not an array - reset to empty to avoid rendering errors
            console.warn("local_wishlist is not an array, resetting");
            setWishlistItems([]);
          }
        } else {
          setWishlistItems([]);
        }
      } catch (err) {
        console.error("Error reading local wishlist:", err);
        setWishlistItems([]);
      }
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const items = await apiService.getWishlist();
      setWishlistItems(items);
    } catch (err) {
      console.error("Error fetching wishlist:", err);
      setError("Failed to load wishlist");
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  // Load wishlist when user logs in
  useEffect(() => {
    fetchWishlist();
  }, [fetchWishlist]);

  // Add item to wishlist
  const addToWishlist = useCallback(
    async (productId: number, productInfo?: Partial<WishlistItem>) => {
      // Guest user: persist locally
      if (!userId) {
        setIsLoading(true);
        setError(null);
        try {
          let hydratedProductInfo = { ...productInfo };

          // Ensure guest wishlist entries carry stock flags immediately so UI state
          // (Add to Cart vs Pre-order) is correct without requiring a page refresh.
          if (
            typeof hydratedProductInfo.product_in_stock !== "boolean" ||
            typeof hydratedProductInfo.product_total_stock !== "number"
          ) {
            try {
              const product = await apiService.getProductById(productId);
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
            // store description if provided
            product_description: hydratedProductInfo?.product_description || undefined,
            product_in_stock: hydratedProductInfo?.product_in_stock,
            product_total_stock: hydratedProductInfo?.product_total_stock,
            added_at: new Date().toISOString(),
          };

          setWishlistItems((prev) => {
            if (prev.some((it) => it.product_id === productId)) return prev;
            const updated = [...prev, newItem];
            try {
              localStorage.setItem(LOCAL_KEY, JSON.stringify(updated));
            } catch (e) {
              console.error("Error saving local wishlist:", e);
            }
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
    [userId],
  );

  // Remove item from wishlist
  const removeFromWishlist = useCallback(
    async (itemId: number) => {
      // Guest user: remove from localStorage
      if (!userId) {
        setIsLoading(true);
        setError(null);
        try {
          setWishlistItems((prev) => {
            const updated = prev.filter((item) => item.id !== itemId);
            try {
              localStorage.setItem(LOCAL_KEY, JSON.stringify(updated));
            } catch (e) {
              console.error("Error saving local wishlist:", e);
            }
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

      // Authenticated user: call backend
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
