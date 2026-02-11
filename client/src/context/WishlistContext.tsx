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
  addToWishlist: (productId: number) => Promise<void>;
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
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch wishlist from backend
  const fetchWishlist = useCallback(async () => {
    if (!user) {
      setWishlistItems([]);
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
  }, [user]);

  // Load wishlist when user logs in
  useEffect(() => {
    fetchWishlist();
  }, [fetchWishlist]);

  // Add item to wishlist
  const addToWishlist = useCallback(
    async (productId: number) => {
      if (!user) {
        setError("Please log in to add items to wishlist");
        return;
      }

      setIsLoading(true);
      setError(null);
      try {
        const newItem = await apiService.addToWishlist(productId);
        setWishlistItems((prev) => [...prev, newItem]);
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
    [user],
  );

  // Remove item from wishlist
  const removeFromWishlist = useCallback(
    async (itemId: number) => {
      if (!user) return;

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
    [user],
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

export const useWishlist = () => {
  const context = useContext(WishlistContext);
  if (context === undefined) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return context;
};
