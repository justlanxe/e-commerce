import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Edit2, Plus, Save, Trash2, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import type { Product } from "../../types/admin";

interface AddVariantFormProps {
  products: Product[];
}

interface VariantAttribute {
  name: string;
  values: string[];
  inputValue: string;
}

interface VariantItem {
  id: number;
  sku: string;
  attributes: Record<string, string>;
  price_adjustment: number;
  stock_quantity: number;
  is_available: boolean;
}

const normalizeAttributeValues = (values: string[]) =>
  Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));

const buildVariantKey = (attributes: Record<string, string>) =>
  Object.entries(attributes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}:${value}`)
    .join("|");

export default function AddVariantForm({ products }: AddVariantFormProps) {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [selectedProductId, setSelectedProductId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [variantAttributes, setVariantAttributes] = useState<VariantAttribute[]>([]);
  const [savingAttributes, setSavingAttributes] = useState(false);

  const [variants, setVariants] = useState<VariantItem[]>([]);
  const [variantsLoading, setVariantsLoading] = useState(false);
  const [savingVariant, setSavingVariant] = useState(false);

  const [addingVariant, setAddingVariant] = useState(false);
  const [newVariantData, setNewVariantData] = useState<
    Partial<{
      attributes: Record<string, string>;
      price_adjustment: number;
      stock_quantity: number;
      is_available: boolean;
    }>
  >({
    attributes: {},
    price_adjustment: 0,
    stock_quantity: 10,
    is_available: true,
  });

  const [editingVariantId, setEditingVariantId] = useState<number | null>(null);
  const [editVariantData, setEditVariantData] = useState<
    Partial<{
      attributes: Record<string, string>;
      price_adjustment: number;
      stock_quantity: number;
      is_available: boolean;
    }>
  >({});

  const productOptions = useMemo(
    () =>
      products.map((product) => ({
        value: product.id,
        label: product.name,
      })),
    [products],
  );

  const selectedProduct = useMemo(
    () => products.find((product) => product.id === selectedProductId),
    [products, selectedProductId],
  );

  const validAttributes = useMemo(
    () =>
      variantAttributes
        .map((attr) => ({
          name: attr.name.trim(),
          values: normalizeAttributeValues(attr.values),
        }))
        .filter((attr) => attr.name && attr.values.length > 0),
    [variantAttributes],
  );

  useEffect(() => {
    if (!selectedProductId && productOptions.length > 0) {
      setSelectedProductId(productOptions[0].value);
    }
  }, [productOptions, selectedProductId]);

  useEffect(() => {
    if (!selectedProduct) {
      setVariantAttributes([]);
      return;
    }

    const productAttrs = Array.isArray(selectedProduct.variantAttributes)
      ? selectedProduct.variantAttributes
      : [];

    setVariantAttributes(
      productAttrs.map((attr) => ({
        name: attr.name,
        values: normalizeAttributeValues(attr.values || []),
        inputValue: "",
      })),
    );
    setAddingVariant(false);
    setEditingVariantId(null);
    setError(null);
  }, [selectedProduct]);

  useEffect(() => {
    const fetchVariants = async () => {
      if (!selectedProductId) {
        setVariants([]);
        return;
      }

      setVariantsLoading(true);
      try {
        const response = await api.get("/variants/", {
          params: { product: selectedProductId, page_size: 1000 },
        });
        const data = response.data;
        const variantsArray = Array.isArray(data)
          ? data
          : Array.isArray(data?.results)
            ? data.results
            : [];
        setVariants(variantsArray as VariantItem[]);
      } catch (fetchError) {
        console.error("Failed to fetch variants:", fetchError);
        setVariants([]);
      } finally {
        setVariantsLoading(false);
      }
    };

    void fetchVariants();
  }, [selectedProductId]);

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
        if (i !== index) {
          return attr;
        }

        const trimmed = attr.inputValue.trim();
        if (!trimmed || attr.values.includes(trimmed)) {
          return attr;
        }

        return {
          ...attr,
          values: [...attr.values, trimmed],
          inputValue: "",
        };
      }),
    );
  };

  const removeAttributeValue = (attributeIndex: number, valueIndex: number) => {
    setVariantAttributes((prev) =>
      prev.map((attr, i) =>
        i === attributeIndex
          ? { ...attr, values: attr.values.filter((_, vi) => vi !== valueIndex) }
          : attr,
      ),
    );
  };

  const handleSaveAttributes = async () => {
    setError(null);

    try {
      if (!selectedProductId) {
        throw new Error("Please select a product first.");
      }
      if (validAttributes.length === 0) {
        throw new Error("Add at least one attribute with values.");
      }

      setSavingAttributes(true);
      await api.patch(`/products/${selectedProductId}/`, {
        variant_attributes: validAttributes,
      });

      addToast("Variant attributes saved successfully", "success");
    } catch (err: unknown) {
      console.error("Failed to save variant attributes:", err);
      const message =
        err instanceof Error ? err.message : "Failed to save variant attributes.";
      setError(message);
      addToast(message, "error");
    } finally {
      setSavingAttributes(false);
    }
  };

  const handleAddVariantClick = () => {
    setAddingVariant(true);
    setNewVariantData({
      attributes: {},
      price_adjustment: 0,
      stock_quantity: 10,
      is_available: true,
    });
  };

  const handleCancelAddVariant = () => {
    setAddingVariant(false);
    setNewVariantData({});
  };

  const handleSaveNewVariant = async () => {
    if (!selectedProductId) {
      return;
    }

    const requiredAttributes = validAttributes;
    const selectedAttributes = newVariantData.attributes || {};

    for (const attr of requiredAttributes) {
      if (!selectedAttributes[attr.name]) {
        addToast(`Please select a value for ${attr.name}`, "error");
        return;
      }
    }

    const selectedKey = buildVariantKey(selectedAttributes);
    const isDuplicate = variants.some(
      (variant) => buildVariantKey(variant.attributes || {}) === selectedKey,
    );

    if (isDuplicate) {
      addToast("A variant with this combination already exists", "error");
      return;
    }

    setSavingVariant(true);
    try {
      const payload = {
        product: Number(selectedProductId),
        attributes: selectedAttributes,
        price_adjustment: newVariantData.price_adjustment ?? 0,
        stock_quantity: newVariantData.stock_quantity ?? 0,
        is_available: newVariantData.is_available ?? true,
      };

      const response = await api.post("/variants/", payload);
      const created = response.data as VariantItem;
      setVariants((prev) => [...prev, created]);

      addToast("Variant added successfully", "success");
      handleCancelAddVariant();
    } catch (err: unknown) {
      console.error("Failed to add variant", err);
      addToast("Failed to add variant", "error");
    } finally {
      setSavingVariant(false);
    }
  };

  const handleEditVariantClick = (variant: VariantItem) => {
    setEditingVariantId(variant.id);
    setEditVariantData({
      attributes: { ...variant.attributes },
      price_adjustment: variant.price_adjustment,
      stock_quantity: variant.stock_quantity,
      is_available: variant.is_available,
    });
  };

  const handleCancelVariantEdit = () => {
    setEditingVariantId(null);
    setEditVariantData({});
  };

  const handleSaveVariantEdit = async (variantId: number) => {
    setSavingVariant(true);
    try {
      const payload = {
        attributes: editVariantData.attributes || {},
        price_adjustment: editVariantData.price_adjustment ?? 0,
        stock_quantity: editVariantData.stock_quantity ?? 0,
        is_available: editVariantData.is_available ?? true,
      };
      const response = await api.patch(`/variants/${variantId}/`, payload);
      const updated = response.data as VariantItem;

      setVariants((prev) =>
        prev.map((variant) => (variant.id === variantId ? updated : variant)),
      );

      addToast("Variant updated successfully", "success");
      handleCancelVariantEdit();
    } catch (err: unknown) {
      console.error("Failed to update variant", err);
      addToast("Failed to update variant", "error");
    } finally {
      setSavingVariant(false);
    }
  };

  const handleDeleteVariant = async (variantId: number) => {
    setSavingVariant(true);
    try {
      await api.delete(`/variants/${variantId}/`);
      setVariants((prev) => prev.filter((variant) => variant.id !== variantId));
      addToast("Variant deleted successfully", "success");
    } catch (err: unknown) {
      console.error("Failed to delete variant", err);
      addToast("Failed to delete variant", "error");
    } finally {
      setSavingVariant(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm uppercase tracking-wide text-muted-foreground">
            Catalog
          </p>
          <h1 className="text-2xl font-semibold text-foreground">Add Variant</h1>
          <p className="text-muted-foreground text-sm">
            Select product, save variant attributes, then add product variants.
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

      <div className="mt-8 space-y-8">
        <section className="rounded-xl border border-border/60 bg-card shadow-sm">
          <div className="border-b border-border/60 px-6 py-4">
            <h2 className="text-lg font-semibold">Select Product</h2>
            <p className="text-sm text-muted-foreground">
              Choose the product you want to configure variants for.
            </p>
          </div>
          <div className="grid gap-6 px-6 py-6 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-medium text-foreground">Product *</label>
              <Select
                name="product"
                value={selectedProductId}
                onChange={(event) => setSelectedProductId(event.target.value)}
                options={productOptions}
                required
              />
            </div>

            <div className="rounded-lg border border-border/60 bg-muted/40 p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
                Saved Attributes
              </p>
              <p className="text-lg font-semibold text-foreground">
                {validAttributes.length}
              </p>
            </div>

            <div className="rounded-lg border border-border/60 bg-muted/40 p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
                Product Variants
              </p>
              <p className="text-lg font-semibold text-foreground">
                {variants.length}
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-border/60 bg-card shadow-sm">
          <div className="border-b border-border/60 px-6 py-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Add Variant Attributes</h2>
              <p className="text-sm text-muted-foreground">
                Configure attributes first, then click Save Attributes.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => void handleSaveAttributes()}
              disabled={savingAttributes || !selectedProductId}
              className="inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              {savingAttributes ? "Saving..." : "Save Attributes"}
            </Button>
          </div>

          <div className="grid gap-6 px-6 py-6">
            {variantAttributes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                No variant attributes yet. Add one to begin.
              </div>
            ) : (
              variantAttributes.map((attr, attrIdx) => (
                <div
                  key={attrIdx}
                  className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <Input
                      placeholder="Attribute name (e.g. Color, Size, Material)"
                      value={attr.name}
                      onChange={(event) =>
                        updateAttributeName(attrIdx, event.target.value)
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
                    {attr.values.map((value, valueIdx) => (
                      <span
                        key={valueIdx}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground shadow-sm"
                      >
                        {value}
                        <button
                          type="button"
                          onClick={() => removeAttributeValue(attrIdx, valueIdx)}
                          className="ml-1 text-muted-foreground hover:text-destructive"
                        >
                          x
                        </button>
                      </span>
                    ))}

                    <form
                      className="flex items-center gap-1"
                      onSubmit={(event) => {
                        event.preventDefault();
                        addAttributeValue(attrIdx);
                      }}
                    >
                      <Input
                        placeholder="Add value..."
                        value={attr.inputValue}
                        onChange={(event) =>
                          updateAttributeInput(attrIdx, event.target.value)
                        }
                        className="h-8 w-32 text-xs"
                      />
                      <Button type="submit" variant="outline" size="sm">
                        +
                      </Button>
                    </form>
                  </div>
                </div>
              ))
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addAttribute}
              className="w-fit"
            >
              + Add attribute
            </Button>
          </div>
        </section>

        <section className="rounded-xl border border-border/60 bg-card shadow-sm">
          <div className="border-b border-border/60 px-6 py-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Add Product Variant</h2>
              <p className="text-sm text-muted-foreground">
                Add and manage product variants using the saved attributes.
              </p>
            </div>

            {!addingVariant && (
              <Button
                type="button"
                onClick={handleAddVariantClick}
                disabled={savingVariant || validAttributes.length === 0}
                className="inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Variant
              </Button>
            )}
          </div>

          <div className="px-6 py-6 space-y-4">
            {addingVariant ? (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-foreground">New Variant</h4>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleCancelAddVariant}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {validAttributes.map((attr) => (
                    <div key={attr.name}>
                      <label className="block text-xs font-medium text-muted-foreground mb-1">
                        {attr.name}
                      </label>
                      <select
                        value={newVariantData.attributes?.[attr.name] || ""}
                        onChange={(event) =>
                          setNewVariantData((prev) => ({
                            ...prev,
                            attributes: {
                              ...(prev.attributes || {}),
                              [attr.name]: event.target.value,
                            },
                          }))
                        }
                        className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm"
                        disabled={savingVariant}
                      >
                        <option value="">Select {attr.name}</option>
                        {attr.values.map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}

                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">
                      Stock Quantity
                    </label>
                    <Input
                      type="number"
                      min="0"
                      value={newVariantData.stock_quantity ?? 0}
                      onChange={(event) =>
                        setNewVariantData((prev) => ({
                          ...prev,
                          stock_quantity: parseInt(event.target.value, 10) || 0,
                        }))
                      }
                      disabled={savingVariant}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">
                      Price Adjustment
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      value={newVariantData.price_adjustment ?? 0}
                      onChange={(event) =>
                        setNewVariantData((prev) => ({
                          ...prev,
                          price_adjustment: parseFloat(event.target.value) || 0,
                        }))
                      }
                      disabled={savingVariant}
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => void handleSaveNewVariant()}
                    disabled={savingVariant}
                    className="inline-flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    {savingVariant ? "Saving..." : "Save Variant"}
                  </Button>
                </div>
              </div>
            ) : null}

            {variantsLoading ? (
              <p className="text-sm text-muted-foreground">Loading variants...</p>
            ) : variants.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                No variants configured yet.
              </div>
            ) : (
              <div className="space-y-3">
                {variants.map((variant) => (
                  <div
                    key={variant.id}
                    className="rounded-lg border border-border/60 bg-muted/20 p-4"
                  >
                    {editingVariantId === variant.id ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {validAttributes.map((attr) => (
                            <div key={attr.name}>
                              <label className="block text-xs font-medium text-muted-foreground mb-1">
                                {attr.name}
                              </label>
                              <select
                                value={editVariantData.attributes?.[attr.name] || ""}
                                onChange={(event) =>
                                  setEditVariantData((prev) => ({
                                    ...prev,
                                    attributes: {
                                      ...(prev.attributes || {}),
                                      [attr.name]: event.target.value,
                                    },
                                  }))
                                }
                                className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm"
                                disabled={savingVariant}
                              >
                                <option value="">Select {attr.name}</option>
                                {attr.values.map((value) => (
                                  <option key={value} value={value}>
                                    {value}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}

                          <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                              Stock Quantity
                            </label>
                            <Input
                              type="number"
                              min="0"
                              value={editVariantData.stock_quantity ?? 0}
                              onChange={(event) =>
                                setEditVariantData((prev) => ({
                                  ...prev,
                                  stock_quantity: parseInt(event.target.value, 10) || 0,
                                }))
                              }
                              disabled={savingVariant}
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                              Price Adjustment
                            </label>
                            <Input
                              type="number"
                              step="0.01"
                              value={editVariantData.price_adjustment ?? 0}
                              onChange={(event) =>
                                setEditVariantData((prev) => ({
                                  ...prev,
                                  price_adjustment: parseFloat(event.target.value) || 0,
                                }))
                              }
                              disabled={savingVariant}
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={handleCancelVariantEdit}
                            disabled={savingVariant}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            onClick={() => void handleSaveVariantEdit(variant.id)}
                            disabled={savingVariant}
                            className="inline-flex items-center gap-2"
                          >
                            <Save className="w-4 h-4" />
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-2">
                          <p className="font-semibold text-foreground">
                            {variant.sku || `Variant #${variant.id}`}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {Object.entries(variant.attributes || {}).map(([key, value]) => (
                              <span
                                key={`${variant.id}-${key}`}
                                className="rounded-full border border-border bg-background px-2 py-0.5 text-xs"
                              >
                                {key}: {value}
                              </span>
                            ))}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Stock: {variant.stock_quantity} | Price Adj: {variant.price_adjustment}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleEditVariantClick(variant)}
                            disabled={savingVariant}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleDeleteVariant(variant.id)}
                            disabled={savingVariant}
                            className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
