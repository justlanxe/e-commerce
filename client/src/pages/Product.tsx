import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { Breadcrumb } from "../components/Breadcrumb";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import { useToast } from "../context/ToastContext";
import { apiService } from "../services/api";
import type { Product as ProductType, ReviewResponse } from "../services/api";
import { Star, MessageSquare, Heart } from "lucide-react";

const Product: React.FC = () => {
  const { productId = "1" } = useParams<{ productId: string }>();
  const { addToCart } = useCart();
  const { addToWishlist, removeFromWishlist, isInWishlist, wishlistItems } =
    useWishlist();
  const { addToast } = useToast();

  const [product, setProduct] = useState<ProductType | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<ProductType[]>([]);
  const [reviews, setReviews] = useState<ReviewResponse[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);

  // Scroll to top when productId changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [productId]);

  // Fetch product data
  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);
        const data = await apiService.getProductById(productId);
        setProduct(data);
        // Set default selections
        if (data.sizes && data.sizes.length > 0) {
          setSelectedSize(data.sizes[0]);
        }
        if (data.colors && data.colors.length > 0) {
          setSelectedColor(data.colors[0]);
        }
        // Set initial quantity to minimum quantity
        if (data.minimumQuantity && data.minimumQuantity > 1) {
          setQuantity(data.minimumQuantity);
        }

        // Fetch related products (same category, exclude current product)
        try {
          const related = await apiService.getProducts({
            category: data.category,
            page_size: 5,
          });
          setRelatedProducts(
            related.filter((p) => p.id !== data.id).slice(0, 4),
          );
        } catch {
          // Fallback: get any products if category filter fails
          const allProducts = await apiService.getProducts({ page_size: 5 });
          setRelatedProducts(
            allProducts.filter((p) => p.id !== data.id).slice(0, 4),
          );
        }
      } catch (error) {
        console.error("Error fetching product:", error);
        addToast("Failed to load product", "error");
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [productId, addToast]);

  // Fetch reviews
  useEffect(() => {
    const fetchReviews = async () => {
      try {
        setReviewsLoading(true);
        const data = await apiService.reviews.getByProduct(productId);
        setReviews(data);
      } catch (error) {
        console.error("Error fetching reviews:", error);
      } finally {
        setReviewsLoading(false);
      }
    };

    fetchReviews();
  }, [productId]);

  // Get all images (from images array or fallback to single image)
  const getProductImages = (): string[] => {
    if (!product) return [];
    if (product.images && product.images.length > 0) {
      return product.images;
    }
    if (product.image) {
      return [product.image];
    }
    return [];
  };

  const productImages = getProductImages();

  // Calculate average rating from reviews
  const averageRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  // Render star rating
  const renderStars = (rating: number, size: "sm" | "md" = "md") => {
    const sizeClass = size === "sm" ? "size-4" : "size-5";
    return (
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`${sizeClass} ${
              star <= Math.round(rating)
                ? "fill-yellow-400 text-yellow-400"
                : "fill-gray-200 text-gray-200 dark:fill-gray-700 dark:text-gray-700"
            }`}
          />
        ))}
      </div>
    );
  };

  // Format date
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="relative flex min-h-screen flex-col">
        <Header />
        <section className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            <div className="space-y-4 animate-pulse">
              <div className="aspect-square rounded-2xl bg-gray-200 dark:bg-gray-700"></div>
              <div className="grid grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="aspect-square rounded-lg bg-gray-200 dark:bg-gray-700"
                  ></div>
                ))}
              </div>
            </div>
            <div className="space-y-6 animate-pulse">
              <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
              <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/4"></div>
              <div className="h-24 bg-gray-200 dark:bg-gray-700 rounded"></div>
              <div className="h-12 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
            </div>
          </div>
        </section>
        <Footer />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="relative flex min-h-screen flex-col">
        <Header />
        <section className="max-w-7xl mx-auto px-4 md:px-10 py-16 text-center">
          <h1 className="text-2xl font-bold mb-4">Product Not Found</h1>
          <p className="text-muted-foreground mb-6">
            The product you're looking for doesn't exist.
          </p>
          <Link to="/category/all" className="text-primary hover:underline">
            Browse all products
          </Link>
        </section>
        <Footer />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <section className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-16">
        <Breadcrumb
          items={[
            { label: "Home", href: "/" },
            { label: "Products", href: "/category/all" },
            { label: product.name },
          ]}
        />
      </section>

      <section className="max-w-7xl mx-auto px-4 md:px-10 pb-12 md:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          {/* Product Images */}
          <div className="space-y-4 animate-slideInLeft">
            <div className="aspect-square rounded-2xl bg-gradient-to-br from-primary/20 to-transparent border border-gray-200 dark:border-gray-800 overflow-hidden hover:shadow-lg transition-shadow duration-300">
              {productImages.length > 0 ? (
                <img
                  src={productImages[selectedImageIndex]}
                  alt={product.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <span className="text-6xl font-black text-primary/30">
                    {product.name.charAt(0)}
                  </span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-4 gap-4">
              {productImages.length > 0
                ? productImages.slice(0, 4).map((img, i) => (
                    <button
                      key={i}
                      onClick={() => setSelectedImageIndex(i)}
                      className={`aspect-square rounded-lg border overflow-hidden transition-all duration-300 ${
                        selectedImageIndex === i
                          ? "border-primary ring-2 ring-primary scale-105"
                          : "border-gray-200 dark:border-gray-800 hover:border-primary hover:scale-105"
                      }`}
                    >
                      <img
                        src={img}
                        alt={`${product.name} ${i + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))
                : [1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="aspect-square rounded-lg bg-gradient-to-br from-primary/10 to-transparent border border-gray-200 dark:border-gray-800"
                    ></div>
                  ))}
            </div>
          </div>

          {/* Product Info */}
          <div className="space-y-6 animate-slideInRight">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold mb-2 text-foreground">
                {product.name}
              </h1>
              <p className="text-2xl font-bold text-primary mb-4">
                ₱{(product.price * 56).toFixed(2)}
              </p>
              <p className="text-muted-foreground leading-relaxed">
                {product.description}
              </p>
            </div>

            {/* Size Selection */}
            {product.sizes && product.sizes.length > 0 && (
              <div>
                <h3 className="font-semibold mb-3 text-foreground">Size</h3>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map((size) => (
                    <button
                      key={size}
                      onClick={() => setSelectedSize(size)}
                      className={`px-6 py-2 rounded-full border-2 font-medium transition-all duration-300 ${
                        selectedSize === size
                          ? "bg-primary text-primary-foreground border-primary scale-105"
                          : "border-gray-200 dark:border-gray-800 text-foreground hover:border-primary hover:scale-105"
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Color Selection */}
            {product.colors && product.colors.length > 0 && (
              <div>
                <h3 className="font-semibold mb-3 text-foreground">Color</h3>
                <div className="flex flex-wrap gap-3">
                  {product.colors.map((color) => {
                    const colorMap: Record<
                      string,
                      { bg: string; border: string }
                    > = {
                      black: { bg: "bg-black", border: "border-black" },
                      white: { bg: "bg-white", border: "border-gray-300" },
                      blue: { bg: "bg-blue-500", border: "border-blue-500" },
                      red: { bg: "bg-red-500", border: "border-red-500" },
                      green: { bg: "bg-green-500", border: "border-green-500" },
                      yellow: {
                        bg: "bg-yellow-500",
                        border: "border-yellow-500",
                      },
                      pink: { bg: "bg-pink-500", border: "border-pink-500" },
                      gray: { bg: "bg-gray-500", border: "border-gray-500" },
                      navy: { bg: "bg-blue-900", border: "border-blue-900" },
                      natural: {
                        bg: "bg-amber-100",
                        border: "border-amber-200",
                      },
                    };
                    const colorStyle = colorMap[color.toLowerCase()] || {
                      bg: "bg-gray-400",
                      border: "border-gray-400",
                    };
                    return (
                      <button
                        key={color}
                        onClick={() => setSelectedColor(color)}
                        className={`size-10 rounded-full border-2 transition-all duration-300 ${colorStyle.bg} ${colorStyle.border} ${
                          selectedColor === color
                            ? "ring-2 ring-offset-2 ring-primary scale-110"
                            : "hover:scale-110 hover:ring-2 hover:ring-offset-2 hover:ring-primary/50"
                        }`}
                        aria-label={color}
                        title={color}
                      ></button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-foreground">Quantity</h3>
                {product?.minimumQuantity && product.minimumQuantity > 1 && (
                  <span className="text-sm text-muted-foreground">
                    Min: {product.minimumQuantity}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-4">
                <button
                  onClick={() =>
                    setQuantity(
                      Math.max(product?.minimumQuantity || 1, quantity - 1),
                    )
                  }
                  disabled={quantity <= (product?.minimumQuantity || 1)}
                  className="size-10 flex items-center justify-center rounded-full border-2 border-gray-200 dark:border-gray-800 text-foreground hover:border-primary hover:scale-110 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  -
                </button>
                <span className="text-xl font-semibold w-12 text-center text-foreground">
                  {quantity}
                </span>
                <button
                  onClick={() => setQuantity(quantity + 1)}
                  className="size-10 flex items-center justify-center rounded-full border-2 border-gray-200 dark:border-gray-800 text-foreground hover:border-primary hover:scale-110 transition-all duration-300"
                >
                  +
                </button>
              </div>
              {product?.minimumQuantity &&
                product.minimumQuantity > 1 &&
                quantity < product.minimumQuantity && (
                  <p className="text-sm text-red-500 mt-2">
                    Minimum quantity required: {product.minimumQuantity}
                  </p>
                )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-3 pt-4">
              <div className="flex gap-3">
                <button
                  onClick={async () => {
                    const variant =
                      selectedColor && selectedSize
                        ? `${selectedColor} - ${selectedSize}`
                        : selectedColor || selectedSize || undefined;

                    // Find the matching variant ID if variant is selected
                    let variantId: number | undefined;
                    if (product.variants && (selectedColor || selectedSize)) {
                      const matchingVariant = product.variants.find(
                        (v) =>
                          (selectedColor
                            ? v.color === selectedColor
                            : !v.color) &&
                          (selectedSize ? v.size === selectedSize : !v.size),
                      );
                      variantId = matchingVariant?.id;
                    }

                    const itemToAdd = {
                      id: product.id,
                      productId: parseInt(product.id),
                      variantId,
                      name: product.name,
                      price: product.price,
                      quantity,
                      variant,
                      image: product.image,
                    };
                    try {
                      await addToCart(itemToAdd);
                      addToast("Added to cart!", "success");
                    } catch (error) {
                      addToast("Failed to add to cart", "error");
                    }
                  }}
                  disabled={!product.inStock}
                  className="flex-1 h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                >
                  {product.inStock ? "Add to Cart" : "Out of Stock"}
                </button>

                {/* Wishlist Button */}
                <button
                  onClick={async () => {
                    try {
                      const productIdNum = parseInt(product.id);
                      if (isInWishlist(productIdNum)) {
                        const wishlistItem = wishlistItems.find(
                          (item) => item.product_id === productIdNum,
                        );
                        if (wishlistItem) {
                          await removeFromWishlist(wishlistItem.id);
                          addToast("Removed from wishlist", "success");
                        }
                      } else {
                        await addToWishlist(productIdNum);
                        addToast("Added to wishlist!", "success");
                      }
                    } catch (error) {
                      addToast("Failed to update wishlist", "error");
                    }
                  }}
                  className={`h-12 w-12 rounded-full border-2 flex items-center justify-center hover:scale-105 transition-all duration-300 ${
                    isInWishlist(parseInt(product.id))
                      ? "bg-red-50 dark:bg-red-900/20 border-red-500 text-red-500"
                      : "border-gray-200 dark:border-gray-800 text-foreground hover:border-red-500 hover:text-red-500"
                  }`}
                  aria-label={
                    isInWishlist(parseInt(product.id))
                      ? "Remove from wishlist"
                      : "Add to wishlist"
                  }
                >
                  <Heart
                    className={`h-5 w-5 ${
                      isInWishlist(parseInt(product.id)) ? "fill-current" : ""
                    }`}
                  />
                </button>
              </div>
              <Link
                to={`/design?category=${product.category}&locked=true`}
                className="w-full h-12 rounded-full border-2 border-gray-200 dark:border-gray-800 text-foreground text-base font-semibold hover:border-primary hover:scale-105 transition-all duration-300 flex items-center justify-center"
              >
                Customize Design
              </Link>
            </div>

            {/* Product Features */}
            <div className="border-t border-gray-200 dark:border-gray-800 pt-6 space-y-3">
              {[
                { icon: "✓", text: "High-quality materials" },
                { icon: "✓", text: "Customizable design" },
                { icon: "✓", text: "Fast shipping" },
                { icon: "✓", text: "30-day returns" },
              ].map((feature, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 text-sm text-foreground hover:translate-x-1 transition-transform duration-300"
                  style={{
                    animation: `slideInUp 0.6s ease-out ${i * 0.1}s backwards`,
                  }}
                >
                  <span className="size-6 flex items-center justify-center rounded-full bg-primary/20 text-primary font-bold">
                    {feature.icon}
                  </span>
                  <span>{feature.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Customer Reviews */}
        <section className="mt-20">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold text-foreground animate-slideInUp">
                Customer Reviews
              </h2>
              {reviews.length > 0 && (
                <div className="flex items-center gap-3 mt-2">
                  {renderStars(averageRating)}
                  <span className="text-lg font-semibold text-foreground">
                    {averageRating.toFixed(1)}
                  </span>
                  <span className="text-muted-foreground">
                    ({reviews.length}{" "}
                    {reviews.length === 1 ? "review" : "reviews"})
                  </span>
                </div>
              )}
            </div>
          </div>

          {reviewsLoading ? (
            <div className="space-y-4 animate-pulse">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-gray-200 dark:border-gray-800 p-6"
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div className="size-10 rounded-full bg-gray-200 dark:bg-gray-700" />
                    <div className="space-y-2">
                      <div className="h-4 w-24 bg-gray-200 dark:bg-gray-700 rounded" />
                      <div className="h-3 w-20 bg-gray-200 dark:bg-gray-700 rounded" />
                    </div>
                  </div>
                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                </div>
              ))}
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 p-12 text-center">
              <MessageSquare className="size-12 mx-auto mb-4 text-muted-foreground/40" />
              <h3 className="text-lg font-semibold text-foreground mb-2">
                No reviews yet
              </h3>
              <p className="text-muted-foreground">
                Be the first to review this product! Purchase it and share your
                experience.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((review, i) => (
                <div
                  key={review.id}
                  className="rounded-2xl border border-gray-200 dark:border-gray-800 p-6 hover:border-primary/30 transition-colors duration-300"
                  style={{
                    animation: `slideInUp 0.5s ease-out ${i * 0.08}s backwards`,
                  }}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <span className="text-sm font-bold text-primary">
                          {review.user_display_name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="font-semibold text-foreground">
                          {review.user_display_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(review.created_at)}
                        </p>
                      </div>
                    </div>
                    {renderStars(review.rating, "sm")}
                  </div>

                  {review.title && (
                    <h4 className="font-semibold text-foreground mb-1">
                      {review.title}
                    </h4>
                  )}

                  <p className="text-muted-foreground leading-relaxed">
                    {review.comment}
                  </p>

                  {review.image_url && (
                    <div className="mt-3">
                      <img
                        src={review.image_url}
                        alt="Review photo"
                        className="max-w-[200px] rounded-lg border border-gray-200 dark:border-gray-800"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-20">
            <h2 className="text-2xl md:text-3xl font-bold mb-8 text-foreground animate-slideInUp">
              You May Also Like
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {relatedProducts.map((relatedProduct, i) => {
                return (
                  <Link
                    key={relatedProduct.id}
                    to={`/product/${relatedProduct.id}`}
                    className="group bg-card rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 hover:border-primary hover:shadow-lg hover:scale-105 transform transition-all duration-300 cursor-pointer relative"
                    style={{
                      animation: `slideInUp 0.6s ease-out ${
                        1.2 + i * 0.1
                      }s backwards`,
                    }}
                  >
                    <div className="aspect-square bg-gradient-to-br from-primary/20 to-transparent group-hover:from-primary/30 transition-all duration-300 relative overflow-hidden">
                      {relatedProduct.image ? (
                        <img
                          src={relatedProduct.image}
                          alt={relatedProduct.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-4xl font-black text-primary/30">
                            {relatedProduct.name.charAt(0)}
                          </span>
                        </div>
                      )}

                      {/* Out of Stock Indicator */}
                      {!relatedProduct.inStock && (
                        <div className="absolute bottom-2 left-0 right-0 text-center text-red-500 text-sm font-bold tracking-wide drop-shadow-[0_0_10px_rgba(239,68,68,0.9)] z-10">
                          Out of Stock
                        </div>
                      )}
                    </div>
                    <div className="p-4">
                      <h3 className="font-semibold mb-1 text-foreground group-hover:text-primary transition-colors duration-300 line-clamp-1">
                        {relatedProduct.name}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-2 line-clamp-1">
                        {relatedProduct.description}
                      </p>
                      <p className="text-lg font-bold text-foreground">
                        ₱{(relatedProduct.price * 56).toFixed(2)}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </section>

      <Footer />
    </div>
  );
};

export default Product;
