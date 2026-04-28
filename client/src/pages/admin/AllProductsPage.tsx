import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import { Spinner } from "../../components/ui/Loading";
import api, { apiService } from "../../services/api";
import type { ReviewResponse } from "../../services/api";

interface Product {
  id: number;
  name: string;
  slug: string;
  description: string;
  price: number;
  base_price?: number;
  category: string;
  image_url: string;
  in_stock: boolean;
  variant_attributes?: Array<{ name: string; values: string[] }>;
  available_attribute_values?: Record<string, string[]>;
  rating: number;
  review_count: number;
  is_active: boolean;
  is_personalized?: boolean;
  variant_count?: number;
  variants?: ProductVariant[];
  images?: ProductImage[];
  created_at?: string;
  updated_at?: string;
}

interface ProductImage {
  id: number;
  url: string;
  alt_text?: string;
  is_primary: boolean;
  display_order: number;
}

interface ProductVariant {
  id: number;
  product: number;
  sku: string;
  attributes: Record<string, string>;
  image_url?: string;
  image_urls?: string[];
  price: number;
  stock_quantity: number;
  is_available: boolean;
}

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const SORT_OPTIONS = [
  { value: "-created_at", label: "Newest" },
  { value: "created_at", label: "Oldest" },
  { value: "base_price", label: "Price: Low to High" },
  { value: "-base_price", label: "Price: High to Low" },
  { value: "-rating", label: "Top Rated" },
  { value: "name", label: "Name A-Z" },
];

const PAGE_SIZE = 10;

const formatCurrency = (value?: number) => `₱${Number(value ?? 0).toFixed(2)}`;

const getStockIndicatorColor = (stock: number) => {
  if (stock === 0) return "#dc2626";
  if (stock < 6) return "#d97706";
  return "#16a34a";
};

const getStockIndicatorLabel = (stock: number) => {
  if (stock === 0) return "Out";
  if (stock < 6) return "Low";
  return "In Stock";
};

const formatVariantAttributeLabel = (name: string) =>
  name
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());

const isColorOrSizeAttribute = (name: string) => {
  const normalized = name.trim().toLowerCase();
  return normalized === "color" || normalized === "size";
};

const hasSelectedVariantAttribute = (
  attributes: Record<string, string> | undefined,
  name: string,
) => Boolean(String(attributes?.[name] || "").trim());

