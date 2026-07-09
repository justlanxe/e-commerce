import React, { useEffect, useState } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { usePageTitle } from "../hooks/usePageTitle";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { apiService } from "../services/api";
import type { Category as CategoryType, Product } from "../services/api";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "../components/ui/pagination";
import { useWishlist } from "../context/WishlistContext";
import { Heart, Clock, ChevronLeft, ChevronRight } from "lucide-react";
import QuickAddSheet from "../components/QuickAddSheet";

const Category: React.FC = () => {
  const { categoryName } = useParams<{ categoryName: string }>();
  usePageTitle(categoryName === "all" ? "All Products" : categoryName ? categoryName.charAt(0).toUpperCase() + categoryName.slice(1) : "Shop");
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToCart, cartItems } = useCart();
  const { addToast } = useToast();
  const { addToWishlist, removeFromWishlist, isInWishlist, wishlistItems, isLoading: wishlistLoading } = useWishlist();
  const [togglingProductId, setTogglingProductId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortValue, setSortValue] = useState("popular");
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryType[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingProductIds, setAddingProductIds] = useState<Set<string>>(new Set());
  const [quickAddProduct, setQuickAddProduct] = useState<Product | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [bannerImages, setBannerImages] = useState<string[]>([]);
  const [currentBannerIndex, setCurrentBannerIndex] = useState(0);
  const [isAutoRotating, setIsAutoRotating] = useState(true);
  const [interactionTimer, setInteractionTimer] = useState<ReturnType<typeof setTimeout> | null>(null);
  const itemsPerPage = 8;
  const selectedCategory = categories.find((cat) => cat.slug === categoryName);
  const getSortFromSearch = () => {
    const requestedSort = searchParams.get("sort");
    const validSortValues = new Set(["popular", "price_asc", "price_desc", "newest"]);
    return requestedSort && validSortValues.has(requestedSort) ? requestedSort : "popular";
  };

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const data = await apiService.getCategories();
        setCategories(data);
      } catch (error) {
        console.error("Error fetching categories:", error);
      }
    };

    const fetchBannerImages = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/storefront-settings/`);
        const data = await response.json();
        if (data.banner_images && Array.isArray(data.banner_images)) {
          setBannerImages(data.banner_images);
        }
      } catch (error) {
        console.error("Error fetching banner images:", error);
      }
    };

    fetchCategories();
    fetchBannerImages();
  }, []);

  // Auto-rotate banner
  useEffect(() => {
    if (bannerImages.length > 1 && isAutoRotating) {
      const interval = setInterval(() => {
        setCurrentBannerIndex((prev) => (prev + 1) % (bannerImages.length + 1));
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [bannerImages.length, isAutoRotating]);

  // Handle seamless loop
  useEffect(() => {
    if (currentBannerIndex === bannerImages.length && bannerImages.length > 0) {
      setTimeout(() => {
        setCurrentBannerIndex(0);
      }, 500); // Wait for transition to complete
    }
  }, [currentBannerIndex, bannerImages.length]);

  // Handle user interaction - stop auto-rotation and restart after 5 seconds
  const handleBannerInteraction = () => {
    setIsAutoRotating(false);
    
    // Clear existing timer
    if (interactionTimer) {
      clearTimeout(interactionTimer);
    }
    
    // Start new timer to restart auto-rotation after 5 seconds
    const timer = setTimeout(() => {
      setIsAutoRotating(true);
    }, 5000);
    
    setInteractionTimer(timer);
  };

  useEffect(() => {
    setCurrentPage(1);
    setSortValue(getSortFromSearch());
  // eslint-disable-next-line react-hooks/exhaustive-deps -- getSortFromSearch reads searchParams already listed
  }, [categoryName, searchParams]);

  // Scroll to top when category changes or page changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [categoryName, currentPage]);

  // Fetch products from API
  useEffect(() => {
    let cancelled = false;

    const fetchProducts = async () => {
      try {
        setLoading(true);
        const category = categoryName === "all" ? undefined : categoryName;
        const ordering = sortValue === "newest" ? "-created_at" :
                        sortValue === "price_asc" ? "base_price" :
                        sortValue === "price_desc" ? "-base_price" :
                        sortValue === "popular" ? "-rating" : undefined;
        const data = await apiService.getProductsPaginated({
          category,
          page: currentPage,
          page_size: itemsPerPage,
          ordering,
        });
        if (cancelled) return;
        setProducts(data.results);
        setTotalCount(data.count);
      } catch (error: unknown) {
        if (cancelled) return;
        const apiError = error as { response?: { status?: number } };
        console.error("Error fetching products:", error);
        if (apiError.response?.status !== 401) {
          addToast("Failed to load products", "error");
        }
        setProducts([]);
        setTotalCount(0);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchProducts();
    return () => { cancelled = true; };
  }, [categoryName, currentPage, sortValue]);

  const getCategoryTitle = () => {
    if (categoryName === "all") return "All Products";
    if (selectedCategory) return selectedCategory.name;
    return "Products";
  };

  const categoryDescription =
    categoryName === "all"
      ? "Discover our full collection of customizable products."
      : selectedCategory?.description?.trim() ||
        `Discover our collection of customizable ${getCategoryTitle().toLowerCase()}. Each product is ready to be personalized with your unique design.`;

  const totalPages = Math.max(1, Math.ceil(totalCount / itemsPerPage));

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
      // Scroll to top of products section
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const getPageNumbers = () => {
    const pages: (number | "ellipsis")[] = [];
    const maxVisible = 7;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 5; i++) pages.push(i);
        pages.push("ellipsis");
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1);
        pages.push("ellipsis");
        for (let i = totalPages - 4; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1);
        pages.push("ellipsis");
        for (let i = currentPage - 1; i <= currentPage + 1; i++) pages.push(i);
        pages.push("ellipsis");
        pages.push(totalPages);
      }
    }

    return pages;
  };

  const handleToggleWishlist = async (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();

    if (togglingProductId === product.id || wishlistLoading) {
      return;
    }

    const productIdNum = parseInt(product.id);
    if (isNaN(productIdNum)) {
      console.error("Invalid product ID:", product.id);
      addToast("Invalid product ID", "error");
      return;
    }

    try {
      setTogglingProductId(product.id);
      
      if (isInWishlist(productIdNum)) {
        // Find the wishlist item ID and remove it
        const wishlistItem = wishlistItems.find(
          (item) => item.product_id === productIdNum
        );
        if (wishlistItem) {
          await removeFromWishlist(wishlistItem.id);
          addToast("Removed from wishlist", "success", 3000, "The item has been removed from your wishlist.");
        }
      } else {
        // Add to wishlist
        await addToWishlist(productIdNum, {
          product_name: product.name,
          product_price: product.price,
          product_image: product.image,
          product_category: product.category,
          product_description: product.description,
        });
        addToast("Added to wishlist!", "success", 3000, "You can find it in your wishlist anytime.");
      }
    } catch (error) {
      console.error("Error toggling wishlist:", error);
      addToast("Failed to update wishlist", "error", 3000, "Please try again or refresh the page.");
    } finally {
      setTogglingProductId(null);
    }
  };

  const handleAddToCart = (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();
    setQuickAddProduct(product);
  };

  const _handleAddToCartDirect = async (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();

    const cartQty = cartItems
      .filter((item) => !item.isPersonalized && item.productId === parseInt(product.id))
      .reduce((sum, item) => sum + item.quantity, 0);
    const stockLimit = typeof product.totalStock === "number" ? product.totalStock : undefined;
    const isOutOfStock = !product.inStock || (typeof stockLimit === "number" && stockLimit <= 0);

    if (typeof stockLimit === "number" && stockLimit > 0 && cartQty >= stockLimit) {
      addToast(`Maximum available stock reached for ${product.name}`, "info");
      return;
    }

    try {
      const productIdNum = parseInt(product.id);
      if (isNaN(productIdNum)) {
        console.error("Invalid product ID:", product.id);
        addToast("Invalid product ID", "error");
        return;
      }

      const itemToAdd = {
        id: product.id,
        productId: productIdNum,
        name: product.name,
        price: product.price,
        quantity: 1,
        image: product.image,
        isAvailable: product.inStock,
        availableStock: product.totalStock,
        isPreorder: isOutOfStock,
        isPersonalized: false,
      };

      setAddingProductIds((prev) => new Set(prev).add(product.id));
      await addToCart(itemToAdd);
      addToast("Added to cart!", "success", 3000, "Your item is ready for checkout.");
    } catch (error) {
      console.error("Error adding to cart:", error);
      addToast("Failed to add to cart", "error", 3000, "Please try again or refresh the page.");
    } finally {
      setAddingProductIds((prev) => {
        const next = new Set(prev);
        next.delete(product.id);
        return next;
      });
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col w-full min-w-0 overflow-x-hidden">
      <Header activeNav={categoryName} />

      {/* Banner */}
      {bannerImages.length > 0 ? (
        <div className="relative w-full aspect-[7.5/1] md:aspect-auto md:h-64 overflow-hidden">
          <div
            className="flex h-full transition-transform duration-500 ease-in-out"
            style={{ transform: `translateX(-${currentBannerIndex * 100}%)` }}
          >
            {[...bannerImages, bannerImages[0]].map((image, index) => (
              <div
                key={index}
                className="w-full h-full flex-shrink-0"
              >
                <img
                  src={image}
                  alt={`Banner ${index + 1}`}
                  className="w-full h-full object-contain"
                />
              </div>
            ))}
          </div>
          
          {/* Navigation buttons */}
          {bannerImages.length > 1 && (
            <>
              <button
                onClick={() => {
                  handleBannerInteraction();
                  setCurrentBannerIndex((prev) => (prev - 1 + bannerImages.length) % bannerImages.length);
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 hover:bg-white flex items-center justify-center shadow-lg transition-all hover:scale-110"
              >
                <ChevronLeft className="w-6 h-6 text-gray-800" />
              </button>
              <button
                onClick={() => {
                  handleBannerInteraction();
                  setCurrentBannerIndex((prev) => (prev + 1) % bannerImages.length);
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 hover:bg-white flex items-center justify-center shadow-lg transition-all hover:scale-110"
              >
                <ChevronRight className="w-6 h-6 text-gray-800" />
              </button>
              
              {/* Dots indicator */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
                {bannerImages.map((_, index) => (
                  <button
                    key={index}
                    onClick={() => {
                      handleBannerInteraction();
                      setCurrentBannerIndex(index);
                    }}
                    className={`w-2 h-2 rounded-full transition-all ${
                      index === currentBannerIndex || (currentBannerIndex === bannerImages.length && index === 0) ? 'bg-white w-6' : 'bg-white/50'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="relative w-full h-48 md:h-64 bg-gradient-to-r from-primary/10 via-primary/5 to-background overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/20 to-transparent"></div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-center z-10 px-4">
              <h1 className="text-3xl md:text-5xl font-bold text-foreground mb-2">{getCategoryTitle()}</h1>
              <p className="text-base md:text-lg text-muted-foreground">Discover our full collection of customizable products</p>
            </div>
          </div>
          {/* Decorative elements */}
          <div className="absolute top-4 right-4 w-32 h-32 bg-primary/10 rounded-full blur-3xl"></div>
          <div className="absolute bottom-4 left-4 w-24 h-24 bg-primary/5 rounded-full blur-2xl"></div>
        </div>
      )}

      {/* Filters and Products */}
      <main className="w-full min-w-0 max-w-7xl mx-auto px-4 sm:px-6 md:px-10 pt-2 pb-8 md:pt-3 md:pb-12 animate-fadeIn">
        <section className="px-1 animate-slideInUp">
          <p className="text-sm text-muted-foreground">
            <Link to="/" className="font-medium text-muted-foreground transition-colors hover:text-primary">
              Home
            </Link>
            <span className="mx-1">/</span>
            <span className="font-semibold text-foreground">{getCategoryTitle()}</span>
          </p>
          <h1 className="mt-3 text-2xl sm:text-3xl md:text-4xl font-semibold tracking-tight text-foreground">{getCategoryTitle()}</h1>
          <p className="mt-2 text-sm sm:text-base md:text-lg text-muted-foreground">{categoryDescription}</p>
        </section>
        <section className="mt-6 border-t border-border pt-5">
            {/* Sort and View Options */}
            <div className="flex items-center justify-between mb-6 animate-slideInUp">
              <p className="text-sm text-muted-foreground">
                {loading ? (
                  "Loading.."
                ) : (
                  <>
                    Showing{" "}
                    {products.length > 0
                      ? (currentPage - 1) * itemsPerPage + 1
                      : 0}
                    -{Math.min(currentPage * itemsPerPage, totalCount)} of{" "}
                    {totalCount} products
                  </>
                )}
              </p>
              <select
                aria-label="Sort products"
                title="Sort products"
                className="bg-card border border-border text-foreground rounded-xl px-4 py-2.5 text-sm hover:border-primary focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-300 outline-none cursor-pointer"
                value={sortValue}
                onChange={(e) => {
                  const nextSortValue = e.target.value;
                  setSortValue(nextSortValue);
                  setCurrentPage(1);

                  const nextSearchParams = new URLSearchParams(searchParams);
                  if (nextSortValue === "popular") {
                    nextSearchParams.delete("sort");
                  } else {
                    nextSearchParams.set("sort", nextSortValue);
                  }
                  setSearchParams(nextSearchParams, { replace: true });
                }}
              >
                <option value="popular">Most Popular</option>
                <option value="price_asc">Low to High</option>
                <option value="price_desc">High to Low</option>
                <option value="newest">Newest</option>
              </select>
            </div>

            {/* Product Grid */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:gap-6 lg:grid-cols-4">
              {loading || products.length === 0 ? (
                [1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                  <div
                    key={i}
                    className="bg-card rounded-2xl overflow-hidden border border-border animate-pulse"
                  >
                    <div className="aspect-square bg-muted/50"></div>
                    <div className="p-5 space-y-3">
                      <div className="h-5 bg-muted/50 rounded-lg"></div>
                      <div className="h-4 bg-muted/50 rounded-lg w-2/3"></div>
                      <div className="h-7 bg-muted/50 rounded-lg w-1/3"></div>
                    </div>
                  </div>
                ))
              ) : (
                products.map((product, idx) => {
                  const productIdNum = parseInt(product.id);
                  const cartQty = cartItems
                    .filter(
                      (item) =>
                        !item.isPersonalized && item.productId === productIdNum,
                    )
                    .reduce((sum, item) => sum + item.quantity, 0);
                  const stockLimit =
                    typeof product.totalStock === "number"
                      ? product.totalStock
                      : undefined;
                  const isOutOfStock =
                    (typeof stockLimit === "number" && stockLimit <= 0) ||
                    !product.inStock;
                  const isAtLimit =
                    typeof stockLimit === "number" &&
                    stockLimit > 0 &&
                    cartQty >= stockLimit;
                  const isAdding = addingProductIds.has(product.id);
                  const addDisabled = isAdding || isAtLimit;
                  const statusText = isAdding
                      ? "Adding to cart..."
                      : isAtLimit
                        ? `Max in cart reached (${stockLimit})`
                        : isOutOfStock
                          ? "Pre-order available"
                          : null;

                  return (
                    <div
                      key={product.id}
                      className="group bg-card rounded-2xl overflow-hidden border border-border hover:border-primary/50 hover:shadow-xl hover:-translate-y-1 transform transition-all duration-300"
                      style={{
                        animation: `slideInUp 0.6s ease-out ${
                          0.1 + (idx % 3) * 0.1
                        }s backwards`,
                      }}
                    >
                    <Link to={`/product/${product.slug}`} className="block">
                      <div className="aspect-square bg-gradient-to-br from-primary/5 via-primary/10 to-primary/5 relative overflow-hidden">
                        {product.image ? (
                          <img
                            src={product.image}
                            alt={product.name}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                          />
                        ) : (
                          <>
                            {/* Decorative grid pattern */}
                            <div
                              className="absolute inset-0 opacity-[0.03]"
                              style={{
                                backgroundImage:
                                  "radial-gradient(circle, currentColor 1px, transparent 1px)",
                                backgroundSize: "20px 20px",
                              }}
                            ></div>
                            {/* Product image placeholder with text */}
                            <div className="absolute inset-0 flex items-center justify-center">
                              <div className="text-center p-6 transition-transform duration-500 group-hover:scale-110">
                                <div className="relative inline-block">
                                  <div className="text-7xl font-black text-primary/30 mb-3 transition-colors duration-500 group-hover:text-primary/50">
                                    {product.name.charAt(0)}
                                  </div>
                                  <div className="absolute -inset-2 bg-primary/5 rounded-full blur-xl -z-10 group-hover:bg-primary/10 transition-colors duration-500"></div>
                                </div>
                                <p className="text-sm font-semibold text-muted-foreground/70 uppercase tracking-wider">
                                  {getCategoryTitle()}
                                </p>
                              </div>
                            </div>
                          </>
                        )}
                        {/* Hover overlay */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>

                        {/* Wishlist Button */}
                        <button
                          onClick={(e) => handleToggleWishlist(e, product)}
                          disabled={togglingProductId === product.id || wishlistLoading}
                          className="absolute top-3 right-3 z-30 bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm p-2.5 rounded-full shadow-lg hover:bg-red-500/10 dark:hover:bg-red-500/20 hover:border-red-500 hover:scale-110 active:scale-95 transition-all duration-300 border border-border/50 hover:border-red-500/50 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                          aria-label={
                            isInWishlist(productIdNum)
                              ? `Remove ${product.name} from wishlist`
                              : `Add ${product.name} to wishlist`
                          }
                          title={
                            isInWishlist(productIdNum)
                              ? `Remove ${product.name} from wishlist`
                              : `Add ${product.name} to wishlist`
                          }
                        >
                          {togglingProductId === product.id ? (
                            <svg
                              className="size-5 animate-spin text-muted-foreground"
                              fill="none"
                              viewBox="0 0 24 24"
                            >
                              <circle
                                className="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                strokeWidth="4"
                              />
                              <path
                                className="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                              />
                            </svg>
                          ) : isInWishlist(productIdNum) ? (
                            <Heart className="size-5 fill-red-500 text-red-500 hover:fill-red-600 hover:text-red-600 transition-all duration-300" />
                          ) : (
                            <Heart className="size-5 stroke-current hover:fill-red-500 hover:stroke-red-500 transition-all duration-300" />
                          )}
                        </button>
                      </div>
                    </Link>
                    <div className="p-3 sm:p-5">
                      <Link to={`/product/${product.slug}`}>
                        <h3 className="font-bold text-sm sm:text-base lg:text-lg mb-1.5 text-foreground group-hover:text-primary transition-colors duration-300 line-clamp-1">
                          {product.name}
                        </h3>
                        <p className="text-xs sm:text-sm lg:text-base text-muted-foreground leading-relaxed line-clamp-2 mb-3">
                          <svg
                            className="w-4 h-4 inline-block mr-1"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"
                            />
                          </svg>
                          {product.description}
                        </p>
                      </Link>
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm sm:text-base md:text-xl font-bold text-foreground">
                            ₱{product.price}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {(product.totalSold ?? 0).toLocaleString()} sold
                          </p>
                        </div>
                        <button
                          onClick={(e) => handleAddToCart(e, product)}
                          aria-label={`Add ${product.name} to cart`}
                          title={statusText || `Add ${product.name} to cart`}
                          disabled={addDisabled}
                          className="size-10 flex items-center justify-center rounded-full bg-primary text-primary-foreground hover:scale-110 hover:shadow-lg hover:shadow-primary/25 active:scale-95 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-none"
                        >
                          {isOutOfStock ? (
                            <Clock className="size-5" />
                          ) : (
                            <svg
                              className="size-5"
                              fill="none"
                              stroke="currentColor" 
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 4v16m8-8H4"
                              />
                            </svg>
                          )}
                        </button>
                      </div>
                      {statusText && (
                        <p className="mt-2 text-xs font-medium text-amber-600 dark:text-amber-400">
                          {statusText}
                        </p>
                      )}
                    </div>
                  </div>
                  );
                })
              )}
            </div>

            {/* Pagination */}
            <Pagination className="mt-12 mb-8">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    className={currentPage === 1 ? "opacity-50" : ""}
                  />
                </PaginationItem>
                {getPageNumbers().map((page, idx) =>
                  page === "ellipsis" ? (
                    <PaginationItem key={`ellipsis-${idx}`}>
                      <PaginationEllipsis />
                    </PaginationItem>
                  ) : (
                    <PaginationItem key={page}>
                      <PaginationLink
                        onClick={() => handlePageChange(page as number)}
                        isActive={currentPage === page}
                      >
                        {page}
                      </PaginationLink>
                    </PaginationItem>
                  ),
                )}
                <PaginationItem>
                  <PaginationNext
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className={currentPage === totalPages ? "opacity-50" : ""}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
        </section>
      </main>

      <div className="hidden md:block"><Footer /></div>
      <QuickAddSheet product={quickAddProduct} onClose={() => setQuickAddProduct(null)} />
    </div>
  );
};

export default Category;
