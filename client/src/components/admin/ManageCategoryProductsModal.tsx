import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Spinner } from "../ui/Loading";
import {
  X,
  Search,
  Package,
  ArrowRight,
  Plus,
  ImageOff,
} from "lucide-react";
import api from "../../services/api";

interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  is_active: boolean;
  display_order: number;
  product_count: number;
  created_at: string;
  updated_at: string;
}

interface ProductSummary {
  id: number;
  name: string;
  slug: string;
  image_url: string;
  price: string | number;
  is_active: boolean;
  category_name?: string;
  category_id?: number;
  total_stock?: number;
  variant_count?: number;
}

interface ManageCategoryProductsModalProps {
  category: Category;
  allCategories: Category[];
  onClose: () => void;
  onUpdate: () => void;
}

type Tab = "current" | "add";

const ManageCategoryProductsModal = ({
  category,
  allCategories,
  onClose,
  onUpdate,
}: ManageCategoryProductsModalProps) => {
  const [activeTab, setActiveTab] = useState<Tab>("current");

  // Current products state
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  // Add-products state
  const [searchQuery, setSearchQuery] = useState("");
  const [allOtherProducts, setAllOtherProducts] = useState<ProductSummary[]>([]);
  const [loadingOtherProducts, setLoadingOtherProducts] = useState(false);
  const [didFetchOtherProducts, setDidFetchOtherProducts] = useState(false);

  // Action state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Move-to state  (product_id -> target_category_id)
  const [moveTargets, setMoveTargets] = useState<Record<number, number>>({});
  const [selectedToAdd, setSelectedToAdd] = useState<Set<number>>(new Set());

  const otherCategories = allCategories.filter((c) => c.id !== category.id && c.is_active);

  // Fetch products in this category
  const fetchCategoryProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const response = await api.get(`/categories/${category.slug}/products/`, {
        params: { page_size: 200 },
      });
      const data = response.data;
      const list = data?.results ?? (Array.isArray(data) ? data : []);
      setProducts(list);
    } catch {
      setError("Failed to load products for this category.");
    } finally {
      setLoadingProducts(false);
    }
  }, [category.slug]);

  useEffect(() => {
    void fetchCategoryProducts();
  }, [fetchCategoryProducts]);

  // Clear messages
  useEffect(() => {
    if (error || success) {
      const timer = setTimeout(() => {
        setError(null);
        setSuccess(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [error, success]);

  // Fetch ALL products once on modal open, then filter client-side
  const fetchAllOtherProducts = useCallback(async () => {
    setLoadingOtherProducts(true);
    try {
      const response = await api.get("/products/", { params: { page_size: 200 } });
      const data = response.data;
      const list: ProductSummary[] = data?.results ?? (Array.isArray(data) ? data : []);
      setAllOtherProducts(list);
      setDidFetchOtherProducts(true);
    } catch {
      setError("Failed to load products.");
    } finally {
      setLoadingOtherProducts(false);
    }
  }, []);

  // Fetch once when modal mounts
  useEffect(() => {
    if (!didFetchOtherProducts) void fetchAllOtherProducts();
  }, [didFetchOtherProducts, fetchAllOtherProducts]);

  // Client-side filter: exclude products already in this category, then match search query
  const searchResults = useMemo(() => {
    const currentIds = new Set(products.map((p) => p.id));
    const available = allOtherProducts.filter((p) => !currentIds.has(p.id));
    const q = searchQuery.trim().toLowerCase();
    if (!q) return available;
    return available.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.category_name && p.category_name.toLowerCase().includes(q)),
    );
  }, [allOtherProducts, products, searchQuery]);

  // Move a single product out
  const handleMoveProduct = async (productId: number) => {
    const targetId = moveTargets[productId];
    if (!targetId) {
      setError("Select a target category first.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.post(`/categories/${category.slug}/manage-products/`, {
        remove_product_ids: [productId],
        target_category_id: targetId,
      });
      setSuccess("Product moved successfully.");
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      setMoveTargets((prev) => {
        const next = { ...prev };
        delete next[productId];
        return next;
      });
      onUpdate();
    } catch {
      setError("Failed to move product.");
    } finally {
      setSubmitting(false);
    }
  };

  // Add selected products
  const handleAddProducts = async () => {
    if (selectedToAdd.size === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.post(`/categories/${category.slug}/manage-products/`, {
        add_product_ids: Array.from(selectedToAdd),
      });
      setSuccess(`${selectedToAdd.size} product(s) added to this category.`);
      setSelectedToAdd(new Set());
      setSearchQuery("");
      void fetchCategoryProducts();
      void fetchAllOtherProducts();
      onUpdate();
    } catch {
      setError("Failed to add products.");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleAddSelection = (id: number) => {
    setSelectedToAdd((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const formatPrice = (price: string | number) => {
    const num = typeof price === "string" ? parseFloat(price) : price;
    return isNaN(num) ? "—" : `₱${num.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
  };

  return (
    <div
      className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/5 to-transparent p-6 shrink-0">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-foreground">
              Manage Products
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              <span className="font-medium text-foreground">{category.name}</span>
              {" "}&mdash; {products.length} product{products.length !== 1 ? "s" : ""}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-3 text-muted-foreground transition-all duration-200 hover:scale-105 hover:bg-muted/80 hover:text-foreground"
            title="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Messages */}
        {error && (
          <div className="mx-6 mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
            {error}
          </div>
        )}
        {success && (
          <div className="mx-6 mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">
            {success}
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-border px-6 pt-4 shrink-0">
          <button
            onClick={() => setActiveTab("current")}
            className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "current"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Package className="inline-block w-4 h-4 mr-1.5 -mt-0.5" />
            Products in Category ({products.length})
          </button>
          <button
            onClick={() => setActiveTab("add")}
            className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "add"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Plus className="inline-block w-4 h-4 mr-1.5 -mt-0.5" />
            Add Products
          </button>
        </div>

        {/* Body */}
        <div className="min-h-[400px] flex-1 overflow-y-auto p-6">
          {activeTab === "current" && (
            <>
              {loadingProducts ? (
                <div className="flex items-center justify-center gap-3 py-16 text-muted-foreground">
                  <Spinner size="md" />
                  <span>Loading products...</span>
                </div>
              ) : products.length === 0 ? (
                <div className="py-16 text-center">
                  <Package className="mx-auto h-12 w-12 text-muted-foreground/40" />
                  <p className="mt-4 text-muted-foreground">No products in this category.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setActiveTab("add")}
                  >
                    <Plus className="w-4 h-4 mr-1.5" />
                    Add Products
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {products.map((product) => (
                    <div
                      key={product.id}
                      className="flex items-center gap-4 rounded-xl border border-border/70 bg-muted/20 p-3 transition-colors hover:bg-muted/40"
                    >
                      {/* Product Image */}
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted border border-border">
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <ImageOff className="h-5 w-5 text-muted-foreground/50" />
                          </div>
                        )}
                      </div>

                      {/* Product Info */}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground text-sm truncate">
                          {product.name}
                        </p>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                          <span>{formatPrice(product.price)}</span>
                          {product.variant_count !== undefined && (
                            <span>{product.variant_count} variant{product.variant_count !== 1 ? "s" : ""}</span>
                          )}
                          {!product.is_active && (
                            <span className="text-amber-600 dark:text-amber-400 font-medium">Inactive</span>
                          )}
                        </div>
                      </div>

                      {/* Move to dropdown + button */}
                      {otherCategories.length > 0 && (
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={moveTargets[product.id] ?? ""}
                            onChange={(e) =>
                              setMoveTargets((prev) => ({
                                ...prev,
                                [product.id]: Number(e.target.value),
                              }))
                            }
                            className="max-w-[160px] rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                            title="Select target category"
                          >
                            <option value="">Move to...</option>
                            {otherCategories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!moveTargets[product.id] || submitting}
                            onClick={() => handleMoveProduct(product.id)}
                            className="h-8 px-2.5 text-xs"
                            title="Move product to selected category"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === "add" && (
            <div className="space-y-4">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products by name..."
                  className="pl-10"
                />
              </div>

              {/* Search results */}
              {loadingOtherProducts ? (
                <div className="flex items-center justify-center gap-3 py-12 text-muted-foreground">
                  <Spinner size="md" />
                  <span>Loading products...</span>
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground text-sm">
                  {searchQuery.trim()
                    ? <>No products found outside this category matching &ldquo;{searchQuery}&rdquo;.</>
                    : "All products are already in this category."}
                </div>
              ) : (
                <>
                  {selectedToAdd.size > 0 && (
                    <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-4 py-2.5">
                      <span className="text-sm font-medium text-foreground">
                        {selectedToAdd.size} product{selectedToAdd.size !== 1 ? "s" : ""} selected
                      </span>
                      <Button
                        size="sm"
                        disabled={submitting}
                        onClick={handleAddProducts}
                      >
                        {submitting ? (
                          <>
                            <Spinner size="sm" />
                            <span className="ml-1.5">Adding...</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-4 h-4 mr-1" />
                            Add to {category.name}
                          </>
                        )}
                      </Button>
                    </div>
                  )}

                  <div className="space-y-2">
                    {searchResults.map((product) => (
                      <label
                        key={product.id}
                        className={`flex items-center gap-4 rounded-xl border p-3 cursor-pointer transition-colors ${
                          selectedToAdd.has(product.id)
                            ? "border-primary/50 bg-primary/5"
                            : "border-border/70 bg-muted/20 hover:bg-muted/40"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedToAdd.has(product.id)}
                          onChange={() => toggleAddSelection(product.id)}
                          className="h-4 w-4 rounded border-input accent-primary shrink-0"
                        />

                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-muted border border-border">
                          {product.image_url ? (
                            <img
                              src={product.image_url}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <ImageOff className="h-4 w-4 text-muted-foreground/50" />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-foreground text-sm truncate">
                            {product.name}
                          </p>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                            <span>{formatPrice(product.price)}</span>
                            {product.category_name && (
                              <span className="italic">in {product.category_name}</span>
                            )}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 border-t border-border p-6 shrink-0">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ManageCategoryProductsModal;