const AllProductsPage = () => {
  const navigate = useNavigate();

  const [products, setProducts] = useState<Product[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [sortBy, setSortBy] = useState("-created_at");
  const [categories, setCategories] = useState<
    Array<{ value: string; label: string }>
  >([{ value: "", label: "All Categories" }]);

  const [selectedProducts, setSelectedProducts] = useState<number[]>([]);
  const [expandedProductId, setExpandedProductId] = useState<number | null>(
    null,
  );
  const [variantsData, setVariantsData] = useState<
    Record<number, ProductVariant[]>
  >({});
  const [productReviewsData, setProductReviewsData] = useState<
    Record<number, ReviewResponse[]>
  >({});
  const [loadingReviewProductId, setLoadingReviewProductId] = useState<
    number | null
  >(null);

  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<Product>>({});
  const [editImageUrls, setEditImageUrls] = useState<string[]>([""]);
  const [uploadingProductImageId, setUploadingProductImageId] = useState<
    number | null
  >(null);

  const [editingVariantId, setEditingVariantId] = useState<number | null>(null);
  const [editVariantData, setEditVariantData] = useState<
    Partial<ProductVariant>
  >({});

  const [addingVariantForProduct, setAddingVariantForProduct] = useState<
    number | null
  >(null);
  const [newVariantData, setNewVariantData] = useState<Partial<ProductVariant>>(
    {
      image_url: "",
      price: 0,
      stock_quantity: 10,
      is_available: true,
    },
  );

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(totalItems / PAGE_SIZE)),
    [totalItems],
  );

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const params: Record<string, string | number | undefined> = {
        page: currentPage,
        page_size: PAGE_SIZE,
        search: searchQuery || undefined,
        category: categoryFilter || undefined,
        ordering: sortBy,
      };

      const response = await api.get("/products/", { params });
      const data = response.data;

      if (Array.isArray(data)) {
        setProducts(data);
        setTotalItems(data.length);
      } else if (data && data.results) {
        setProducts(data.results);
        setTotalItems(data.count);
      } else {
        setProducts([]);
        setTotalItems(0);
      }

      setSelectedProducts([]);
    } catch (err: unknown) {
      console.error("Failed to fetch products", err);
      const fallback = "Unable to load products";
      if (err && typeof err === "object") {
        const message = (err as { message?: string }).message;
        setError(message || fallback);
      } else {
        setError(fallback);
      }
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, currentPage, searchQuery, sortBy]);

  const loadVariants = useCallback(
    async (productId: number) => {
      if (variantsData[productId]) return;
      try {
        const response = await api.get("/variants/", {
          params: { product: productId },
        });
        const responseData = response.data;
        const variantList = Array.isArray(responseData)
          ? responseData
          : Array.isArray(responseData?.results)
            ? responseData.results
            : [];
        setVariantsData((prev) => ({ ...prev, [productId]: variantList }));
      } catch (err: unknown) {
        console.error("Failed to fetch variants", err);
        setError("Unable to load variants for this product");
      }
    },
    [variantsData],
  );

  const loadProductReviews = useCallback(
    async (productId: number) => {
      setLoadingReviewProductId(productId);
      try {
        const reviews = await apiService.reviews.getByProduct(productId);
        setProductReviewsData((prev) => ({ ...prev, [productId]: reviews }));
      } catch (err: unknown) {
        console.error("Failed to fetch product reviews", err);
        setError("Unable to load reviews for this product");
      } finally {
        setLoadingReviewProductId((current) =>
          current === productId ? null : current,
        );
      }
    },
    [],
  );

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    // Reset to page 1 when filters change
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, activeFilter, sortBy]);

  // Fetch categories from backend
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await apiService.getCategories();
        // Ensure response is an array
        const categoryArray = Array.isArray(response) ? response : [];
        const categoryOptions = [
          { value: "", label: "All Categories" },
          ...categoryArray.map((cat) => ({
            value: cat.slug,
            label: cat.name,
          })),
        ];
        setCategories(categoryOptions);
      } catch (err) {
        console.error("Failed to fetch categories:", err);
      }
    };

    fetchCategories();
  }, []);

  const filteredProducts = useMemo(() => {
    if (!activeFilter) return products;
    return products.filter((product) =>
      activeFilter === "active" ? product.is_active : !product.is_active,
    );
  }, [activeFilter, products]);

  const handleToggleExpand = async (productId: number) => {
    const nextId = expandedProductId === productId ? null : productId;
    setExpandedProductId(nextId);
    if (nextId) {
      await Promise.all([loadVariants(nextId), loadProductReviews(nextId)]);
    }
  };

  const renderReviewStars = (rating: number) => {
    const safeRating = Math.max(0, Math.min(5, rating));
    return `${"★".repeat(safeRating)}${"☆".repeat(5 - safeRating)}`;
  };

  const handleToggleSelect = (productId: number) => {
    setSelectedProducts((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId],
    );
  };

  const handleSelectAll = () => {
    if (selectedProducts.length === filteredProducts.length) {
      setSelectedProducts([]);
    } else {
      setSelectedProducts(filteredProducts.map((p) => p.id));
    }
  };

  const normalizeImageUrls = (urls: string[]) =>
    Array.from(
      new Set(
        urls
          .map((url) => url.trim())
          .filter(Boolean),
      ),
    );

  const getProductImageUrls = (product: Product): string[] => {
    if (Array.isArray(product.images) && product.images.length > 0) {
      return [...product.images]
        .sort((a, b) => {
          if (a.is_primary === b.is_primary) {
            return (a.display_order ?? 9999) - (b.display_order ?? 9999);
          }
          return a.is_primary ? -1 : 1;
        })
        .map((image) => String(image.url || "").trim())
        .filter(Boolean);
    }

    return product.image_url ? [product.image_url] : [];
  };

  const handleEditClick = (product: Product) => {
    const initialImageUrls = getProductImageUrls(product);

    setEditingProductId(product.id);
    setEditFormData({
      name: product.name,
      category: product.category,
      base_price: product.base_price ?? product.price,
      is_active: product.is_active,
    });
    setEditImageUrls(initialImageUrls.length > 0 ? initialImageUrls : [""]);
  };

  const handleCancelEdit = () => {
    setEditingProductId(null);
    setEditFormData({});
    setEditImageUrls([""]);
    setUploadingProductImageId(null);
  };

  const handleEditImageUrlChange = (index: number, value: string) => {
    setEditImageUrls((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const handleAddEditImageField = () => {
    setEditImageUrls((prev) => [...prev, ""]);
  };

  const handleRemoveEditImage = (index: number) => {
    setEditImageUrls((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [""];
    });
  };

  const handleSetPrimaryEditImage = (index: number) => {
    if (index <= 0) return;

    setEditImageUrls((prev) => {
      if (index >= prev.length) return prev;
      const next = [...prev];
      const [selected] = next.splice(index, 1);
      next.unshift(selected);
      return next;
    });
  };

  const handleUploadProductImages = async (
    productId: number,
    files: FileList | null,
  ) => {
    if (!files || files.length === 0) return;

    setUploadingProductImageId(productId);
    setError(null);

    try {
      const uploaded = await Promise.all(
        Array.from(files).map((file) => apiService.uploadProductImage(file)),
      );

      const uploadedUrls = uploaded
        .map((item) => String(item.image_url || "").trim())
        .filter(Boolean);

      setEditImageUrls((prev) => {
        const merged = [...prev, ...uploadedUrls];
        const normalized = normalizeImageUrls(merged);
        return normalized.length > 0 ? normalized : [""];
      });
      setSuccess(
        `${uploadedUrls.length} image${uploadedUrls.length > 1 ? "s" : ""} uploaded`,
      );
    } catch (err: unknown) {
      console.error("Failed to upload product image", err);
      setError("Could not upload one or more images.");
    } finally {
      setUploadingProductImageId((current) =>
        current === productId ? null : current,
      );
    }
  };

  const handleSaveEdit = async (productId: number) => {
    try {
      const payload: Record<string, unknown> = {};

      if (editFormData.name !== undefined) payload.name = editFormData.name;
      if (editFormData.category !== undefined)
        payload.category_slug = editFormData.category;
      if (editFormData.base_price !== undefined)
        payload.base_price = editFormData.base_price;
      if (editFormData.is_active !== undefined)
        payload.is_active = editFormData.is_active;

      const validImageUrls = normalizeImageUrls(editImageUrls);
      payload.image_urls = validImageUrls;
      payload.image_url = validImageUrls[0] || "";

      const response = await api.patch(`/products/${productId}/`, payload);
      const updated = response.data as Product;
      setProducts((prev) =>
        prev.map((p) => (p.id === productId ? updated : p)),
      );
      setSuccess("Product updated");
    } catch (err: unknown) {
      console.error("Failed to update product", err);
      if (err && typeof err === "object" && "response" in err) {
        const response = (err as { response?: { data?: unknown } }).response;
        console.error("Error response:", response?.data);
        setError(
          `Could not update product: ${JSON.stringify(response?.data) || "Unknown error"}`,
        );
      } else {
        setError("Could not update product");
      }
    } finally {
      handleCancelEdit();
    }
  };

  const handleDeleteProduct = async (
    productId: number,
    productName: string,
  ) => {
    if (!confirm(`Deactivate ${productName}?`)) return;
    try {
      await api.patch(`/products/${productId}/`, { is_active: false });
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      setSuccess("Product deactivated");
    } catch (err: unknown) {
      console.error("Failed to deactivate product", err);
      setError("Could not deactivate product");
    }
  };

  const handleBulkUpdateStatus = async (status: boolean) => {
    if (selectedProducts.length === 0) return;
    try {
      await Promise.all(
        selectedProducts.map((id) =>
          api.patch(`/products/${id}/`, { is_active: status }),
        ),
      );
      await fetchProducts();
      setSuccess(status ? "Products activated" : "Products deactivated");
    } catch (err: unknown) {
      console.error("Bulk status update failed", err);
      setError("Bulk update failed");
    }
  };

  const handleEditVariantClick = (variant: ProductVariant) => {
    setEditingVariantId(variant.id);
    setEditVariantData({
      attributes: { ...variant.attributes },
      price: variant.price,
      stock_quantity: variant.stock_quantity,
      is_available: variant.is_available,
      image_url: variant.image_url || "",
    });
  };

  const handleCancelVariantEdit = () => {
    setEditingVariantId(null);
    setEditVariantData({});
  };

  const handleSaveVariantEdit = async (
    variantId: number,
    productId: number,
  ) => {
    try {
      const parentProduct = products.find((p) => p.id === productId);
      const basePrice = Number(parentProduct?.base_price ?? parentProduct?.price ?? 0) || 0;
      const variantPrice = Number(editVariantData.price ?? basePrice) || basePrice;
      const payload = {
        attributes: editVariantData.attributes || {},
        image_url: editVariantData.image_url || "",
        price_adjustment: variantPrice - basePrice,
        stock_quantity: editVariantData.stock_quantity,
        is_available: editVariantData.is_available,
      };
      const response = await api.patch(`/variants/${variantId}/`, payload);
      const updated = response.data as ProductVariant;
      setVariantsData((prev) => ({
        ...prev,
        [productId]: prev[productId].map((v) =>
          v.id === variantId ? updated : v,
        ),
      }));
      setSuccess("Variant updated");
    } catch (err: unknown) {
      console.error("Failed to update variant", err);
      setError("Could not update variant");
    } finally {
      handleCancelVariantEdit();
    }
  };

  const handleAddVariantClick = (productId: number) => {
    setAddingVariantForProduct(productId);
    setNewVariantData({
      attributes: {},
      image_url: "",
      price: 0,
      stock_quantity: 10,
      is_available: true,
    });

    requestAnimationFrame(() => {
      document
        .getElementById(`add-variant-row-${productId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const handleCancelAddVariant = () => {
    setAddingVariantForProduct(null);
    setNewVariantData({});
  };

  const handleSaveNewVariant = async (productId: number) => {
    const parentProduct = products.find((p) => p.id === productId);
    const existingVariants = variantsData[productId] || [];
    const configuredNames = (parentProduct?.variant_attributes || [])
      .map((attr) => String(attr.name || "").trim())
      .filter(Boolean);
    const attributeNames =
      configuredNames.length > 0
        ? configuredNames
        : Array.from(
            new Set(
              existingVariants.flatMap((variant) =>
                Object.keys(variant.attributes || {}),
              ),
            ),
          );

    const colorName = attributeNames.find(
      (name) => name.toLowerCase() === "color",
    );
    const sizeName = attributeNames.find((name) => name.toLowerCase() === "size");
    const selectedAttributes =
      (newVariantData.attributes as Record<string, string> | undefined) || {};

    const requiredChoiceNames = [colorName, sizeName].filter(
      (name): name is string => Boolean(name),
    );
    const missingRequiredChoice = requiredChoiceNames.find(
      (name) => !String(selectedAttributes[name] || "").trim(),
    );
    if (missingRequiredChoice) {
      setError(`${missingRequiredChoice} is required for this variant.`);
      return;
    }

    const makeCombinationKey = (attributes: Record<string, string>) =>
      attributeNames
        .map((name) => `${name.toLowerCase()}:${String(attributes?.[name] || "").trim().toLowerCase()}`)
        .join("|");

    const incomingCombinationKey = makeCombinationKey(selectedAttributes);
    const duplicateExists = existingVariants.some(
      (variant) =>
        makeCombinationKey((variant.attributes || {}) as Record<string, string>) ===
        incomingCombinationKey,
    );

    if (duplicateExists) {
      setError("This Color/Size combination already exists.");
      return;
    }

    try {
      const basePrice = Number(parentProduct?.base_price ?? parentProduct?.price ?? 0) || 0;
      const variantPrice = Number(newVariantData.price ?? basePrice) || basePrice;
      const payload = {
        product: productId,
        attributes: selectedAttributes,
        image_url: newVariantData.image_url || "",
        price_adjustment: variantPrice - basePrice,
        stock_quantity: newVariantData.stock_quantity ?? 0,
        is_available: newVariantData.is_available ?? true,
      };
      const response = await api.post("/variants/", payload);
      const created = response.data as ProductVariant;
      setVariantsData((prev) => ({
        ...prev,
        [productId]: [...(prev[productId] || []), created],
      }));
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? { ...p, variant_count: (p.variant_count || 0) + 1 }
            : p,
        ),
      );
      setSuccess("Variant added");
    } catch (err: unknown) {
      console.error("Failed to add variant", err);
      setError("Could not add variant");
    } finally {
      handleCancelAddVariant();
    }
  };

  const getVariantAttributeNames = (product: Product): string[] => {
    const configured = (product.variant_attributes || [])
      .map((attr) => attr.name)
      .filter(Boolean);

    if (configured.length > 0) return configured;

    const inferred = new Set<string>();
    (variantsData[product.id] || []).forEach((variant) => {
      Object.keys(variant.attributes || {}).forEach((key) => {
        if (key) inferred.add(key);
      });
    });

    return Array.from(inferred);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
            Inventory
          </p>
          <h1 className="text-2xl font-semibold text-foreground">
            All Products
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage listings, toggle availability, and adjust variants.
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={() => navigate("/admin/add-product")}
          >
            Add Product
          </Button>
          <Button variant="ghost" onClick={() => navigate("/")}>
            View store
          </Button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-destructive">
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-emerald-700">
          {success}
        </div>
      ) : null}

      <section className="rounded-xl border border-border/60 bg-card shadow-sm">
        <div className="grid gap-4 px-4 py-4 md:grid-cols-4">
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">
              Search
            </label>
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search products..."
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">
              Category
            </label>
            <Select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              options={categories}
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">
              Status
            </label>
            <Select
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value);
                setCurrentPage(1);
              }}
              options={STATUS_OPTIONS}
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-foreground">Sort</label>
            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              options={SORT_OPTIONS}
            />
          </div>
          <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-3">
            <p className="text-sm text-muted-foreground">
              {filteredProducts.length} showing of {totalItems} -{" "}
              {selectedProducts.length} selected
            </p>
            {selectedProducts.length > 0 ? (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleBulkUpdateStatus(true)}
                >
                  Activate ({selectedProducts.length})
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleBulkUpdateStatus(false)}
                >
                  Deactivate ({selectedProducts.length})
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Select rows to bulk activate/deactivate.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-3 px-6 py-16 text-muted-foreground">
            <Spinner size="md" />
            <span>Loading products...</span>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="px-6 py-16 text-center text-muted-foreground">
            No products found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="w-12 px-4 py-3">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-input"
                      checked={
                        selectedProducts.length === filteredProducts.length &&
                        filteredProducts.length > 0
                      }
                      onChange={handleSelectAll}
                    />
                  </th>
                  <th className="w-16 px-4 py-3">Image</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-center">Variants</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="w-64 px-4 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/80">
                {filteredProducts.map((product) => {
                  const isEditing = editingProductId === product.id;
                  const isExpanded = expandedProductId === product.id;
                  const variantAttributeNames =
                    getVariantAttributeNames(product);
                  return (
                    <Fragment key={product.id}>
                      <tr className={isEditing ? "bg-amber-50" : "bg-card"}>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-input"
                            checked={selectedProducts.includes(product.id)}
                            onChange={() => handleToggleSelect(product.id)}
                          />
                        </td>
                        <td className="px-4 py-3">
                          {(() => {
                            const validEditImages = normalizeImageUrls(editImageUrls);
                            const previewImage =
                              isEditing && validEditImages.length > 0
                                ? validEditImages[0]
                                : product.image_url;

                            return previewImage ? (
                              <img
                                src={previewImage}
                                alt={product.name}
                                className="h-12 w-12 rounded-md object-cover"
                              />
                            ) : (
                              <div className="flex h-12 w-12 items-center justify-center rounded-md bg-muted text-[10px] text-muted-foreground">
                                No image
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3">
                          {isEditing ? (
                            <Input
                              value={editFormData.name || ""}
                              onChange={(e) =>
                                setEditFormData({
                                  ...editFormData,
                                  name: e.target.value,
                                })
                              }
                              placeholder="Product name"
                            />
                          ) : (
                            <div>
                              <p className="font-semibold text-foreground">
                                {product.name}
                              </p>
                              <div className="flex items-center gap-2">
                                <p className="text-xs text-muted-foreground">
                                  ID: {product.id}
                                </p>
                                {product.is_personalized && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-medium">
                                    ✦ Personalizable
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {isEditing ? (
                            <Select
                              value={editFormData.category || ""}
                              onChange={(e) =>
                                setEditFormData({
                                  ...editFormData,
                                  category: e.target.value,
                                })
                              }
                              options={categories.filter((c) => c.value)}
                            />
                          ) : (
                            <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                              {categories.find(
                                (c) => c.value === product.category,
                              )?.label || product.category}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {isEditing ? (
                            <Input
                              type="number"
                              value={
                                editFormData.base_price ??
                                product.base_price ??
                                product.price ??
                                0
                              }
                              onChange={(e) =>
                                setEditFormData({
                                  ...editFormData,
                                  base_price: parseFloat(e.target.value),
                                })
                              }
                              step="0.01"
                              className="w-28"
                            />
                          ) : (
                            <span className="font-semibold text-foreground">
                              {formatCurrency(
                                product.base_price || product.price,
                              )}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="space-y-1">
                            <Button
                              size="sm"
                              variant={isExpanded ? "default" : "outline"}
                              onClick={() => handleToggleExpand(product.id)}
                            >
                              {product.variant_count ??
                                variantsData[product.id]?.length ??
                                0}{" "}
                              variants {isExpanded ? "- hide" : "- show"}
                            </Button>
                            <p className="text-[11px] text-muted-foreground">
                              {variantAttributeNames.length > 0
                                ? variantAttributeNames
                                    .map(formatVariantAttributeLabel)
                                    .join(", ")
                                : "No attributes"}
                            </p>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {isEditing ? (
                            <label className="inline-flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={editFormData.is_active ?? false}
                                onChange={(e) =>
                                  setEditFormData({
                                    ...editFormData,
                                    is_active: e.target.checked,
                                  })
                                }
                                className="h-4 w-4 rounded border-input"
                              />
                              Active
                            </label>
                          ) : (
                            <span
                              className={
                                product.is_active
                                  ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700"
                                  : "rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700"
                              }
                            >
                              {product.is_active ? "Active" : "Inactive"}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {isEditing ? (
                            <div className="flex justify-center gap-2">
                              <Button
                                size="sm"
                                onClick={() => handleSaveEdit(product.id)}
                              >
                                Save
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={handleCancelEdit}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap justify-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleEditClick(product)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  navigate(
                                    `/product/${product.slug || product.id}`,
                                  )
                                }
                              >
                                View
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  handleDeleteProduct(product.id, product.name)
                                }
                              >
                                Deactivate
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>

                      {isEditing ? (
                        <tr>
                          <td colSpan={8} className="bg-amber-50 px-4 pb-4">
                            <div className="rounded-lg border border-amber-200/70 bg-amber-50/70 p-4 space-y-4">
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                  <p className="text-sm font-semibold text-foreground">
                                    Product Images
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    Upload image files or paste URLs. The first image is the primary image.
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <label className="inline-flex cursor-pointer items-center rounded-md border border-input bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-muted">
                                    Upload files
                                    <input
                                      type="file"
                                      accept="image/*"
                                      multiple
                                      className="hidden"
                                      onChange={(event) => {
                                        void handleUploadProductImages(
                                          product.id,
                                          event.target.files,
                                        );
                                        event.currentTarget.value = "";
                                      }}
                                    />
                                  </label>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={handleAddEditImageField}
                                  >
                                    + Add URL
                                  </Button>
                                </div>
                              </div>

                              {uploadingProductImageId === product.id ? (
                                <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                                  <Spinner size="sm" />
                                  Uploading image files...
                                </div>
                              ) : null}

                              <div className="space-y-2">
                                {editImageUrls.map((url, index) => {
                                  const normalizedUrl = url.trim();
                                  return (
                                    <div
                                      key={`edit-image-${index}`}
                                      className="rounded-md border border-border/70 bg-background p-3"
                                    >
                                      <div className="grid gap-3 md:grid-cols-[auto_1fr_auto] md:items-center">
                                        <div className="h-12 w-12 rounded border border-border/70 bg-muted overflow-hidden">
                                          {normalizedUrl ? (
                                            <img
                                              src={normalizedUrl}
                                              alt={`Product image ${index + 1}`}
                                              className="h-full w-full object-cover"
                                            />
                                          ) : (
                                            <div className="h-full w-full flex items-center justify-center text-[10px] text-muted-foreground">
                                              Preview
                                            </div>
                                          )}
                                        </div>

                                        <Input
                                          type="url"
                                          value={url}
                                          onChange={(e) =>
                                            handleEditImageUrlChange(index, e.target.value)
                                          }
                                          placeholder="https://example.com/image.jpg"
                                        />

                                        <div className="flex items-center gap-2 justify-end">
                                          {index === 0 ? (
                                            <span className="inline-flex rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">
                                              Primary
                                            </span>
                                          ) : (
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              onClick={() =>
                                                handleSetPrimaryEditImage(index)
                                              }
                                            >
                                              Set Primary
                                            </Button>
                                          )}
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => handleRemoveEditImage(index)}
                                          >
                                            Remove
                                          </Button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}

                      {isExpanded ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="bg-muted/60 px-0 pb-6 pt-3"
                          >
                            <div className="space-y-4 px-6">
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <h3 className="text-base font-semibold text-foreground">
                                  Variants for {product.name}
                                </h3>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    handleAddVariantClick(product.id)
                                  }
                                >
                                  + Add variant
                                </Button>
                              </div>

                              {variantsData[product.id] &&
                              variantsData[product.id].length > 0 ? (
                                <div className="overflow-x-auto rounded-lg border border-border/80 bg-card">
                                  <table className="min-w-full text-xs">
                                    <thead className="bg-muted/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                                      <tr>
                                        <th className="px-4 py-2">SKU</th>
                                        {variantAttributeNames.map((name) => (
                                          <th key={name} className="px-4 py-2">
                                            {formatVariantAttributeLabel(name)}
                                          </th>
                                        ))}
                                        <th className="px-4 py-2">Variant Image</th>
                                        <th className="px-4 py-2 text-right">
                                          Price
                                        </th>
                                        <th className="px-4 py-2 text-right">
                                          Stock
                                        </th>
                                        <th className="px-4 py-2 text-center">
                                          Status
                                        </th>
                                        <th className="px-4 py-2 text-center">
                                          Available
                                        </th>
                                        <th className="px-4 py-2 text-center">
                                          Actions
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border/80">
                                      {variantsData[product.id].map(
                                        (variant) => {
                                          const variantEditing =
                                            editingVariantId === variant.id;
                                          return (
                                            <tr
                                              key={variant.id}
                                              className={
                                                variantEditing
                                                  ? "bg-amber-50"
                                                  : ""
                                              }
                                            >
                                              <td className="px-4 py-2 font-medium text-foreground">
                                                {variant.sku}
                                              </td>
                                              {variantAttributeNames.map(
                                                (attributeName) => (
                                                <td
                                                  key={attributeName}
                                                  className="px-4 py-2"
                                                >
                                                  {variantEditing ? (
                                                    <select
                                                      value={
                                                        editVariantData
                                                          .attributes?.[
                                                          attributeName
                                                        ] || ""
                                                      }
                                                      onChange={(e) =>
                                                        setEditVariantData({
                                                          ...editVariantData,
                                                          attributes: {
                                                            ...editVariantData.attributes,
                                                            [attributeName]:
                                                              e.target.value,
                                                          },
                                                        })
                                                      }
                                                      className={`h-9 w-full rounded-md border bg-background px-2 text-sm ${
                                                        isColorOrSizeAttribute(attributeName) &&
                                                        !hasSelectedVariantAttribute(
                                                          editVariantData.attributes as
                                                            | Record<string, string>
                                                            | undefined,
                                                          attributeName,
                                                        )
                                                          ? "border-red-500"
                                                          : "border-input"
                                                      }`}
                                                    >
                                                      <option value="">
                                                        --
                                                      </option>
                                                      {(
                                                        product.variant_attributes?.find(
                                                          (configuredAttr) =>
                                                            configuredAttr.name ===
                                                            attributeName,
                                                        )?.values || []
                                                      ).map((v) => (
                                                        <option key={v} value={v}>
                                                          {v}
                                                        </option>
                                                      ))}
                                                    </select>
                                                  ) : (
                                                    variant.attributes[
                                                      attributeName
                                                    ] || (
                                                      <span className="text-muted-foreground">
                                                        --
                                                      </span>
                                                    )
                                                  )}
                                                </td>
                                              ))}
                                              <td className="px-4 py-2">
                                                {variantEditing ? (
                                                  <Input
                                                    type="url"
                                                    value={
                                                      editVariantData.image_url ??
                                                      variant.image_url ??
                                                      ""
                                                    }
                                                    onChange={(e) =>
                                                      setEditVariantData({
                                                        ...editVariantData,
                                                        image_url:
                                                          e.target.value,
                                                      })
                                                    }
                                                    placeholder="https://example.com/color.jpg"
                                                    className="min-w-[220px]"
                                                  />
                                                ) : (() => {
                                                  const galleryImages =
                                                    Array.isArray(variant.image_urls) && variant.image_urls.length > 0
                                                      ? variant.image_urls
                                                      : variant.image_url
                                                        ? [variant.image_url]
                                                        : [];

                                                  if (galleryImages.length === 0) {
                                                    return (
                                                      <span className="text-muted-foreground">
                                                        --
                                                      </span>
                                                    );
                                                  }

                                                  return (
                                                    <div className="flex flex-wrap gap-1 max-w-[230px]">
                                                      {galleryImages.map((imgUrl, idx) => (
                                                        <img
                                                          key={`${variant.id}-${idx}`}
                                                          src={imgUrl}
                                                          alt={`${variant.sku} image ${idx + 1}`}
                                                          className="h-10 w-10 rounded border border-border object-cover"
                                                          loading="lazy"
                                                        />
                                                      ))}
                                                    </div>
                                                  );
                                                })()}
                                              </td>
                                              <td className="px-4 py-2 text-right">
                                                {variantEditing ? (
                                                  <Input
                                                    type="number"
                                                    value={
                                                      editVariantData.price ??
                                                      variant.price
                                                    }
                                                    onChange={(e) =>
                                                      setEditVariantData({
                                                        ...editVariantData,
                                                        price:
                                                          parseFloat(
                                                            e.target.value,
                                                          ),
                                                      })
                                                    }
                                                    step="0.01"
                                                    className="w-24"
                                                  />
                                                ) : (
                                                  <span
                                                    className={
                                                      "text-muted-foreground"
                                                    }
                                                  >
                                                    {formatCurrency(variant.price)}
                                                  </span>
                                                )}
                                              </td>
                                              <td className="px-4 py-2 text-right">
                                                {variantEditing ? (
                                                  <Input
                                                    type="number"
                                                    value={
                                                      editVariantData.stock_quantity ??
                                                      variant.stock_quantity
                                                    }
                                                    onChange={(e) =>
                                                      setEditVariantData({
                                                        ...editVariantData,
                                                        stock_quantity:
                                                          parseInt(
                                                            e.target.value,
                                                            10,
                                                          ),
                                                      })
                                                    }
                                                    min={0}
                                                    className="w-20"
                                                  />
                                                ) : (
                                                  <span className="font-semibold">
                                                    {variant.stock_quantity}
                                                  </span>
                                                )}
                                              </td>
                                              <td className="px-4 py-2 text-center">
                                                <span
                                                  className="inline-flex rounded-full px-3 py-1 text-[11px] font-semibold text-white"
                                                  style={{
                                                    backgroundColor:
                                                      getStockIndicatorColor(
                                                        variant.stock_quantity,
                                                      ),
                                                  }}
                                                >
                                                  {getStockIndicatorLabel(
                                                    variant.stock_quantity,
                                                  )}
                                                </span>
                                              </td>
                                              <td className="px-4 py-2 text-center">
                                                {variantEditing ? (
                                                  <input
                                                    type="checkbox"
                                                    className="h-4 w-4 rounded border-input"
                                                    checked={
                                                      editVariantData.is_available ??
                                                      variant.is_available
                                                    }
                                                    onChange={(e) =>
                                                      setEditVariantData({
                                                        ...editVariantData,
                                                        is_available:
                                                          e.target.checked,
                                                      })
                                                    }
                                                  />
                                                ) : (
                                                  <span
                                                    className={
                                                      variant.is_available
                                                        ? "text-emerald-600"
                                                        : "text-rose-600"
                                                    }
                                                  >
                                                    {variant.is_available
                                                      ? "Yes"
                                                      : "No"}
                                                  </span>
                                                )}
                                              </td>
                                              <td className="px-4 py-2 text-center">
                                                {variantEditing ? (
                                                  <div className="flex justify-center gap-2">
                                                    <Button
                                                      size="sm"
                                                      onClick={() =>
                                                        handleSaveVariantEdit(
                                                          variant.id,
                                                          product.id,
                                                        )
                                                      }
                                                    >
                                                      Save
                                                    </Button>
                                                    <Button
                                                      size="sm"
                                                      variant="outline"
                                                      onClick={
                                                        handleCancelVariantEdit
                                                      }
                                                    >
                                                      Cancel
                                                    </Button>
                                                  </div>
                                                ) : (
                                                  <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                      handleEditVariantClick(
                                                        variant,
                                                      )
                                                    }
                                                  >
                                                    Edit
                                                  </Button>
                                                )}
                                              </td>
                                            </tr>
                                          );
                                        },
                                      )}

                                      {addingVariantForProduct ===
                                      product.id ? (
                                        <tr
                                          id={`add-variant-row-${product.id}`}
                                          className="bg-emerald-50"
                                        >
                                          <td className="px-4 py-2 text-muted-foreground">
                                            Auto-generated
                                          </td>
                                          {variantAttributeNames.map(
                                            (attributeName) => (
                                            <td
                                              key={attributeName}
                                              className="px-4 py-2"
                                            >
                                              <select
                                                value={
                                                  (
                                                    newVariantData as ProductVariant
                                                  ).attributes?.[
                                                    attributeName
                                                  ] ||
                                                  ""
                                                }
                                                onChange={(e) =>
                                                  setNewVariantData({
                                                    ...newVariantData,
                                                    attributes: {
                                                      ...(
                                                        newVariantData as ProductVariant
                                                      ).attributes,
                                                      [attributeName]:
                                                        e.target.value,
                                                    },
                                                  })
                                                }
                                                className={`h-9 w-full rounded-md border bg-background px-2 text-sm ${
                                                  isColorOrSizeAttribute(attributeName) &&
                                                  !hasSelectedVariantAttribute(
                                                    (newVariantData as ProductVariant).attributes,
                                                    attributeName,
                                                  )
                                                    ? "border-red-500"
                                                    : "border-input"
                                                }`}
                                              >
                                                <option value="">--</option>
                                                {(
                                                  product.variant_attributes?.find(
                                                    (configuredAttr) =>
                                                      configuredAttr.name ===
                                                      attributeName,
                                                  )?.values || []
                                                ).map((v) => (
                                                  <option key={v} value={v}>
                                                    {v}
                                                  </option>
                                                ))}
                                              </select>
                                            </td>
                                          ))}
                                          <td className="px-4 py-2">
                                            <Input
                                              type="url"
                                              value={newVariantData.image_url ?? ""}
                                              onChange={(e) =>
                                                setNewVariantData({
                                                  ...newVariantData,
                                                  image_url: e.target.value,
                                                })
                                              }
                                              placeholder="https://example.com/color.jpg"
                                              className="min-w-[220px]"
                                            />
                                          </td>
                                          <td className="px-4 py-2 text-right">
                                            <Input
                                              type="number"
                                              value={
                                                newVariantData.price ?? 0
                                              }
                                              onChange={(e) =>
                                                setNewVariantData({
                                                  ...newVariantData,
                                                  price: parseFloat(
                                                    e.target.value,
                                                  ),
                                                })
                                              }
                                              step="0.01"
                                              className="w-24"
                                            />
                                          </td>
                                          <td className="px-4 py-2 text-right">
                                            <Input
                                              type="number"
                                              value={
                                                newVariantData.stock_quantity ??
                                                10
                                              }
                                              onChange={(e) =>
                                                setNewVariantData({
                                                  ...newVariantData,
                                                  stock_quantity: parseInt(
                                                    e.target.value,
                                                    10,
                                                  ),
                                                })
                                              }
                                              min={0}
                                              className="w-20"
                                            />
                                          </td>
                                          <td className="px-4 py-2 text-center">
                                            --
                                          </td>
                                          <td className="px-4 py-2 text-center">
                                            <input
                                              type="checkbox"
                                              className="h-4 w-4 rounded border-input"
                                              checked={
                                                newVariantData.is_available ??
                                                true
                                              }
                                              onChange={(e) =>
                                                setNewVariantData({
                                                  ...newVariantData,
                                                  is_available:
                                                    e.target.checked,
                                                })
                                              }
                                            />
                                          </td>
                                          <td className="px-4 py-2 text-center">
                                            <div className="flex justify-center gap-2">
                                              <Button
                                                size="sm"
                                                onClick={() =>
                                                  handleSaveNewVariant(
                                                    product.id,
                                                  )
                                                }
                                              >
                                                Add
                                              </Button>
                                              <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={handleCancelAddVariant}
                                              >
                                                Cancel
                                              </Button>
                                            </div>
                                          </td>
                                        </tr>
                                      ) : null}
                                    </tbody>
                                  </table>
                                </div>
                              ) : (
                                <div className="rounded-lg border border-dashed border-border/70 bg-card px-4 py-10 text-center text-sm text-muted-foreground">
                                  No variants yet. Click "Add variant" to create
                                  one.
                                </div>
                              )}

                              <div className="rounded-lg border border-border/80 bg-card p-4">
                                <h4 className="text-sm font-semibold text-foreground mb-3">
                                  Recent Customer Reviews
                                </h4>

                                {loadingReviewProductId === product.id ? (
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <Spinner size="sm" />
                                    Loading reviews...
                                  </div>
                                ) : (productReviewsData[product.id] || [])
                                    .length === 0 ? (
                                  <p className="text-xs text-muted-foreground">
                                    No reviews yet for this product.
                                  </p>
                                ) : (
                                  <div className="space-y-3">
                                    {(productReviewsData[product.id] || [])
                                      .slice(0, 5)
                                      .map((review) => (
                                        <div
                                          key={review.id}
                                          className="rounded-md border border-border/70 bg-muted/30 px-3 py-2"
                                        >
                                          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                                            <p className="text-xs font-medium text-foreground">
                                              {review.user_display_name}
                                            </p>
                                            <div className="flex items-center gap-2">
                                              <span className="text-[11px] text-amber-500">
                                                {renderReviewStars(review.rating)}
                                              </span>
                                              <span className="text-[11px] text-muted-foreground">
                                                {review.rating}/5
                                              </span>
                                            </div>
                                          </div>
                                          {review.title ? (
                                            <p className="text-xs font-semibold text-foreground mt-1">
                                              {review.title}
                                            </p>
                                          ) : null}
                                          <p className="text-xs text-muted-foreground mt-1">
                                            {review.comment}
                                          </p>
                                        </div>
                                      ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between rounded-xl border border-border/60 bg-card px-6 py-4 shadow-sm">
          <div className="text-sm text-muted-foreground">
            Page{" "}
            <span className="font-medium text-foreground">{currentPage}</span>{" "}
            of <span className="font-medium text-foreground">{totalPages}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
              className="px-3 py-2 rounded-lg border border-input bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Previous
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((page) => {
                  return (
                    page === 1 ||
                    page === totalPages ||
                    Math.abs(currentPage - page) <= 1
                  );
                })
                .map((page, index, array) => {
                  const prevPage = index > 0 ? array[index - 1] : 0;
                  const showEllipsis = prevPage > 0 && page - prevPage > 1;

                  return (
                    <Fragment key={page}>
                      {showEllipsis && (
                        <span className="px-2 text-muted-foreground">...</span>
                      )}
                      <button
                        onClick={() => setCurrentPage(page)}
                        className={`min-w-[2.5rem] h-10 px-3 rounded-lg border transition-all ${
                          currentPage === page
                            ? "bg-primary text-primary-foreground border-primary shadow-md"
                            : "bg-background border-input hover:bg-muted"
                        }`}
                      >
                        {page}
                      </button>
                    </Fragment>
                  );
                })}
            </div>

            <button
              onClick={() =>
                setCurrentPage(Math.min(totalPages, currentPage + 1))
              }
              disabled={currentPage === totalPages}
              className="px-3 py-2 rounded-lg border border-input bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default AllProductsPage;
