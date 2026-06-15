import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Copy, Edit2, Package, Plus, Save, Trash2, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import { useToast } from "../../context/ToastContext";
import api, { apiService } from "../../services/api";
import type { Product } from "../../types/admin";

interface AddVariantFormProps {
  products: Product[];
}

interface VariantAttribute {
  name: string;
  values: string[];
}

interface VariantItem {
  id: number;
  sku: string;
  attributes: Record<string, string>;
  image_url?: string;
  image_urls?: string[];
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

const dedupeFiles = (files: File[]) => {
  const seen = new Set<string>();
  return files.filter((file) => {
    const key = `${file.name}-${file.size}-${file.lastModified}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};

const normalizeImageUrls = (urls: Array<string | undefined | null>) =>
  Array.from(
    new Set(urls.map((url) => String(url || "").trim()).filter(Boolean)),
  );

const getVariantImageUrls = (variant: VariantItem) => {
  const gallery = normalizeImageUrls(variant.image_urls || []);
  if (gallery.length > 0) {
    return gallery;
  }

  const fallback = String(variant.image_url || "").trim();
  return fallback ? [fallback] : [];
};

const toPersistedVariantAttributes = (attributes: VariantAttribute[]) =>
  attributes
    .map((attr) => ({
      name: attr.name.trim(),
      values: normalizeAttributeValues(attr.values),
    }))
    .filter((attr) => attr.name && attr.values.length > 0);

export default function AddVariantForm({ products }: AddVariantFormProps) {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [selectedProductId, setSelectedProductId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [variantAttributes, setVariantAttributes] = useState<VariantAttribute[]>([]);
  const [savedAttributes, setSavedAttributes] = useState<
    Array<{ name: string; values: string[] }>
  >([]);
  const [savingAttributes, setSavingAttributes] = useState(false);
  const [didConfirmAttributesStep, setDidConfirmAttributesStep] = useState(false);

  const [variants, setVariants] = useState<VariantItem[]>([]);
  const [variantsLoading, setVariantsLoading] = useState(false);
  const [savingVariant, setSavingVariant] = useState(false);

  const [addingVariant, setAddingVariant] = useState(false);
  const [newVariantData, setNewVariantData] = useState<
    Partial<{
      attributes: Record<string, string>;
      image_urls: string[];
      price_adjustment: number;
      stock_quantity: number;
      is_available: boolean;
    }>
  >({
    attributes: {},
    image_urls: [],
    price_adjustment: 0,
    stock_quantity: 10,
    is_available: true,
  });

  const [newVariantImageFiles, setNewVariantImageFiles] = useState<File[]>([]);
  const [newVariantImagePreviews, setNewVariantImagePreviews] = useState<string[]>([]);
  const [uploadingVariantImages, setUploadingVariantImages] = useState(false);

  const [editingVariantId, setEditingVariantId] = useState<number | null>(null);
  const [editVariantData, setEditVariantData] = useState<
    Partial<{
      attributes: Record<string, string>;
      image_urls: string[];
      price_adjustment: number;
      stock_quantity: number;
      is_available: boolean;
    }>
  >({});
  const [editVariantImageFiles, setEditVariantImageFiles] = useState<File[]>([]);
  const [editVariantImagePreviews, setEditVariantImagePreviews] = useState<string[]>([]);
  const [uploadingEditVariantImages, setUploadingEditVariantImages] = useState(false);
  const addVariantCardRef = useRef<HTMLDivElement | null>(null);
  const firstVariantAttributeRef = useRef<HTMLSelectElement | null>(null);
  const stockInputRef = useRef<HTMLInputElement | null>(null);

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
    () => toPersistedVariantAttributes(variantAttributes),
    [variantAttributes],
  );

  const hasUnsavedAttributeChanges = useMemo(
    () => JSON.stringify(validAttributes) !== JSON.stringify(savedAttributes),
    [validAttributes, savedAttributes],
  );

  const isAttributeFormComplete = useMemo(() => {
    if (!selectedProductId) {
      return false;
    }

    if (variantAttributes.length === 0) {
      return false;
    }

    return variantAttributes.every((attr) => {
      const name = String(attr.name || "").trim();
      const values = Array.isArray(attr.values) ? attr.values : [];

      if (!name || values.length === 0) {
        return false;
      }

      return values.every((value) => String(value || "").trim().length > 0);
    });
  }, [selectedProductId, variantAttributes]);

  const hasSelectedProduct = Boolean(selectedProductId);
  const isProductStepActive = !hasSelectedProduct;
  const isAttributesStepActive = hasSelectedProduct && !isAttributeFormComplete;
  const isVariantStepActive = hasSelectedProduct && isAttributeFormComplete;

  useEffect(() => {
    if (!selectedProduct) {
      setVariantAttributes([]);
      setSavedAttributes([]);
      setDidConfirmAttributesStep(false);
      return;
    }

    const productAttrs = Array.isArray(selectedProduct.variantAttributes)
      ? selectedProduct.variantAttributes
      : [];

    const normalizedSavedAttributes = productAttrs
      .map((attr) => ({
        name: String(attr.name || "").trim(),
        values: normalizeAttributeValues(attr.values || []),
      }))
      .filter((attr) => attr.name);

    setVariantAttributes(
      normalizedSavedAttributes.map((attr) => ({
        name: attr.name,
        values: attr.values,
      })),
    );
    setSavedAttributes(normalizedSavedAttributes);
    setDidConfirmAttributesStep(false);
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

  useEffect(() => {
    const previews = newVariantImageFiles.map((file) => URL.createObjectURL(file));
    setNewVariantImagePreviews(previews);

    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [newVariantImageFiles]);

  useEffect(() => {
    const previews = editVariantImageFiles.map((file) => URL.createObjectURL(file));
    setEditVariantImagePreviews(previews);

    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [editVariantImageFiles]);

  useEffect(() => {
    if (!addingVariant) {
      return;
    }

    addVariantCardRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });

    const focusTarget =
      firstVariantAttributeRef.current ?? stockInputRef.current;
    window.requestAnimationFrame(() => {
      focusTarget?.focus();
    });
  }, [addingVariant, savedAttributes.length]);

  const addAttribute = () => {
    setDidConfirmAttributesStep(false);
    setVariantAttributes((prev) => [
      ...prev,
      { name: "", values: [""] },
    ]);
  };

  const persistVariantAttributes = async (
    attributes: VariantAttribute[],
    options?: {
      showSuccessToast?: boolean;
      successMessage?: string;
    },
  ): Promise<boolean> => {
    if (!selectedProductId) {
      return false;
    }

    setError(null);

    try {
      setSavingAttributes(true);
      const nextValidAttributes = toPersistedVariantAttributes(attributes);

      await api.patch(`/products/${selectedProductId}/`, {
        variant_attributes: nextValidAttributes,
      });

      setSavedAttributes(nextValidAttributes);

      if (options?.showSuccessToast ?? true) {
        addToast(
          options?.successMessage || "Variant attributes saved successfully",
          "success",
        );
      }
      return true;
    } catch (err: unknown) {
      console.error("Failed to save variant attributes:", err);
      const message =
        err instanceof Error ? err.message : "Failed to save variant attributes.";
      setError(message);
      addToast(message, "error");
      return false;
    } finally {
      setSavingAttributes(false);
    }
  };

  const removeAttribute = (index: number) => {
    setDidConfirmAttributesStep(false);
    const nextAttributes = variantAttributes.filter((_, i) => i !== index);
    setVariantAttributes(nextAttributes);

    if (selectedProductId) {
      void persistVariantAttributes(nextAttributes, { showSuccessToast: false });
    }
  };

  const updateAttributeName = (index: number, name: string) => {
    setDidConfirmAttributesStep(false);
    setVariantAttributes((prev) =>
      prev.map((attr, i) => (i === index ? { ...attr, name } : attr)),
    );
  };

  const updateAttributeValue = (
    attributeIndex: number,
    valueIndex: number,
    value: string,
  ) => {
    setDidConfirmAttributesStep(false);
    setVariantAttributes((prev) =>
      prev.map((attr, i) =>
        i === attributeIndex
          ? {
              ...attr,
              values: attr.values.map((existingValue, vi) =>
                vi === valueIndex ? value : existingValue,
              ),
            }
          : attr,
      ),
    );
  };

  const addAttributeValueInput = (index: number) => {
    setDidConfirmAttributesStep(false);
    setVariantAttributes((prev) =>
      prev.map((attr, i) => {
        if (i !== index) {
          return attr;
        }
        return {
          ...attr,
          values: [...attr.values, ""],
        };
      }),
    );
  };

  const removeAttributeValue = (attributeIndex: number, valueIndex: number) => {
    setDidConfirmAttributesStep(false);
    const nextAttributes = variantAttributes.map((attr, i) =>
      i === attributeIndex
        ? { ...attr, values: attr.values.filter((_, vi) => vi !== valueIndex) }
        : attr,
    );

    setVariantAttributes(nextAttributes);

    if (selectedProductId) {
      void persistVariantAttributes(nextAttributes, { showSuccessToast: false });
    }
  };

  const handleNextFromAttributes = async () => {
    if (!selectedProductId) {
      setError("Please select a product first.");
      addToast("Please select a product first.", "error");
      return;
    }

    const didSave = await persistVariantAttributes(variantAttributes, {
      showSuccessToast: true,
      successMessage: "Variant attributes saved successfully",
    });

    if (didSave) {
      setDidConfirmAttributesStep(true);
      handleAddVariantClick();
    }
  };

  const handleAddVariantClick = () => {
    setAddingVariant(true);
    setNewVariantData({
      attributes: {},
      image_urls: [],
      price_adjustment: 0,
      stock_quantity: 10,
      is_available: true,
    });
    setNewVariantImageFiles([]);
  };

  const handleCancelAddVariant = () => {
    setAddingVariant(false);
    setNewVariantData({});
    setNewVariantImageFiles([]);
  };

  const handleVariantImageSelection = (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files || []);
    setNewVariantImageFiles((prev) => dedupeFiles([...prev, ...files]));
    // Allow selecting the same file again after removing/re-adding.
    event.target.value = "";
  };

  const handleRemoveNewVariantImage = (index: number) => {
    setNewVariantData((prev) => {
      const current = [...(prev.image_urls || [])];
      return {
        ...prev,
        image_urls: current.filter((_, i) => i !== index),
      };
    });
  };

  const handleSetNewVariantPrimaryImage = (index: number) => {
    setNewVariantData((prev) => {
      const current = [...(prev.image_urls || [])];
      if (index <= 0 || index >= current.length) {
        return prev;
      }
      const [selected] = current.splice(index, 1);
      current.unshift(selected);
      return {
        ...prev,
        image_urls: current,
      };
    });
  };

  const handleSaveNewVariant = async () => {
    if (!selectedProductId) {
      return;
    }

    const requiredAttributes = savedAttributes;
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
      const existingImageUrls = (newVariantData.image_urls || [])
        .map((url) => String(url || "").trim())
        .filter(Boolean);

      let uploadedImageUrls: string[] = [];
      if (newVariantImageFiles.length > 0) {
        setUploadingVariantImages(true);
        const uploadResults = await Promise.allSettled(
          newVariantImageFiles.map(async (file) => {
            const result = await apiService.uploadVariantImage(file);
            return String(result.image_url || "").trim();
          }),
        );
        uploadedImageUrls = uploadResults
          .filter((result): result is PromiseFulfilledResult<string> =>
            result.status === "fulfilled",
          )
          .map((result) => result.value)
          .filter(Boolean);

        const failedUploads = uploadResults.filter(
          (result) => result.status === "rejected",
        ).length;
        if (failedUploads > 0) {
          addToast(
            `${failedUploads} image(s) failed to upload. Successful uploads were kept.`,
            "error",
          );
        }
      }

      const finalImageUrls = Array.from(
        new Set([...existingImageUrls, ...uploadedImageUrls]),
      );

      const payload = {
        product: Number(selectedProductId),
        attributes: selectedAttributes,
        image_url: finalImageUrls[0] || "",
        image_urls: finalImageUrls,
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
      setUploadingVariantImages(false);
      setSavingVariant(false);
    }
  };

  const handleEditVariantClick = (variant: VariantItem) => {
    setEditingVariantId(variant.id);
    setEditVariantData({
      attributes: { ...variant.attributes },
      image_urls: getVariantImageUrls(variant),
      price_adjustment: variant.price_adjustment,
      stock_quantity: variant.stock_quantity,
      is_available: variant.is_available,
    });
    setEditVariantImageFiles([]);
  };

  const handleCancelVariantEdit = () => {
    setEditingVariantId(null);
    setEditVariantData({});
    setEditVariantImageFiles([]);
  };

  const handleEditVariantImageSelection = (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files || []);
    setEditVariantImageFiles((prev) => dedupeFiles([...prev, ...files]));
    event.target.value = "";
  };

  const handleRemoveEditVariantImage = (index: number) => {
    setEditVariantData((prev) => {
      const current = [...(prev.image_urls || [])];
      return {
        ...prev,
        image_urls: current.filter((_, i) => i !== index),
      };
    });
  };

  const handleSetEditVariantPrimaryImage = (index: number) => {
    setEditVariantData((prev) => {
      const current = [...(prev.image_urls || [])];
      if (index <= 0 || index >= current.length) {
        return prev;
      }
      const [selected] = current.splice(index, 1);
      current.unshift(selected);
      return {
        ...prev,
        image_urls: current,
      };
    });
  };

  const handleSaveVariantEdit = async (variantId: number) => {
    setSavingVariant(true);
    try {
      const existingImageUrls = normalizeImageUrls(editVariantData.image_urls || []);
      let uploadedImageUrls: string[] = [];

      if (editVariantImageFiles.length > 0) {
        setUploadingEditVariantImages(true);
        const uploadResults = await Promise.allSettled(
          editVariantImageFiles.map(async (file) => {
            const result = await apiService.uploadVariantImage(file);
            return String(result.image_url || "").trim();
          }),
        );

        uploadedImageUrls = uploadResults
          .filter((result): result is PromiseFulfilledResult<string> =>
            result.status === "fulfilled",
          )
          .map((result) => result.value)
          .filter(Boolean);

        const failedUploads = uploadResults.filter(
          (result) => result.status === "rejected",
        ).length;
        if (failedUploads > 0) {
          addToast(
            `${failedUploads} image(s) failed to upload while editing variant.`,
            "error",
          );
        }
      }

      const finalImageUrls = normalizeImageUrls([
        ...existingImageUrls,
        ...uploadedImageUrls,
      ]);

      const payload = {
        attributes: editVariantData.attributes || {},
        image_url: finalImageUrls[0] || "",
        image_urls: finalImageUrls,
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
      setUploadingEditVariantImages(false);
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

  const handleDuplicateVariant = (variant: VariantItem) => {
    const baseImageUrls = (variant.image_urls || [])
      .map((url) => String(url || "").trim())
      .filter(Boolean);
    const mergedImageUrls =
      baseImageUrls.length > 0
        ? baseImageUrls
        : variant.image_url
          ? [String(variant.image_url).trim()]
          : [];

    setAddingVariant(true);
    setEditingVariantId(null);
    setNewVariantData({
      attributes: { ...(variant.attributes || {}) },
      image_urls: mergedImageUrls,
      price_adjustment: variant.price_adjustment,
      stock_quantity: variant.stock_quantity,
      is_available: variant.is_available,
    });
    setNewVariantImageFiles([]);

    addToast(
      "Variant duplicated. Change attribute values before saving to avoid duplicates.",
      "success",
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Add Variant</h1>
          <p className="text-muted-foreground">
            Select product, set variant attributes, then add product variants.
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

      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
              <Package className="w-6 h-6 text-primary" />
              Add Variant Management
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Configure variant attributes, inventory, pricing, and images.
            </p>
          </div>
        </div>

        <div className="p-6 space-y-8">
        <section
          className={`rounded-xl border bg-card shadow-sm transition-all duration-200 ${
            isProductStepActive
              ? "border-primary/50 ring-2 ring-primary/25"
              : "border-border/60"
          }`}
        >
          <div className="border-b border-border/60 px-6 py-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Select Product</h2>
              {isProductStepActive ? (
                <span className="rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">
                  Current step
                </span>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">
              Choose the product you want to configure variants for.
            </p>
          </div>
          <div className="grid gap-6 px-6 py-6 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2 rounded-lg border border-primary/30 bg-primary/5 p-4">
              <label className="text-sm font-medium text-foreground">Product *</label>
              <Select
                name="product"
                value={selectedProductId}
                onChange={(event) => setSelectedProductId(event.target.value)}
                options={productOptions}
                placeholder="Select a product first"
                required
                searchable
                searchPlaceholder="Search by product name or SKU..."
                emptyMessage="No product matches your search."
                disabled={productOptions.length === 0}
                className="h-11 border-primary/40"
              />
              {!hasSelectedProduct ? (
                <p className="text-xs text-amber-700">
                  Select a product first to unlock variant attributes and variant creation.
                </p>
              ) : null}
            </div>

            {hasSelectedProduct ? (
              <>
                <div className="rounded-lg border border-border/60 bg-muted/40 p-4">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
                    Saved Attributes
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    {savedAttributes.length}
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
              </>
            ) : null}
          </div>
        </section>

        <section
          className={`rounded-xl border bg-card shadow-sm transition-all duration-200 ${
            isAttributesStepActive
              ? "border-primary/50 ring-2 ring-primary/25"
              : "border-border/60"
          }`}
        >
          <div className="border-b border-border/60 px-6 py-4 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold">Add Variant Attributes</h2>
                {isAttributesStepActive ? (
                  <span className="rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">
                    Current step
                  </span>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground">
                Configure attributes first, then click Next.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => void handleNextFromAttributes()}
              disabled={savingAttributes || !selectedProductId || !isAttributeFormComplete}
              className="inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              {savingAttributes ? "Saving..." : "Next"}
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
                  <div className="relative flex items-center gap-3 pr-10">
                    <Input
                      placeholder="Attribute name (e.g. Color, Size, Material)"
                      value={attr.name}
                      onChange={(event) =>
                        updateAttributeName(attrIdx, event.target.value)
                      }
                      className="max-w-xs font-semibold"
                      disabled={!hasSelectedProduct}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeAttribute(attrIdx)}
                      disabled={!hasSelectedProduct}
                      className="absolute right-0 top-0 h-8 w-8 text-destructive hover:text-destructive"
                      title="Remove attribute"
                      aria-label="Remove attribute"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {attr.values.map((value, valueIdx) => (
                      <div key={valueIdx} className="flex items-center gap-2">
                        <Input
                          placeholder={`Value ${valueIdx + 1}`}
                          value={value}
                          onChange={(event) =>
                            updateAttributeValue(attrIdx, valueIdx, event.target.value)
                          }
                          className="h-9 text-sm"
                          disabled={!hasSelectedProduct}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeAttributeValue(attrIdx, valueIdx)}
                          disabled={!hasSelectedProduct}
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          title="Remove value input"
                          aria-label="Remove value input"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => addAttributeValueInput(attrIdx)}
                      disabled={!hasSelectedProduct}
                      className="w-fit"
                    >
                      + Add value input
                    </Button>
                  </div>
                </div>
              ))
            )}

            <Button
              type="button"
              size="sm"
              onClick={addAttribute}
              disabled={!hasSelectedProduct}
              className="w-fit"
            >
              + Add attribute
            </Button>
          </div>
        </section>

        <section
          className={`rounded-xl border bg-card shadow-sm transition-all duration-200 ${
            isVariantStepActive
              ? "border-primary/50 ring-2 ring-primary/25"
              : "border-border/60"
          }`}
        >
          <div className="border-b border-border/60 px-6 py-4 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold">Add Product Variant</h2>
                {isVariantStepActive ? (
                  <span className="rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">
                    Next step
                  </span>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground">
                Add and manage product variants using the saved attributes.
              </p>
            </div>

            {!addingVariant && (
              <Button
                type="button"
                onClick={handleAddVariantClick}
                disabled={
                  savingVariant ||
                  savedAttributes.length === 0 ||
                  !didConfirmAttributesStep
                }
                className="inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Variant
              </Button>
            )}
          </div>

          <div className="px-6 py-6 space-y-4">
            {hasUnsavedAttributeChanges ? (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                You changed attributes. Click "Next" first to apply them in
                the variant form.
              </div>
            ) : null}

            {addingVariant ? (
              <div
                ref={addVariantCardRef}
                className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-4"
              >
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
                  {savedAttributes.map((attr) => (
                    <div key={attr.name}>
                      <label htmlFor={`new-variant-${attr.name}`} className="mb-1 block text-xs font-bold text-foreground">
                        {attr.name}
                      </label>
                      <select
                        id={`new-variant-${attr.name}`}
                        ref={attr.name === savedAttributes[0]?.name ? firstVariantAttributeRef : null}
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
                      ref={stockInputRef}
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

                  <div className="md:col-span-2">
                    <label htmlFor="variant-images" className="block text-xs font-medium text-muted-foreground mb-1">
                      Variant Images (Multiple)
                    </label>
                    <input
                      id="variant-images"
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleVariantImageSelection}
                      disabled={savingVariant || uploadingVariantImages}
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-medium"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      The first selected image becomes the primary image for this variant.
                    </p>
                    {newVariantImageFiles.length > 0 ? (
                      <p className="mt-1 text-xs text-foreground">
                        {newVariantImageFiles.length} image(s) selected.
                      </p>
                    ) : null}
                    {Array.isArray(newVariantData.image_urls) &&
                    newVariantData.image_urls.length > 0 ? (
                      <div className="mt-2 flex flex-wrap items-start gap-2">
                        {newVariantData.image_urls.map((imageUrl, index) => (
                          <div
                            key={`${imageUrl}-${index}`}
                            className="w-[88px] rounded-md border border-border bg-background p-1"
                          >
                            <div className="relative">
                              <img
                                src={imageUrl}
                                alt={`Variant existing preview ${index + 1}`}
                                className="h-16 w-full rounded object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveNewVariantImage(index)}
                                className="absolute right-1 top-1 rounded-full bg-background/90 p-1 text-destructive shadow-sm hover:bg-background"
                                title="Remove image"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSetNewVariantPrimaryImage(index)}
                              disabled={index === 0}
                              className={`mt-1 w-full rounded px-1 py-1 text-[10px] font-medium transition-colors ${
                                index === 0
                                  ? "bg-primary/15 text-primary cursor-default"
                                  : "bg-muted text-foreground hover:bg-primary/10"
                              }`}
                            >
                              {index === 0 ? "Primary" : "Use as Primary"}
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {newVariantImagePreviews.length > 0 ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {newVariantImagePreviews.map((previewUrl, index) => (
                          <img
                            key={`${previewUrl}-${index}`}
                            src={previewUrl}
                            alt={`Variant preview ${index + 1}`}
                            className="h-14 w-14 rounded-md border border-border object-cover"
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => void handleSaveNewVariant()}
                    disabled={savingVariant || uploadingVariantImages}
                    className="inline-flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    {savingVariant || uploadingVariantImages
                      ? "Saving..."
                      : "Save Variant"}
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
                          {savedAttributes.map((attr) => (
                            <div key={attr.name}>
                              <label htmlFor={`edit-variant-${attr.name}`} className="mb-1 block text-xs font-bold text-foreground">
                                {attr.name}
                              </label>
                              <select
                                id={`edit-variant-${attr.name}`}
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

                          <div className="md:col-span-2">
                            <label htmlFor="edit-variant-images" className="block text-xs font-medium text-muted-foreground mb-1">
                              Variant Images (Multiple)
                            </label>
                            <input
                              id="edit-variant-images"
                              type="file"
                              accept="image/*"
                              multiple
                              onChange={handleEditVariantImageSelection}
                              disabled={savingVariant || uploadingEditVariantImages}
                              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-medium"
                            />
                            <p className="mt-1 text-xs text-muted-foreground">
                              Reorder images to set the primary image first.
                            </p>

                            {Array.isArray(editVariantData.image_urls) &&
                            editVariantData.image_urls.length > 0 ? (
                              <div className="mt-2 flex flex-wrap items-start gap-2">
                                {editVariantData.image_urls.map((imageUrl, index) => (
                                  <div
                                    key={`${variant.id}-edit-${imageUrl}-${index}`}
                                    className="w-[88px] rounded-md border border-border bg-background p-1"
                                  >
                                    <div className="relative">
                                      <img
                                        src={imageUrl}
                                        alt={`Edit variant existing ${index + 1}`}
                                        className="h-16 w-full rounded object-cover"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveEditVariantImage(index)}
                                        className="absolute right-1 top-1 rounded-full bg-background/90 p-1 text-destructive shadow-sm hover:bg-background"
                                        title="Remove image"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleSetEditVariantPrimaryImage(index)}
                                      disabled={index === 0}
                                      className={`mt-1 w-full rounded px-1 py-1 text-[10px] font-medium transition-colors ${
                                        index === 0
                                          ? "bg-primary/15 text-primary cursor-default"
                                          : "bg-muted text-foreground hover:bg-primary/10"
                                      }`}
                                    >
                                      {index === 0 ? "Primary" : "Use as Primary"}
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ) : null}

                            {editVariantImagePreviews.length > 0 ? (
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                {editVariantImagePreviews.map((previewUrl, index) => (
                                  <img
                                    key={`${variant.id}-new-preview-${index}`}
                                    src={previewUrl}
                                    alt={`Edit variant new preview ${index + 1}`}
                                    className="h-14 w-14 rounded-md border border-border object-cover"
                                  />
                                ))}
                              </div>
                            ) : null}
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
                      <div className="flex items-start justify-between gap-6">
                        <div className="min-w-0 flex-1 space-y-3">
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
                          {getVariantImageUrls(variant).length > 0 ? (
                            <div className="flex flex-wrap items-center gap-3 pt-1">
                              {getVariantImageUrls(variant).slice(0, 8).map((imageUrl, index) => (
                                <img
                                  key={`${variant.id}-${imageUrl}-${index}`}
                                  src={imageUrl}
                                  alt={`Variant ${variant.sku || variant.id} image ${index + 1}`}
                                  className="h-16 w-16 rounded-md border border-border object-cover md:h-20 md:w-20"
                                />
                              ))}
                            </div>
                          ) : null}
                        </div>

                        <div className="flex min-w-[170px] self-stretch flex-col items-end justify-between gap-4">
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
                              onClick={() => handleDuplicateVariant(variant)}
                              disabled={savingVariant || addingVariant}
                              title="Duplicate variant"
                            >
                              <Copy className="w-3.5 h-3.5" />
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

                          <div className="text-right">
                            <p className="text-xs text-muted-foreground">
                              Stock: {variant.stock_quantity}
                            </p>
                            <p className="text-sm font-semibold text-emerald-600">
                              + P{Number(variant.price_adjustment || 0).toFixed(2)}
                            </p>
                          </div>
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
      </section>
    </div>
  );
}
