import React, { useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { Link } from "react-router-dom";
import {
  Trash2,
  ArrowLeft,
  Heart,
  ShoppingBag,
  Grid,
  List,
} from "lucide-react";
import { useWishlist } from "../context/WishlistContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";

const Wishlist: React.FC = () => {
  const { wishlistItems, removeFromWishlist } = useWishlist();
  const { addToCart } = useCart();
  const { addToast } = useToast();
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");

  const handleRemove = async (id: string) => {
    try {
      await removeFromWishlist(id);
      addToast("Item removed from wishlist", "info");
    } catch (error) {
      addToast("Failed to remove item", "error");
    }
  };

  const handleMoveToCart = async (item: any) => {
    try {
      const productId = typeof item.productId === 'number' ? item.productId : parseInt(item.id);
      await addToCart({
        id: item.id,
        productId: productId,
        name: item.name,
        price: item.price,
        quantity: 1,
        image: item.image,
      });
      addToast("Item moved to cart", "success");
    } catch (error) {
      addToast("Failed to add to cart", "error");
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <main className="flex-1 bg-background">
        <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-16">
          {/* Header */}
          <div className="mb-8">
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
                  My Wishlist
                </h1>
                <p className="text-muted-foreground mt-2">
                  {wishlistItems.length}{" "}
                  {wishlistItems.length === 1 ? "item" : "items"} in your
                  wishlist
                </p>
              </div>

              {/* View Toggle */}
              {wishlistItems.length > 0 && (
                <div className="flex items-center gap-2 bg-card border border-gray-200 dark:border-gray-800 rounded-full p-1">
                  <button
                    onClick={() => setViewMode("list")}
                    className={`p-2 rounded-full transition-all ${
                      viewMode === "list"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    aria-label="List view"
                  >
                    <List className="w-5 h-5" />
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
                    <Grid className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {wishlistItems.length === 0 ? (
            /* Empty Wishlist */
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-24 h-24 rounded-full bg-primary/10 flex items-center justify-center mb-6">
                <Heart className="w-12 h-12 text-primary" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">
                Your wishlist is empty
              </h2>
              <p className="text-muted-foreground mb-6 max-w-md">
                Start adding items to your wishlist to save them for later!
              </p>
              <Link
                to="/category/all"
                className="px-8 h-12 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 transition-all"
              >
                Start Shopping
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Wishlist Items */}
              <div className="lg:col-span-2">
                {viewMode === "list" ? (
                  /* List View */
                  <div className="space-y-4">
                    {wishlistItems.map((item, idx) => {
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
                              {item.image ? (
                                <img
                                  src={item.image}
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
                                  <h3 className="text-lg font-bold text-foreground truncate">
                                    {item.name}
                                  </h3>
                                  {item.category && (
                                    <p className="text-sm text-muted-foreground">
                                      {item.category}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between mt-4">
                                <div>
                                  <p className="text-2xl font-bold text-primary">
                                    ${item.price.toFixed(2)}
                                  </p>
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => handleMoveToCart(item)}
                                    className="px-4 h-10 flex items-center gap-2 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all"
                                  >
                                    <ShoppingBag className="w-4 h-4" />
                                    Add to Cart
                                  </button>
                                  <button
                                    onClick={() => handleRemove(item.id)}
                                    className="p-2.5 rounded-full border border-gray-200 dark:border-gray-800 text-muted-foreground hover:text-foreground hover:bg-gray-100 dark:hover:bg-gray-800 transition-all"
                                    aria-label="Remove from wishlist"
                                  >
                                    <Trash2 className="w-5 h-5" />
                                  </button>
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
                  <div className="grid grid-cols-2 gap-4">
                    {wishlistItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-4 hover:border-primary hover:shadow-lg transition-all group"
                        style={{
                          animation: `slideInUp 0.4s ease-out ${
                            idx * 0.1
                          }s backwards`,
                        }}
                      >
                        {/* Product Image */}
                        <div className="relative w-full aspect-square rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 mb-4 overflow-hidden">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <ShoppingBag className="w-12 h-12 text-primary/40" />
                            </div>
                          )}
                          <button
                            onClick={() => handleRemove(item.id)}
                            className="absolute top-2 right-2 p-2 rounded-full bg-white/90 text-red-500 hover:bg-white shadow-lg transition-all opacity-0 group-hover:opacity-100"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Product Info */}
                        <h3 className="font-bold text-foreground line-clamp-2 mb-1">
                          {item.name}
                        </h3>
                        <p className="text-lg font-bold text-primary mb-3">
                          ${item.price.toFixed(2)}
                        </p>

                        <button
                          onClick={() => handleMoveToCart(item)}
                          className="w-full h-10 px-3 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all text-sm"
                        >
                          Add to Cart
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Summary */}
              <div>
                <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 sticky top-24 space-y-4">
                  <h2 className="text-xl font-bold text-foreground">Summary</h2>

                  <div className="space-y-3 py-4 border-t border-gray-200 dark:border-gray-800">
                    <div className="flex justify-between text-sm text-muted-foreground">
                      <span>Items in wishlist</span>
                      <span className="font-semibold text-foreground">
                        {wishlistItems.length}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      wishlistItems.forEach((item) => handleMoveToCart(item));
                    }}
                    disabled={wishlistItems.length === 0}
                    className="w-full h-12 rounded-full bg-primary text-primary-foreground font-bold hover:brightness-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Add All to Cart
                  </button>

                  <Link
                    to="/category/all"
                    className="w-full h-12 flex items-center justify-center rounded-full border border-gray-200 dark:border-gray-800 text-foreground font-bold hover:bg-gray-100 dark:hover:bg-gray-800 transition-all"
                  >
                    Continue Shopping
                  </Link>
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

export default Wishlist;
