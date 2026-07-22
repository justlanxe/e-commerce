import { useState, useEffect, useCallback, useRef } from "react";
import { X, Plus, Edit2, Save, Trash2, Image as ImageIcon, Lock } from "lucide-react";
import type { Product, ProductFormData } from "../../types/admin";
import { apiService } from "../../services/api";
import api from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { ProgressBar } from "../ui/ProgressBar";

interface VariantAttribute {
  name: string;
  values: string[];
  inputValue: string;
}

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (productData: ProductFormData) => Promise<void> | void;
  product?: Product;
  mode: "add" | "edit" | "view";
  /** When true, every field except "3D Preview" and "Customizable Pictures"
   * is locked — used for roles (e.g. graphic-designer) that may only manage
   * the images/3D asset shown in the Design Your Own editor. */
  restrictedToImagesOnly?: boolean;
}

/** ISO timestamp -> value a <input type="datetime-local"> will display. */
const toLocalDateTimeInput = (iso: string | null | undefined): string | null => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

const defaultFormData: ProductFormData = {
  name: "",
  description: "",
  category: "",
  price: 0,
  stock: 0,
  image: "",
  status: "active",
  sku: "",
  material: "wood",
  isCustomizable: false,
  customizationDisplayName: "",
  customizationPreviewImageUrl: "",
  customizationSupports3d: false,
  customization3dModelUrl: "",
  customizationAvailableImages: [],
  totalSold: 0,
};

