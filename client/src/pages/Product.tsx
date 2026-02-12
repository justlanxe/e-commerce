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
  const { productSlug = "" } = useParams<{ productSlug: string }>();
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
  const [selectedVariationType, setSelectedVariationType] =
    useState<string>("");
  const [selectedSetOption, setSelectedSetOption] = useState<string>("");
  const [selectedAddOn, setSelectedAddOn] = useState<string>("");
  const [selectedDesignType, setSelectedDesignType] =
    useState<string>("pre-made");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);

  // Get available variation types from product variants
  const getAvailableVariationTypes = (): Array<{
    value: string;
    label: string;
  }> => {
    if (!product?.variants) return [];

    const variationTypeLabels: Record<string, string> = {
      no_engrave: "NO Engrave",
      engraved_board_only: "Engraved Board only",
      engraved_board_knives: "Engrave Board&Knives",
      engraved_complete_set: "Engrave Complete set",
      engraved: "Engraved",
      standard: "Standard",
    };

    const types = new Set<string>();
    product.variants.forEach((v) => {
      if (v.variation_type && v.variation_type !== "standard") {
        types.add(v.variation_type);
      }
    });

    return Array.from(types).map((type) => ({
      value: type,
      label: variationTypeLabels[type] || type,
    }));
  };

  // Helper function to check if current selection is personalized
  const isCurrentSelectionPersonalized = (): boolean => {
    if (!product) return false;

    // If "No Engrave" is selected in variation type, always allow multiple quantities
    if (selectedVariationType === "no_engrave") return false;

    // If "No Engrave" is selected in set options, always allow multiple quantities
    if (
      selectedSetOption &&
      (selectedSetOption.toLowerCase().includes("no") ||
        selectedSetOption.toLowerCase().includes("without"))
    ) {
      return false;
    }

    // Design type selection overrides all other settings
    // If user explicitly chooses "Pre-Made", allow multiple quantities
    if (selectedDesignType === "pre-made") return false;

    // If user explicitly chooses "Personalized", limit to 1
    if (selectedDesignType === "personalized") return true;

    // Fallback: Check if product itself is personalized
    if (product.isPersonalized) return true;

    // Check if selected variant is personalized based on variation_type
    if (product.variants) {
      const matchingVariant = product.variants.find(
        (v) =>
          (selectedColor ? v.color === selectedColor : !v.color) &&
          (selectedSize ? v.size === selectedSize : !v.size) &&
          (selectedVariationType
            ? v.variation_type === selectedVariationType
            : !v.variation_type || v.variation_type === "standard"),
      );

      if (matchingVariant) {
        // Check if variant is any engraved type or has is_personalized flag
        const engravedTypes = [
          "engraved",
          "engraved_board_only",
          "engraved_board_knives",
          "engraved_complete_set",
        ];
        return (
          engravedTypes.includes(matchingVariant.variation_type) ||
          matchingVariant.is_personalized
        );
      }
    }

    return false;
  };

  // Get max quantity based on personalization
  const getMaxQuantity = (): number => {
    return isCurrentSelectionPersonalized() ? 1 : Infinity;
  };

  // Scroll to top when productSlug changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [productSlug]);

  // Reset quantity to 1 when selection changes and it's personalized
  useEffect(() => {
    if (product && isCurrentSelectionPersonalized() && quantity > 1) {
      setQuantity(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedColor,
    selectedSize,
    selectedVariationType,
    selectedDesignType,
    product,
  ]);

  // Reset image to first when set option or variation type changes
  useEffect(() => {
    setSelectedImageIndex(0);
  }, [selectedSetOption, selectedVariationType]);

  // Fetch product data
  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);
        const data = await apiService.getProductById(productSlug);
        setProduct(data);

        // Set default selections based on available data
        if (data.colors && data.colors.length > 0) {
          setSelectedColor(data.colors[0]);
        }
        if (data.sizes && data.sizes.length > 0) {
          setSelectedSize(data.sizes[0]);
        }

        // Set default variation type if variants exist with variation_type
        if (data.variants && data.variants.length > 0) {
          const varTypesAvailable = new Set(
            data.variants
              .map((v) => v.variation_type)
              .filter((t) => t && t !== "standard"),
          );
          if (varTypesAvailable.size > 0) {
            const firstVarType = Array.from(varTypesAvailable)[0];
            if (firstVarType) {
              setSelectedVariationType(firstVarType);
            }
          }
        }

        // Set default set option if available
        if (data.setOptions && data.setOptions.length > 0) {
          setSelectedSetOption(data.setOptions[0].value);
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
  }, [productSlug, addToast]);

  // Fetch reviews
  useEffect(() => {
    const fetchReviews = async () => {
      try {
        setReviewsLoading(true);
        const data = await apiService.reviews.getByProduct(productSlug);
        setReviews(data);
      } catch (error) {
        console.error("Error fetching reviews:", error);
      } finally {
        setReviewsLoading(false);
      }
    };

    fetchReviews();
  }, [productSlug]);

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

  const setOptions = (product?.setOptions || [])
    .map((option) => ({
      label: option.label?.trim() || option.value?.trim() || "",
      value: option.value?.trim() || option.label?.trim() || "",
      priceAdjustment: option.priceAdjustment || 0,
    }))
    .filter((option) => option.label !== "" && option.value !== "");

  const addOns = (product?.addOns || [])
    .map((option) => ({
      label: option.label?.trim() || "",
      priceAdjustment: option.priceAdjustment || 0,
    }))
    .filter((option) => option.label !== "");

  const variationTypes = getAvailableVariationTypes();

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

      <section className="max-w-7xl mx-auto px-4 md:px-10 py-10 md:py-14 border-b border-border/30">
        <Breadcrumb
          items={[
            { label: "Home", href: "/" },
            { label: "Products", href: "/category/all" },
            { label: product.name },
          ]}
        />
      </section>

      <section className="max-w-7xl mx-auto px-4 md:px-10 py-12 md:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
          {/* Product Images */}
          <div className="flex flex-col gap-8 animate-slideInLeft">
            {/* Main Image - Fixed Aspect Ratio */}
            <div className="w-full aspect-square rounded-2xl bg-gradient-to-br from-primary/10 to-primary/5 dark:from-primary/5 dark:to-transparent border border-border overflow-hidden shadow-md transition-all duration-300 hover:shadow-lg hover:border-primary/50 flex items-center justify-center">
              {productImages.length > 0 ? (
                <img
                  src={productImages[selectedImageIndex]}
                  alt={product.name}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/20 to-transparent">
                  <span className="text-6xl font-black text-primary/30">
                    {product.name.charAt(0)}
                  </span>
                </div>
              )}
            </div>

            {/* Thumbnails Grid - Consistent Sizing */}
            <div className="w-full">
              <p className="text-xs uppercase tracking-widest text-muted-foreground font-semibold mb-3 opacity-75">
                Product Gallery
              </p>
              <div className="grid grid-cols-4 gap-3 auto-rows-max">
                {productImages.length > 0
                  ? productImages.slice(0, 4).map((img, i) => (
                      <button
                        key={i}
                        onClick={() => setSelectedImageIndex(i)}
                        className={`relative aspect-square rounded-lg border overflow-hidden transition-all duration-300 group ${
                          selectedImageIndex === i
                            ? "border-primary ring-2 ring-primary ring-offset-2 shadow-md scale-105"
                            : "border-border hover:border-primary/60 shadow-sm hover:shadow-md hover:scale-105"
                        }`}
                      >
                        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent z-0 group-hover:from-primary/20 transition-all duration-300" />
                        <img
                          src={img}
                          alt={`${product.name} ${i + 1}`}
                          className="w-full h-full object-cover relative z-1"
                          loading="lazy"
                        />
                      </button>
                    ))
                  : [1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className="aspect-square w-full rounded-lg bg-gradient-to-br from-primary/10 to-primary/5 border border-border shadow-sm"
                      />
                    ))}
              </div>
            </div>
          </div>

          {/* Product Info */}
          <div className="space-y-8 animate-slideInRight">
            {/* Product Header */}
            <div className="space-y-5">
              <h1 className="text-4xl md:text-5xl font-bold text-foreground leading-tight tracking-tight">
                {product.name}
              </h1>
              <div className="flex items-baseline gap-3">
                <p className="text-4xl font-bold text-primary">
                  ₱{(product.price * 56).toFixed(2)}
                </p>
                <p className="text-sm text-muted-foreground font-medium opacity-80">
                  Free shipping on orders over ₱1000
                </p>
              </div>
              <p className="text-base text-muted-foreground leading-relaxed">
                {product.description}
              </p>
            </div>

            {/* Rating, Stocks, and Solds Stats */}
            <div className="grid grid-cols-3 gap-6 bg-gradient-to-br from-gray-50 to-gray-25 dark:from-gray-900/30 dark:to-gray-900/20 rounded-xl p-6 border border-border shadow-sm">
              {/* Rating */}
              <div className="flex flex-col gap-2.5 py-2">
                <div className="flex items-center gap-2">
                  {renderStars(averageRating, "sm")}
                  <span className="text-sm font-bold text-foreground">
                    {averageRating.toFixed(1)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground font-medium">
                  {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
                </p>
              </div>

              {/* Stocks Left */}
              <div className="flex flex-col gap-2.5 border-l border-r border-border/30 px-6 py-2">
                <p className="text-sm font-bold text-foreground">
                  {product.inStock ? (
                    <span className="text-green-600 dark:text-green-400 flex items-center gap-1.5">
                      <span className="w-2 h-2 bg-green-600 dark:bg-green-400 rounded-full"></span>
                      24 in stock
                    </span>
                  ) : (
                    <span className="text-red-600 dark:text-red-400 flex items-center gap-1.5">
                      <span className="w-2 h-2 bg-red-600 dark:bg-red-400 rounded-full"></span>
                      Out of stock
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground font-medium">
                  Limited availability
                </p>
              </div>

              {/* Solds */}
              <div className="flex flex-col gap-2.5 text-right py-2">
                <p className="text-sm font-bold text-foreground">342 sold</p>
                <p className="text-xs text-muted-foreground font-medium">
                  Popular choice
                </p>
              </div>
            </div>

            {/* Product Options Container */}
            <div className="space-y-6 border-t border-b border-border/50 py-8">
              {/* Size Selection */}
              {product.sizes && product.sizes.length > 0 && (
                <div>
                  <label className="font-semibold text-foreground text-sm block mb-4 tracking-wide uppercase opacity-90">
                    Size
                  </label>
                  <div className="flex flex-wrap gap-3">
                    {product.sizes.map((size) => (
                      <button
                        key={size}
                        onClick={() => setSelectedSize(size)}
                        className={`px-6 py-3 rounded-full border-2 font-semibold text-base transition-all duration-300 ${
                          selectedSize === size
                            ? "bg-primary text-primary-foreground border-primary scale-105 shadow-lg"
                            : "border-border text-foreground hover:border-primary hover:scale-105 hover:shadow-md"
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
                  <label className="font-semibold text-foreground text-sm block mb-4 tracking-wide uppercase opacity-90">
                    Color
                  </label>
                  <div className="flex flex-wrap gap-4">
                    {product.colors.map((color) => {
                      const colorMap: Record<
                        string,
                        { bg: string; border: string }
                      > = {
                        black: { bg: "bg-black", border: "border-black" },
                        white: { bg: "bg-white", border: "border-gray-300" },
                        blue: { bg: "bg-blue-500", border: "border-blue-500" },
                        red: { bg: "bg-red-500", border: "border-red-500" },
                        green: {
                          bg: "bg-green-500",
                          border: "border-green-500",
                        },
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
                          className={`size-12 rounded-full border-3 transition-all duration-300 ${colorStyle.bg} ${colorStyle.border} ${
                            selectedColor === color
                              ? "ring-2 ring-offset-2 ring-primary scale-110 shadow-md"
                              : "hover:scale-110 hover:ring-2 hover:ring-offset-2 hover:ring-primary/50"
                          }`}
                          aria-label={color}
                          title={color}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Variation Type Selection */}
              {variationTypes.length > 0 && (
                <div>
                  <label className="font-semibold text-foreground text-sm block mb-4 tracking-wide uppercase opacity-90">
                    Type
                  </label>
                  <div className="flex flex-wrap gap-3">
                    {variationTypes.map((varType) => (
                      <button
                        key={varType.value}
                        onClick={() => setSelectedVariationType(varType.value)}
                        className={`px-6 py-3 rounded-full border-2 font-semibold text-base transition-all duration-300 ${
                          selectedVariationType === varType.value
                            ? "bg-primary text-primary-foreground border-primary scale-105 shadow-md"
                            : "border-border text-foreground hover:border-primary hover:scale-105"
                        }`}
                      >
                        {varType.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Set Options Selection */}
              {setOptions.length > 0 && (
                <div>
                  <label className="font-semibold text-foreground text-sm block mb-4 tracking-wide uppercase opacity-90">
                    Set
                  </label>
                  <div className="flex flex-wrap gap-3">
                    {setOptions.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => setSelectedSetOption(option.value)}
                        className={`px-6 py-3 rounded-full border-2 font-semibold text-base transition-all duration-300 ${
                          selectedSetOption === option.value
                            ? "bg-primary text-primary-foreground border-primary scale-105 shadow-lg"
                            : "border-border text-foreground hover:border-primary hover:scale-105 hover:shadow-md"
                        }`}
                      >
                        {option.label}
                        {option.priceAdjustment ? (
                          <span className="ml-2 text-xs opacity-80">
                            +₱{(option.priceAdjustment * 56).toFixed(2)}
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Add-ons */}
              {addOns.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <label className="font-semibold text-foreground text-sm tracking-wide uppercase opacity-90">
                      Add-ons
                    </label>
                    <span className="text-xs text-muted-foreground bg-muted px-2.5 py-1.5 rounded-full font-medium">
                      Optional
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {addOns.map((option) => (
                      <button
                        key={option.label}
                        onClick={() =>
                          setSelectedAddOn(
                            selectedAddOn === option.label ? "" : option.label,
                          )
                        }
                        className={`px-6 py-3 rounded-full border-2 font-semibold text-base transition-all duration-300 ${
                          selectedAddOn === option.label
                            ? "bg-primary text-primary-foreground border-primary scale-105 shadow-lg"
                            : "border-border text-foreground hover:border-primary hover:scale-105 hover:shadow-md"
                        }`}
                      >
                        {option.label}
                        {option.priceAdjustment ? (
                          <span className="ml-2 text-xs opacity-80">
                            +₱{(option.priceAdjustment * 56).toFixed(2)}
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {/* Design Type Selection - Only show if not "No Engrave" */}
            {selectedVariationType !== "no_engrave" &&
              !selectedSetOption.toLowerCase().includes("no") &&
              !selectedSetOption.toLowerCase().includes("without") && (
                <div className="space-y-3">
                  <h3 className="font-semibold text-foreground text-sm tracking-wide uppercase opacity-90">
                    Design Type
                  </h3>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setSelectedDesignType("pre-made")}
                      className={`flex-1 px-4 py-3 rounded-full border-2 text-xs font-semibold transition-all duration-300 ${
                        selectedDesignType === "pre-made"
                          ? "bg-primary text-primary-foreground border-primary shadow-lg"
                          : "border-border text-foreground hover:border-primary hover:shadow-md"
                      }`}
                    >
                      Pre-Made Design
                    </button>

                    <button
                      onClick={() => {
                        setSelectedDesignType("personalized");
                        if (quantity > 1) {
                          setQuantity(1);
                        }
                      }}
                      className={`flex-1 px-4 py-3 rounded-full border-2 text-xs font-semibold transition-all duration-300 relative ${
                        selectedDesignType === "personalized"
                          ? "bg-primary text-primary-foreground border-primary shadow-lg"
                          : "border-border text-foreground hover:border-primary hover:shadow-md"
                      }`}
                    >
                      Personalized Design
                      {selectedDesignType === "personalized" && (
                        <span className="absolute -top-2 -right-2 bg-amber-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                          1 max
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              )}

            {/* Quantity */}
            <div className="space-y-3">
              <label className="font-semibold text-foreground text-sm block tracking-wide uppercase opacity-90">
                Quantity
              </label>
              <div className="flex items-center gap-3">
                <button
                  onClick={() =>
                    setQuantity(
                      Math.max(product?.minimumQuantity || 1, quantity - 1),
                    )
                  }
                  disabled={quantity <= (product?.minimumQuantity || 1)}
                  className="size-10 flex items-center justify-center rounded-full border-2 border-border text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-md"
                >
                  −
                </button>
                <input
                  type="number"
                  value={quantity}
                  onChange={(e) => {
                    const value = parseInt(e.target.value) || 1;
                    const min = product?.minimumQuantity || 1;
                    const max = getMaxQuantity();
                    setQuantity(Math.min(Math.max(value, min), max));
                  }}
                  min={product?.minimumQuantity || 1}
                  max={getMaxQuantity()}
                  className="w-16 text-center text-lg font-bold py-2 rounded-full border-2 border-border bg-transparent text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary focus:shadow-md transition-all duration-300 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  onClick={() => {
                    const maxQty = getMaxQuantity();
                    if (quantity < maxQty) {
                      setQuantity(quantity + 1);
                    }
                  }}
                  disabled={quantity >= getMaxQuantity()}
                  className="size-10 flex items-center justify-center rounded-full border-2 border-border text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-md"
                >
                  +
                </button>
              </div>
              {product?.minimumQuantity &&
                product.minimumQuantity > 1 &&
                quantity < product.minimumQuantity && (
                  <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                    Minimum quantity required: {product.minimumQuantity}
                  </p>
                )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-4 pt-2">
              <div className="flex items-stretch gap-3">
                <button
                  onClick={async () => {
                    // Validate quantity for personalized items
                    if (isCurrentSelectionPersonalized() && quantity > 1) {
                      addToast(
                        "Personalized items are limited to 1 per order",
                        "error",
                      );
                      setQuantity(1);
                      return;
                    }

                    // Build variant display string
                    const variantParts: string[] = [];
                    if (selectedColor) variantParts.push(selectedColor);
                    if (selectedSize) variantParts.push(selectedSize);
                    if (selectedVariationType) {
                      const variationTypeLabels: Record<string, string> = {
                        no_engrave: "NO Engrave",
                        engraved_board_only: "Engraved Board only",
                        engraved_board_knives: "Engrave Board&Knives",
                        engraved_complete_set: "Engrave Complete set",
                        engraved: "Engraved",
                      };
                      variantParts.push(
                        variationTypeLabels[selectedVariationType] ||
                          selectedVariationType,
                      );
                    }
                    if (selectedSetOption) {
                      const setOptionLabel = setOptions.find(
                        (opt) => opt.value === selectedSetOption,
                      )?.label;
                      if (setOptionLabel) {
                        variantParts.push(setOptionLabel);
                      }
                    }
                    if (selectedAddOn) {
                      variantParts.push(`Add-on: ${selectedAddOn}`);
                    }
                    const variant =
                      variantParts.length > 0
                        ? variantParts.join(" - ")
                        : undefined;

                    // Find the matching variant ID
                    let variantId: number | undefined;
                    if (product.variants && product.variants.length > 0) {
                      const matchingVariant = product.variants.find(
                        (v) =>
                          (selectedColor
                            ? v.color === selectedColor
                            : !v.color) &&
                          (selectedSize ? v.size === selectedSize : !v.size) &&
                          (selectedVariationType
                            ? v.variation_type === selectedVariationType
                            : !v.variation_type ||
                              v.variation_type === "standard"),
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
                    } catch {
                      addToast("Failed to add to cart", "error");
                    }
                  }}
                  disabled={!product.inStock}
                  className="flex-1 h-14 rounded-full bg-primary text-primary-foreground text-base font-bold shadow-md hover:shadow-lg hover:brightness-95 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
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
                    } catch {
                      addToast("Failed to update wishlist", "error");
                    }
                  }}
                  className={`flex-shrink-0 h-14 w-14 rounded-full border-2 flex items-center justify-center transition-all duration-300 shadow-md hover:shadow-lg ${
                    isInWishlist(parseInt(product.id))
                      ? "bg-red-50 dark:bg-red-900/20 border-red-500 text-red-500"
                      : "border-border text-foreground hover:border-red-500 hover:text-red-500 hover:scale-105"
                  }`}
                  aria-label={
                    isInWishlist(parseInt(product.id))
                      ? "Remove from wishlist"
                      : "Add to wishlist"
                  }
                >
                  <Heart
                    className={`h-6 w-6 transition-all duration-300 ${
                      isInWishlist(parseInt(product.id))
                        ? "fill-red-500 scale-110"
                        : ""
                    }`}
                  />
                </button>
              </div>
              {!selectedSetOption.toLowerCase().includes("no") &&
                !selectedSetOption.toLowerCase().includes("without") && (
                  <Link
                    to={`/design?category=${product.category}&locked=true`}
                    className="w-full h-14 rounded-full border-2 border-border text-foreground text-base font-bold hover:border-primary/60 hover:bg-primary/5 hover:shadow-md transition-all duration-300 flex items-center justify-center"
                  >
                    Customize Design
                  </Link>
                )}
            </div>

            {/* Product Features */}
            <div className="border-t border-border/50 pt-8 grid grid-cols-2 gap-4">
              {[
                { icon: "✓", text: "High-quality materials" },
                { icon: "✓", text: "Customizable design" },
                { icon: "✓", text: "Fast shipping" },
                { icon: "✓", text: "30-day returns" },
              ].map((feature, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 text-sm text-foreground p-3 rounded-lg bg-gray-50/50 dark:bg-gray-900/30 hover:bg-gray-100 dark:hover:bg-gray-800/50 transition-all duration-300"
                  style={{
                    animation: `slideInUp 0.6s ease-out ${i * 0.1}s backwards`,
                  }}
                >
                  <span className="size-6 flex-shrink-0 flex items-center justify-center rounded-full bg-primary/20 text-primary font-bold text-xs">
                    {feature.icon}
                  </span>
                  <span className="font-medium">{feature.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Customer Reviews */}
        <section className="mt-24">
          <div className="flex items-center justify-between mb-10">
            <div>
              <h2 className="text-3xl md:text-4xl font-bold text-foreground animate-slideInUp">
                Customer Reviews
              </h2>
              {reviews.length > 0 && (
                <div className="flex items-center gap-4 mt-3">
                  {renderStars(averageRating)}
                  <span className="text-xl font-bold text-foreground">
                    {averageRating.toFixed(1)}
                  </span>
                  <span className="text-muted-foreground text-sm">
                    {reviews.length}{" "}
                    {reviews.length === 1 ? "review" : "reviews"}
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
                  className="rounded-2xl border border-border p-6"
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
            <div className="rounded-2xl border border-dashed border-border p-12 text-center">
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
                  className="rounded-2xl border border-border p-7 bg-gray-50/30 dark:bg-gray-900/20 hover:border-primary/40 hover:shadow-md transition-all duration-300"
                  style={{
                    animation: `slideInUp 0.5s ease-out ${i * 0.08}s backwards`,
                  }}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="size-12 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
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
                    <h4 className="font-bold text-foreground mb-2">
                      {review.title}
                    </h4>
                  )}

                  <p className="text-muted-foreground/90 leading-relaxed text-sm">
                    {review.comment}
                  </p>

                  {review.image_url && (
                    <div className="mt-4">
                      <img
                        src={review.image_url}
                        alt="Review photo"
                        className="max-w-[200px] rounded-lg border border-border"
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
          <section className="mt-24">
            <h2 className="text-3xl md:text-4xl font-bold mb-10 text-foreground animate-slideInUp">
              You May Also Like
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {relatedProducts.map((relatedProduct, i) => {
                return (
                  <Link
                    key={relatedProduct.id}
                    to={`/product/${relatedProduct.slug}`}
                    className="group bg-card rounded-2xl overflow-hidden border border-border hover:border-primary/50 hover:shadow-lg hover:scale-105 transform transition-all duration-300 cursor-pointer relative"
                    style={{
                      animation: `slideInUp 0.6s ease-out ${
                        1.2 + i * 0.1
                      }s backwards`,
                    }}
                  >
                    <div className="aspect-square bg-gradient-to-br from-primary/15 to-primary/5 group-hover:from-primary/25 transition-all duration-300 relative overflow-hidden">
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
