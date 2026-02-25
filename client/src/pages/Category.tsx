import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { apiService } from "../services/api";
import type { Product } from "../services/api";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "../components/ui/pagination";

const Category: React.FC = () => {
  const { categoryName } = useParams<{ categoryName: string }>();
  const { addToCart } = useCart();
  const { addToast } = useToast();
  const [currentPage, setCurrentPage] = useState(1);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const itemsPerPage = 9;

  // Scroll to top when category changes or page changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [categoryName, currentPage]);

  // Fetch products from API
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        const category = categoryName === "all" ? undefined : categoryName;
        const data = await apiService.getProducts({
          category,
          page: currentPage,
          page_size: itemsPerPage,
        });
        setProducts(data);
        // For now, estimate total count (backend will provide this with pagination)
        setTotalCount(data.length > 0 ? data.length * 5 : 0);
      } catch (error: any) {
        console.error("Error fetching products:", error);
        // Only show error if it's not an auth issue (401)
        if (error.response?.status !== 401) {
          addToast("Failed to load products", "error");
        }
        setProducts([]);
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, [categoryName, currentPage, addToast]);

  const getCategoryTitle = () => {
    const titles: { [key: string]: string } = {
      "chopping-boards": "Chopping Board",
      "kitchen-knives": "Kitchen Knives",
      "can-openers": "Can Opener",
      "cheese-tags": "Cheese Tags",
      all: "All Products",
    };
    return titles[categoryName || ""] || "Products";
  };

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

  const handleAddToCart = async (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();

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
        quantity: product.minimumQuantity || 1,
        image: product.image,
        isPersonalized: false,
      };

      await addToCart(itemToAdd);
      addToast("Added to cart!", "success");
    } catch (error) {
      console.error("Error adding to cart:", error);
      addToast("Failed to add to cart", "error");
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header activeNav={categoryName} />

      {/* Category Hero */}
      <section className="relative bg-gradient-to-br from-primary/5 via-background to-background border-b border-border overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 right-0 w-96 h-96 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
        </div>
        <div className="max-w-7xl mx-auto px-4 md:px-10 py-10 md:py-16 relative z-10">
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
            <Link to="/" className="hover:text-primary transition-colors">
              Home
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium">
              {getCategoryTitle()}
            </span>
          </div>
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold mb-3 text-foreground">
            {getCategoryTitle()}
          </h1>
          <p className="text-base md:text-lg text-muted-foreground max-w-2xl">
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
          <aside className="lg:w-64 space-y-6">
            <div className="bg-card rounded-2xl p-6 border border-border sticky top-24">
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-bold text-foreground">Filters</h3>
                <button className="text-xs text-primary hover:underline">
                  Clear all
                </button>
              </div>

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
                          className="rounded border-border text-primary focus:ring-primary transition-colors duration-200 cursor-pointer"
                        />
                        <span>{range}</span>
                      </label>
                    ),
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
                        className="rounded border-border text-primary focus:ring-primary transition-colors duration-200 cursor-pointer"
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
                      className={`size-10 rounded-full ${color} border-2 border-border hover:border-primary hover:scale-110 transition-all duration-300 ring-offset-background focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2`}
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
                {loading ? (
                  "Loading..."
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
              <select className="bg-card border border-border text-foreground rounded-xl px-4 py-2.5 text-sm hover:border-primary focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all duration-300 outline-none cursor-pointer">
                <option>Most Popular</option>
                <option>Price: Low to High</option>
                <option>Price: High to Low</option>
                <option>Newest</option>
              </select>
            </div>

            {/* Product Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {loading ? (
                // Loading skeletons
                [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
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
              ) : products.length > 0 ? (
                products.map((product, idx) => (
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
                                  {getCategoryTitle().slice(0, -1)}
                                </p>
                              </div>
                            </div>
                          </>
                        )}
                        {/* Hover overlay */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>

                        {/* Out of Stock Indicator */}
                        {!product.inStock && (
                          <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-red-500 text-white text-xs font-bold shadow-lg z-10">
                            Out of Stock
                          </div>
                        )}
                      </div>
                    </Link>
                    <div className="p-5">
                      <Link to={`/product/${product.slug}`}>
                        <h3 className="font-bold text-lg mb-1.5 text-foreground group-hover:text-primary transition-colors duration-300 line-clamp-1">
                          {product.name}
                        </h3>
                        <p className="text-sm text-muted-foreground mb-4 flex items-center gap-1.5 line-clamp-1">
                          <svg
                            className="w-4 h-4"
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
                          <p className="text-2xl font-bold text-foreground">
                            ₱{product.price}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Free shipping
                          </p>
                        </div>
                        <button
                          onClick={(e) => handleAddToCart(e, product)}
                          className="size-10 flex items-center justify-center rounded-full bg-primary text-primary-foreground hover:scale-110 hover:shadow-lg hover:shadow-primary/25 active:scale-95 transition-all duration-300"
                        >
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
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="col-span-3 flex flex-col items-center justify-center py-20 text-center">
                  <div className="size-20 rounded-full bg-muted/50 flex items-center justify-center mb-5">
                    <svg
                      className="size-9 text-muted-foreground"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.5}
                        d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
                      />
                    </svg>
                  </div>
                  <h3 className="text-lg font-bold text-foreground mb-1">
                    No products found
                  </h3>
                  <p className="text-muted-foreground mb-5 max-w-sm">
                    We couldn't find any products in this category yet. Check
                    back soon!
                  </p>
                  <Link
                    to="/category/all"
                    className="h-10 px-6 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:brightness-95 transition-all"
                  >
                    Browse All Products
                  </Link>
                </div>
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
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default Category;
