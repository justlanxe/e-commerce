import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { Plus, X } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { apiService } from "../services/api";
import type { Product } from "../services/api";

interface SavedDesignSummary {
  id: number;
  name: string;
  thumbnail_url: string;
  updated_at: string;
}

// ── helpers (mirrored from Product.tsx) ──────────────────────────

const inferAttributeDefinitions = (
  product: Product | null,
): Array<{ name: string; values: string[] }> => {
  if (!product) return [];
  if (product.variantAttributes && product.variantAttributes.length > 0) {
    return product.variantAttributes
      .map((attr) => ({
        name: String(attr.name || "").trim(),
        values: Array.from(
          new Set((attr.values || []).map((v) => String(v).trim())),
        ).filter(Boolean),
      }))
      .filter((attr) => attr.name);
  }
  const map = new Map<string, Set<string>>();
  (product.variants || []).forEach((variant) => {
    Object.entries(variant.attributes || {}).forEach(([key, value]) => {
      if (!key) return;
      if (!map.has(key)) map.set(key, new Set<string>());
      if (value) map.get(key)?.add(value);
    });
  });
  return Array.from(map.entries()).map(([name, values]) => ({
    name: String(name).trim(),
    values: Array.from(values).map((v) => String(v).trim()),
  }));
};

const NAMED_COLORS: Record<string, string> = {
  black: "#111111", white: "#ffffff", blue: "#3b82f6", navy: "#1e3a8a",
  red: "#ef4444", green: "#22c55e", yellow: "#eab308", pink: "#ec4899",
  gray: "#6b7280", grey: "#6b7280", brown: "#8b5a2b", maroon: "#7f1d1d",
  beige: "#d6c7a1", tan: "#d2b48c", natural: "#e9d5a1", orange: "#f97316",
  purple: "#7c3aed", violet: "#7c3aed", teal: "#0d9488", cyan: "#06b6d4",
};

const resolveColorSwatchStyle = (rawValue: string) => {
  const normalized = rawValue.trim().toLowerCase();
  const color = NAMED_COLORS[normalized] ?? rawValue;
  const isLight =
    normalized === "white" || normalized === "beige" ||
    normalized === "natural" || normalized === "tan";
  return {
    backgroundColor: color,
    borderColor: isLight ? "#d1d5db" : color,
  };
};

// ── component ────────────────────────────────────────────────────

interface QuickAddSheetProps {
  product: Product | null;
  onClose: () => void;
}

