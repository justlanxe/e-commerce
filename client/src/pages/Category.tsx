import React, { useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";

const Category: React.FC = () => {
  const { categoryName } = useParams<{ categoryName: string }>();
  const { addToCart } = useCart();
  const { addToast } = useToast();

  // Scroll to top when category changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [categoryName]);

  const getCategoryTitle = () => {
    const titles: { [key: string]: string } = {
      "tote-bags": "Tote Bags",
      mugs: "Mugs",
      shirts: "Shirts",
      all: "All Products",
    };
    return titles[categoryName || ""] || "Products";
  };

  const getProductsCount = () => {
    if (categoryName === "all") return 16;
    return 9;
  };

  const handleAddToCart = (e: React.MouseEvent, productId: number) => {
    e.preventDefault();
    e.stopPropagation();

    addToCart({
      id: String(productId),
      name: `${getCategoryTitle().slice(0, -1)} Design ${productId}`,
      price: 29.99 + productId * 3,
      quantity: 1,
      image: "",
    });

    addToast("Added to cart!", "success");
  };

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header activeNav={categoryName} />

      {/* Category Hero */}
      <section className="bg-gradient-to-br from-primary/10 via-background to-background border-b border-gray-200 dark:border-gray-800 animate-fadeIn">
        <div className="max-w-7xl mx-auto px-4 md:px-10 py-12 md:py-16">
          <h1 className="text-4xl md:text-5xl font-bold mb-4 text-foreground animate-slideInLeft">
            {getCategoryTitle()}
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl animate-slideInUp">
            Discover our collection of customizable{" "}
            {getCategoryTitle().toLowerCase()}. Each product is ready to be
            personalized with your unique design.
          </p>
        </div>
      </section>

      {/* Filters and Products */}
      <section className="max-w-7xl mx-auto px-4 md:px-10 py-12">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar Filters */}
          <aside className="lg:w-64 space-y-6 animate-slideInLeft">
            <div className="bg-card rounded-2xl p-6 border border-gray-200 dark:border-gray-800 hover:shadow-lg transition-shadow duration-300">
              <h3 className="font-bold mb-4 text-foreground">Filters</h3>

              {/* Price Range */}
              <div className="mb-6">
                <h4 className="font-semibold mb-3 text-sm text-foreground">
                  Price Range
                </h4>
                <div className="space-y-2">
                  {["Under $25", "$25 - $50", "$50 - $75", "Over $75"].map(
                    (range) => (
                      <label
                        key={range}
                        className="flex items-center gap-2 text-sm cursor-pointer text-foreground hover:text-primary transition-colors duration-200"
                      >
                        <input
                          type="checkbox"
                          className="rounded border-gray-200 dark:border-gray-800 transition-colors duration-200 cursor-pointer"
                        />
                        <span>{range}</span>
                      </label>
                    )
                  )}
                </div>
              </div>

              {/* Size */}
              <div className="mb-6">
                <h4 className="font-semibold mb-3 text-sm text-foreground">
                  Size
                </h4>
                <div className="space-y-2">
                  {["Small", "Medium", "Large", "X-Large"].map((size) => (
                    <label
                      key={size}
                      className="flex items-center gap-2 text-sm cursor-pointer text-foreground hover:text-primary transition-colors duration-200"
                    >
                      <input
                        type="checkbox"
                        className="rounded border-gray-200 dark:border-gray-800 transition-colors duration-200 cursor-pointer"
                      />
                      <span>{size}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Color */}
              <div>
                <h4 className="font-semibold mb-3 text-sm text-foreground">
                  Color
                </h4>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    "bg-black",
                    "bg-white",
                    "bg-blue-500",
                    "bg-red-500",
                    "bg-green-500",
                    "bg-yellow-500",
                  ].map((color) => (
                    <button
                      key={color}
                      className={`size-10 rounded-full ${color} border-2 border-gray-200 dark:border-gray-800 hover:border-primary hover:scale-110 transition-all duration-300`}
                    ></button>
                  ))}
                </div>
              </div>
            </div>
          </aside>

          {/* Products Grid */}
          <div className="flex-1">
            {/* Sort and View Options */}
            <div className="flex items-center justify-between mb-6 animate-slideInUp">
              <p className="text-sm text-muted-foreground">
                Showing {getProductsCount()} products
              </p>
              <select className="bg-card border border-gray-200 dark:border-gray-800 text-foreground rounded-lg px-4 py-2 text-sm hover:border-primary transition-colors duration-300">
                <option>Most Popular</option>
                <option>Price: Low to High</option>
                <option>Price: High to Low</option>
                <option>Newest</option>
              </select>
            </div>

            {/* Product Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: getProductsCount() }, (_, i) => i + 1).map(
                (i) => (
                  <Link
                    key={i}
                    to={`/product/${i}`}
                    className="group bg-card rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 hover:border-primary hover:shadow-lg hover:scale-105 transform transition-all duration-300"
                    style={{
                      animation: `slideInUp 0.6s ease-out ${
                        0.5 + (i % 3) * 0.1
                      }s backwards`,
                    }}
                  >
                    <div className="aspect-square bg-gradient-to-br from-primary/20 to-transparent relative overflow-hidden">
                      <div className="absolute inset-0 bg-primary/0 group-hover:bg-primary/10 transition-colors duration-300"></div>
                    </div>
                    <div className="p-4">
                      <h3 className="font-semibold mb-1 text-foreground group-hover:text-primary transition-colors duration-300">
                        {getCategoryTitle().slice(0, -1)} Design {i}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-2">
                        Customizable
                      </p>
                      <div className="flex items-center justify-between">
                        <p className="text-lg font-bold text-foreground">
                          ${29.99 + i * 3}
                        </p>
                        <button
                          onClick={(e) => handleAddToCart(e, i)}
                          className="size-8 flex items-center justify-center rounded-full bg-primary/10 hover:bg-primary hover:text-primary-foreground hover:scale-110 transition-all duration-300"
                        >
                          <svg
                            className="size-4"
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
                        </button>
                      </div>
                    </div>
                  </Link>
                )
              )}
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Category;
