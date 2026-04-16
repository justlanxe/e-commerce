import { useState, useEffect, type ChangeEvent, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Package, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import { useToast } from "../../context/ToastContext";
import api, { apiService } from "../../services/api";

interface AddProductFormProps {
  onProductAdded?: () => void;
}

const AddProductForm = ({ onProductAdded }: AddProductFormProps) => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [categories, setCategories] = useState<
    Array<{ value: string; label: string }>
  >([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    base_price: "",
    stock_quantity: "",
    category: "",
    is_active: true,
    is_personalized: false,
    minimum_quantity: "1",
    maximum_quantity: "100",
  });

  const [imageUrls, setImageUrls] = useState<string[]>([""]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [deleteImageIndex, setDeleteImageIndex] = useState<number | null>(null);
  const isCategorySelected = Boolean(formData.category);

  // Fetch categories from backend
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        setCategoriesLoading(true);
        const response = await apiService.getCategories();
        // Ensure response is an array
        const categoryArray = Array.isArray(response) ? response : [];
        const categoryOptions = categoryArray.map((cat) => ({
          value: cat.slug,
          label: cat.name,
        }));
        setCategories(categoryOptions);
      } catch (err) {
        console.error("Failed to fetch categories:", err);
        setCategories([]);
      } finally {
        setCategoriesLoading(false);
      }
    };

    fetchCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]:
        type === "checkbox" ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const handleImageUrlChange = (index: number, value: string) => {
    const newUrls = [...imageUrls];
    newUrls[index] = value;
    setImageUrls(newUrls);
  };

  const addImageUrl = () => {
    setImageUrls([...imageUrls, ""]);
  };

  const removeImageUrl = (index: number) => {
    if (imageUrls.length > 1) {
      setImageUrls(imageUrls.filter((_, i) => i !== index));
    } else {
      setImageUrls([""]);
    }
  };

  const requestRemoveImageUrl = (index: number) => {
    setDeleteImageIndex(index);
  };

  const confirmRemoveImageUrl = () => {
    if (deleteImageIndex === null) {
      return;
    }

    removeImageUrl(deleteImageIndex);
    setDeleteImageIndex(null);
  };

  const handleImageFileSelection = async (
    event: ChangeEvent<HTMLInputElement>,
    targetIndex?: number,
  ) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";

    if (files.length === 0) {
      return;
    }

    setUploadingImages(true);
    try {
      const uploadResults = await Promise.allSettled(
        files.map(async (file) => {
          const response = await apiService.uploadProductImage(file);
          return String(response.image_url || "").trim();
        }),
      );

      const uploadedUrls = uploadResults
        .filter((result): result is PromiseFulfilledResult<string> =>
          result.status === "fulfilled",
        )
        .map((result) => result.value)
        .filter(Boolean);

      const failedCount = uploadResults.filter(
        (result) => result.status === "rejected",
      ).length;

      if (uploadedUrls.length > 0) {
        setImageUrls((prev) => {
          const existing = prev.length > 0 ? [...prev] : [""];

          if (typeof targetIndex === "number") {
            const safeIndex = Math.min(
              Math.max(targetIndex, 0),
              Math.max(existing.length - 1, 0),
            );
            const next = [...existing];
            next[safeIndex] = uploadedUrls[0];

            if (uploadedUrls.length > 1) {
              next.splice(safeIndex + 1, 0, ...uploadedUrls.slice(1));
            }

            return next;
          }

          const existingFilled = existing.map((url) => url.trim()).filter(Boolean);
          const merged = Array.from(new Set([...existingFilled, ...uploadedUrls]));
          return merged.length > 0 ? merged : [""];
        });
        addToast(
          `${uploadedUrls.length} image(s) uploaded successfully.`,
          "success",
        );
      }

      if (failedCount > 0) {
        addToast(`${failedCount} image(s) failed to upload.`, "error");
      }
    } catch (uploadError) {
      console.error("Failed to upload product images:", uploadError);
      addToast("Failed to upload image files.", "error");
    } finally {
      setUploadingImages(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      // Validate required fields
      if (!formData.name.trim()) {
        throw new Error("Product name is required");
      }
      if (!formData.description.trim()) {
        throw new Error("Product description is required");
      }
      if (!formData.base_price || parseFloat(formData.base_price) <= 0) {
        throw new Error("Base price must be greater than 0");
      }
      if (
        formData.stock_quantity.trim() !== "" &&
        (!Number.isInteger(Number(formData.stock_quantity)) ||
          Number(formData.stock_quantity) < 0)
      ) {
        throw new Error("Stock must be a whole number greater than or equal to 0");
      }

      // Filter out empty image URLs
      const validImageUrls = imageUrls.filter((url) => url.trim() !== "");

      const selectedCategory = categories.find(
        (cat) => cat.value === formData.category,
      );

      if (!selectedCategory) {
        throw new Error("Please select a valid category");
      }

      const productData = {
        name: formData.name,
        description: formData.description,
        base_price: parseFloat(formData.base_price),
        category_slug: selectedCategory.value,
        image_urls: validImageUrls,
        image_url: validImageUrls[0] || "",
        is_active: formData.is_active,
        is_personalized: formData.is_personalized,
        minimum_quantity: parseInt(formData.minimum_quantity),
        maximum_quantity: parseInt(formData.maximum_quantity),
        ...(formData.stock_quantity.trim() !== ""
          ? { stock_quantity: parseInt(formData.stock_quantity, 10) }
          : {}),
      };

      console.log("Creating product with data:", productData);
      const productResponse = await api.post("/products/", productData, {
        timeout: 30000,
      });
      const productId = productResponse.data.id;
      console.log("Product created with ID:", productId);

      setSuccess(true);
      addToast("Product created successfully!", "success");

      // Call the callback if provided
      if (onProductAdded) {
        onProductAdded();
      } else {
        // Navigate back to products page if no callback
        setTimeout(() => {
          navigate("/admin/products");
        }, 500);
      }
      setFormData({
        name: "",
        description: "",
        base_price: "",
        stock_quantity: "",
        category: "",
        is_active: true,
        is_personalized: false,
        minimum_quantity: "1",
        maximum_quantity: "100",
      });
      setImageUrls([""]);
    } catch (err: unknown) {
      console.error("Error creating product:", err);
      let errorMessage = "Failed to create product";

      // Handle validation errors thrown earlier
      if (err instanceof Error) {
        errorMessage = err.message;
      } else if (err && typeof err === "object") {
        const errorObj = err as Record<string, unknown>;
        if ((errorObj.code as string | undefined) === "ECONNABORTED") {
          errorMessage =
            "Request timed out. Check backend server responsiveness and try again.";
        }
        const response = errorObj.response as
          | Record<string, unknown>
          | undefined;
        if (response?.data) {
          const data = response.data as Record<string, unknown>;
          if (typeof data === "string") {
            errorMessage = data;
          } else if ("detail" in data) {
            errorMessage = String(data.detail);
          } else if ("error" in data) {
            errorMessage = String(data.error);
          } else {
            // Show field-specific errors
            const errors = Object.entries(data)
              .map(([key, value]: [string, unknown]) => {
                if (Array.isArray(value)) {
                  return `${key}: ${value.join(", ")}`;
                }
                return `${key}: ${value}`;
              })
              .join("; ");
            errorMessage = errors || errorMessage;
          }
        } else if ("message" in errorObj) {
          errorMessage = String(errorObj.message);
        }
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Add Product</h1>
          <p className="text-muted-foreground">
            Create a product and attach images.
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => navigate("/admin/products")}>
            View all products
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
          Product created successfully!
        </div>
      ) : null}

      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
              <Package className="w-6 h-6 text-primary" />
              Add Product Management
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Create and configure product details, pricing, and media.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-8">
          <section className="rounded-xl border border-border/60 bg-card shadow-sm">
          <div className="border-b border-border/60 px-6 py-4">
            <h2 className="text-lg font-semibold">Product Information</h2>
            <p className="text-sm text-muted-foreground">
              Core details shoppers will see.
            </p>
          </div>
          <div className="grid gap-6 px-6 py-6 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-medium text-foreground">
                Category *
              </label>
              {categoriesLoading ? (
                <div className="text-sm text-muted-foreground px-3 py-2 rounded-md border border-input bg-background">
                  Loading categories...
                </div>
              ) : categories.length === 0 ? (
                <div className="text-sm text-destructive px-3 py-2 rounded-md border border-destructive bg-destructive/10">
                  No categories available. Please create categories first.
                </div>
              ) : (
                <Select
                  name="category"
                  value={formData.category}
                  onChange={handleInputChange}
                  options={categories}
                  placeholder="Select a category first"
                  required
                />
              )}
              {!isCategorySelected && !categoriesLoading && categories.length > 0 ? (
                <div className="rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-sm font-medium text-amber-700 dark:text-amber-400">
                  Select the category where you want to add a product.
                </div>
              ) : null}
            </div>
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-medium text-foreground">
                Name *
              </label>
              <Input
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                required
                disabled={!isCategorySelected}
                placeholder="E.g. Midnight Blue Hoodie"
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-medium text-foreground">
                Description *
              </label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                required
                disabled={!isCategorySelected}
                rows={4}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                placeholder="What makes this product great? Materials, fit, use cases..."
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Base Price *
              </label>
              <Input
                type="number"
                name="base_price"
                value={formData.base_price}
                onChange={handleInputChange}
                required
                disabled={!isCategorySelected}
                step="0.01"
                min="0.01"
                placeholder="29.99"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Stock (Optional)
              </label>
              <Input
                type="number"
                name="stock_quantity"
                value={formData.stock_quantity}
                onChange={handleInputChange}
                disabled={!isCategorySelected}
                min="0"
                step="1"
                placeholder="Leave blank if variants will handle stock"
              />
              <p className="text-xs text-muted-foreground">
                Use this when the product has no variants yet.
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Minimum Order Quantity
              </label>
              <Input
                type="number"
                name="minimum_quantity"
                value={formData.minimum_quantity}
                onChange={handleInputChange}
                disabled={!isCategorySelected}
                min="1"
                placeholder="1"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Maximum Order Quantity
              </label>
              <Input
                type="number"
                name="maximum_quantity"
                value={formData.maximum_quantity}
                onChange={handleInputChange}
                disabled={!isCategorySelected}
                min="1"
                placeholder="100"
              />
            </div>
            <label className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/40 px-4 py-3">
              <input
                type="checkbox"
                name="is_active"
                checked={formData.is_active}
                onChange={handleInputChange}
                disabled={!isCategorySelected}
                className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
              />
              <div>
                <p className="font-medium text-foreground">Active listing</p>
                <p className="text-sm text-muted-foreground">
                  Uncheck to save as draft and hide from customers.
                </p>
              </div>
            </label>
            <label className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/40 px-4 py-3">
              <input
                type="checkbox"
                name="is_personalized"
                checked={formData.is_personalized}
                onChange={handleInputChange}
                disabled={!isCategorySelected}
                className="h-4 w-4 rounded border-input text-primary focus:ring-primary"
              />
              <div>
                <p className="font-medium text-foreground">Personalizable</p>
                <p className="text-sm text-muted-foreground">
                  Allow customers to choose a personalized version (limited to 1
                  per order).
                </p>
              </div>
            </label>
          </div>
        </section>

          <section className="rounded-xl border border-border/60 bg-card shadow-sm">
          <div className="border-b border-border/60 px-6 py-4">
            <h2 className="text-lg font-semibold">Images</h2>
            <p className="text-sm text-muted-foreground">
              Primary image is used for the product card thumbnail.
            </p>
          </div>
          <div className="px-6 py-6 space-y-4">
            {imageUrls.map((url, index) => (
              <div
                key={index}
                className="rounded-lg border border-border/60 bg-muted/30 p-4"
              >
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">
                    {index === 0
                      ? "Primary image URL"
                      : `Image URL ${index + 1}`}
                  </label>
                  <div className="flex flex-col gap-2 md:flex-row md:items-center">
                    <Input
                      type="url"
                      value={url}
                      onChange={(e) =>
                        handleImageUrlChange(index, e.target.value)
                      }
                      disabled={!isCategorySelected || loading}
                      placeholder="https://..."
                      className="md:flex-1"
                    />
                    <label className="inline-flex">
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(event) => {
                          void handleImageFileSelection(event, index);
                        }}
                        disabled={!isCategorySelected || uploadingImages || loading}
                      />
                      <span className="inline-flex h-10 cursor-pointer items-center rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted whitespace-nowrap">
                        {uploadingImages ? "Uploading..." : "Choose file(s)"}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => requestRemoveImageUrl(index)}
                      disabled={!isCategorySelected || loading}
                      className="inline-flex h-10 w-10 items-center justify-center text-red-500 transition-colors hover:text-red-600"
                      aria-label={`Remove image ${index + 1}`}
                      title="Remove image"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Add Image creates a new image entry. Paste a link instantly or upload files per entry.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addImageUrl}
                disabled={!isCategorySelected || loading}
              >
                + Add Image
              </Button>
            </div>
          </div>
        </section>

          <div className="flex flex-col gap-3 border-t border-border/60 pt-6 sm:flex-row sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/admin/products")}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !isCategorySelected} className="w-full sm:w-auto">
              {loading ? "Creating..." : "Create product"}
            </Button>
          </div>
        </form>
      </section>

      {deleteImageIndex !== null &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 px-4"
            onClick={() => setDeleteImageIndex(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl"
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-image-modal-title"
            >
              <h3
                id="delete-image-modal-title"
                className="text-lg font-semibold text-foreground"
              >
                Delete image?
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Are you sure you want to delete this image entry?
              </p>
              <div className="mt-6 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeleteImageIndex(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="bg-red-600 text-white hover:bg-red-700"
                  onClick={confirmRemoveImageUrl}
                >
                  Delete
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

export default AddProductForm;
