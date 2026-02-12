import React, { useMemo, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { ArrowLeft, Search } from "lucide-react";

const SearchResults: React.FC = () => {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";

  // Scroll to top when search query changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [query]);

  // Mock product data - in real app, fetch from API
  const allProducts = [
    { id: 1, name: "Classic Tote Bag", price: 29.99, category: "tote-bags" },
    { id: 2, name: "Ceramic Mug", price: 19.99, category: "mugs" },
    { id: 3, name: "T-Shirt", price: 24.99, category: "shirts" },
    { id: 4, name: "Premium Tote", price: 34.99, category: "tote-bags" },
    { id: 5, name: "Coffee Mug", price: 21.99, category: "mugs" },
    { id: 6, name: "Custom Tee", price: 27.99, category: "shirts" },
  ];

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return allProducts.filter(
      (product) =>
        product.name.toLowerCase().includes(query.toLowerCase()) ||
        product.category.toLowerCase().includes(query.toLowerCase()),
    );
  }, [query]);

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <main className="flex-1 bg-background">
        {/* Hero Section */}
        <div className="bg-gradient-to-br from-primary/10 via-background to-background border-b border-border">
          <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors mb-6"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Link>

            <div className="flex items-center gap-4">
              <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                <Search className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                  Search Results
                </h1>
                <p className="text-muted-foreground mt-1">
                  {query ? (
                    <>
                      Results for{" "}
                      <span className="font-semibold text-foreground">
                        "{query}"
                      </span>
                    </>
                  ) : (
                    "Enter a search term to find products"
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12">
          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
                <svg
                  className="w-8 h-8 text-primary"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">
                No products found
              </h2>
              <p className="text-muted-foreground mb-6 max-w-md">
                {query
                  ? `We couldn't find any products matching "${query}". Try a different search term.`
                  : "Enter a search term to find products."}
              </p>
              <Link
                to="/category/all"
                className="px-8 h-12 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 transition-all"
              >
                Browse All Products
              </Link>
            </div>
          ) : (
            <>
              <p className="text-muted-foreground mb-6">
                Found {results.length}{" "}
                {results.length === 1 ? "product" : "products"}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {results.map((product) => (
                  <Link
                    key={product.id}
                    to={`/product/${product.slug}`}
                    className="group bg-card rounded-2xl overflow-hidden border border-border hover:border-primary hover:shadow-lg hover:scale-105 transform transition-all duration-300"
                  >
                    <div className="aspect-square bg-gradient-to-br from-primary/20 to-transparent group-hover:from-primary/30 transition-all duration-300 relative">
                      {/* Out of Stock Indicator */}
                      {!product.inStock && (
                        <div className="absolute bottom-2 left-0 right-0 text-center text-red-500 text-sm font-bold tracking-wide drop-shadow-[0_0_10px_rgba(239,68,68,0.9)] z-10">
                          Out of Stock
                        </div>
                      )}
                    </div>
                    <div className="p-4">
                      <h3 className="font-semibold mb-1 text-foreground group-hover:text-primary transition-colors duration-300">
                        {product.name}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-2 capitalize">
                        {product.category.replace("-", " ")}
                      </p>
                      <p className="text-lg font-bold text-foreground">
                        ${product.price}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default SearchResults;