export default function QuickAddSheet({ product: listProduct, onClose }: QuickAddSheetProps) {
  const [fullProduct, setFullProduct] = useState<Product | null>(null);
  const [loadingProduct, setLoadingProduct] = useState(false);
  const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [selectedDesignType, setSelectedDesignType] = useState<"default" | "your-designs">("default");
  const [savedDesigns, setSavedDesigns] = useState<SavedDesignSummary[]>([]);
  const [loadingSavedDesigns, setLoadingSavedDesigns] = useState(false);
  const [savedDesignsError, setSavedDesignsError] = useState<string | null>(null);
  const [selectedDesignId, setSelectedDesignId] = useState<number | null>(null);

  const { addToCart, cartItems } = useCart();
  const { addToast } = useToast();
  const { user } = useAuth();

  const product = fullProduct ?? listProduct;

  useEffect(() => {
    if (!listProduct) {
      setFullProduct(null);
      setSelectedAttributes({});
      setQuantity(1);
      return;
    }
    setLoadingProduct(true);
    setSelectedDesignType("default");
    setSavedDesigns([]);
    setSelectedDesignId(null);
    setSavedDesignsError(null);
    apiService
      .getProductById(listProduct.id)
      .then(setFullProduct)
      .catch(() => setFullProduct(listProduct))
      .finally(() => setLoadingProduct(false));
  }, [listProduct?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  useEffect(() => {
    setImageScale(1);
  }, [selectedImageIndex, selectedDesignId, listProduct?.id]);

  const handleDeleteDesign = async (e: React.MouseEvent, designId: number) => {
    e.stopPropagation();
    e.preventDefault();

    try {
      await apiService.designs.delete(designId);
      setSavedDesigns((prev) => prev.filter((d) => d.id !== designId));
      if (selectedDesignId === designId) setSelectedDesignId(null);
      addToast("Design deleted.", "success");
    } catch (error) {
      console.error("Failed to delete design:", error);
      addToast("Failed to delete design.", "error");
    }
  };
  useEffect(() => {
    if (selectedDesignType !== "your-designs" || !product?.id) return;
    if (!user) {
      setSavedDesignsError("Log in to view your saved designs.");
      setSavedDesigns([]);
      return;
    }
    setLoadingSavedDesigns(true);
    setSavedDesignsError(null);
    const productIdNum = Number(product.id);
    apiService.designs
      .list({ page_size: 50, product: productIdNum })
      .then((res) => {
        const raw: Record<string, unknown>[] = Array.isArray(res?.results)
          ? res.results
          : Array.isArray(res)
            ? res
            : [];
        setSavedDesigns(
          raw
            .filter((item) => Number(item.product) === productIdNum)
            .map((item) => ({
              id: Number(item.id) || 0,
              name: typeof item.name === "string" ? item.name : "Untitled",
              thumbnail_url: typeof item.thumbnail_url === "string" ? item.thumbnail_url : "",
              updated_at: typeof item.updated_at === "string" ? item.updated_at : new Date().toISOString(),
            }))
            .filter((d) => d.id > 0),
        );
      })
      .catch(() => setSavedDesignsError("Could not load your saved designs."))
      .finally(() => setLoadingSavedDesigns(false));
  }, [selectedDesignType, product?.id, user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const attributeDefinitions = inferAttributeDefinitions(product);
  const hasVariantAttributes = attributeDefinitions.length > 0;
  const hasCompleteSelection = hasVariantAttributes
    ? attributeDefinitions.every((attr) => Boolean(selectedAttributes[attr.name]))
    : true;

  const isAttributeValueSelectable = useCallback(
    (attributeName: string, value: string) => {
      if (!product?.variants || product.variants.length === 0) return true;
      return product.variants.some((variant) => {
        if (!variant.is_available || variant.stock_quantity <= 0) return false;
        if ((variant.attributes || {})[attributeName] !== value) return false;
        return attributeDefinitions.every((attr) => {
          if (attr.name === attributeName) return true;
          const sel = selectedAttributes[attr.name];
          if (!sel) return true;
          return (variant.attributes || {})[attr.name] === sel;
        });
      });
    },
    [product, attributeDefinitions, selectedAttributes],
  );

  const matchingVariants = hasCompleteSelection
    ? (product?.variants || []).filter((v) =>
        attributeDefinitions.every(
          (attr) => (v.attributes || {})[attr.name] === selectedAttributes[attr.name],
        ),
      )
    : [];

  const selectedVariant =
    matchingVariants.find((v) => v.is_available && v.stock_quantity > 0) ||
    matchingVariants[0];

  const displayPrice = selectedVariant?.price ?? product?.price ?? 0;
  const totalStock = selectedVariant?.stock_quantity ?? product?.totalStock;
  const cartQty = cartItems
    .filter(
      (item) =>
        !item.isPersonalized &&
        item.productId === parseInt(product?.id || "0"),
    )
    .reduce((sum, item) => sum + item.quantity, 0);
  const maxAddable =
    typeof totalStock === "number" ? Math.max(0, totalStock - cartQty) : 99;

  const isYourDesignsMode = product?.isCustomizable && selectedDesignType === "your-designs";
  const selectedDesign = savedDesigns.find((d) => d.id === selectedDesignId) ?? null;

  const handleConfirm = async () => {
    if (!product) return;
    if (hasVariantAttributes && !hasCompleteSelection) {
      addToast("Please select all options first.", "info");
      return;
    }
    if (isYourDesignsMode && savedDesigns.length > 0 && !selectedDesign) {
      addToast("Select a saved design first.", "info");
      return;
    }
    const variantParts = Object.entries(selectedAttributes).map(
      ([k, v]) => `${k}: ${v}`,
    );
    try {
      setIsAdding(true);
      await addToCart({
        id: product.id,
        productId: parseInt(product.id),
        variantId: selectedVariant?.id,
        name: product.name,
        price: selectedVariant?.price ?? product.price,
        quantity,
        variant: variantParts.length > 0 ? variantParts.join(" - ") : undefined,
        image: isYourDesignsMode && selectedDesign ? selectedDesign.thumbnail_url || product.image : product.image,
        isAvailable: product.inStock,
        availableStock: selectedVariant?.stock_quantity ?? product.totalStock,
        isPersonalized: Boolean(isYourDesignsMode && selectedDesign),
        designName: isYourDesignsMode && selectedDesign ? selectedDesign.name : undefined,
        designPreviewUrl: isYourDesignsMode && selectedDesign ? selectedDesign.thumbnail_url : undefined,
      });
      addToast("Added to cart!", "success", 3000, "Your item is ready for checkout.");
      onClose();
    } catch {
      addToast("Failed to add to cart", "error", 3000, "Please try again or refresh the page.");
    } finally {
      setIsAdding(false);
    }
  };

  if (!listProduct) return null;

  const editorUrl = `/design?category=${product?.category ?? ""}&productId=${product?.id ?? ""}&productSlug=${product?.slug ?? ""}&locked=true`;

  const buttonLabel =
    isYourDesignsMode && savedDesigns.length > 0 && !selectedDesign
      ? "Select a Design"
      : hasVariantAttributes && !hasCompleteSelection
        ? "Select Options"
        : isAdding
          ? "Adding..."
          : "Add to Cart";

  return (
    <div className="fixed inset-0 z-[110] flex items-end lg:items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Sheet (mobile) / Dialog (desktop) */}
      <div className="relative bg-background rounded-t-2xl lg:rounded-2xl w-full lg:max-w-[440px] lg:mx-4 max-h-[85vh] flex flex-col overflow-hidden shadow-2xl animate-quick-add-modal">
        {/* Header — image + price + close */}
        <div className="flex items-center gap-3 px-4 py-4 border-b border-border flex-shrink-0">
          <div className="w-20 h-20 rounded-xl overflow-hidden bg-muted flex-shrink-0 border border-border">
            {product?.image ? (
              <img
                src={product.image}
                alt={product.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <span className="text-2xl font-black text-primary/30">
                  {product?.name?.charAt(0)}
                </span>
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-2xl font-bold text-primary">
              ₱{Number(displayPrice || 0).toFixed(2)}
            </p>
            {selectedVariant && (
              <p className="text-xs text-muted-foreground mt-0.5">
                Stock: {selectedVariant.stock_quantity}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="size-9 flex items-center justify-center rounded-full hover:bg-muted transition-colors flex-shrink-0"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
          {loadingProduct ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-4 bg-muted rounded w-1/3" />
              <div className="flex gap-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-9 w-16 bg-muted rounded-full" />
                ))}
              </div>
              <div className="h-4 bg-muted rounded w-1/4 mt-4" />
              <div className="flex gap-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="size-10 bg-muted rounded-full" />
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* Variant selectors */}
              {hasVariantAttributes && (
                <div className="space-y-5">
                  {attributeDefinitions.map((attr) => {
                    const isColor =
                      attr.name.trim().toLowerCase() === "color";
                    return (
                      <div key={attr.name}>
                        <p className="font-semibold text-foreground text-sm mb-3">
                          {attr.name}
                          {selectedAttributes[attr.name] && (
                            <span className="ml-2 font-normal text-muted-foreground">
                              {selectedAttributes[attr.name]}
                            </span>
                          )}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {attr.values.map((value) => {
                            const selectable = isAttributeValueSelectable(
                              attr.name,
                              value,
                            );
                            if (isColor) {
                              const style = resolveColorSwatchStyle(value);
                              return (
                                <button
                                  key={value}
                                  onClick={() => {
                                    if (!selectable) return;
                                    setSelectedAttributes((prev) => ({
                                      ...prev,
                                      [attr.name]:
                                        prev[attr.name] === value ? "" : value,
                                    }));
                                  }}
                                  disabled={!selectable}
                                  title={value}
                                  className={`w-10 h-10 rounded-full border-2 transition-all duration-200 ${
                                    selectedAttributes[attr.name] === value
                                      ? "ring-2 ring-offset-2 ring-primary scale-110 shadow-md"
                                      : "hover:scale-110"
                                  } ${!selectable ? "opacity-35 cursor-not-allowed grayscale" : "cursor-pointer"}`}
                                  style={{
                                    backgroundColor: style.backgroundColor,
                                    borderColor: style.borderColor,
                                  }}
                                />
                              );
                            }
                            return (
                              <button
                                key={value}
                                onClick={() => {
                                  if (!selectable) return;
                                  setSelectedAttributes((prev) => ({
                                    ...prev,
                                    [attr.name]:
                                      prev[attr.name] === value ? "" : value,
                                  }));
                                }}
                                disabled={!selectable}
                                className={`px-5 py-2 rounded-full border-2 font-medium text-sm transition-all duration-200 ${
                                  selectedAttributes[attr.name] === value
                                    ? "bg-primary text-primary-foreground border-primary shadow-md"
                                    : "border-border text-foreground hover:border-primary"
                                } ${!selectable ? "opacity-45 cursor-not-allowed line-through" : ""}`}
                              >
                                {value}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Purchase Option tabs for customizable products */}
              {product?.isCustomizable && (
                <div className="space-y-3">
                  <p className="font-semibold text-foreground text-sm">Purchase Option</p>
                  <div className="border-b border-border/60 flex items-center gap-8 mb-3">
                    <button
                      onClick={() => setSelectedDesignType("default")}
                      className={`pb-3 text-sm font-semibold transition-all ${
                        selectedDesignType === "default"
                          ? "text-foreground border-b-2 border-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Default
                    </button>
                    <button
                      onClick={() => setSelectedDesignType("your-designs")}
                      className={`pb-3 text-sm font-semibold transition-all ${
                        selectedDesignType === "your-designs"
                          ? "text-foreground border-b-2 border-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Your Designs
                    </button>
                  </div>

                  {/* Saved designs grid */}
                  {selectedDesignType === "your-designs" && (
                    loadingSavedDesigns ? (
                      <div className="grid grid-cols-4 gap-3">
                        {[1,2,3,4].map((i) => (
                          <div key={i} className="aspect-square rounded-lg bg-muted animate-pulse" />
                        ))}
                      </div>
                    ) : savedDesignsError ? (
                      <div className="rounded-xl border border-amber-300/60 bg-amber-50/60 dark:bg-amber-900/20 px-4 py-3">
                        <p className="text-sm font-medium text-amber-700 dark:text-amber-300">{savedDesignsError}</p>
                      </div>
                    ) : savedDesigns.length === 0 ? (
                      <div className="grid grid-cols-4 gap-3">
                        <Link
                          to={editorUrl}
                          onClick={onClose}
                          className="relative aspect-square rounded-lg border-2 border-dashed border-primary/40 flex items-center justify-center hover:border-primary hover:bg-primary/5 transition-all"
                        >
                          <Plus className="w-6 h-6 text-primary/60" />
                        </Link>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-3 max-h-[200px] overflow-y-auto">
                        {savedDesigns.map((design) => (
                          <button
                            key={design.id}
                            onClick={() =>
                              setSelectedDesignId(
                                selectedDesignId === design.id ? null : design.id,
                              )
                            }
                            className={`relative aspect-square rounded-lg border overflow-hidden transition-all ${
                              selectedDesignId === design.id
                                ? "border-primary ring-2 ring-primary ring-inset shadow-sm"
                                : "border-border hover:border-primary/60"
                            }`}
                            title={design.name}
                          >
                            {design.thumbnail_url ? (
                              <img
                                src={design.thumbnail_url}
                                alt={design.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-muted-foreground text-[11px]">
                                No Preview
                              </div>
                            )}
                            <button onClick={(e) => handleDeleteDesign(e, design.id)} className="absolute top-0.5 right-0.5 size-5 flex items-center justify-center rounded-full bg-black/50 hover:bg-black/70 text-white transition-all z-10" title="Delete design">
                              <X className="size-3" />
                            </button>
                          </button>
                        ))}
                        <Link
                          to={editorUrl}
                          onClick={onClose}
                          className="relative aspect-square rounded-lg border-2 border-dashed border-primary/40 flex items-center justify-center hover:border-primary hover:bg-primary/5 transition-all"
                        >
                          <Plus className="w-5 h-5 text-primary/60" />
                        </Link>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Quantity */}
              <div className="space-y-3">
                <p className="font-semibold text-foreground text-sm">Quantity</p>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={quantity <= 1}
                    className="size-10 flex items-center justify-center rounded-full border-2 border-border text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    value={quantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || 1;
                      setQuantity(Math.min(Math.max(val, 1), maxAddable));
                    }}
                    min={1}
                    max={maxAddable}
                    className="w-16 text-center text-lg font-bold py-2 rounded-full border-2 border-border bg-transparent text-foreground focus:outline-none focus:ring-2 focus:ring-primary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button
                    onClick={() => {
                      if (quantity < maxAddable) setQuantity(quantity + 1);
                    }}
                    disabled={quantity >= maxAddable}
                    className="size-10 flex items-center justify-center rounded-full border-2 border-border text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    +
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Order range: 1–{maxAddable}
                </p>
              </div>
            </>
          )}
        </div>

        {/* Confirm button */}
        <div className="px-4 py-4 pb-8 lg:pb-4 border-t border-border flex-shrink-0">
          <button
            onClick={() => void handleConfirm()}
            disabled={isAdding || loadingProduct}
            className="w-full h-14 rounded-full bg-primary text-primary-foreground font-bold text-base transition-all hover:brightness-95 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
