import React, { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import { Heart, FileText, ArrowUpRight, Trash2 } from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useWishlist } from "../context/WishlistContext";
import { useToast } from "../context/ToastContext";
import { getCategoryImage } from "../lib/categoryDisplay";

const Wishlist: React.FC = () => {
  usePageTitle("Wishlist");
  const { wishlistItems, removeFromWishlist, isLoading } = useWishlist();

  const { addToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  
  const handleRemove = async (itemId: number) => {
    try {
      await removeFromWishlist(itemId);
      addToast("Removed from wishlist", "success", 3000, "The item has been removed from your wishlist.");
    } catch {
      addToast("Failed to remove item", "error", 3000, "Please try again.");
    }
  };

  const handleGoToProduct = (productId?: number) => {
    if (!productId) return;
    navigate(`/product/${productId}`);
  };

  if (isLoading) {
    return (
      <div className="relative flex min-h-screen flex-col">
        <Header />
        <div className="flex-grow flex justify-center items-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
        <div className="hidden md:block"><Footer /></div>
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
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
            {wishlistItems.map((item) => {
              return (
                <div
                  key={item.id ?? item.product_id}
                  className="group bg-card rounded-2xl border border-border overflow-hidden hover:shadow-xl transition-all duration-300 flex flex-col h-full"
                >
                  {/* Product Image */}
                  <div
                    className="relative aspect-square bg-gray-50 dark:bg-gray-900 cursor-pointer overflow-hidden"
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

                    {/* Delete Button (heart) */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemove(item.id);
                      }}
                      className="absolute top-3 right-3 bg-white dark:bg-gray-900 p-2.5 rounded-full shadow-lg hover:scale-110 transition-all duration-300"
                      aria-label="Remove from wishlist"
                    >
                      <Trash2 className="h-4 w-4 md:h-5 md:w-5 text-red-500" />
                    </button>
                  </div>

                  {/* Product Info */}
                  <div className="p-3 md:p-4 flex flex-col flex-1">
                    <h3
                      className="font-bold text-foreground text-sm md:text-base line-clamp-1 mb-1 cursor-pointer hover:text-primary transition-colors"
                      onClick={() => handleGoToProduct(item.product_id)}
                    >
                      {item.product_name || "Unnamed product"}
                    </h3>

                    {item.product_description && (
                      <div className="flex items-start gap-1 mb-3">
                        <FileText className="h-3.5 w-3.5 mt-0.5 flex-shrink-0 text-muted-foreground" />
                        <p className="text-xs md:text-sm text-muted-foreground line-clamp-2">
                          {item.product_description}
                        </p>
                      </div>
                    )}

                    {/* Price + View button */}
                    <div className="flex items-center justify-between mt-auto pt-2">
                      <p className="font-bold text-sm md:text-lg text-foreground">
                        ₱{(Number(item.product_price) || 0).toFixed(2)}
                      </p>
                      <button
                        onClick={() => handleGoToProduct(item.product_id)}
                        className="h-10 w-10 md:h-9 md:w-auto md:px-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:brightness-95 hover:scale-105 transition-all duration-300 shadow-md flex-shrink-0 text-sm font-bold"
                        aria-label="View product"
                      >
                        <ArrowUpRight className="h-4 w-4 md:hidden" />
                        <span className="hidden md:inline">View</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {wishlistItems.length > 0 && <div className="pb-24 md:pb-0" />}

        {/* Bottom Actions — fixed on mobile, inline on desktop */}
        {wishlistItems.length > 0 && (
          <>
            {/* Mobile sticky */}
            <div className="md:hidden fixed bottom-6 left-0 right-0 flex justify-center z-30 pointer-events-none">
              <Link
                to="/category/all"
                className="pointer-events-auto h-12 px-8 flex items-center justify-center rounded-full border-2 border-border bg-background/90 backdrop-blur-sm shadow-lg hover:border-primary transition-all duration-300 text-foreground font-medium"
              >
                Continue Shopping
              </Link>
            </div>
            {/* Desktop inline */}
            <div className="hidden md:flex mt-12 justify-center">
              <Link
                to="/category/all"
                className="h-12 px-8 flex items-center justify-center rounded-full border-2 border-border hover:border-primary hover:scale-105 transition-all duration-300 text-foreground font-medium"
              >
                Continue Shopping
              </Link>
            </div>
          </>
        )}
      </div>
      <div className="hidden md:block"><Footer /></div>
    </div>
  );
};

export default Wishlist;