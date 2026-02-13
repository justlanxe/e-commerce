import { useState, useEffect } from "react";
import { X, Plus } from "lucide-react";
import type { Product, ProductFormData } from "../../types/admin";

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (productData: ProductFormData) => void;
  product?: Product;
  mode: "add" | "edit" | "view";
}

const defaultFormData: ProductFormData = {
  name: "",
  description: "",
  category: "",
  price: 0,
  stock: 0,
  minimumQuantity: 1,
  image: "",
  status: "active",
  sku: "",
  tags: [],
  setOptions: [],
  addOns: [],
};

export function ProductModal({
  isOpen,
  onClose,
  onSave,
  product,
  mode,
}: ProductModalProps) {
  const [formData, setFormData] = useState<ProductFormData>(defaultFormData);

  const [newTag, setNewTag] = useState("");

  const setOptions = formData.setOptions || [];
  const addOns = formData.addOns || [];

  const isReadOnly = mode === "view";

  // Update formData when product prop changes or modal opens
  useEffect(() => {
    if (isOpen) {
      if (product && (mode === "edit" || mode === "view")) {
        setFormData({
          name: product.name,
          description: product.description,
          category: product.category,
          price: product.price,
          discountPrice: product.discountPrice,
          stock: product.stock,
          minimumQuantity: product.minimumQuantity || 1,
          image: product.image,
          images: product.images,
          status: product.status,
          sku: product.sku,
          tags: product.tags,
          setOptions: product.setOptions || [],
          addOns: product.addOns || [],
        });
      } else if (mode === "add") {
        setFormData(defaultFormData);
      }
    }
  }, [isOpen, product, mode]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode !== "view") {
      onSave(formData);
    }
  };

  const addTag = () => {
    if (newTag.trim() && !formData.tags.includes(newTag.trim())) {
      setFormData((prev) => ({
        ...prev,
        tags: [...prev.tags, newTag.trim()],
      }));
      setNewTag("");
    }
  };

  const removeTag = (tagToRemove: string) => {
    setFormData((prev) => ({
      ...prev,
      tags: prev.tags.filter((tag) => tag !== tagToRemove),
    }));
  };

  const updateSetOption = (
    index: number,
    field: "label" | "value" | "priceAdjustment",
    value: string,
  ) => {
    setFormData((prev) => ({
      ...prev,
      setOptions: (prev.setOptions || []).map((option, i) =>
        i === index
          ? {
              ...option,
              [field]:
                field === "priceAdjustment" ? parseFloat(value) || 0 : value,
            }
          : option,
      ),
    }));
  };

  const addSetOption = () => {
    setFormData((prev) => ({
      ...prev,
      setOptions: [
        ...(prev.setOptions || []),
        { label: "", value: "", priceAdjustment: 0 },
      ],
    }));
  };

  const removeSetOption = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      setOptions: (prev.setOptions || []).filter((_, i) => i !== index),
    }));
  };

  const updateAddOn = (
    index: number,
    field: "label" | "priceAdjustment",
    value: string,
  ) => {
    setFormData((prev) => ({
      ...prev,
      addOns: (prev.addOns || []).map((option, i) =>
        i === index
          ? {
              ...option,
              [field]:
                field === "priceAdjustment" ? parseFloat(value) || 0 : value,
            }
          : option,
      ),
    }));
  };

  const addAddOn = () => {
    setFormData((prev) => ({
      ...prev,
      addOns: [...(prev.addOns || []), { label: "", priceAdjustment: 0 }],
    }));
  };

  const removeAddOn = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      addOns: (prev.addOns || []).filter((_, i) => i !== index),
    }));
  };

  const categories = ["Mugs", "Bags", "Electronics", "Stationery", "Drinkware"];

  // SKU generation function
  const generateSKU = (category: string): string => {
    const categoryPrefixes: { [key: string]: string } = {
      Mugs: "MUG",
      Bags: "BAG",
      Electronics: "ELEC",
      Stationery: "STAT",
      Drinkware: "DRINK",
    };

    const prefix = categoryPrefixes[category];
    if (!prefix) return "";

    // Generate a unique identifier based on random number
    const random = Math.random().toString(36).substr(2, 3).toUpperCase();
    const uniqueId = Math.floor(Math.random() * 999) + 1;

    return `${prefix}-${String(uniqueId).padStart(3, "0")}-${random}`;
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-3xl max-h-[95vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between p-8 border-b border-border bg-gradient-to-r from-primary/5 to-transparent">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-foreground">
              {mode === "add" && "Add New Product"}
              {mode === "edit" && "Edit Product"}
              {mode === "view" && "Product Details"}
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {mode === "add" &&
                "Create and configure a new product for your store"}
              {mode === "edit" && "Update product information and settings"}
              {mode === "view" &&
                "Review all product details and specifications"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-3 hover:bg-muted/80 rounded-xl transition-all duration-200 hover:scale-105 text-muted-foreground hover:text-foreground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Basic Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Product Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, name: e.target.value }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                readOnly={isReadOnly}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                SKU *{" "}
                {mode === "add" && (
                  <span className="text-xs text-muted-foreground">
                    (Auto-generated)
                  </span>
                )}
              </label>
              <input
                type="text"
                value={formData.sku}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, sku: e.target.value }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                readOnly={isReadOnly || mode === "add"}
                placeholder={
                  mode === "add" ? "Select a category to generate SKU" : ""
                }
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Description
            </label>
            <textarea
              value={formData.description}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              rows={3}
              className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              readOnly={isReadOnly}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Category *
              </label>
              <select
                value={formData.category}
                onChange={(e) => {
                  const newCategory = e.target.value;
                  const newSKU =
                    mode === "add" && newCategory
                      ? generateSKU(newCategory)
                      : formData.sku;
                  setFormData((prev) => ({
                    ...prev,
                    category: newCategory,
                    sku: newSKU,
                  }));
                }}
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                disabled={isReadOnly}
              >
                <option value="">Select category</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Price *
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.price}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    price: parseFloat(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                readOnly={isReadOnly}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Discount Price
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.discountPrice || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    discountPrice: e.target.value
                      ? parseFloat(e.target.value)
                      : undefined,
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                readOnly={isReadOnly}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Stock *
              </label>
              <input
                type="number"
                value={formData.stock}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    stock: parseInt(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                readOnly={isReadOnly}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Minimum Quantity *
              </label>
              <input
                type="number"
                min="1"
                value={formData.minimumQuantity || 1}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    minimumQuantity: parseInt(e.target.value) || 1,
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                readOnly={isReadOnly}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Customers must order at least this quantity
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Status *
              </label>
              <select
                value={formData.status}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    status: e.target.value as
                      | "active"
                      | "inactive"
                      | "out-of-stock",
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                disabled={isReadOnly}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="out-of-stock">Out of Stock</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Product Image URL
            </label>
            <input
              type="url"
              value={formData.image}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, image: e.target.value }))
              }
              className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              placeholder="https://example.com/image.jpg"
              readOnly={isReadOnly}
            />
            {formData.image && (
              <div className="mt-2">
                <img
                  src={formData.image}
                  alt="Preview"
                  className="w-20 h-20 object-cover rounded-lg border border-border"
                />
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Set options
                </h3>
                <p className="text-xs text-muted-foreground">
                  Match values to variant types when needed.
                </p>
              </div>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={addSetOption}
                  className="px-3 py-2 border border-input rounded-lg text-xs hover:bg-muted transition-colors"
                >
                  + Add set
                </button>
              )}
            </div>
            {setOptions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No set options added yet.
              </p>
            ) : (
              <div className="space-y-3">
                {setOptions.map((option, index) => (
                  <div
                    key={`set-${index}`}
                    className="grid gap-3 rounded-lg border border-border/60 bg-muted/20 p-4 md:grid-cols-3"
                  >
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-foreground">
                        Label
                      </label>
                      <input
                        type="text"
                        value={option.label}
                        onChange={(e) =>
                          updateSetOption(index, "label", e.target.value)
                        }
                        className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                        placeholder="Engrave Complete set"
                        readOnly={isReadOnly}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-foreground">
                        Value
                      </label>
                      <input
                        type="text"
                        value={option.value}
                        onChange={(e) =>
                          updateSetOption(index, "value", e.target.value)
                        }
                        className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                        placeholder="engraved_complete_set"
                        readOnly={isReadOnly}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-foreground">
                        Price adjust
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={option.priceAdjustment}
                        onChange={(e) =>
                          updateSetOption(
                            index,
                            "priceAdjustment",
                            e.target.value,
                          )
                        }
                        className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                        placeholder="0.00"
                        readOnly={isReadOnly}
                      />
                    </div>
                    {!isReadOnly && (
                      <div className="md:col-span-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeSetOption(index)}
                          className="text-xs text-muted-foreground hover:text-red-500 transition-colors"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Add-ons
                </h3>
                <p className="text-xs text-muted-foreground">
                  Optional extras like gift boxes.
                </p>
              </div>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={addAddOn}
                  className="px-3 py-2 border border-input rounded-lg text-xs hover:bg-muted transition-colors"
                >
                  + Add add-on
                </button>
              )}
            </div>
            {addOns.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No add-ons added yet.
              </p>
            ) : (
              <div className="space-y-3">
                {addOns.map((option, index) => (
                  <div
                    key={`addon-${index}`}
                    className="grid gap-3 rounded-lg border border-border/60 bg-muted/20 p-4 md:grid-cols-3"
                  >
                    <div className="space-y-1 md:col-span-2">
                      <label className="text-xs font-medium text-foreground">
                        Label
                      </label>
                      <input
                        type="text"
                        value={option.label}
                        onChange={(e) =>
                          updateAddOn(index, "label", e.target.value)
                        }
                        className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                        placeholder="Gift box with name"
                        readOnly={isReadOnly}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-foreground">
                        Price adjust
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={option.priceAdjustment}
                        onChange={(e) =>
                          updateAddOn(index, "priceAdjustment", e.target.value)
                        }
                        className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                        placeholder="0.00"
                        readOnly={isReadOnly}
                      />
                    </div>
                    {!isReadOnly && (
                      <div className="md:col-span-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeAddOn(index)}
                          className="text-xs text-muted-foreground hover:text-red-500 transition-colors"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tags */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Tags
            </label>
            {!isReadOnly && (
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  className="flex-1 px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  placeholder="Add a tag"
                  onKeyPress={(e) =>
                    e.key === "Enter" && (e.preventDefault(), addTag())
                  }
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="px-3 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {formData.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-1 bg-muted rounded-full text-xs"
                >
                  {tag}
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      className="hover:text-red-500 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          {/* Product Statistics for View Mode */}
          {mode === "view" && product && (
            <div className="space-y-6 pt-6 border-t border-border">
              <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
                📊 Product Statistics
              </h3>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Current Stock
                  </p>
                  <p
                    className={`text-2xl font-bold ${
                      product.stock === 0
                        ? "text-red-600"
                        : product.stock < 10
                          ? "text-yellow-600"
                          : "text-green-600"
                    }`}
                  >
                    {product.stock}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Status
                  </p>
                  <p
                    className={`text-xl font-bold capitalize ${
                      product.status === "active"
                        ? "text-green-600"
                        : product.status === "out-of-stock"
                          ? "text-red-600"
                          : "text-gray-600"
                    }`}
                  >
                    {product.status.replace("-", " ")}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Price
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    ${product.price.toFixed(2)}
                  </p>
                  {product.discountPrice && (
                    <p className="text-sm text-green-600 font-medium">
                      Sale: ${product.discountPrice.toFixed(2)}
                    </p>
                  )}
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Category
                  </p>
                  <p className="text-xl font-bold text-blue-600">
                    {product.category}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Created
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    {new Date(product.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Last Updated
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    {new Date(product.updatedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-foreground border border-input rounded-lg hover:bg-muted transition-colors"
            >
              {mode === "view" ? "Close" : "Cancel"}
            </button>
            {mode !== "view" && (
              <button
                type="submit"
                className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
              >
                {mode === "add" ? "Add Product" : "Save Changes"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
