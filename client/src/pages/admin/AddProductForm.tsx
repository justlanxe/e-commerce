import { useState, useEffect, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Package } from "lucide-react";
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
    category: "",
    is_active: true,
    is_personalized: false,
    minimum_quantity: "1",
    maximum_quantity: "100",
  });

  const [imageUrls, setImageUrls] = useState<string[]>([""]);
  const [uploadingImages, setUploadingImages] = useState(false);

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
        // Keep a valid selected category value for submit mapping.
        if (
          categoryOptions.length > 0 &&
          (!formData.category ||
            !categoryOptions.some((option) => option.value === formData.category))
        ) {
          setFormData((prev) => ({
            ...prev,
            category: categoryOptions[0].value,
          }));
        }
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

  const handleImageFileSelection = async (
    event: ChangeEvent<HTMLInputElement>,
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
          const existing = prev.map((url) => url.trim()).filter(Boolean);
          const merged = Array.from(new Set([...existing, ...uploadedUrls]));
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
        category: categories[0]?.value || "",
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
                Name *
              </label>
              <Input
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                required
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
                step="0.01"
                min="0.01"
                placeholder="29.99"
              />
            </div>
            <div className="space-y-2">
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
                  required
                />
              )}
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
                className="flex flex-col gap-2 rounded-lg border border-border/60 bg-muted/30 p-4 md:flex-row md:items-center"
              >
                <div className="flex-1 space-y-2">
                  <label className="text-sm font-medium text-foreground">
                    {index === 0
                      ? "Primary image URL"
                      : `Image URL ${index + 1}`}
                  </label>
                  <Input
                    type="url"
                    value={url}
                    onChange={(e) =>
                      handleImageUrlChange(index, e.target.value)
                    }
                    placeholder="https://..."
                  />
                </div>
                <div className="flex items-center gap-2 self-start md:self-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeImageUrl(index)}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Add images by URL or choose files from your computer.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addImageUrl}
                >
                  + Add image URL
                </Button>
                <label className="inline-flex">
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      void handleImageFileSelection(event);
                    }}
                    disabled={uploadingImages || loading}
                  />
                  <span className="inline-flex h-9 cursor-pointer items-center rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted">
                    {uploadingImages ? "Uploading..." : "Choose file(s)"}
                  </span>
                </label>
              </div>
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
            <Button type="submit" disabled={loading} className="w-full sm:w-auto">
              {loading ? "Creating..." : "Create product"}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
};

export default AddProductForm;
