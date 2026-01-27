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
import type { WishlistItemResponse, LocalWishlistItem } from "../services/api";

export interface WishlistItem {
  id: string;
  backendId?: number; // Backend wishlist item ID for authenticated users
  productId: number;
  name: string;
  price: number;
  image?: string;
  category?: string;
}

interface WishlistContextType {
  wishlistItems: WishlistItem[];
  addToWishlist: (item: WishlistItem) => Promise<void>;
  removeFromWishlist: (id: string) => Promise<void>;
  clearWishlist: () => Promise<void>;
  isInWishlist: (id: string) => boolean;
  isLoading: boolean;
  syncError: string | null;
}

const WishlistContext = createContext<WishlistContextType | undefined>(
  undefined,
);

const WISHLIST_STORAGE_KEY = "kst_wishlist";

// Helper to generate unique wishlist item ID for localStorage
const generateWishlistItemId = (productId: number): string => {
  return `${productId}`;
};

// Transform backend wishlist item to frontend format
const transformBackendWishlistItem = (
  item: WishlistItemResponse,
): WishlistItem => ({
  id: generateWishlistItemId(item.product_id),
  backendId: item.id,
  productId: item.product_id,
  name: item.product_name,
  price:
    typeof item.product_price === "string"
      ? parseFloat(item.product_price)
      : item.product_price,
  image: item.product_image,
  category: item.product_category,
});

