import React, { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { ArrowLeft, Search, Loader2 } from "lucide-react";
import { apiService } from "../services/api";
import type { Product } from "../services/api";

const SearchResults: React.FC = () => {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  usePageTitle(query ? `Search: ${query}` : "Search");
  const [results, setResults] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);

  // Scroll to top when search query changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [query]);

  // Fetch search results from API with frontend fallback partial matching
  useEffect(() => {
    const fetchResults = async () => {
      const trimmedQuery = query.trim();

      if (!trimmedQuery) {
        setResults([]);
        return;
      }

      try {
        setLoading(true);

        const apiResults = await apiService.getProducts({ search: trimmedQuery, page_size: 50 });

        if (apiResults.length > 0) {
          setResults(apiResults);
          return;
        }

        const allProducts = await apiService.getProducts({ page_size: 100 });
        const normalizedQuery = trimmedQuery.toLowerCase();

        const filteredProducts = allProducts.filter((product) => {
          const categoryText =
            typeof product.category === "string" ? product.category : "";

          return [product.name, product.description, categoryText].some((value) =>
            value.toLowerCase().includes(normalizedQuery),
          );
        });

        setResults(filteredProducts);
      } catch {
        try {
          const allProducts = await apiService.getProducts({ page_size: 100 });
          const normalizedQuery = trimmedQuery.toLowerCase();

          const filteredProducts = allProducts.filter((product) => {
            const categoryText =
              typeof product.category === "string" ? product.category : "";

            return [product.name, product.description, categoryText].some(
              (value) => value.toLowerCase().includes(normalizedQuery),
            );
          });

          setResults(filteredProducts);
        } catch {
          setResults([]);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchResults();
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

        <div className="max-w-7xl mx-auto px-3 md:px-10 py-8 md:py-12">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="w-8 h-8 text-primary animate-spin mb-4" />
              <p className="text-muted-foreground">Searching...</p>
            </div>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
                <Search className="w-8 h-8 text-primary" />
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
              <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
                {results.map((product) => (
                  <Link
                    key={product.id}
                    to={`/product/${product.slug}`}
                    className="group bg-card rounded-2xl overflow-hidden border border-border hover:border-primary hover:shadow-lg hover:-translate-y-1 transform transition-all duration-300"
                  >
                    <div className="aspect-square bg-gradient-to-br from-primary/5 to-transparent group-hover:from-primary/10 transition-all duration-300 relative overflow-hidden">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <span className="text-4xl font-black text-primary/20">
                            {product.name.charAt(0)}
                          </span>
                        </div>
                      )}
                      {!product.inStock && (
                        <div className="absolute top-3 right-3 z-30 px-3 py-1 rounded-full bg-red-500 text-white text-xs font-bold shadow-lg">
                          Out of Stock
                        </div>
                      )}
                    </div>
                    <div className="p-3 sm:p-5">
                      <h3 className="font-bold text-base mb-1 text-foreground group-hover:text-primary transition-colors duration-300 line-clamp-1">
                        {product.name}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-3 capitalize line-clamp-1">
                        {product.category?.replace("-", " ") || "Product"}
                      </p>
                      <p className="text-lg font-bold text-foreground">
                        ₱{product.price}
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