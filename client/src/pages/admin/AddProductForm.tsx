import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import api from "../../services/api";

const COLOR_OPTIONS = [
  { value: "natural", label: "Natural" },
  { value: "black", label: "Black" },
  { value: "white", label: "White" },
  { value: "navy", label: "Navy" },
  { value: "gray", label: "Gray" },
  { value: "red", label: "Red" },
  { value: "blue", label: "Blue" },
  { value: "green", label: "Green" },
  { value: "yellow", label: "Yellow" },
  { value: "pink", label: "Pink" },
];

const SIZE_OPTIONS = [
  { value: "XS", label: "XS" },
  { value: "S", label: "S" },
  { value: "M", label: "M" },
  { value: "L", label: "L" },
  { value: "XL", label: "XL" },
  { value: "XXL", label: "XXL" },
  { value: "One Size", label: "One Size" },
];

const AddProductForm = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    base_price: "",
    category: "other",
    rating: "0",
    review_count: "0",
    is_active: true,
  });

  const [imageUrls, setImageUrls] = useState<string[]>([""]);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [defaultStock, setDefaultStock] = useState(10);
  const [defaultPriceAdjustment, setDefaultPriceAdjustment] = useState(0);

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

  const toggleColor = (color: string) => {
    setSelectedColors((prev) =>
      prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color],
    );
  };

  const toggleSize = (size: string) => {
    setSelectedSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size],
    );
  };

  // Generate variant combinations for display
  const getVariantCombinations = () => {
    const colors = selectedColors.length > 0 ? selectedColors : [""];
    const sizes = selectedSizes.length > 0 ? selectedSizes : [""];

    const combinations: { color: string; size: string }[] = [];
    for (const color of colors) {
      for (const size of sizes) {
        combinations.push({ color, size });
      }
    }
    return combinations;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      // Filter out empty image URLs
      const validImageUrls = imageUrls.filter((url) => url.trim() !== "");

      // Create product
      const productData = {
        name: formData.name,
        description: formData.description,
        base_price: parseFloat(formData.base_price),
        category: formData.category,
        image_urls: validImageUrls,
        image_url: validImageUrls[0] || "",
        rating: parseFloat(formData.rating),
        review_count: parseInt(formData.review_count),
        is_active: formData.is_active,
      };

      const productResponse = await api.post("/products/", productData);
      const productId = productResponse.data.id;

      // Generate and create variants from selected colors and sizes
      const colors = selectedColors.length > 0 ? selectedColors : [""];
      const sizes = selectedSizes.length > 0 ? selectedSizes : [""];

      for (const color of colors) {
        for (const size of sizes) {
          await api.post("/variants/", {
            product: productId,
            color: color || null,
            size: size || null,
            stock_quantity: defaultStock,
            price_adjustment: defaultPriceAdjustment,
            is_available: true,
          });
        }
      }

      setSuccess(true);
      alert("Product created successfully!");

      // Reset form
      setFormData({
        name: "",
        description: "",
        base_price: "",
        category: "other",
        rating: "0",
        review_count: "0",
        is_active: true,
      });
      setImageUrls([""]);
      setSelectedColors([]);
      setSelectedSizes([]);
      setDefaultStock(10);
      setDefaultPriceAdjustment(0);
    } catch (err: unknown) {
      console.error("Error creating product:", err);
      const fallback = "Failed to create product";
      if (err && typeof err === "object") {
        const maybeResponse = (
          err as { response?: { data?: { detail?: string } } }
        ).response;
        const message = (err as { message?: string }).message;
        setError(maybeResponse?.data?.detail || message || fallback);
      } else {
        setError(fallback);
      }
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
              <Select
                name="category"
                value={formData.category}
                onChange={handleInputChange}
                options={[
                  { value: "tote-bags", label: "Tote Bags" },
                  { value: "mugs", label: "Mugs" },
                  { value: "shirts", label: "Shirts" },
                  { value: "hoodies", label: "Hoodies" },
                  { value: "hats", label: "Hats" },
                  { value: "other", label: "Other" },
                ]}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Rating
              </label>
              <Input
                type="number"
                name="rating"
                value={formData.rating}
                onChange={handleInputChange}
                step="0.1"
                min="0"
                max="5"
                placeholder="4.8"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Review Count
              </label>
              <Input
                type="number"
                name="review_count"
                value={formData.review_count}
                onChange={handleInputChange}
                min="0"
                placeholder="120"
              />
            </div>
            <label className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/40 px-4 py-3 md:col-span-2">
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
                Pick colors and sizes. A variant will be created for each
                combination.
              </p>
            </div>
            <div className="text-right text-sm text-muted-foreground">
              {getVariantCombinations().length} variants
            </div>
          </div>
          <div className="grid gap-6 px-6 py-6 md:grid-cols-2">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground">Colors</h3>
              <div className="flex flex-wrap gap-2">
                {COLOR_OPTIONS.map((color) => {
                  const isSelected = selectedColors.includes(color.value);
                  return (
                    <Button
                      key={color.value}
                      type="button"
                      size="sm"
                      variant={isSelected ? "default" : "outline"}
                      className="flex items-center gap-2"
                      onClick={() => toggleColor(color.value)}
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-border"
                        style={{
                          background:
                            color.value === "natural" ? "#f5f5dc" : color.value,
                        }}
                      />
                      {color.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground">Sizes</h3>
              <div className="flex flex-wrap gap-2">
                {SIZE_OPTIONS.map((size) => {
                  const isSelected = selectedSizes.includes(size.value);
                  return (
                    <Button
                      key={size.value}
                      type="button"
                      size="sm"
                      variant={isSelected ? "default" : "outline"}
                      onClick={() => toggleSize(size.value)}
                    >
                      {size.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Stock quantity per variant
              </label>
              <Input
                type="number"
                value={defaultStock}
                onChange={(e) => setDefaultStock(parseInt(e.target.value) || 0)}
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

            <div className="md:col-span-2 rounded-lg border border-dashed border-border/80 bg-muted/30 p-4">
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
                        {combo.color || "No color"} / {combo.size || "No size"}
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
                  Select at least one color or size to generate variants.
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