export const WishlistProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const { user: currentUser, loading: authLoading } = useAuth();
  const hasMerged = useRef(false);
  const previousUserId = useRef<string | null>(null);

  // Load wishlist from localStorage (for guests)
  const loadLocalWishlist = useCallback((): WishlistItem[] => {
    const stored = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (error) {
        console.error("Failed to load wishlist from storage:", error);
      }
    }
    return [];
  }, []);

  // Save wishlist to localStorage
  const saveLocalWishlist = useCallback((items: WishlistItem[]) => {
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(items));
  }, []);

  // Fetch wishlist from backend
  const fetchBackendWishlist = useCallback(async () => {
    if (!currentUser) return;

    setIsLoading(true);
    setSyncError(null);
    try {
      const response = await apiService.getWishlist();
      const transformedItems = response.items.map(transformBackendWishlistItem);
      setWishlistItems(transformedItems);
    } catch (error: any) {
      console.error("Failed to fetch wishlist:", error);
      // Only show sync error for non-auth issues
      if (error.response?.status !== 401) {
        setSyncError("Failed to load wishlist");
      } else {
        // For auth errors, load local wishlist as fallback
        const localItems = loadLocalWishlist();
        setWishlistItems(localItems);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  // Merge localStorage wishlist with backend wishlist on login
  const mergeWishlistOnLogin = useCallback(async () => {
    if (!currentUser || hasMerged.current) return;

    const localItems = loadLocalWishlist();
    console.log(
      "[WishlistContext] Merging wishlist on login. Local items:",
      localItems.length,
    );

    if (localItems.length === 0) {
      // No local items to merge, just fetch backend wishlist
      console.log(
        "[WishlistContext] No local items to merge, fetching backend wishlist",
      );
      await fetchBackendWishlist();
      hasMerged.current = true;
      return;
    }

    setIsLoading(true);
    setSyncError(null);
    try {
      // Convert to backend format
      const itemsToMerge: LocalWishlistItem[] = localItems.map((item) => ({
        product_id: item.productId,
      }));

      console.log(
        "[WishlistContext] Sending merge request with items:",
        itemsToMerge,
      );
      const response = await apiService.mergeWishlist(itemsToMerge);
      const transformedItems = response.items.map(transformBackendWishlistItem);
      setWishlistItems(transformedItems);

      // Clear localStorage after successful merge
      localStorage.removeItem(WISHLIST_STORAGE_KEY);
      hasMerged.current = true;
      console.log(
        "[WishlistContext] Wishlist merged successfully. Total items:",
        transformedItems.length,
      );
    } catch (error: any) {
      console.error("[WishlistContext] Failed to merge wishlist:", error);
      // Only show sync error for non-auth issues
      if (error.response?.status !== 401) {
        setSyncError("Failed to sync wishlist");
      }
      // Fallback: keep local wishlist
      setWishlistItems(localItems);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, loadLocalWishlist, fetchBackendWishlist]);

  // Handle auth state changes
  useEffect(() => {
    if (authLoading) return;

    const currentUserId = currentUser?.uid || null;
    console.log(
      "[WishlistContext] Auth state change. User ID:",
      currentUserId,
      "Previous:",
      previousUserId.current,
    );

    // User just logged in
    if (currentUserId && !previousUserId.current) {
      console.log(
        "[WishlistContext] User logged in, triggering wishlist merge",
      );
      hasMerged.current = false;
      mergeWishlistOnLogin();
    }
    // User just logged out
    else if (!currentUserId && previousUserId.current) {
      console.log("[WishlistContext] User logged out, loading local wishlist");
      hasMerged.current = false;
      // Load local wishlist for guest
      const localItems = loadLocalWishlist();
      setWishlistItems(localItems);
    }
    // Initial load when not authenticated
    else if (!currentUserId && !previousUserId.current) {
      console.log("[WishlistContext] Initial load as guest");
      const localItems = loadLocalWishlist();
      setWishlistItems(localItems);
    }

    previousUserId.current = currentUserId;
  }, [currentUser, authLoading, mergeWishlistOnLogin, loadLocalWishlist]);

  // Save to localStorage when wishlist changes (for guests only)
  useEffect(() => {
    if (!currentUser && !authLoading && wishlistItems.length >= 0) {
      saveLocalWishlist(wishlistItems);
    }
  }, [wishlistItems, currentUser, authLoading, saveLocalWishlist]);

  const addToWishlist = async (item: WishlistItem) => {
    if (currentUser) {
      // Authenticated: sync with backend
      setIsLoading(true);
      setSyncError(null);
      try {
        await apiService.addToWishlist(item.productId);
        await fetchBackendWishlist(); // Refresh wishlist from backend
      } catch (error: any) {
        console.error("Failed to add to wishlist:", error);
        setSyncError("Failed to add item");
        throw error;
      } finally {
        setIsLoading(false);
      }
    } else {
      // Guest: update localStorage
      setWishlistItems((prev) => {
        const itemId = generateWishlistItemId(item.productId);
        const existing = prev.find((i) => i.id === itemId);
        if (existing) {
          return prev; // Already in wishlist
        }
        return [...prev, { ...item, id: itemId }];
      });
    }
  };

  const removeFromWishlist = async (id: string) => {
    if (currentUser) {
      // Authenticated: sync with backend
      const item = wishlistItems.find((i) => i.id === id);
      if (!item?.backendId) {
        // Try removing by product ID
        const productId = parseInt(id);
        if (!isNaN(productId)) {
          try {
            setIsLoading(true);
            await apiService.removeWishlistItemByProduct(productId);
            setWishlistItems((prev) => prev.filter((i) => i.id !== id));
          } catch (error: any) {
            console.error("Failed to remove from wishlist:", error);
            setSyncError("Failed to remove item");
            throw error;
          } finally {
            setIsLoading(false);
          }
        }
        return;
      }

      setIsLoading(true);
      setSyncError(null);
      try {
        await apiService.removeWishlistItem(item.backendId);
        setWishlistItems((prev) => prev.filter((i) => i.id !== id));
      } catch (error: any) {
        console.error("Failed to remove from wishlist:", error);
        setSyncError("Failed to remove item");
        throw error;
      } finally {
        setIsLoading(false);
      }
    } else {
      // Guest: update localStorage
      setWishlistItems((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const clearWishlist = async () => {
    if (currentUser) {
      // Authenticated: sync with backend
      setIsLoading(true);
      setSyncError(null);
      try {
        await apiService.clearWishlist();
        setWishlistItems([]);
      } catch (error: any) {
        console.error("Failed to clear wishlist:", error);
        setSyncError("Failed to clear wishlist");
        throw error;
      } finally {
        setIsLoading(false);
      }
    } else {
      // Guest: update localStorage
      setWishlistItems([]);
    }
  };

  const isInWishlist = (id: string): boolean => {
    return wishlistItems.some(
      (item) => item.id === id || item.productId === parseInt(id),
    );
  };

  return (
    <WishlistContext.Provider
      value={{
        wishlistItems,
        addToWishlist,
        removeFromWishlist,
        clearWishlist,
        isInWishlist,
        isLoading,
        syncError,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
};

export const useWishlist = () => {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used within WishlistProvider");
  }
  return context;
};