export function ProductModal({
  isOpen,
  onClose,
  onSave,
  product,
  mode,
  restrictedToImagesOnly = false,
}: ProductModalProps) {
  const [formData, setFormData] = useState<ProductFormData>(defaultFormData);
  const [imageUrls, setImageUrls] = useState<string[]>([""]);
  const [uploadingProductImages, setUploadingProductImages] = useState(false);
  const [productImagesUploadProgress, setProductImagesUploadProgress] = useState(0);
  const [customizableImages, setCustomizableImages] = useState<string[]>([]);
  const [changesConfirm, setChangesConfirm] = useState<{
    data: ProductFormData;
    stock?: { old: number; new: number };
    price?: { old: number; new: number };
  } | null>(null);
  const originalStockRef = useRef<number>(0);
  const originalPriceRef = useRef<number>(0);
  const [priceDisplay, setPriceDisplay] = useState<string>("");
  const [uploadingCustomizableImages, setUploadingCustomizableImages] = useState(false);
  const [customizableImagesUploadProgress, setCustomizableImagesUploadProgress] = useState(0);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  const [categories, setCategories] = useState<
    Array<{ id: number; value: string; label: string }>
  >([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);

  // Variant management state
  const [variants, setVariants] = useState<
    Array<{
      id: number;
      sku: string;
      attributes: Record<string, string>;
      price_adjustment: number;
      stock_quantity: number;
      is_available: boolean;
    }>
  >([]);
  const [variantsLoading, setVariantsLoading] = useState(false);

  // Variant editing state
  const [editingVariantId, setEditingVariantId] = useState<number | null>(null);
  const [editVariantData, setEditVariantData] = useState<
    Partial<{
      id: number;
      sku: string;
      attributes: Record<string, string>;
      price_adjustment: number;
      stock_quantity: number;
      is_available: boolean;
    }>
  >({});

  // Variant adding state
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

  const [savingVariant, setSavingVariant] = useState(false);
  const [uploadingProductModel, setUploadingProductModel] = useState(false);
  const [modelUploadProgress, setModelUploadProgress] = useState(0);

  // Variant attribute editing state
  const [variantAttributes, setVariantAttributes] = useState<VariantAttribute[]>([]);
  const [savingAttributes, setSavingAttributes] = useState(false);

  const { addToast } = useToast();

  const isReadOnly = mode === "view";
  // Locks every field except "3D Preview" and "Customizable Pictures" — those
  // sections keep using isReadOnly directly so they stay editable here.
  const fieldsDisabled = isReadOnly || restrictedToImagesOnly;
  const showLegacyVariantSections = false;
  const hasConfiguredVariants = variants.some(
    (variant) => Object.keys(variant.attributes || {}).length > 0,
  );

  const resolveCategoryOption = useCallback(
    (rawValue: string) => {
      const raw = String(rawValue || "").trim();
      if (!raw) return undefined;
      const lowered = raw.toLowerCase();
      return categories.find(
        (category) =>
          String(category.id) === raw ||
          category.value.toLowerCase() === lowered ||
          category.label.toLowerCase() === lowered,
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
          id: cat.id,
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
  }, []);

  // Update formData when product prop changes or modal opens
  useEffect(() => {
    if (isOpen) {
      if (product && (mode === "edit" || mode === "view")) {
        originalStockRef.current = Number(product.stock || 0);
        originalPriceRef.current = Number(product.price || 0);
        setPriceDisplay(Number(product.price || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
        setFormData({
          name: String(product.name || ""),
          description: String(product.description || ""),
          category: String(product.category || ""),
          price: Number(product.price || 0),
          discountPrice: product.discountPrice ?? undefined,
          // datetime-local needs 'YYYY-MM-DDTHH:mm' in local time, not an ISO
          // UTC string, or the input renders blank.
          saleStartsAt: toLocalDateTimeInput(product.saleStartsAt),
          saleEndsAt: toLocalDateTimeInput(product.saleEndsAt),
          stock: Number(product.stock || 0),
          image: product.image || "",
          images: Array.isArray(product.images) ? product.images : [],
          status: product.status,
          sku: product.sku || "",
          material: (product.material as "wood" | "slate" | "glass") || "wood",
          isCustomizable: Boolean(product.isCustomizable),
          customizationDisplayName: String(product.customizationDisplayName || ""),
          customizationPreviewImageUrl: String(product.customizationPreviewImageUrl || ""),
          customizationSupports3d: Boolean(product.customizationSupports3d),
          customization3dModelUrl: String(product.customization3dModelUrl || ""),
          customizationAvailableImages: Array.isArray(product.customizationAvailableImages) ? product.customizationAvailableImages : [],
          totalSold: Number(product.totalSold || 0),
        });
        // Set image URLs from existing images or use primary image
        if (product.images && product.images.length > 0) {
          setImageUrls(product.images);
        } else if (product.image) {
          setImageUrls([product.image]);
        } else {
          setImageUrls([""]);
        }
        // Initialize customizable images
        setCustomizableImages(Array.isArray(product.customizationAvailableImages) ? product.customizationAvailableImages : []);
        // Initialize variant attributes
        const attrs = product.variantAttributes || [];
        setVariantAttributes(
          attrs.map((a) => ({ name: a.name, values: [...a.values], inputValue: "" }))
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
          const data = response.data;
          const variantsArray = Array.isArray(data)
            ? data
            : Array.isArray(data?.results)
              ? data.results
              : [];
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

  // Keep top-level stock field aligned with variant inventory totals.
  useEffect(() => {
    if (!isOpen || mode === "add") {
      return;
    }

    const totalVariantStock = variants.reduce(
      (sum, variant) => sum + (variant.stock_quantity || 0),
      0,
    );
    const nextStock =
      variants.length > 0 ? totalVariantStock : Number(product?.stock || 0);

    setFormData((prev) => ({
      ...prev,
      stock: nextStock,
    }));
  }, [variants, isOpen, mode, product?.stock]);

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
    setFormErrors({});
    setApiError(null);
    if (mode === "view") return;

    // Validate required fields
    const errors: Record<string, string> = {};
    if (!formData.name.trim()) errors.name = "Product name is required";
    if (!formData.description.trim()) errors.description = "Description is required";
    if (!formData.category) errors.category = "Category is required";
    if (Number(formData.price) <= 0) errors.price = "Price must be greater than 0";
    if (formData.discountPrice != null && String(formData.discountPrice) !== "") {
      if (Number(formData.discountPrice) <= 0) {
        errors.discountPrice = "Sale price must be greater than 0";
      } else if (Number(formData.discountPrice) >= Number(formData.price)) {
        // Mirrors the server rule; caught here so the admin sees it before saving.
        errors.discountPrice = "Sale price must be lower than the regular price";
      }
    }
    if (
      formData.saleStartsAt &&
      formData.saleEndsAt &&
      new Date(formData.saleEndsAt) <= new Date(formData.saleStartsAt)
    ) {
      errors.saleEndsAt = "Sale end must be after the sale start";
    }
    if (formData.customizationSupports3d && !String(formData.customization3dModelUrl || "").trim()) {
      errors.customization3dModelUrl = "Provide a 3D model URL when 3D preview is enabled.";
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    // Filter out empty image URLs and set in formData
    const validImageUrls = imageUrls.filter((url) => url.trim() !== "");
    const selectedCategory = resolveCategoryOption(formData.category);
    const validAttributes = variantAttributes
      .filter((attr) => attr.name.trim() && attr.values.length > 0)
      .map((attr) => ({ name: attr.name, values: attr.values }));
    const updatedFormData = {
      ...formData,
      images: validImageUrls,
      image: validImageUrls[0] || "",
      category: selectedCategory?.id.toString() || formData.category,
      variantAttributes: validAttributes,
    };

    const newStock = Number(updatedFormData.stock ?? 0);
    const oldStock = originalStockRef.current;
    const newPrice = Number(updatedFormData.price ?? 0);
    const oldPrice = originalPriceRef.current;
    const stockChanged = newStock !== oldStock;
    const priceChanged = newPrice !== oldPrice;
    if (mode === "edit" && (stockChanged || priceChanged)) {
      setChangesConfirm({
        data: updatedFormData,
        ...(stockChanged ? { stock: { old: oldStock, new: newStock } } : {}),
        ...(priceChanged ? { price: { old: oldPrice, new: newPrice } } : {}),
      });
      return;
    }

    try {
      await onSave(updatedFormData);
    } catch (err: unknown) {
      const errObj = err as Record<string, unknown>;
      const response = errObj.response as Record<string, unknown> | undefined;
      if (response?.data) {
        const data = response.data as Record<string, unknown>;
        if (typeof data === "string") {
          setApiError(data);
        } else if ("detail" in data) {
          setApiError(String(data.detail));
        } else if ("error" in data) {
          setApiError(String(data.error));
        } else {
          const fieldErrs = Object.entries(data)
            .map(([key, value]) =>
              Array.isArray(value) ? `${key}: ${value.join(", ")}` : `${key}: ${value}`,
            )
            .join("; ");
          setApiError(fieldErrs || "Failed to save product changes");
        }
      } else {
        setApiError(err instanceof Error ? err.message : "Failed to save product changes");
      }
    }
  };

  const handleImageUrlChange = (index: number, value: string) => {
    const newUrls = [...imageUrls];
    newUrls[index] = value;
    setImageUrls(newUrls);
  };

  const addImageUrl = () => {
    setImageUrls([...imageUrls, ""]);
  };

  const setPrimaryImage = (index: number) => {
    if (index <= 0 || index >= imageUrls.length) {
      return;
    }

    setImageUrls((prev) => {
      const next = [...prev];
      const [selected] = next.splice(index, 1);
      next.unshift(selected);
      return next;
    });
  };

  const removeImageUrl = (index: number) => {
    if (imageUrls.length > 1) {
      setImageUrls(imageUrls.filter((_, i) => i !== index));
    } else {
      setImageUrls([""]);
    }
  };

  const handleUploadProductImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setUploadingProductImages(true);
    setProductImagesUploadProgress(0);
    try {
      const uploadResults = await Promise.allSettled(
        Array.from(files).map((file) =>
          apiService.uploadProductImage(file, (progress) =>
            setProductImagesUploadProgress(progress)
          )
        )
      );

      const uploadedUrls = uploadResults
        .filter((result): result is PromiseFulfilledResult<{ image_url: string }> => result.status === "fulfilled")
        .map((result) => String(result.value.image_url || "").trim())
        .filter(Boolean);

      const failedResults = uploadResults.filter((result): result is PromiseRejectedResult => result.status === "rejected");

      if (uploadedUrls.length > 0) {
        setImageUrls((prev) => {
          const existingUrls = prev.map((url) => url.trim()).filter(Boolean);
          const mergedUrls = Array.from(new Set([...existingUrls, ...uploadedUrls]));
          return mergedUrls.length > 0 ? mergedUrls : [""];
        });
        addToast(`${uploadedUrls.length} product image(s) uploaded`, "success");
      }

      if (failedResults.length > 0) {
        const errorMessages = new Set(
          failedResults.map((result) => {
            if (result.reason instanceof Error) return result.reason.message;
            if (result.reason?.response?.data?.error) return result.reason.response.data.error;
            return "Unknown error";
          })
        );
        const uniqueErrors = Array.from(errorMessages).join("; ");
        addToast(`${failedResults.length} product image(s) failed to upload: ${uniqueErrors}`, "error");
      }
    } catch (error) {
      console.error("Failed to upload product images:", error);
      addToast("Failed to upload product images", "error");
    } finally {
      setUploadingProductImages(false);
    }
  };

  const handleUploadProductModel = async (file: File) => {
    setUploadingProductModel(true);
    setModelUploadProgress(0);
    try {
      const response = await apiService.uploadProductAsset(file, "model", (progress) =>
        setModelUploadProgress(progress)
      );
      const nextUrl = response.model_url || response.asset_url;
      setFormData((prev) => ({
        ...prev,
        isCustomizable: true,
        customizationSupports3d: true,
        customization3dModelUrl: nextUrl,
      }));
      addToast("3D model uploaded", "success");
    } catch (error) {
      console.error("Failed to upload 3D model:", error);
      addToast("Failed to upload 3D model", "error");
    } finally {
      setUploadingProductModel(false);
    }
  };

  const handleUploadCustomizableImages = async (files: FileList) => {
    setUploadingCustomizableImages(true);
    setCustomizableImagesUploadProgress(0);
    try {
      const uploadResults = await Promise.allSettled(
        Array.from(files).map((file) =>
          apiService.uploadProductAsset(file, "image", (progress) =>
            setCustomizableImagesUploadProgress(progress)
          )
        )
      );

      const uploadedUrls: string[] = [];
      uploadResults.forEach((result) => {
        if (result.status === "fulfilled") {
          const url = result.value.image_url || result.value.asset_url;
          if (url) uploadedUrls.push(url);
        }
      });

      if (uploadedUrls.length > 0) {
        setCustomizableImages((prev) => [...prev, ...uploadedUrls]);
        setFormData((prev) => ({
          ...prev,
          isCustomizable: true,
          customizationAvailableImages: [...(prev.customizationAvailableImages || []), ...uploadedUrls],
        }));
        addToast(`${uploadedUrls.length} image(s) uploaded`, "success");
      }
    } catch (error) {
      console.error("Failed to upload customizable images:", error);
      addToast("Failed to upload images", "error");
    } finally {
      setUploadingCustomizableImages(false);
    }
  };

  const handleRemoveCustomizableImage = (index: number) => {
    setCustomizableImages((prev) => prev.filter((_, i) => i !== index));
    setFormData((prev) => ({
      ...prev,
      customizationAvailableImages: (prev.customizationAvailableImages || []).filter((_, i) => i !== index),
    }));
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
    if (!product) return;

    setSavingVariant(true);
    try {
      const payload = {
        attributes: editVariantData.attributes || {},
        price_adjustment: editVariantData.price_adjustment ?? 0,
        stock_quantity: editVariantData.stock_quantity ?? 0,
        is_available: editVariantData.is_available ?? true,
      };
      const response = await api.patch(`/variants/${variantId}/`, payload);
      const updated = response.data;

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
    if (!product) return;

    // Validate all attributes are selected
    const requiredAttributes = variantAttributes.filter(a => a.name && a.values.length > 0);
    const selectedAttributes = newVariantData.attributes || {};
    
    for (const attr of requiredAttributes) {
      if (!selectedAttributes[attr.name]) {
        addToast(`Please select a value for ${attr.name}`, "error");
        return;
      }
    }

    // Check for duplicate combination
    const isDuplicate = variants.some(
      (v) => JSON.stringify(v.attributes) === JSON.stringify(selectedAttributes)
    );
    
    if (isDuplicate) {
      addToast("A variant with this combination already exists", "error");
      return;
    }

    setSavingVariant(true);
    try {
      const payload = {
        product: product.id,
        attributes: newVariantData.attributes || {},
        price_adjustment: newVariantData.price_adjustment ?? 0,
        stock_quantity: newVariantData.stock_quantity ?? 0,
        is_available: newVariantData.is_available ?? true,
      };
      const response = await api.post("/variants/", payload);
      const created = response.data;
      
      // Add to local variants array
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

  return (
    <div className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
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
              {mode === "edit" && !restrictedToImagesOnly && "Update product information and settings"}
              {mode === "edit" && restrictedToImagesOnly && "Manage 3D Preview and Customizable Pictures for this product — other fields are locked"}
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
          {apiError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-destructive text-sm">
              {apiError}
            </div>
          ) : null}

          {restrictedToImagesOnly && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300/70 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              These fields are locked for your role. Scroll down to 3D Preview and Customizable Pictures to make changes.
            </div>
          )}

          {/* Locked section wrapper — restricted roles see everything from
              Basic Information through Product Images dimmed, softly blurred,
              and inert, so it visually reads as "locked" rather than broken. */}
          <div className={restrictedToImagesOnly ? "relative rounded-xl" : undefined}>
            {restrictedToImagesOnly && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-start justify-center rounded-xl">
                <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 py-1 text-[11px] font-semibold text-muted-foreground shadow-sm">
                  <Lock className="h-3 w-3" />
                  Locked
                </span>
              </div>
            )}
            <div
              className={
                restrictedToImagesOnly
                  ? "pointer-events-none space-y-6 rounded-xl opacity-50 blur-[1.5px] grayscale-[0.3] select-none"
                  : "space-y-6"
              }
              aria-hidden={restrictedToImagesOnly || undefined}
            >
          {/* Basic Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Product Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => {
                  setFormErrors((prev) => ({ ...prev, name: "" }));
                  setFormData((prev) => ({ ...prev, name: e.target.value }));
                }}
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                readOnly={fieldsDisabled}
              />
              {formErrors.name && (
                <p className="mt-1 text-xs text-destructive">{formErrors.name}</p>
              )}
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
                readOnly={fieldsDisabled || mode === "add"}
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
              onChange={(e) => {
                setFormErrors((prev) => ({ ...prev, description: "" }));
                setFormData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }));
              }}
              rows={4}
              className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              required
              readOnly={fieldsDisabled}
            />
            {formErrors.description && (
              <p className="mt-1 text-xs text-destructive">{formErrors.description}</p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Price *
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={priceDisplay}
                onChange={(e) => {
                  const raw = e.target.value.replace(/,/g, "");
                  setPriceDisplay(e.target.value);
                  const parsed = parseFloat(raw);
                  if (!isNaN(parsed)) {
                    setFormData((prev) => ({ ...prev, price: parsed }));
                  }
                }}
                onBlur={() => {
                  const raw = priceDisplay.replace(/,/g, "");
                  const parsed = parseFloat(raw);
                  if (!isNaN(parsed)) {
                    setPriceDisplay(parsed.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
                    setFormData((prev) => ({ ...prev, price: parsed }));
                  }
                }}
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                readOnly={fieldsDisabled}
                placeholder="29.99"
              />
              {formErrors.price && (
                <p className="mt-1 text-xs text-destructive">{formErrors.price}</p>
              )}
            </div>

            {/* Sale price. Leaving this blank means the product is not on
                sale; the regular price above is never overwritten. */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Sale Price
                <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={formData.discountPrice ?? ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  setFormData((prev) => ({
                    ...prev,
                    discountPrice: raw === "" ? undefined : parseFloat(raw),
                  }));
                }}
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                readOnly={fieldsDisabled}
                placeholder="Leave blank — not on sale"
              />
              {formErrors.discountPrice ? (
                <p className="mt-1 text-xs text-destructive">{formErrors.discountPrice}</p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">
                  Shown struck-through against the regular price, with a SALE badge.
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Sale Starts
                <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                type="datetime-local"
                value={formData.saleStartsAt ?? ""}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, saleStartsAt: e.target.value || null }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                readOnly={fieldsDisabled}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Blank starts the sale immediately.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Sale Ends
                <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                type="datetime-local"
                value={formData.saleEndsAt ?? ""}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, saleEndsAt: e.target.value || null }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                readOnly={fieldsDisabled}
              />
              {formErrors.saleEndsAt ? (
                <p className="mt-1 text-xs text-destructive">{formErrors.saleEndsAt}</p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">
                  Blank runs until you clear the sale price. Ends automatically — no action needed.
                </p>
              )}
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
                    setFormErrors((prev) => ({ ...prev, category: "" }));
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
                  disabled={fieldsDisabled || categoriesLoading}
                >
                  <option value="">Select category</option>
                  {categories.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </select>
              )}
              {formErrors.category && (
                <p className="mt-1 text-xs text-destructive">{formErrors.category}</p>
              )}
            </div>

          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Stock *
                {mode === "edit" && hasConfiguredVariants && !fieldsDisabled && (
                  <span className="ml-1 text-xs text-muted-foreground">
                    (auto-calculated from variants)
                  </span>
                )}
              </label>
              <input
                type="number"
                min="0"
                onWheel={(e) => e.currentTarget.blur()}
                value={formData.stock}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    stock: parseInt(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                required
                readOnly={fieldsDisabled || (mode === "edit" && hasConfiguredVariants)}
                placeholder="100"
              />
              {mode === "edit" && hasConfiguredVariants && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Total stock is the combined quantity from all variants. Manage
                  per-variant stock in the Add Variant tab.
                </p>
              )}
              {mode === "edit" && !hasConfiguredVariants && (
                <p className="mt-1 text-xs text-muted-foreground">
                  No variants yet. You can set stock manually for this product.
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
                disabled={fieldsDisabled}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="out-of-stock">Out of Stock</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Sold Count
              </label>
              <input
                type="number"
                min="0"
                onWheel={(e) => e.currentTarget.blur()}
                value={formData.totalSold ?? 0}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    totalSold: parseInt(e.target.value) || 0,
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                disabled={fieldsDisabled}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Displayed as &quot;X sold&quot; on the product page.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Material
              </label>
              <select
                value={formData.material || "wood"}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    material: e.target.value as "wood" | "slate" | "glass",
                  }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                disabled={fieldsDisabled}
              >
                <option value="wood">Wood</option>
                <option value="slate">Slate</option>
                <option value="glass">Glass</option>
              </select>
              <p className="mt-1 text-xs text-muted-foreground">
                Used by the Design Your Own editor to auto-color and engrave design layers for this product.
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
                  Upload image files or paste URLs. The first image is used for the product thumbnail.
                </p>
              </div>
              {!fieldsDisabled && (
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center rounded-lg border border-input px-3 py-2 text-xs hover:bg-muted transition-colors">
                    {uploadingProductImages ? "Uploading..." : "Upload files"}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      disabled={uploadingProductImages}
                      onChange={(event) => {
                        void handleUploadProductImages(event.target.files);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={addImageUrl}
                    className="px-3 py-2 border border-input rounded-lg text-xs hover:bg-muted transition-colors"
                  >
                    + Add URL
                  </button>
                </div>
              )}
            </div>
            {uploadingProductImages && (
              <div className="space-y-1">
                <ProgressBar progress={productImagesUploadProgress} showLabel={false} />
                <p className="text-xs text-muted-foreground">
                  Uploading product image files... {productImagesUploadProgress}%
                </p>
              </div>
            )}
            <div className="space-y-2">
              {imageUrls.map((url, index) => (
                <div
                  key={index}
                  className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2"
                >
                  {/* Inline thumbnail */}
                  <div className="size-10 shrink-0 rounded-md overflow-hidden border border-border bg-muted flex items-center justify-center">
                    {url ? (
                      <img
                        src={url}
                        alt={`Preview ${index + 1}`}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <span className="text-[10px] text-muted-foreground">No img</span>
                    )}
                  </div>

                  {/* Label */}
                  <span className="text-xs font-medium text-muted-foreground w-[72px] shrink-0">
                    {index === 0 ? "Primary" : `Image ${index + 1}`}
                  </span>

                  {/* URL input */}
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => handleImageUrlChange(index, e.target.value)}
                    className="flex-1 min-w-0 px-3 py-1.5 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                    placeholder="https://example.com/image.jpg"
                    readOnly={fieldsDisabled}
                  />

                  {/* Actions */}
                  {!fieldsDisabled && (
                    <div className="flex items-center gap-1 shrink-0">
                      {index > 0 && url.trim() && (
                        <button
                          type="button"
                          onClick={() => setPrimaryImage(index)}
                          className="px-2 py-1 text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded transition-colors"
                        >
                          Set Primary
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImageUrl(index)}
                        className="px-2 py-1 text-xs text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded transition-colors"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
            </div>
          </div>

          {/* 3D Preview */}
          <div className={`rounded-xl border-2 transition-colors ${formData.customizationSupports3d ? "border-blue-400 dark:border-blue-600 bg-blue-50/40 dark:bg-blue-950/20" : "border-border/60 bg-muted/20"}`}>
            {/* Header row */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/40">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">3D Preview</span>
                <span className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${formData.customizationSupports3d ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300" : "bg-muted text-muted-foreground"}`}>
                  {formData.customizationSupports3d ? "Enabled" : "Optional"}
                </span>
              </div>
              {/* Toggle switch */}
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    isCustomizable: !prev.customizationSupports3d ? true : prev.isCustomizable,
                    customizationSupports3d: !prev.customizationSupports3d,
                    customization3dModelUrl: !prev.customizationSupports3d
                      ? (prev.customization3dModelUrl || "")
                      : "",
                  }))
                }
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${formData.customizationSupports3d ? "bg-blue-500" : "bg-muted-foreground/30"}`}
                title={formData.customizationSupports3d ? "Disable 3D preview" : "Enable 3D preview"}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${formData.customizationSupports3d ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>

            {/* URL section — always visible, dimmed when disabled */}
            <div className={`p-4 space-y-3 transition-opacity ${formData.customizationSupports3d ? "opacity-100" : "opacity-40 pointer-events-none"}`}>
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-foreground">
                  3D Model URL
                </label>
                {!isReadOnly && formData.customizationSupports3d && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-1.5 text-xs hover:bg-muted transition-colors">
                    {uploadingProductModel ? "Uploading..." : "Upload .glb / .gltf"}
                    <input
                      type="file"
                      accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
                      className="hidden"
                      disabled={uploadingProductModel}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadProductModel(file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
                {uploadingProductModel && (
                  <ProgressBar progress={modelUploadProgress} className="mt-2" />
                )}
              </div>
              <input
                type="url"
                value={formData.customization3dModelUrl || ""}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, customization3dModelUrl: e.target.value }))
                }
                className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                readOnly={isReadOnly || !formData.customizationSupports3d}
                placeholder="https://.../model.glb"
              />
              <p className="text-xs text-muted-foreground">
                Upload a model file or paste a direct URL used by the custom editor.
              </p>
            </div>
          </div>

          {/* Customizable Pictures */}
          <div className="rounded-xl border-2 border-border/60 bg-muted/20">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/40">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">Customizable Pictures</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                  {customizableImages.length} image{customizableImages.length !== 1 ? "s" : ""}
                </span>
              </div>
              {!isReadOnly && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-1.5 text-xs hover:bg-muted transition-colors">
                  {uploadingCustomizableImages ? "Uploading..." : "Upload Images"}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    disabled={uploadingCustomizableImages}
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        void handleUploadCustomizableImages(e.target.files);
                      }
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
            {uploadingCustomizableImages && (
              <div className="px-4 pt-0 pb-2">
                <ProgressBar progress={customizableImagesUploadProgress} showLabel={false} />
                <p className="text-xs text-muted-foreground text-center mt-1">
                  Uploading customizable images... {customizableImagesUploadProgress}%
                </p>
              </div>
            )}
            <div className="p-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                These images will be displayed on the Design Your Own editor canvas as product items (e.g. utensils alongside a chopping board).
              </p>
              {customizableImages.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {customizableImages.map((url, index) => (
                    <div key={index} className="relative group">
                      <img
                        src={url}
                        alt={`Customizable ${index + 1}`}
                        className="w-full h-24 object-cover rounded-lg border border-border"
                      />
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomizableImage(index)}
                          className="absolute top-1.5 right-1.5 size-6 rounded-full bg-white/90 dark:bg-zinc-900/90 text-red-500 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                          title="Remove image"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 border-2 border-dashed border-border rounded-lg">
                  <ImageIcon className="h-8 w-8 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">No customizable images yet</p>
                </div>
              )}
            </div>
          </div>

          {/* Variant Attribute Definition Section - Only show in edit mode */}
          {showLegacyVariantSections && mode === "edit" && product && (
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
          {showLegacyVariantSections && (mode === "edit" || mode === "view") && product && (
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
                    disabled={savingVariant || variantAttributes.filter(a => a.name && a.values.length > 0).length === 0}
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
                    {mode === "edit" && variantAttributes.filter(a => a.name && a.values.length > 0).length > 0 && (
                      <span className="block mt-2">
                        Click the button below to add your first variant.
                      </span>
                    )}
                  </div>
                  {mode === "edit" && variantAttributes.filter(a => a.name && a.values.length > 0).length > 0 && (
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
                  {variantAttributes.filter(a => a.name && a.values.length > 0).length === 0 && mode === "edit" && (
                    <p className="text-xs text-muted-foreground bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-3">
                      ⚠️ No variant attributes defined. Define attributes above (e.g., Color, Size) before adding variants.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Variants List */}
                  <div className="space-y-2">
                    <div className="max-h-96 overflow-y-auto space-y-2">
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
                                {variantAttributes.filter(a => a.name && a.values.length > 0).map((attr) => (
                                  <div key={attr.name}>
                                    <label className="block text-xs font-medium text-muted-foreground mb-1">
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
                                      className="w-full px-2 py-1.5 text-xs border border-input rounded bg-background"
                                      disabled={savingVariant}
                                    >
                                      {attr.values.map((value) => (
                                        <option key={value} value={value}>
                                          {value}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ))}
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
                                    onWheel={(e) => e.currentTarget.blur()}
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
                                    Price Adjustment (₱)
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    onWheel={(e) => e.currentTarget.blur()}
                                    value={editVariantData.price_adjustment ?? 0}
                                    onChange={(e) =>
                                      setEditVariantData((prev) => ({
                                        ...prev,
                                        price_adjustment: parseFloat(e.target.value) || 0,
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
                                    {Object.entries(variant.attributes).map(
                                      ([key, value]) => (
                                        <span
                                          key={key}
                                          className="text-xs bg-background px-2 py-0.5 rounded border border-border"
                                        >
                                          {key}: <span className="font-medium">{value}</span>
                                        </span>
                                      )
                                    )}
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
                              <div className="grid grid-cols-2 gap-2 text-xs">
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
                                  <span className="text-muted-foreground">Price Adj:</span>{" "}
                                  <span
                                    className={`font-medium ${
                                      variant.price_adjustment > 0
                                        ? "text-green-600"
                                        : variant.price_adjustment < 0
                                          ? "text-red-600"
                                          : ""
                                    }`}
                                  >
                                    {variant.price_adjustment > 0 ? "+" : ""}₱
                                    {variant.price_adjustment.toFixed(2)}
                                  </span>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      ))}

                      {/* Add New Variant Form */}
                      {addingVariant && mode === "edit" && (
                        <div className="bg-blue-50 dark:bg-blue-950/20 rounded-lg p-3 border-2 border-blue-300 dark:border-blue-700 space-y-3">
                          <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                            Adding New Variant
                          </p>

                          {/* Attribute Dropdowns */}
                          <div className="grid grid-cols-2 gap-2">
                            {variantAttributes.filter(a => a.name && a.values.length > 0).map((attr) => (
                              <div key={attr.name}>
                                <label className="block text-xs font-medium text-muted-foreground mb-1">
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
                                  className="w-full px-2 py-1.5 text-xs border border-input rounded bg-background"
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
                                onWheel={(e) => e.currentTarget.blur()}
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
                                Price Adjustment (₱)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                onWheel={(e) => e.currentTarget.blur()}
                                value={newVariantData.price_adjustment ?? 0}
                                onChange={(e) =>
                                  setNewVariantData((prev) => ({
                                    ...prev,
                                    price_adjustment: parseFloat(e.target.value) || 0,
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
                    ₱{product.price.toFixed(2)}
                  </p>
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
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    3D Preview
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    {product.customizationSupports3d ? "Enabled" : "Disabled"}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    3D Model URL
                  </p>
                  <p className="text-sm font-semibold text-foreground break-all">
                    {product.customization3dModelUrl || "--"}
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

      {/* Changes Confirmation Modal */}
      {changesConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-sm mx-4 p-6 space-y-5">
            <h3 className="text-base font-semibold text-foreground">Confirm Changes</h3>
            <p className="text-sm text-muted-foreground">
              Are you sure you want to save the following changes for{" "}
              <span className="font-medium text-foreground">{formData.name}</span>?
            </p>
            <div className="space-y-3">
              {changesConfirm.stock && (
                <div className="flex items-center justify-center gap-4 bg-muted/50 rounded-xl px-5 py-3">
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Stock</p>
                    <p className="text-xl font-bold text-foreground">{changesConfirm.stock.old}</p>
                  </div>
                  <div className="text-muted-foreground text-lg font-light">→</div>
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">New Stock</p>
                    <p className={`text-xl font-bold ${changesConfirm.stock.new > changesConfirm.stock.old ? "text-green-600" : "text-red-500"}`}>
                      {changesConfirm.stock.new}
                    </p>
                  </div>
                </div>
              )}
              {changesConfirm.price && (
                <div className="flex items-center justify-center gap-4 bg-muted/50 rounded-xl px-5 py-3">
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Price</p>
                    <p className="text-xl font-bold text-foreground">₱{changesConfirm.price.old.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                  </div>
                  <div className="text-muted-foreground text-lg font-light">→</div>
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">New Price</p>
                    <p className={`text-xl font-bold ${changesConfirm.price.new > changesConfirm.price.old ? "text-green-600" : "text-red-500"}`}>
                      ₱{changesConfirm.price.new.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setChangesConfirm(null)}
                className="flex-1 px-4 py-2 border border-input rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const data = changesConfirm.data;
                  setChangesConfirm(null);
                  try {
                    await onSave(data);
                  } catch {
                    addToast("Failed to save product changes", "error");
                  }
                }}
                className="flex-1 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
