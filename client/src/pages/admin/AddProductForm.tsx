import { useState, useEffect, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import api, { apiService } from "../../services/api";

interface AddProductFormProps {
  onProductAdded?: () => void;
}

interface VariantAttribute {
  name: string;
  values: string[];
  inputValue: string; // current input text for adding values
}

const AddProductForm = ({ onProductAdded }: AddProductFormProps) => {
  const navigate = useNavigate();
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
  const [variantAttributes, setVariantAttributes] = useState<VariantAttribute[]>([]);
  const [defaultStock, setDefaultStock] = useState(10);
  const [defaultPriceAdjustment, setDefaultPriceAdjustment] = useState(0);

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

  // --- Dynamic variant attribute handlers ---
  const addAttribute = () => {
    setVariantAttributes((prev) => [
      ...prev,
      { name: "", values: [], inputValue: "" },
    ]);
  };

  const removeAttribute = (index: number) => {
    setVariantAttributes((prev) => prev.filter((_, i) => i !== index));
  };

  const updateAttributeName = (index: number, name: string) => {
    setVariantAttributes((prev) =>
      prev.map((attr, i) => (i === index ? { ...attr, name } : attr)),
    );
  };

  const updateAttributeInput = (index: number, inputValue: string) => {
    setVariantAttributes((prev) =>
      prev.map((attr, i) => (i === index ? { ...attr, inputValue } : attr)),
    );
  };

  const addAttributeValue = (index: number) => {
    setVariantAttributes((prev) =>
      prev.map((attr, i) => {
        if (i !== index) return attr;
        const trimmed = attr.inputValue.trim();
        if (!trimmed || attr.values.includes(trimmed)) return attr;
        return { ...attr, values: [...attr.values, trimmed], inputValue: "" };
      }),
    );
  };

  const removeAttributeValue = (attrIndex: number, valueIndex: number) => {
    setVariantAttributes((prev) =>
      prev.map((attr, i) =>
        i === attrIndex
          ? { ...attr, values: attr.values.filter((_, vi) => vi !== valueIndex) }
          : attr,
      ),
    );
  };

  // Generate variant combinations from dynamic attributes (Cartesian product)
  const getVariantCombinations = (): Record<string, string>[] => {
    const validAttrs = variantAttributes.filter(
      (a) => a.name.trim() && a.values.length > 0,
    );
    if (validAttrs.length === 0) return [{}];

    let combinations: Record<string, string>[] = [{}];
    for (const attr of validAttrs) {
      const next: Record<string, string>[] = [];
      for (const combo of combinations) {
        for (const value of attr.values) {
          next.push({ ...combo, [attr.name]: value });
        }
      }
      combinations = next;
    }
    return combinations;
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

      // Create product
      const variantAttrDefs = variantAttributes
        .filter((a) => a.name.trim() && a.values.length > 0)
        .map((a) => ({ name: a.name.trim(), values: a.values }));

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
        variant_attributes: variantAttrDefs,
      };

      console.log("Creating product with data:", productData);
      const productResponse = await api.post("/products/", productData, {
        timeout: 30000,
      });
      const productId = productResponse.data.id;
      console.log("Product created with ID:", productId);

      // Generate and create variants from dynamic attribute combinations
      const combinations = getVariantCombinations();
      for (const combo of combinations) {
        // Skip the empty combo if no attributes defined
        if (Object.keys(combo).length === 0 && variantAttrDefs.length === 0) continue;
        await api.post("/variants/", {
          product: productId,
          attributes: combo,
          stock_quantity: defaultStock,
          price_adjustment: defaultPriceAdjustment,
          is_available: true,
        });
      }

      setSuccess(true);
      alert("Product created successfully!");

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
      setVariantAttributes([]);
      setDefaultStock(10);
      setDefaultPriceAdjustment(0);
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
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm uppercase tracking-wide text-muted-foreground">
            Catalog
          </p>
          <h1 className="text-2xl font-semibold text-foreground">
            Add New Product
          </h1>
          <p className="text-muted-foreground text-sm">
            Create a product, attach images, and generate variants in one flow.
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => navigate("/admin/products")}>
            View all products
          </Button>
          <Button variant="ghost" onClick={() => navigate("/")}>
            Back to site
          </Button>
        </div>
      </div>

      {error ? (
        <div className="mt-6 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-destructive">
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-emerald-700">
          Product created successfully!
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-8 space-y-8">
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
                Add as many URLs as you need; drag order is based on entry
                order.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addImageUrl}
              >
                + Add image
              </Button>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-border/60 bg-card shadow-sm">
          <div className="border-b border-border/60 px-6 py-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Variants</h2>
              <p className="text-sm text-muted-foreground">
                Define attributes (e.g. Color, Size) and their values. A variant
                is created for every combination.
              </p>
            </div>
            <div className="text-right text-sm text-muted-foreground">
              {getVariantCombinations().length} variants
            </div>
          </div>
          <div className="grid gap-6 px-6 py-6">
            {/* Dynamic attribute rows */}
            {variantAttributes.map((attr, attrIdx) => (
              <div
                key={attrIdx}
                className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <Input
                    placeholder="Attribute name (e.g. Color, Size, Material)"
                    value={attr.name}
                    onChange={(e) =>
                      updateAttributeName(attrIdx, e.target.value)
                    }
                    className="max-w-xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeAttribute(attrIdx)}
                    className="text-destructive hover:text-destructive"
                  >
                    Remove
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {attr.values.map((val, valIdx) => (
                    <span
                      key={valIdx}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground shadow-sm"
                    >
                      {val}
                      <button
                        type="button"
                        onClick={() => removeAttributeValue(attrIdx, valIdx)}
                        className="ml-1 text-muted-foreground hover:text-destructive"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <form
                    className="flex items-center gap-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      addAttributeValue(attrIdx);
                    }}
                  >
                    <Input
                      placeholder="Add value…"
                      value={attr.inputValue}
                      onChange={(e) =>
                        updateAttributeInput(attrIdx, e.target.value)
                      }
                      className="h-8 w-32 text-xs"
                    />
                    <Button type="submit" variant="outline" size="sm">
                      +
                    </Button>
                  </form>
                </div>
              </div>
            ))}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addAttribute}
              className="w-fit"
            >
              + Add attribute
            </Button>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">
                  Stock quantity per variant
                </label>
                <Input
                  type="number"
                  value={defaultStock}
                  onChange={(e) =>
                    setDefaultStock(parseInt(e.target.value) || 0)
                  }
                  min="0"
                  className="md:w-60"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">
                  Price adjustment
                </label>
                <Input
                  type="number"
                  value={defaultPriceAdjustment}
                  onChange={(e) =>
                    setDefaultPriceAdjustment(parseFloat(e.target.value) || 0)
                  }
                  step="0.01"
                  className="md:w-60"
                />
              </div>
            </div>

            <div className="rounded-lg border border-dashed border-border/80 bg-muted/30 p-4">
              <p className="text-sm font-semibold text-foreground mb-2">
                Variants preview
              </p>
              {getVariantCombinations().length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {getVariantCombinations()
                    .slice(0, 20)
                    .map((combo, idx) => (
                      <span
                        key={idx}
                        className="rounded-full border border-border bg-background px-3 py-1 text-xs text-foreground shadow-sm"
                      >
                        {Object.entries(combo)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(" / ")}
                      </span>
                    ))}
                  {getVariantCombinations().length > 20 ? (
                    <span className="text-xs text-muted-foreground">
                      +{getVariantCombinations().length - 20} more
                    </span>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Add at least one attribute with values to generate variants.
                </p>
              )}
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
    </div>
  );
};

export default AddProductForm;
