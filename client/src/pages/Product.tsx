import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { Breadcrumb } from "../components/Breadcrumb";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useWishlist } from "../context/WishlistContext";
import { Heart } from "lucide-react";

const Product: React.FC = () => {
  const { productId = "1" } = useParams<{ productId: string }>();
  const { addToCart } = useCart();
  const { addToast } = useToast();
  const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();

  const [selectedSize, setSelectedSize] = useState("Medium");
  const [selectedColor, setSelectedColor] = useState("Black");
  const [quantity, setQuantity] = useState(1);
  const [isWishlisted, setIsWishlisted] = useState(isInWishlist(productId));

  // Scroll to top when productId changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [productId]);

  // Determine product category from productId or mock data
  const getProductCategory = () => {
    // In a real app, this would come from API or route params
    // For now, map productId to category type
    const id = parseInt(productId);
    if (id % 3 === 0) return "tote";
    if (id % 3 === 1) return "mug";
    return "shirt";
  };

  const productCategory = getProductCategory();

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <section className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-16">
        <Breadcrumb
          items={[
            { label: "Home", href: "/" },
            { label: "Products", href: "/category/all" },
            { label: `Product ${productId}` },
          ]}
        />
      </section>

      <section className="max-w-7xl mx-auto px-4 md:px-10 pb-12 md:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          {/* Product Images */}
          <div className="space-y-4 animate-slideInLeft">
            <div className="aspect-square rounded-2xl bg-gradient-to-br from-primary/20 to-transparent border border-gray-200 dark:border-gray-800 overflow-hidden hover:shadow-lg transition-shadow duration-300">
              <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                Product {productId} Image
              </div>
            </div>
            <div className="grid grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <button
                  key={i}
                  className="aspect-square rounded-lg bg-gradient-to-br from-primary/10 to-transparent border border-gray-200 dark:border-gray-800 hover:border-primary hover:scale-105 transition-all duration-300"
                ></button>
              ))}
            </div>
          </div>

          {/* Product Info */}
          <div className="space-y-6 animate-slideInRight">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold mb-2 text-foreground">
                Custom Personalized Product
              </h1>
              <p className="text-2xl font-bold text-primary mb-4">$34.99</p>
              <p className="text-muted-foreground leading-relaxed">
                Create your own unique design with our high-quality customizable
                products. Made with premium materials and built to last. Perfect
                for gifts or personal use.
              </p>
            </div>

            {/* Size Selection */}
            <div>
              <h3 className="font-semibold mb-3 text-foreground">Size</h3>
              <div className="flex flex-wrap gap-2">
                {["Small", "Medium", "Large", "X-Large"].map((size) => (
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

            {/* Color Selection */}
            <div>
              <h3 className="font-semibold mb-3 text-foreground">Color</h3>
              <div className="flex flex-wrap gap-3">
                {[
                  {
                    name: "Black",
                    bg: "bg-black",
                    border: "border-black",
                  },
                  {
                    name: "White",
                    bg: "bg-white",
                    border: "border-gray-300",
                  },
                  {
                    name: "Blue",
                    bg: "bg-blue-500",
                    border: "border-blue-500",
                  },
                  {
                    name: "Red",
                    bg: "bg-red-500",
                    border: "border-red-500",
                  },
                  {
                    name: "Green",
                    bg: "bg-green-500",
                    border: "border-green-500",
                  },
                ].map((color) => (
                  <button
                    key={color.name}
                    onClick={() => setSelectedColor(color.name)}
                    className={`size-10 rounded-full border-2 transition-all duration-300 ${
                      color.bg
                    } ${color.border} ${
                      selectedColor === color.name
                        ? "ring-2 ring-offset-2 ring-primary scale-110"
                        : "hover:scale-110 hover:ring-2 hover:ring-offset-2 hover:ring-primary/50"
                    }`}
                    aria-label={color.name}
                    title={color.name}
                  ></button>
                ))}
              </div>
            </div>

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
                  onClick={() => {
                    console.log("Add to cart clicked", {
                      productId,
                      quantity,
                      selectedColor,
                      selectedSize,
                    });
                    const itemToAdd = {
                      id: productId,
                      name: "Custom Personalized Product",
                      price: 34.99,
                      quantity,
                      variant: `${selectedColor} - ${selectedSize}`,
                      image: "",
                    };
                    console.log("Adding item:", itemToAdd);
                    addToCart(itemToAdd);
                    console.log("Cart updated");
                    addToast("Added to cart!", "success");
                  }}
                  className="flex-1 h-12 rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 hover:scale-105 transition-all duration-300"
                >
                  Add to Cart
                </button>
                <button
                  onClick={() => {
                    const wishlistItem = {
                      id: productId,
                      name: "Custom Personalized Product",
                      price: 34.99,
                      image: "",
                      productId: productId,
                    };
                    if (isWishlisted) {
                      removeFromWishlist(productId);
                      setIsWishlisted(false);
                      addToast("Removed from wishlist", "info");
                    } else {
                      addToWishlist(wishlistItem);
                      setIsWishlisted(true);
                      addToast("Added to wishlist!", "success");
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
                to={`/design?category=${productCategory}&locked=true`}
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
        <section className="mt-20">
          <h2 className="text-2xl md:text-3xl font-bold mb-8 text-foreground animate-slideInUp">
            You May Also Like
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => {
              const relatedProductId = String(
                (parseInt(productId) + i) % 10 || 1
              );
              const isRelatedWishlisted = isInWishlist(relatedProductId);

              return (
                <div
                  key={i}
                  className="group bg-card rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 hover:border-primary hover:shadow-lg hover:scale-105 transform transition-all duration-300 cursor-pointer relative"
                  style={{
                    animation: `slideInUp 0.6s ease-out ${
                      1.2 + i * 0.1
                    }s backwards`,
                  }}
                >
                  <div className="aspect-square bg-gradient-to-br from-primary/20 to-transparent group-hover:from-primary/30 transition-all duration-300"></div>
                  <button
                    onClick={() => {
                      const wishlistItem = {
                        id: relatedProductId,
                        name: `Related Product ${i}`,
                        price: 29.99 + i * 5,
                        image: "",
                        productId: relatedProductId,
                      };
                      if (isRelatedWishlisted) {
                        removeFromWishlist(relatedProductId);
                      } else {
                        addToWishlist(wishlistItem);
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
                    <h3 className="font-semibold mb-1 text-foreground group-hover:text-primary transition-colors duration-300">
                      Related Product {i}
                    </h3>
                    <p className="text-sm text-muted-foreground mb-2">
                      Customizable
                    </p>
                    <p className="text-lg font-bold text-foreground">
                      ${29.99 + i * 5}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </section>

      <Footer />
    </div>
  );
};

export default Product;
