import { useState, useEffect, useCallback, useRef } from "react";
import { X, Plus, Edit2, Save, Trash2, Copy } from "lucide-react";
import type { Product, ProductFormData } from "../../types/admin";
import { apiService } from "../../services/api";
import api from "../../services/api";
import { useToast } from "../../context/ToastContext";

interface VariantAttribute {
  name: string;
  values: string[];
  inputValue: string;
}

type VariantRow = {
  id: number;
  sku: string;
  attributes: Record<string, string>;
  image_url: string;
  image_urls: string[];
  price: number;
  stock_quantity: number;
  is_available: boolean;
};

const normalizeVariant = (raw: any): VariantRow => ({
  id: Number(raw?.id || 0),
  sku: String(raw?.sku || ""),
  attributes:
    raw && typeof raw.attributes === "object" && !Array.isArray(raw.attributes)
      ? Object.fromEntries(
          Object.entries(raw.attributes).map(([key, value]) => [
            String(key).trim(),
            value == null ? "" : String(value).trim(),
          ]),
        )
      : {},
  image_url: String(raw?.image_url || ""),
  image_urls: Array.isArray(raw?.image_urls)
    ? raw.image_urls.map((url: unknown) => String(url || "").trim()).filter(Boolean)
    : raw?.image_url
      ? [String(raw.image_url).trim()]
      : [],
  price: Number(raw?.price ?? 0) || 0,
  stock_quantity: Number(raw?.stock_quantity ?? 0) || 0,
  is_available: Boolean(raw?.is_available),
});

const normalizeAttributeValues = (values: string[] = []) =>
  Array.from(new Set(values.filter(Boolean)));

const pruneAttributesToDefinitions = (
  attributes: Record<string, string> | undefined,
  definitions: Array<{ name: string; values: string[] }>,
): Record<string, string> => {
  const source = attributes || {};
  const pruned: Record<string, string> = {};

  definitions.forEach((definition) => {
    const name = String(definition.name || "").trim();
    if (!name) return;

    const selected = String(source[name] || "").trim();
    if (!selected) return;

    const allowedValues = new Set(
      normalizeAttributeValues(definition.values).map((value) =>
        value.toLowerCase(),
      ),
    );

    if (allowedValues.size > 0 && !allowedValues.has(selected.toLowerCase())) {
      return;
    }

    pruned[name] = selected;
  });

  return pruned;
};

const inferVariantAttributesFromVariants = (
  variants: Array<{
    attributes: Record<string, string>;
  }>,
): VariantAttribute[] => {
  const map = new Map<string, Set<string>>();

  variants.forEach((variant) => {
    Object.entries(variant.attributes || {}).forEach(([key, value]) => {
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, new Set<string>());
      }
      if (value) {
        map.get(key)?.add(value);
      }
    });
  });

  return Array.from(map.entries()).map(([name, values]) => ({
    name,
    values: Array.from(values),
    inputValue: "",
  }));
};

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (productData: ProductFormData) => Promise<void> | void;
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
  maximumQuantity: 100,
  allowPreorder: false,
  preorderMessage: "",
  image: "",
  status: "active",
  sku: "",
  tags: [],
};

