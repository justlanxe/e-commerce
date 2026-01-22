import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { Breadcrumb } from "../components/Breadcrumb";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useWishlist } from "../context/WishlistContext";
import { Heart } from "lucide-react";
import { apiService } from "../services/api";
import type { Product as ProductType } from "../services/api";

const Product: React.FC = () => {
  const { productId = "1" } = useParams<{ productId: string }>();
  const { addToCart } = useCart();
  const { addToast } = useToast();
  const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();

  const [product, setProduct] = useState<ProductType | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<ProductType[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [isWishlisted, setIsWishlisted] = useState(isInWishlist(productId));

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
        
        // Fetch related products (same category, exclude current product)
        try {
          const related = await apiService.getProducts({ 
            category: data.category, 
            page_size: 5 
          });
          setRelatedProducts(related.filter(p => p.id !== data.id).slice(0, 4));
        } catch {
          // Fallback: get any products if category filter fails
          const allProducts = await apiService.getProducts({ page_size: 5 });
          setRelatedProducts(allProducts.filter(p => p.id !== data.id).slice(0, 4));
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

  // Update wishlist state when productId changes
  useEffect(() => {
    setIsWishlisted(isInWishlist(productId));
  }, [productId, isInWishlist]);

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
                  <div key={i} className="aspect-square rounded-lg bg-gray-200 dark:bg-gray-700"></div>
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
          <p className="text-muted-foreground mb-6">The product you're looking for doesn't exist.</p>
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
              {productImages.length > 0 ? (
                productImages.slice(0, 4).map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setSelectedImageIndex(i)}
                    className={`aspect-square rounded-lg border overflow-hidden transition-all duration-300 ${
                      selectedImageIndex === i
                        ? "border-primary ring-2 ring-primary scale-105"
                        : "border-gray-200 dark:border-gray-800 hover:border-primary hover:scale-105"
                    }`}
                  >
                    <img src={img} alt={`${product.name} ${i + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))
              ) : (
                [1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="aspect-square rounded-lg bg-gradient-to-br from-primary/10 to-transparent border border-gray-200 dark:border-gray-800"
                  ></div>
                ))
              )}
            </div>
          </div>

          {/* Product Info */}
          <div className="space-y-6 animate-slideInRight">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold mb-2 text-foreground">
                {product.name}
              </h1>
              <p className="text-2xl font-bold text-primary mb-4">₱{(product.price * 56).toFixed(2)}</p>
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
                    const colorMap: Record<string, { bg: string; border: string }> = {
                      black: { bg: "bg-black", border: "border-black" },
                      white: { bg: "bg-white", border: "border-gray-300" },
                      blue: { bg: "bg-blue-500", border: "border-blue-500" },
                      red: { bg: "bg-red-500", border: "border-red-500" },
                      green: { bg: "bg-green-500", border: "border-green-500" },
                      yellow: { bg: "bg-yellow-500", border: "border-yellow-500" },
                      pink: { bg: "bg-pink-500", border: "border-pink-500" },
                      gray: { bg: "bg-gray-500", border: "border-gray-500" },
                      navy: { bg: "bg-blue-900", border: "border-blue-900" },
                      natural: { bg: "bg-amber-100", border: "border-amber-200" },
                    };
                    const colorStyle = colorMap[color.toLowerCase()] || { bg: "bg-gray-400", border: "border-gray-400" };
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
              <h3 className="font-semibold mb-3 text-foreground">Quantity</h3>
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="size-10 flex items-center justify-center rounded-full border-2 border-gray-200 dark:border-gray-800 text-foreground hover:border-primary hover:scale-110 transition-all duration-300"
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
            </div>

            {/* Action Buttons */}
            <div className="space-y-3 pt-4">
              <div className="flex gap-3">
                <button
                  onClick={async () => {
                    const variant = selectedColor && selectedSize 
                      ? `${selectedColor} - ${selectedSize}` 
                      : selectedColor || selectedSize || undefined;
                    
                    // Find the matching variant ID if variant is selected
                    let variantId: number | undefined;
                    if (product.variants && (selectedColor || selectedSize)) {
                      const matchingVariant = product.variants.find(v => 
                        (selectedColor ? v.color === selectedColor : !v.color) &&
                        (selectedSize ? v.size === selectedSize : !v.size)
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
                  className="flex-1 h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300"
                >
                  Add to Cart
                </button>
                <button
                  onClick={async () => {
                    const wishlistItem = {
                      id: product.id,
                      name: product.name,
                      price: product.price,
                      image: product.image,
                      productId: parseInt(product.id),
                    };
                    try {
                      if (isWishlisted) {
                        await removeFromWishlist(product.id);
                        setIsWishlisted(false);
                        addToast("Removed from wishlist", "info");
                      } else {
                        await addToWishlist(wishlistItem);
                        setIsWishlisted(true);
                        addToast("Added to wishlist!", "success");
                      }
                    } catch (error) {
                      addToast("Failed to update wishlist", "error");
                    }
                  }}
                  className={`size-12 flex items-center justify-center rounded-full border-2 transition-all duration-300 ${
                    isWishlisted
                      ? "bg-primary border-primary text-primary-foreground"
                      : "border-gray-200 dark:border-gray-800 text-foreground hover:border-primary hover:scale-110"
                  }`}
                  aria-label="Add to wishlist"
                  title={
                    isWishlisted ? "Remove from wishlist" : "Add to wishlist"
                  }
                >
                  <Heart
                    className={`size-6 ${isWishlisted ? "fill-current" : ""}`}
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

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-20">
            <h2 className="text-2xl md:text-3xl font-bold mb-8 text-foreground animate-slideInUp">
              You May Also Like
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {relatedProducts.map((relatedProduct, i) => {
                const isRelatedWishlisted = isInWishlist(relatedProduct.id);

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
                    </div>
                    <button
                      onClick={async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const wishlistItem = {
                          id: relatedProduct.id,
                          name: relatedProduct.name,
                          price: relatedProduct.price,
                          image: relatedProduct.image,
                          productId: parseInt(relatedProduct.id),
                        };
                        try {
                          if (isRelatedWishlisted) {
                            await removeFromWishlist(relatedProduct.id);
                          } else {
                            await addToWishlist(wishlistItem);
                          }
                        } catch (error) {
                          addToast("Failed to update wishlist", "error");
                        }
                      }}
                      className="absolute top-2 right-2 p-2 rounded-full bg-white dark:bg-gray-900 shadow-lg hover:scale-110 transition-all opacity-0 group-hover:opacity-100"
                      aria-label="Add to wishlist"
                    >
                      <Heart
                        className={`size-5 transition-colors ${
                          isRelatedWishlisted
                            ? "fill-red-500 text-red-500"
                            : "text-gray-400 hover:text-red-500"
                        }`}
                      />
                    </button>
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
