import React, { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import { Trash2, ShoppingCart, Heart } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useWishlist } from "../context/WishlistContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import type { WishlistItem } from "../services/api";
import { getCategoryImage } from "../lib/categoryDisplay";

const Wishlist: React.FC = () => {
  usePageTitle("Wishlist");
  const { wishlistItems, removeFromWishlist, isLoading } = useWishlist();
  const { addToCart } = useCart();
  const { addToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  
  const handleRemove = async (itemId: number) => {
    try {
      await removeFromWishlist(itemId);
      addToast("Removed from wishlist", "success");
    } catch {
      addToast("Failed to remove item", "error");
    }
  };

  const handleAddToCart = async (item: {
    product_id: number;
    product_name?: string;
    product_price?: number;
    product_image?: string;
    product_in_stock?: boolean;
    product_total_stock?: number;
  }) => {
    const isOutOfStock = isWishlistItemOutOfStock(item);

    if (isOutOfStock) {
      addToast("This item is out of stock", "error");
      return;
    }

    try {
      await addToCart({
        id: `${item.product_id ?? item}`,
        productId: item.product_id ?? item,
        name: item.product_name || "Unnamed product",
        price: Number(item.product_price) || 0,
        quantity: 1,
        image: item.product_image,
        isAvailable: item.product_in_stock,
        availableStock: item.product_total_stock,
        isPersonalized: false,
      });
      addToast("Added to cart", "success");
    } catch {
      addToast("Failed to add to cart", "error");
    }
  };

  const handleGoToProduct = (productId?: number) => {
    if (!productId) return;
    navigate(`/product/${productId}`);
  };

  const isWishlistItemOutOfStock = (item: Partial<WishlistItem>) => {
    const rawStockFlag = (item as { product_in_stock?: unknown }).product_in_stock;
    const totalStock =
      typeof item.product_total_stock === "number"
        ? item.product_total_stock
        : typeof item.product_total_stock === "string"
          ? Number.parseInt(item.product_total_stock, 10)
          : undefined;

    return (
      rawStockFlag === false ||
      rawStockFlag === "false" ||
      (typeof totalStock === "number" && totalStock <= 0)
    );
  };

  if (isLoading) {
    return (
      <div className="relative flex min-h-screen flex-col">
        <Header />
        <div className="flex-grow flex justify-center items-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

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
            <Heart className="w-4 h-4" />
            Continue Shopping
          </Link>
          <h1 className="text-3xl md:text-4xl font-bold text-foreground">
            My Wishlist
          </h1>
          <p className="text-muted-foreground mt-1">
            {wishlistItems.length}{" "}
            {wishlistItems.length === 1 ? "item" : "items"} saved
          </p>
        </div>
      </section>

      <div className="flex-grow max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12 w-full">
                {wishlistItems.length === 0 ? (
          <div className="text-center py-20 bg-card rounded-2xl border border-border">
            <Heart className="mx-auto h-20 w-20 text-muted-foreground mb-6" />
            <h2 className="text-2xl font-semibold text-foreground mb-2">
              Your wishlist is empty
            </h2>
            <p className="text-muted-foreground mb-8">
              Start adding products you love to your wishlist
            </p>
            <Link
              to="/"
              className="inline-flex items-center h-12 px-8 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300"
            >
              Continue Shopping
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {wishlistItems.map((item) => {
              const isOutOfStock = isWishlistItemOutOfStock(item);

              return (
                <div
                  key={item.id ?? item.product_id}
                  className="group h-full flex flex-col bg-card rounded-2xl border border-border overflow-hidden hover:shadow-xl hover:scale-[1.02] transition-all duration-300"
                >
                {/* Product Image */}
                <div
                  className="relative h-64 bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 cursor-pointer overflow-hidden"
                  onClick={() => handleGoToProduct(item.product_id)}
                >
                  {item.product_image ? (
                    <img
                      src={item.product_image}
                      alt={item.product_name}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.onerror = null;
                        event.currentTarget.src = getCategoryImage(
                          item.product_category || "chopping-boards",
                        );
                      }}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      No Image
                    </div>
                  )}

                  {/* Remove Button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemove(item.id);
                    }}
                    className="absolute top-3 right-3 bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm p-2.5 rounded-full shadow-lg hover:bg-red-50 dark:hover:bg-red-900/20 hover:scale-110 transition-all duration-300"
                    aria-label="Remove from wishlist"
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </button>
                </div>

                {/* Product Info */}
                <div className="p-5 flex flex-col flex-1">
                  <h3
                    className="font-semibold text-foreground text-lg mb-2 cursor-pointer hover:text-primary transition-colors line-clamp-2 min-h-[2.5rem]"
                    onClick={() => handleGoToProduct(item.product_id)}
                  >
                    {item.product_name || "Unnamed product"}
                  </h3>
                  {item && (
                    <p className="text-sm text-muted-foreground line-clamp-2 min-h-[2.5rem] mb-3">
                      {item.product_description}
                    </p>
                  )}
                  <p className="text-2xl font-bold text-primary mt-auto mb-5">
                    ₱{(Number(item.product_price) || 0).toFixed(2)}
                  </p>

                  {/* Actions */}
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleAddToCart(item)}
                      disabled={isOutOfStock}
                      className={`flex-1 flex items-center justify-center gap-2 h-11 px-4 rounded-full text-sm font-bold transition-all duration-300 ${
                        isOutOfStock
                          ? "bg-muted text-muted-foreground cursor-not-allowed"
                          : "bg-primary text-primary-foreground hover:brightness-95 hover:scale-105"
                      }`}
                    >
                      <ShoppingCart className="h-4 w-4" />
                      {isOutOfStock ? "Pre-order" : "Add to Cart"}
                    </button>
                    <button
                      onClick={() => handleGoToProduct(item.product_id)}
                      className="h-11 px-5 rounded-full border-2 border-border hover:border-primary hover:scale-105 transition-all duration-300 text-foreground font-medium"
                    >
                      View
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )}

        {/* Bottom Actions */}
        {wishlistItems.length > 0 && (
          <div className="mt-12 flex justify-center">
            <Link
              to="/"
              className="h-12 px-8 flex items-center justify-center rounded-full border-2 border-border hover:border-primary hover:scale-105 transition-all duration-300 text-foreground font-medium"
            >
              Continue Shopping
            </Link>
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default Wishlist;