export function ProductModal({
  isOpen,
  onClose,
  onSave,
  product,
  mode,
}: ProductModalProps) {
  const [formData, setFormData] = useState<ProductFormData>(defaultFormData);
  const [imageUrls, setImageUrls] = useState<string[]>([""]);
  const [uploadingProductImage, setUploadingProductImage] = useState(false);

  const [newTag, setNewTag] = useState("");
  const [categories, setCategories] = useState<
    Array<{ id: number; value: string; label: string }>
  >([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  // Variant management state
  const [variants, setVariants] = useState<
    VariantRow[]
  >([]);
  const [variantsLoading, setVariantsLoading] = useState(false);

  // Variant editing state
  const [editingVariantId, setEditingVariantId] = useState<number | null>(null);
  const [editVariantData, setEditVariantData] = useState<
    Partial<{
      id: number;
      sku: string;
      attributes: Record<string, string>;
      image_url: string;
      image_urls: string[];
      price: number;
      stock_quantity: number;
      is_available: boolean;
    }>
  >({});

  // Variant adding state
  const [addingVariant, setAddingVariant] = useState(false);
  const [newVariantData, setNewVariantData] = useState<
    Partial<{
      attributes: Record<string, string>;
      image_url: string;
      image_urls: string[];
      price: number;
      stock_quantity: number;
      is_available: boolean;
    }>
  >({
    attributes: {},
    image_url: "",
    image_urls: [""],
    price: 0,
    stock_quantity: 10,
    is_available: true,
  });

  const [savingVariant, setSavingVariant] = useState(false);
  const [uploadingVariantImage, setUploadingVariantImage] = useState(false);

  // Variant attribute editing state
  const [variantAttributes, setVariantAttributes] = useState<VariantAttribute[]>([]);
  const [savingAttributes, setSavingAttributes] = useState(false);
  const addVariantFormRef = useRef<HTMLDivElement | null>(null);

  const { addToast } = useToast();

  const isReadOnly = mode === "view";
  const hasMultipleVariants = variants.length > 1;
  const hasSingleVariant = variants.length === 1;
  const activeVariantAttributes =
    variantAttributes.filter((a) => a.name && a.values.length > 0);
  const visibleAttributeNames = new Set(
    activeVariantAttributes.map((attribute) => attribute.name),
  );

  const isColorOrSizeAttribute = (name: string) => {
    const normalized = name.trim().toLowerCase();
    return normalized === "color" || normalized === "size";
  };

  const hasSelectedAttributeValue = (
    attributes: Record<string, string> | undefined,
    name: string,
  ) => Boolean(String(attributes?.[name] || "").trim());

  const getMissingRequiredAttributes = (
    attributes: Record<string, string> | undefined,
  ) =>
    activeVariantAttributes
      .map((attr) => attr.name)
      .filter((name) => !hasSelectedAttributeValue(attributes, name));

  const resolveCategoryOption = useCallback(
    (rawValue: string) => {
      const raw = String(rawValue || "").trim();
      if (!raw) return undefined;
      const lowered = raw.toLowerCase();
      return categories.find(
        (category) =>
          String(category.id) === raw ||
          String(category.value || "").toLowerCase() === lowered ||
          String(category.label || "").toLowerCase() === lowered,
      );
    },
    [categories],
  );

  // Fetch categories from backend
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        setCategoriesLoading(true);
        const response = await apiService.getCategories();
        // Ensure response is an array
        const categoryArray = Array.isArray(response) ? response : [];
        const categoryOptions = categoryArray.map((cat) => ({
          id: Number(cat.id || 0),
          value: String(cat.slug || ""),
          label: String(cat.name || ""),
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
  }, []);

  // Update formData when product prop changes or modal opens
  useEffect(() => {
    if (isOpen) {
      if (product && (mode === "edit" || mode === "view")) {
        const safeTags = Array.isArray(product.tags)
          ? product.tags.filter((tag): tag is string => typeof tag === "string")
          : [];
        const safeImages = Array.isArray(product.images)
          ? product.images.filter((img): img is string => typeof img === "string")
          : [];
        const safeVariantAttributes = Array.isArray(product.variantAttributes)
          ? product.variantAttributes
          : [];
        const safeStatus =
          product.status === "active" ||
          product.status === "inactive" ||
          product.status === "out-of-stock"
            ? product.status
            : "active";

        setFormData({
          name: String(product.name || ""),
          description: String(product.description || ""),
          category: String(product.category || ""),
          price: Number(product.price || 0),
          stock: Number(product.stock || 0),
          minimumQuantity: Math.max(1, Number(product.minimumQuantity || 1)),
          maximumQuantity: Math.max(1, Number(product.maximumQuantity || 100)),
          allowPreorder: Boolean(product.allowPreorder),
          preorderMessage: String(product.preorderMessage || ""),
          image: product.image || "",
          images: safeImages,
          status: safeStatus,
          sku: product.sku || "",
          tags: safeTags,
        });
        // Set image URLs from existing images or use primary image
        if (safeImages.length > 0) {
          setImageUrls(safeImages);
        } else if (product.image) {
          setImageUrls([product.image]);
        } else {
          setImageUrls([""]);
        }
        // Initialize variant attributes
        const attrs = safeVariantAttributes;
        setVariantAttributes(
          attrs.map((a) => ({
            name: String(a?.name || ""),
            values: Array.isArray(a?.values)
              ? a.values.filter((value): value is string => typeof value === "string")
              : [],
            inputValue: "",
          }))
        );
      } else if (mode === "add") {
        setFormData(defaultFormData);
        setImageUrls([""]);
        setVariantAttributes([]);
      }
    }
  }, [isOpen, product, mode]);

  // Normalize category to slug so the select shows the current category in edit mode.
  useEffect(() => {
    if (!isOpen || !product || (mode !== "edit" && mode !== "view")) return;
    if (categoriesLoading || categories.length === 0) return;

    const resolved = resolveCategoryOption(formData.category || product.category);
    if (resolved && formData.category !== resolved.value) {
      setFormData((prev) => ({ ...prev, category: resolved.value }));
    }
  }, [
    isOpen,
    product,
    mode,
    categoriesLoading,
    categories,
    formData.category,
    resolveCategoryOption,
  ]);

  // Fetch variants when modal opens in edit/view mode
  useEffect(() => {
    const fetchVariants = async () => {
      if (isOpen && product && (mode === "edit" || mode === "view")) {
        setVariantsLoading(true);
        try {
          const response = await api.get("/variants/", {
            params: { product: product.id },
          });
          const responseData = response.data;
          const rawVariants = Array.isArray(responseData)
            ? responseData
            : Array.isArray(responseData?.results)
              ? responseData.results
              : [];
          const variantsArray = rawVariants.map(normalizeVariant);
          setVariants(variantsArray);
        } catch (error) {
          console.error("Failed to fetch variants:", error);
          setVariants([]);
        } finally {
          setVariantsLoading(false);
        }
      } else {
        // Reset variants when not in edit/view mode
        setVariants([]);
        setVariantsLoading(false);
      }
    };

    fetchVariants();
  }, [isOpen, product, mode]);

  useEffect(() => {
    if (!isOpen || (mode !== "edit" && mode !== "view")) return;
    if (variantAttributes.length > 0) return;

    const inferred = inferVariantAttributesFromVariants(variants);
    if (inferred.length > 0) {
      setVariantAttributes(inferred);
    }
  }, [isOpen, mode, variants, variantAttributes.length]);

  // Keep top-level stock field aligned with variant inventory totals.
  useEffect(() => {
    if (!isOpen || mode === "add") {
      return;
    }

    const totalVariantStock = variants.reduce(
      (sum, variant) => sum + (variant.stock_quantity || 0),
      0,
    );

    setFormData((prev) => ({
      ...prev,
      stock: totalVariantStock,
    }));
  }, [variants, isOpen, mode]);

  useEffect(() => {
    if (!addingVariant) return;

    requestAnimationFrame(() => {
      addVariantFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  }, [addingVariant]);

  if (!isOpen) return null;

  // Variant attribute management handlers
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
      prev.map((attr, i) => (i === index ? { ...attr, name } : attr))
    );
  };

  const updateAttributeInput = (index: number, inputValue: string) => {
    setVariantAttributes((prev) =>
      prev.map((attr, i) => (i === index ? { ...attr, inputValue } : attr))
    );
  };

  const addAttributeValue = (index: number) => {
    setVariantAttributes((prev) =>
      prev.map((attr, i) => {
        if (i === index && attr.inputValue.trim()) {
          const newValue = attr.inputValue.trim();
          if (!attr.values.includes(newValue)) {
            return {
              ...attr,
              values: [...attr.values, newValue],
              inputValue: "",
            };
          }
        }
        return attr;
      })
    );
  };

  const removeAttributeValue = (attrIndex: number, valueIndex: number) => {
    setVariantAttributes((prev) =>
      prev.map((attr, i) =>
        i === attrIndex
          ? { ...attr, values: attr.values.filter((_, vi) => vi !== valueIndex) }
          : attr
      )
    );
  };

  // Save variant attributes to backend
  const handleSaveAttributes = async () => {
    if (!product || mode !== "edit") return;

    const validAttributes = variantAttributes
      .filter((attr) => attr.name.trim() && attr.values.length > 0)
      .map((attr) => ({ name: attr.name, values: attr.values }));

    setSavingAttributes(true);
    try {
      await api.patch(`/products/${product.id}/`, {
        variant_attributes: validAttributes,
      });
      setVariants((prev) =>
        prev.map((variant) => ({
          ...variant,
          attributes: pruneAttributesToDefinitions(
            variant.attributes,
            validAttributes,
          ),
        })),
      );
      addToast("Variant attributes saved successfully", "success");
    } catch (err) {
      console.error("Failed to save attributes:", err);
      addToast("Failed to save variant attributes", "error");
    } finally {
      setSavingAttributes(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode !== "view") {
      // Product inventory is variant-based. For edit mode, sync stock field to variant stock.
      if (mode === "edit" && product) {
        const nextStock = Number.isFinite(formData.stock)
          ? Math.max(0, formData.stock)
          : 0;

        try {
          if (hasSingleVariant) {
            const variantId = variants[0].id;
            await api.patch(`/variants/${variantId}/`, {
              stock_quantity: nextStock,
              is_available: nextStock > 0,
            });
          }
        } catch (err) {
          console.error("Failed to sync stock quantity:", err);
          addToast("Failed to update stock quantity", "error");
          return;
        }
      }

      // Filter out empty image URLs and set in formData
      const validImageUrls = imageUrls.filter((url) => url.trim() !== "");
      // Find the selected category to get its ID
      const selectedCategory = resolveCategoryOption(formData.category);
      // Prepare variant attributes for save
      const validAttributes = variantAttributes
        .filter((attr) => attr.name.trim() && attr.values.length > 0)
        .map((attr) => ({ name: attr.name, values: attr.values }));
      const updatedFormData = {
        ...formData,
        images: validImageUrls,
        image: validImageUrls[0] || "",
        category: selectedCategory?.id.toString() || formData.category, // Prefer ID for backend update
        variantAttributes: validAttributes,
      };
      try {
        await onSave(updatedFormData);
        if (mode === "edit") {
          addToast("Product changes saved successfully", "success");
        }
      } catch (err: unknown) {
        let errorMessage = "Failed to save product changes";

        if (err && typeof err === "object") {
          const maybeResponse = (err as { response?: { data?: unknown; status?: number } }).response;
          const responseData = maybeResponse?.data;

          if (typeof responseData === "string" && responseData.trim()) {
            errorMessage = responseData;
          } else if (responseData && typeof responseData === "object") {
            const entries = Object.entries(responseData as Record<string, unknown>)
              .map(([field, value]) => {
                if (Array.isArray(value)) return `${field}: ${value.join(", ")}`;
                if (typeof value === "string") return `${field}: ${value}`;
                return "";
              })
              .filter(Boolean);

            if (entries.length > 0) {
              errorMessage = entries.join(" | ");
            }
          } else if (maybeResponse?.status) {
            errorMessage = `Failed to save product changes (HTTP ${maybeResponse.status})`;
          }
        }

        addToast(errorMessage, "error");
      }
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

  const handleImageUrlChange = (index: number, value: string) => {
    const newUrls = [...imageUrls];
    newUrls[index] = value;
    setImageUrls(newUrls);
  };

  const setPrimaryImageUrl = (index: number) => {
    if (index <= 0 || index >= imageUrls.length) return;

    setImageUrls((prev) => {
      const next = [...prev];
      const [selected] = next.splice(index, 1);
      next.unshift(selected);
      return next;
    });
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

  const handleUploadProductImage = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setUploadingProductImage(true);
    try {
      const uploaded = await Promise.all(
        Array.from(files).map((file) => apiService.uploadProductImage(file)),
      );

      const uploadedUrls = uploaded
        .map((item) => String(item.image_url || "").trim())
        .filter(Boolean);

      if (uploadedUrls.length === 0) {
        addToast("No valid image URL returned from upload", "error");
        return;
      }

      setImageUrls((prev) => {
        const merged = [...prev, ...uploadedUrls]
          .map((url) => String(url || "").trim())
          .filter(Boolean);
        const unique = Array.from(new Set(merged));
        return unique.length > 0 ? unique : [""];
      });

      addToast(
        `${uploadedUrls.length} image${uploadedUrls.length > 1 ? "s" : ""} uploaded`,
        "success",
      );
    } catch (error) {
      console.error("Failed to upload product image:", error);
      addToast("Failed to upload product image", "error");
    } finally {
      setUploadingProductImage(false);
    }
  };

  // SKU generation function
  const generateSKU = (categorySlug: string): string => {
    // Find the category to get its name
    const category = categories.find((c) => c.value === categorySlug);
    if (!category) return "";

    // Generate prefix from category name (first 3-4 letters, uppercase)
    const prefix = category.label
      .replace(/[^a-zA-Z]/g, "")
      .substring(0, 4)
      .toUpperCase();

    // Generate a unique identifier based on random number
    const random = Math.random().toString(36).substr(2, 3).toUpperCase();
    const uniqueId = Math.floor(Math.random() * 999) + 1;

    return `${prefix}-${String(uniqueId).padStart(3, "0")}-${random}`;
  };

  // Variant CRUD handlers
  const handleEditVariantClick = (variant: typeof variants[number]) => {
    setEditingVariantId(variant.id);
    setEditVariantData({
      attributes: { ...variant.attributes },
      image_url: variant.image_url,
      image_urls:
        variant.image_urls && variant.image_urls.length > 0
          ? [...variant.image_urls]
          : variant.image_url
            ? [variant.image_url]
            : [""],
      price: variant.price,
      stock_quantity: variant.stock_quantity,
      is_available: variant.is_available,
    });
  };

  const handleDuplicateVariantClick = (variant: typeof variants[number]) => {
    const copiedAttributes = { ...(variant.attributes || {}) };

    Object.keys(copiedAttributes).forEach((key) => {
      if (key.trim().toLowerCase().includes("size")) {
        copiedAttributes[key] = "";
      }
    });

    setEditingVariantId(null);
    setAddingVariant(true);
    setNewVariantData({
      attributes: copiedAttributes,
      image_url: variant.image_url || "",
      image_urls:
        variant.image_urls && variant.image_urls.length > 0
          ? [...variant.image_urls]
          : variant.image_url
            ? [variant.image_url]
            : [""],
      price: variant.price,
      stock_quantity: variant.stock_quantity,
      is_available: variant.is_available,
    });
    addToast("Variant duplicated. Select a size before saving.", "info");
  };

  const handleCancelVariantEdit = () => {
    setEditingVariantId(null);
    setEditVariantData({});
  };

  const handleSaveVariantEdit = async (variantId: number) => {
    if (!product) return;

    const missingAttributes = getMissingRequiredAttributes(
      editVariantData.attributes,
    );
    if (missingAttributes.length > 0) {
      addToast(
        `Please select values for: ${missingAttributes.join(", ")}`,
        "error",
      );
      return;
    }

    setSavingVariant(true);
    try {
      const basePrice = Number(product.price ?? 0) || 0;
      const variantPrice = Number(editVariantData.price ?? basePrice) || basePrice;
      const payload = {
        attributes: editVariantData.attributes || {},
        image_url:
          (editVariantData.image_urls || [])
            .map((url) => String(url || "").trim())
            .filter(Boolean)[0] || editVariantData.image_url || "",
        image_urls: (editVariantData.image_urls || [])
          .map((url) => String(url || "").trim())
          .filter(Boolean),
        price_adjustment: variantPrice - basePrice,
        stock_quantity: editVariantData.stock_quantity ?? 0,
        is_available: editVariantData.is_available ?? true,
      };
      const response = await api.patch(`/variants/${variantId}/`, payload);
      const updated = normalizeVariant(response.data);
      
      // Update local variants array
      setVariants((prev) =>
        prev.map((v) => (v.id === variantId ? updated : v))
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
    if (!product) return;
    
    if (!confirm("Are you sure you want to delete this variant? This action cannot be undone.")) {
      return;
    }

    setSavingVariant(true);
    try {
      await api.delete(`/variants/${variantId}/`);
      
      // Remove from local variants array
      setVariants((prev) => prev.filter((v) => v.id !== variantId));
      
      addToast("Variant deleted successfully", "success");
    } catch (err: unknown) {
      console.error("Failed to delete variant", err);
      addToast("Failed to delete variant", "error");
    } finally {
      setSavingVariant(false);
    }
  };

  const handleAddVariantClick = () => {
    setAddingVariant(true);
    setNewVariantData({
      attributes: {},
      image_url: "",
      image_urls: [""],
      price: 0,
      stock_quantity: 10,
      is_available: true,
    });
  };

  const handleCancelAddVariant = () => {
    setAddingVariant(false);
    setNewVariantData({});
  };

  const handleSaveNewVariant = async () => {
    if (!product) return;

    // Validate all required attributes are selected.
    const requiredAttributes = activeVariantAttributes;
    const selectedAttributes = newVariantData.attributes || {};
    const missingAttributes = getMissingRequiredAttributes(selectedAttributes);
    if (missingAttributes.length > 0) {
      addToast(
        `Please select values for: ${missingAttributes.join(", ")}`,
        "error",
      );
      return;
    }

    // Check for duplicate combination
    const makeCombinationKey = (attributes: Record<string, string>) =>
      requiredAttributes
        .map((attr) => {
          const key = attr.name;
          const value = String(attributes?.[key] || "").trim().toLowerCase();
          return `${key.toLowerCase()}:${value}`;
        })
        .join("|");

    const incomingCombinationKey = makeCombinationKey(selectedAttributes);
    const isDuplicate = variants.some(
      (v) => makeCombinationKey(v.attributes || {}) === incomingCombinationKey,
    );
    
    if (isDuplicate) {
      addToast("A variant with this combination already exists", "error");
      return;
    }

    setSavingVariant(true);
    try {
      const basePrice = Number(product.price ?? 0) || 0;
      const variantPrice = Number(newVariantData.price ?? basePrice) || basePrice;
      const payload = {
        product: product.id,
        attributes: newVariantData.attributes || {},
        image_url:
          (newVariantData.image_urls || [])
            .map((url) => String(url || "").trim())
            .filter(Boolean)[0] || newVariantData.image_url || "",
        image_urls: (newVariantData.image_urls || [])
          .map((url) => String(url || "").trim())
          .filter(Boolean),
        price_adjustment: variantPrice - basePrice,
        stock_quantity: newVariantData.stock_quantity ?? 0,
        is_available: newVariantData.is_available ?? true,
      };
      const response = await api.post("/variants/", payload);
      const created = normalizeVariant(response.data);
      
      // Add to local variants array
      setVariants((prev) => [...prev, created]);
      
      addToast("Variant added successfully", "success");
      handleCancelAddVariant();
    } catch (err: unknown) {
      console.error("Failed to add variant", err);
      let errorMessage = "Failed to add variant";
      if (err && typeof err === "object") {
        const response = (err as { response?: { data?: unknown; status?: number } }).response;
        const data = response?.data;
        if (typeof data === "string" && data.trim()) {
          errorMessage = data;
        } else if (data && typeof data === "object") {
          const details = Object.entries(data as Record<string, unknown>)
            .map(([key, value]) => {
              if (Array.isArray(value)) return `${key}: ${value.join(", ")}`;
              if (typeof value === "string") return `${key}: ${value}`;
              return "";
            })
            .filter(Boolean)
            .join(" | ");
          if (details) errorMessage = details;
        } else if (response?.status) {
          errorMessage = `Failed to add variant (HTTP ${response.status})`;
        }
      }
      addToast(errorMessage, "error");
    } finally {
      setSavingVariant(false);
    }
  };

  const handleUploadVariantImage = async (
    file: File,
    target: "edit" | "new",
  ) => {
    setUploadingVariantImage(true);
    try {
      const response = await apiService.uploadVariantImage(file);
      if (target === "edit") {
        setEditVariantData((prev) => ({
          ...prev,
          image_url: response.image_url,
          image_urls: [...(prev.image_urls || []).filter(Boolean), response.image_url],
        }));
      } else {
        setNewVariantData((prev) => ({
          ...prev,
          image_url: response.image_url,
          image_urls: [...(prev.image_urls || []).filter(Boolean), response.image_url],
        }));
      }
      addToast("Variant image uploaded", "success");
    } catch (error) {
      console.error("Failed to upload variant image:", error);
      addToast("Failed to upload variant image", "error");
    } finally {
      setUploadingVariantImage(false);
    }
  };

  const updateVariantImageUrl = (
    target: "edit" | "new",
    index: number,
    value: string,
  ) => {
    if (target === "edit") {
      setEditVariantData((prev) => {
        const next = [...(prev.image_urls || [""])];
        next[index] = value;
        return {
          ...prev,
          image_urls: next,
          image_url: next.map((url) => String(url || "").trim()).find(Boolean) || "",
        };
      });
      return;
    }

    setNewVariantData((prev) => {
      const next = [...(prev.image_urls || [""])];
      next[index] = value;
      return {
        ...prev,
        image_urls: next,
        image_url: next.map((url) => String(url || "").trim()).find(Boolean) || "",
      };
    });
  };

  const addVariantImageUrl = (target: "edit" | "new") => {
    if (target === "edit") {
      setEditVariantData((prev) => ({
        ...prev,
        image_urls: [...(prev.image_urls || []), ""],
      }));
      return;
    }

    setNewVariantData((prev) => ({
      ...prev,
      image_urls: [...(prev.image_urls || []), ""],
    }));
  };

  const removeVariantImageUrl = (target: "edit" | "new", index: number) => {
    if (target === "edit") {
      setEditVariantData((prev) => {
        const filtered = (prev.image_urls || []).filter((_, i) => i !== index);
        const safe = filtered.length > 0 ? filtered : [""];
        return {
          ...prev,
          image_urls: safe,
          image_url: safe.map((url) => String(url || "").trim()).find(Boolean) || "",
        };
      });
      return;
    }

    setNewVariantData((prev) => {
      const filtered = (prev.image_urls || []).filter((_, i) => i !== index);
      const safe = filtered.length > 0 ? filtered : [""];
      return {
        ...prev,
        image_urls: safe,
        image_url: safe.map((url) => String(url || "").trim()).find(Boolean) || "",
      };
    });
  };

  return (
    <div className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-4xl max-h-[94vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between p-6 md:p-8 border-b border-border bg-gradient-to-r from-primary/5 to-transparent shrink-0">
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
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-5 md:p-6 space-y-6">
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
              Description *
            </label>
            <textarea
              value={formData.description}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              rows={4}
              className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              required
              readOnly={isReadOnly}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Price *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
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
                placeholder="29.99"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Category *
              </label>
              {categoriesLoading ? (
                <div className="w-full px-3 py-2 border border-input rounded-lg bg-background text-sm text-muted-foreground">
                  Loading categories...
                </div>
              ) : (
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
                  disabled={isReadOnly || categoriesLoading}
                >
                  <option value="">Select category</option>
                  {categories.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Minimum Order Quantity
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
                placeholder="1"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Maximum Order Quantity
              </label>
              <input
                type="number"
                min="1"
                value={formData.maximumQuantity || 100}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    maximumQuantity: parseInt(e.target.value) || 100,
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                readOnly={isReadOnly}
                placeholder="100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Stock *
                {hasMultipleVariants && !isReadOnly && (
                  <span className="ml-1 text-xs text-muted-foreground">
                    (managed per variant below)
                  </span>
                )}
              </label>
              <input
                type="number"
                min="0"
                value={formData.stock}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    stock: parseInt(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                readOnly={isReadOnly || hasMultipleVariants}
                placeholder="100"
              />
              {hasMultipleVariants && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Total stock is the sum of all variants. Edit variant stock in the
                  Variants section.
                </p>
              )}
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

          <div className="space-y-3 rounded-lg border border-border/60 p-4">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
              <input
                type="checkbox"
                checked={Boolean(formData.allowPreorder)}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    allowPreorder: e.target.checked,
                    preorderMessage: e.target.checked ? prev.preorderMessage || "" : "",
                  }))
                }
                disabled={isReadOnly}
                className="h-4 w-4 rounded border-input"
              />
              Enable pre-order when stock is out
            </label>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Pre-order Message
              </label>
              <input
                type="text"
                value={formData.preorderMessage || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    preorderMessage: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                readOnly={isReadOnly || !formData.allowPreorder}
                placeholder="Example: Ships in 7-10 business days"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Shown on product/cart when item is sold out but still orderable.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-sm font-medium text-foreground">
                  Product Images
                </label>
                <p className="text-xs text-muted-foreground mt-1">
                  Primary image is used for the product thumbnail. Add as many as needed.
                </p>
              </div>
              {!isReadOnly && (
                <div className="flex items-center gap-2">
                  <label className="px-3 py-2 border border-input rounded-lg text-xs hover:bg-muted transition-colors cursor-pointer">
                    Choose files
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      disabled={uploadingProductImage}
                      onChange={(e) => {
                        void handleUploadProductImage(e.target.files);
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={addImageUrl}
                    className="px-3 py-2 border border-input rounded-lg text-xs hover:bg-muted transition-colors"
                  >
                    + Add image
                  </button>
                </div>
              )}
            </div>
            {!isReadOnly && uploadingProductImage && (
              <p className="text-xs text-muted-foreground">Uploading images...</p>
            )}
            <div className="space-y-3">
              {imageUrls.map((url, index) => (
                <div
                  key={index}
                  className="flex flex-col gap-2 rounded-lg border border-border/60 bg-muted/20 p-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground min-w-[100px]">
                      {index === 0 ? "Primary image" : `Image ${index + 1}`}
                    </span>
                    <input
                      type="url"
                      value={url}
                      onChange={(e) =>
                        handleImageUrlChange(index, e.target.value)
                      }
                      className="flex-1 px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                      placeholder="https://example.com/image.jpg"
                      readOnly={isReadOnly}
                    />
                    {!isReadOnly && index > 0 && (
                      <button
                        type="button"
                        onClick={() => setPrimaryImageUrl(index)}
                        className="px-2 py-2 text-xs border border-input rounded-lg text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors"
                      >
                        Set Primary
                      </button>
                    )}
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => removeImageUrl(index)}
                        className="px-3 py-2 text-xs text-muted-foreground hover:text-red-500 transition-colors"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {url && (
                    <div className="mt-1">
                      <img
                        src={url}
                        alt={`Preview ${index + 1}`}
                        className="w-16 h-16 object-cover rounded-lg border border-border"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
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
              {(Array.isArray(formData.tags) ? formData.tags : []).map((tag) => (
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

          {/* Variant Attribute Definition Section - Only show in edit mode */}
          {mode === "edit" && product && (
            <div className="space-y-4 pt-6 border-t border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
                  🏷️ Variant Attributes
                  {variantAttributes.length > 0 && (
                    <span className="text-sm font-normal text-muted-foreground">
                      ({variantAttributes.length})
                    </span>
                  )}
                </h3>
                <div className="flex gap-2">
                  {variantAttributes.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSaveAttributes}
                      disabled={savingAttributes}
                      className="px-3 py-1.5 text-xs bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center gap-1"
                    >
                      {savingAttributes ? (
                        <>Saving...</>
                      ) : (
                        <>
                          <Save className="w-3 h-3" />
                          Save Attributes
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={addAttribute}
                    className="px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    Add Attribute
                  </button>
                </div>
              </div>

              {variantAttributes.length === 0 ? (
                <div className="text-sm text-muted-foreground py-4 bg-muted/20 rounded-lg p-4 border border-border/50">
                  No variant attributes defined. Click "Add Attribute" to create attributes like Color, Size, Material, etc.
                </div>
              ) : (
                <div className="space-y-3">
                  {variantAttributes.map((attr, attrIndex) => (
                    <div
                      key={attrIndex}
                      className="bg-muted/20 rounded-lg p-4 border border-border/50 space-y-3"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={attr.name}
                          onChange={(e) => updateAttributeName(attrIndex, e.target.value)}
                          placeholder="Attribute name (e.g., Color, Size)"
                          className="flex-1 px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => removeAttribute(attrIndex)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Remove attribute"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-muted-foreground mb-2">
                          Values
                        </label>
                        <div className="flex flex-wrap gap-2 mb-2">
                          {attr.values.map((value, valueIndex) => (
                            <span
                              key={valueIndex}
                              className="inline-flex items-center gap-1 px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-medium"
                            >
                              {value}
                              <button
                                type="button"
                                onClick={() => removeAttributeValue(attrIndex, valueIndex)}
                                className="hover:text-red-600 transition-colors"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={attr.inputValue}
                            onChange={(e) => updateAttributeInput(attrIndex, e.target.value)}
                            onKeyPress={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addAttributeValue(attrIndex);
                              }
                            }}
                            placeholder="Add value (e.g., Red, Blue)"
                            className="flex-1 px-3 py-1.5 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => addAttributeValue(attrIndex)}
                            className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Variant Management Section - Only show in edit/view mode */}
          {(mode === "edit" || mode === "view") && product && (
            <div className="space-y-4 pt-6 border-t border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
                  🎨 Product Variants
                  {variants.length > 0 && (
                    <span className="text-sm font-normal text-muted-foreground">
                      ({variants.length})
                    </span>
                  )}
                </h3>
                {mode === "edit" && !addingVariant && variants.length > 0 && (
                  <button
                    type="button"
                    onClick={handleAddVariantClick}
                    disabled={savingVariant || activeVariantAttributes.length === 0}
                    className="px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    Add Variant
                  </button>
                )}
              </div>

              {variantsLoading ? (
                <div className="text-sm text-muted-foreground py-4">
                  Loading variants...
                </div>
              ) : variants.length === 0 && !addingVariant ? (
                <div className="space-y-3">
                  <div className="text-sm text-muted-foreground py-4 bg-muted/20 rounded-lg p-4 border border-border/50">
                    No variants configured for this product.
                    {mode === "edit" && activeVariantAttributes.length > 0 && (
                      <span className="block mt-2">
                        Click the button below to add your first variant.
                      </span>
                    )}
                  </div>
                  {mode === "edit" && activeVariantAttributes.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAddVariantClick}
                      disabled={savingVariant}
                      className="w-full px-4 py-2 text-sm bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      Add First Variant
                    </button>
                  )}
                  {activeVariantAttributes.length === 0 && mode === "edit" && (
                    <p className="text-xs text-muted-foreground bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-3">
                      ⚠️ No variant attributes defined. Define attributes above (e.g., Color, Size) before adding variants.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Variants List */}
                  <div className="space-y-2">
                    <div className="max-h-[42vh] md:max-h-[50vh] overflow-y-auto pr-1 space-y-2">
                      {Array.isArray(variants) && variants.map((variant) => (
                        <div
                          key={variant.id}
                          className="bg-muted/20 rounded-lg p-3 border border-border/50 space-y-2"
                        >
                          {editingVariantId === variant.id ? (
                            // Edit mode
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <p className="text-xs font-semibold text-muted-foreground">
                                  Editing: {variant.sku}
                                </p>
                              </div>

                              {/* Attribute Dropdowns */}
                              <div className="grid grid-cols-2 gap-2">
                                {activeVariantAttributes.map((attr) => (
                                  <div key={attr.name}>
                                    <label
                                      className={`block text-xs font-medium mb-1 ${
                                        isColorOrSizeAttribute(attr.name) &&
                                        !hasSelectedAttributeValue(
                                          editVariantData.attributes,
                                          attr.name,
                                        )
                                          ? "text-red-600"
                                          : "text-muted-foreground"
                                      }`}
                                    >
                                      {attr.name}
                                    </label>
                                    <select
                                      value={editVariantData.attributes?.[attr.name] || ""}
                                      onChange={(e) =>
                                        setEditVariantData((prev) => ({
                                          ...prev,
                                          attributes: {
                                            ...(prev.attributes || {}),
                                            [attr.name]: e.target.value,
                                          },
                                        }))
                                      }
                                      className={`w-full px-2 py-1.5 text-xs border rounded bg-background ${
                                        isColorOrSizeAttribute(attr.name) &&
                                        !hasSelectedAttributeValue(
                                          editVariantData.attributes,
                                          attr.name,
                                        )
                                          ? "border-red-500"
                                          : "border-input"
                                      }`}
                                      disabled={savingVariant}
                                    >
                                      <option value="">Select {attr.name}</option>
                                      {normalizeAttributeValues(attr.values).map((value) => (
                                        <option key={value} value={value}>
                                          {value}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ))}
                              </div>

                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <label className="block text-xs font-medium text-muted-foreground">
                                    Variant Images
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => addVariantImageUrl("edit")}
                                    className="text-[11px] px-2 py-1 border border-input rounded hover:bg-muted"
                                    disabled={savingVariant}
                                  >
                                    + Add image
                                  </button>
                                </div>
                                <div className="space-y-2">
                                  {(editVariantData.image_urls || [""]).map((url, index) => (
                                    <div key={index} className="flex items-center gap-2">
                                      <input
                                        type="url"
                                        value={url}
                                        onChange={(e) =>
                                          updateVariantImageUrl("edit", index, e.target.value)
                                        }
                                        className="w-full px-2 py-1.5 text-xs border border-input rounded bg-background"
                                        placeholder="https://example.com/color-variant.jpg"
                                        disabled={savingVariant}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => removeVariantImageUrl("edit", index)}
                                        className="px-2 py-1 text-[11px] text-muted-foreground hover:text-red-600"
                                        disabled={savingVariant}
                                      >
                                        Remove
                                      </button>
                                    </div>
                                  ))}
                                </div>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="mt-2 block w-full text-xs text-muted-foreground"
                                  disabled={savingVariant || uploadingVariantImage}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      void handleUploadVariantImage(file, "edit");
                                    }
                                  }}
                                />
                              </div>

                              {/* Stock and Price */}
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                                    Stock Quantity
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    value={editVariantData.stock_quantity ?? 0}
                                    onChange={(e) =>
                                      setEditVariantData((prev) => ({
                                        ...prev,
                                        stock_quantity: parseInt(e.target.value) || 0,
                                      }))
                                    }
                                    className="w-full px-2 py-1.5 text-xs border border-input rounded bg-background"
                                    disabled={savingVariant}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                                    Price (₱)
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={editVariantData.price ?? 0}
                                    onChange={(e) =>
                                      setEditVariantData((prev) => ({
                                        ...prev,
                                        price: parseFloat(e.target.value) || 0,
                                      }))
                                    }
                                    className="w-full px-2 py-1.5 text-xs border border-input rounded bg-background"
                                    disabled={savingVariant}
                                  />
                                </div>
                              </div>

                              {/* Availability */}
                              <label className="flex items-center gap-2 text-xs">
                                <input
                                  type="checkbox"
                                  checked={editVariantData.is_available ?? true}
                                  onChange={(e) =>
                                    setEditVariantData((prev) => ({
                                      ...prev,
                                      is_available: e.target.checked,
                                    }))
                                  }
                                  className="rounded"
                                  disabled={savingVariant}
                                />
                                <span className="text-muted-foreground">Available for purchase</span>
                              </label>

                              {/* Action Buttons */}
                              <div className="flex gap-2 justify-end">
                                <button
                                  type="button"
                                  onClick={handleCancelVariantEdit}
                                  disabled={savingVariant}
                                  className="px-3 py-1.5 text-xs border border-input rounded hover:bg-muted transition-colors disabled:opacity-50"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveVariantEdit(variant.id)}
                                  disabled={savingVariant}
                                  className="px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-1"
                                >
                                  {savingVariant ? (
                                    <>Saving...</>
                                  ) : (
                                    <>
                                      <Save className="w-3 h-3" />
                                      Save
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          ) : (
                            // View mode
                            <>
                              <div className="flex items-start justify-between">
                                <div className="flex-1">
                                  <p className="text-sm font-semibold text-foreground">
                                    {variant.sku}
                                  </p>
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {Object.entries(variant.attributes || {})
                                      .filter(
                                        ([key, value]) =>
                                          visibleAttributeNames.has(String(key || "").trim()) &&
                                          Boolean(String(value || "").trim()),
                                      )
                                      .map(([key, value]) => (
                                        <span
                                          key={key}
                                          className="text-xs bg-background px-2 py-0.5 rounded border border-border"
                                        >
                                          {key}: <span className="font-medium">{value}</span>
                                        </span>
                                      ))}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`text-xs px-2 py-1 rounded-full ${
                                      variant.is_available
                                        ? "bg-green-100 text-green-700"
                                        : "bg-red-100 text-red-700"
                                    }`}
                                  >
                                    {variant.is_available ? "Available" : "Unavailable"}
                                  </span>
                                  {mode === "edit" && (
                                    <div className="flex gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleDuplicateVariantClick(variant)}
                                        disabled={savingVariant || editingVariantId !== null || addingVariant}
                                        className="p-1.5 hover:bg-muted rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        title="Duplicate variant"
                                      >
                                        <Copy className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleEditVariantClick(variant)}
                                        disabled={savingVariant || editingVariantId !== null || addingVariant}
                                        className="p-1.5 hover:bg-muted rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        title="Edit variant"
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteVariant(variant.id)}
                                        disabled={savingVariant || editingVariantId !== null || addingVariant}
                                        className="p-1.5 hover:bg-red-50 hover:text-red-600 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        title="Delete variant"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                              {(() => {
                                const galleryImages =
                                  variant.image_urls && variant.image_urls.length > 0
                                    ? variant.image_urls
                                    : variant.image_url
                                      ? [variant.image_url]
                                      : [];

                                return (
                                  <div className="mt-2 flex items-end justify-between gap-3">
                                    <div className="flex flex-wrap gap-2">
                                      {galleryImages.map((imgUrl, imgIndex) => (
                                        <img
                                          key={`${variant.id}-${imgIndex}`}
                                          src={imgUrl}
                                          alt={`${variant.sku} image ${imgIndex + 1}`}
                                          className="h-12 w-12 rounded-md border border-border object-cover"
                                          loading="lazy"
                                        />
                                      ))}
                                    </div>

                                    <div className="ml-auto shrink-0 text-right text-xs space-y-1">
                                      <div>
                                        <span className="text-muted-foreground">Stock:</span>{" "}
                                        <span className={`font-medium ${
                                          variant.stock_quantity === 0
                                            ? "text-red-600"
                                            : variant.stock_quantity < 5
                                              ? "text-yellow-600"
                                              : "text-green-600"
                                        }`}>
                                          {variant.stock_quantity}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-muted-foreground">Price:</span>{" "}
                                        <span className="font-medium">
                                          ₱{Number(variant.price || 0).toFixed(2)}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}
                            </>
                          )}
                        </div>
                      ))}

                      {/* Add New Variant Form */}
                      {addingVariant && mode === "edit" && (
                        <div
                          ref={addVariantFormRef}
                          className="bg-blue-50 dark:bg-blue-950/20 rounded-lg p-3 border-2 border-blue-300 dark:border-blue-700 space-y-3"
                        >
                          <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                            Adding New Variant
                          </p>

                          {/* Attribute Dropdowns */}
                          <div className="grid grid-cols-2 gap-2">
                            {activeVariantAttributes.map((attr) => (
                              <div key={attr.name}>
                                <label
                                  className={`block text-xs font-medium mb-1 ${
                                    isColorOrSizeAttribute(attr.name) &&
                                    !hasSelectedAttributeValue(
                                      newVariantData.attributes,
                                      attr.name,
                                    )
                                      ? "text-red-600"
                                      : "text-muted-foreground"
                                  }`}
                                >
                                  {attr.name} *
                                </label>
                                <select
                                  value={newVariantData.attributes?.[attr.name] || ""}
                                  onChange={(e) =>
                                    setNewVariantData((prev) => ({
                                      ...prev,
                                      attributes: {
                                        ...(prev.attributes || {}),
                                        [attr.name]: e.target.value,
                                      },
                                    }))
                                  }
                                  className={`w-full px-2 py-1.5 text-xs border rounded bg-background ${
                                    isColorOrSizeAttribute(attr.name) &&
                                    !hasSelectedAttributeValue(
                                      newVariantData.attributes,
                                      attr.name,
                                    )
                                      ? "border-red-500"
                                      : "border-input"
                                  }`}
                                  disabled={savingVariant}
                                >
                                  <option value="">Select {attr.name}</option>
                                  {normalizeAttributeValues(attr.values).map((value) => (
                                    <option key={value} value={value}>
                                      {value}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-xs font-medium text-muted-foreground">
                                Variant Images
                              </label>
                              <button
                                type="button"
                                onClick={() => addVariantImageUrl("new")}
                                className="text-[11px] px-2 py-1 border border-input rounded hover:bg-muted"
                                disabled={savingVariant}
                              >
                                + Add image
                              </button>
                            </div>
                            <div className="space-y-2">
                              {(newVariantData.image_urls || [""]).map((url, index) => (
                                <div key={index} className="flex items-center gap-2">
                                  <input
                                    type="url"
                                    value={url}
                                    onChange={(e) =>
                                      updateVariantImageUrl("new", index, e.target.value)
                                    }
                                    className="w-full px-2 py-1.5 text-xs border border-input rounded bg-background"
                                    placeholder="https://example.com/color-variant.jpg"
                                    disabled={savingVariant}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeVariantImageUrl("new", index)}
                                    className="px-2 py-1 text-[11px] text-muted-foreground hover:text-red-600"
                                    disabled={savingVariant}
                                  >
                                    Remove
                                  </button>
                                </div>
                              ))}
                            </div>
                            <input
                              type="file"
                              accept="image/*"
                              className="mt-2 block w-full text-xs text-muted-foreground"
                              disabled={savingVariant || uploadingVariantImage}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  void handleUploadVariantImage(file, "new");
                                }
                              }}
                            />
                          </div>

                          {/* Stock and Price */}
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-xs font-medium text-muted-foreground mb-1">
                                Stock Quantity
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={newVariantData.stock_quantity ?? 10}
                                onChange={(e) =>
                                  setNewVariantData((prev) => ({
                                    ...prev,
                                    stock_quantity: parseInt(e.target.value) || 0,
                                  }))
                                }
                                className="w-full px-2 py-1.5 text-xs border border-input rounded bg-background"
                                disabled={savingVariant}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-muted-foreground mb-1">
                                Price (₱)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                value={newVariantData.price ?? 0}
                                onChange={(e) =>
                                  setNewVariantData((prev) => ({
                                    ...prev,
                                    price: parseFloat(e.target.value) || 0,
                                  }))
                                }
                                className="w-full px-2 py-1.5 text-xs border border-input rounded bg-background"
                                disabled={savingVariant}
                              />
                            </div>
                          </div>

                          {/* Availability */}
                          <label className="flex items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={newVariantData.is_available ?? true}
                              onChange={(e) =>
                                setNewVariantData((prev) => ({
                                  ...prev,
                                  is_available: e.target.checked,
                                }))
                              }
                              className="rounded"
                              disabled={savingVariant}
                            />
                            <span className="text-muted-foreground">Available for purchase</span>
                          </label>

                          {/* Action Buttons */}
                          <div className="flex gap-2 justify-end">
                            <button
                              type="button"
                              onClick={handleCancelAddVariant}
                              disabled={savingVariant}
                              className="px-3 py-1.5 text-xs border border-input rounded hover:bg-muted transition-colors disabled:opacity-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveNewVariant}
                              disabled={savingVariant}
                              className="px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-1"
                            >
                              {savingVariant ? (
                                <>Saving...</>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  Add Variant
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {mode === "view" && (
                    <p className="text-xs text-muted-foreground bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
                      💡 Switch to edit mode to manage variants.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Product Statistics for View Mode */}
          {mode === "view" && product && (
            <div className="space-y-6 pt-6 border-t border-border">
              {(() => {
                const viewStatus = String(product.status || "inactive");
                const viewPrice = Number(product.price || 0);
                const viewCategory = String(product.category || "");
                const viewStock = Number(product.stock || 0);
                const createdDate = product.createdAt ? new Date(product.createdAt) : null;
                const updatedDate = product.updatedAt ? new Date(product.updatedAt) : null;
                const createdLabel =
                  createdDate && !Number.isNaN(createdDate.getTime())
                    ? createdDate.toLocaleDateString()
                    : "--";
                const updatedLabel =
                  updatedDate && !Number.isNaN(updatedDate.getTime())
                    ? updatedDate.toLocaleDateString()
                    : "--";

                return (
                  <>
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
                      viewStock === 0
                        ? "text-red-600"
                        : viewStock < 10
                          ? "text-yellow-600"
                          : "text-green-600"
                    }`}
                  >
                    {viewStock}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Status
                  </p>
                  <p
                    className={`text-xl font-bold capitalize ${
                      viewStatus === "active"
                        ? "text-green-600"
                        : viewStatus === "out-of-stock"
                          ? "text-red-600"
                          : "text-gray-600"
                    }`}
                  >
                    {viewStatus.replace("-", " ")}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Price
                  </p>
                  <p className="text-2xl font-bold text-foreground">
                    ₱{Number.isFinite(viewPrice) ? viewPrice.toFixed(2) : "0.00"}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Category
                  </p>
                  <p className="text-xl font-bold text-blue-600">
                    {viewCategory || "--"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Created
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    {createdLabel}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Last Updated
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    {updatedLabel}
                  </p>
                </div>
              </div>
                  </>
                );
              })()}
            </div>
          )}

          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 p-5 md:p-6 border-t border-border bg-card shrink-0">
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
