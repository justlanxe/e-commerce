import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, X, Heart, ZoomIn, ZoomOut } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import { useWishlist } from "../context/WishlistContext";
import { apiService } from "../services/api";
import type { Product } from "../services/api";
import ProductPrice from "./ProductPrice";

interface SavedDesignSummary {
  id: number;
  name: string;
  thumbnail_url: string;
  updated_at: string;
  design_payload?: any;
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
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [imageScale, setImageScale] = useState(1);

  const { addToCart, cartItems } = useCart();
  const { addToast } = useToast();
  const { user } = useAuth();
  const { wishlistItems, addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();
  const navigate = useNavigate();

  const product = fullProduct ?? listProduct;

  useEffect(() => {
    if (!listProduct) {
      setFullProduct(null);
      setSelectedAttributes({});
      setQuantity(1);
      setSelectedImageIndex(0);
      return;
    }
    setLoadingProduct(true);
    setSelectedDesignType("default");
    setSavedDesigns([]);
    setSelectedDesignId(null);
    setSavedDesignsError(null);
    setSelectedImageIndex(0);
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
              design_payload: item.design_payload,
            }))
            .filter((d) => d.id > 0),
        );
      })
      .catch(() => setSavedDesignsError("Could not load your saved designs."))
      .finally(() => setLoadingSavedDesigns(false));
  }, [selectedDesignType, product?.id, user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      if (tagName === "input" || tagName === "textarea" || target?.closest("[contenteditable='true']")) {
        return;
      }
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
  const displayOriginalPrice = selectedVariant
    ? selectedVariant.original_price ?? null
    : product?.isOnSale
      ? product?.originalPrice ?? null
      : null;
  const totalStock = selectedVariant?.stock_quantity ?? product?.totalStock;
  const allowPreorder = product?.allowPreorder || false;
  const isOutOfStock = typeof totalStock === "number" && totalStock <= 0;
  
  const cartQty = cartItems
    .filter(
      (item) =>
        !item.isPersonalized &&
        item.productId === parseInt(product?.id || "0"),
    )
    .reduce((sum, item) => sum + item.quantity, 0);
    
  const maxAddable = (allowPreorder || isOutOfStock)
    ? Math.max(0, 999 - cartQty)
    : (typeof totalStock === "number" ? Math.max(0, totalStock - cartQty) : 99);

  const isYourDesignsMode = product?.isCustomizable && selectedDesignType === "your-designs";
  const selectedDesign = savedDesigns.find((d) => d.id === selectedDesignId) ?? null;

  // Same rule as the product page: a percentage voucher scales to any variant,
  // a fixed amount was computed by the server against the base price so it is
  // dropped once a variant is chosen.
  const voucherType = product?.voucherDiscountType;
  const voucherValue = product?.voucherValue;
  const displayAfterVoucherPrice = (() => {
    if (voucherType == null || voucherValue == null || voucherValue <= 0) return null;
    if (voucherType === "fixed") {
      if (selectedVariant) return null;
      return Math.max(displayPrice - voucherValue, 0);
    }
    return Math.max(displayPrice - displayPrice * (voucherValue / 100), 0);
  })();
  // What a unit actually costs once every reduction is applied — the running
  // total below must agree with the headline price.
  const effectiveUnitPrice = displayAfterVoucherPrice ?? displayPrice;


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
      const basePrice = selectedVariant?.price ?? product.price;
      await addToCart({
        id: product.id,
        productId: parseInt(product.id),
        variantId: selectedVariant?.id,
        name: product.name,
        price: basePrice,
        quantity,
        variant: variantParts.length > 0 ? variantParts.join(" - ") : undefined,
        image: isYourDesignsMode && selectedDesign ? selectedDesign.thumbnail_url || product.image : product.image,
        isAvailable: product.inStock,
        availableStock: selectedVariant?.stock_quantity ?? product.totalStock,
        isPreorder: isOutOfStock,
        isPersonalized: Boolean(isYourDesignsMode && selectedDesign),
        designName: isYourDesignsMode && selectedDesign ? selectedDesign.name : undefined,
        designPreviewUrl: isYourDesignsMode && selectedDesign ? selectedDesign.thumbnail_url : undefined,
        designPayload: isYourDesignsMode && selectedDesign ? selectedDesign.design_payload : undefined,
      });
      addToast("Added to cart!", "success", 3000, "Your item is ready for checkout.");
    } catch {
      addToast("Failed to add to cart", "error", 3000, "Please try again or refresh the page.");
    } finally {
      setIsAdding(false);
    }
  };

  const handleBuyNow = async () => {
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
      const basePrice = selectedVariant?.price ?? product.price;
      await addToCart({
        id: product.id,
        productId: parseInt(product.id),
        variantId: selectedVariant?.id,
        name: product.name,
        price: basePrice,
        quantity,
        variant: variantParts.length > 0 ? variantParts.join(" - ") : undefined,
        image: isYourDesignsMode && selectedDesign ? selectedDesign.thumbnail_url || product.image : product.image,
        isAvailable: product.inStock,
        availableStock: selectedVariant?.stock_quantity ?? product.totalStock,
        isPreorder: isOutOfStock,
        isPersonalized: Boolean(isYourDesignsMode && selectedDesign),
        designName: isYourDesignsMode && selectedDesign ? selectedDesign.name : undefined,
        designPreviewUrl: isYourDesignsMode && selectedDesign ? selectedDesign.thumbnail_url : undefined,
        designPayload: isYourDesignsMode && selectedDesign ? selectedDesign.design_payload : undefined,
      });
      addToast("Added to cart!", "success", 3000, "Proceeding to checkout.");
      onClose();
      navigate("/checkout");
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
          : isOutOfStock
            ? "Pre-order"
            : "Add to Cart";

  return (
    <div className="fixed inset-0 z-[110] flex items-end lg:items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Sheet (mobile) / Dialog (desktop) */}
      <div className="relative bg-background rounded-t-2xl lg:rounded-2xl w-full lg:max-w-[900px] lg:mx-4 max-h-[85vh] flex flex-col overflow-hidden shadow-2xl animate-quick-add-modal lg:border lg:border-foreground/20">
        
        {/* Close button (Absolute) - Desktop Only */}
        <button
          onClick={onClose}
          className="hidden lg:flex absolute top-4 right-4 z-10 size-9 items-center justify-center rounded-full bg-background/80 backdrop-blur-sm border border-foreground/20 hover:bg-muted transition-colors flex-shrink-0"
          aria-label="Close"
        >
          <X className="size-5" />
        </button>

        {/* Header — image + price + close - Mobile Only */}
        <div className="flex lg:hidden items-center gap-3 px-4 py-4 border-b border-border flex-shrink-0">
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
            <h2 className="text-sm font-medium text-muted-foreground truncate">{product?.name || "Select Options"}</h2>
            <p className="text-2xl font-bold text-primary">
              ₱{Number(effectiveUnitPrice * quantity).toFixed(2)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="size-9 flex items-center justify-center rounded-full hover:bg-muted transition-colors flex-shrink-0"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Two-column layout for desktop (Single column on mobile) */}
        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
          
          {/* Left column: Image gallery + description + price - Desktop Only */}
          <div className="hidden lg:flex lg:w-1/2 flex-col border-r border-foreground/20">
            {/* Main image */}
            <div className="flex-1 min-h-0 w-full bg-muted relative border-b border-foreground/20 overflow-hidden group">
              <div 
                className="w-full h-full transition-transform duration-300 ease-out" 
                style={{ transform: `scale(${imageScale})` }}
              >
                {isYourDesignsMode && selectedDesign ? (
                  <img
                    src={selectedDesign.thumbnail_url || product?.image}
                    alt={selectedDesign.name}
                    className="w-full h-full object-contain p-4"
                  />
                ) : product?.image ? (
                  <img
                    src={product?.images && product.images.length > 0 ? product.images[selectedImageIndex] : product.image}
                    alt={product.name}
                    className="w-full h-full object-contain p-4"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <span className="text-2xl font-black text-primary/30">
                      {product?.name?.charAt(0)}
                    </span>
                  </div>
                )}
              </div>
              
              {/* Zoom Controls */}
              <div className="absolute bottom-4 right-4 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity bg-background/80 backdrop-blur border border-border p-1.5 rounded-xl shadow-sm">
                <button
                  onClick={() => setImageScale(s => Math.min(s + 0.5, 3))}
                  className="size-8 flex items-center justify-center rounded-lg hover:bg-muted text-foreground transition-colors"
                  aria-label="Zoom In"
                >
                  <ZoomIn className="size-4" />
                </button>
                <button
                  onClick={() => setImageScale(s => Math.max(s - 0.5, 1))}
                  className="size-8 flex items-center justify-center rounded-lg hover:bg-muted text-foreground transition-colors"
                  aria-label="Zoom Out"
                  disabled={imageScale <= 1}
                >
                  <ZoomOut className={`size-4 ${imageScale <= 1 ? 'opacity-50' : ''}`} />
                </button>
              </div>
            </div>
            {/* Image thumbnails */}
            <div className="flex gap-2 p-4 overflow-x-auto border-t border-foreground/20 scrollbar-hide">
              {product?.images && product.images.length > 0 ? (
                product.images.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedImageIndex(idx)}
                    className={`flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border transition-all ${
                      selectedImageIndex === idx
                        ? "border-primary ring-2 ring-primary ring-inset"
                        : "border-foreground/30 hover:border-primary/60"
                    }`}
                  >
                    <img
                      src={img}
                      alt={`${product.name} ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))
              ) : (
                // Gray placeholders when no images
                <>
                  <div className="flex-shrink-0 w-16 h-16 rounded-lg bg-muted border border-foreground/30" />
                  <div className="flex-shrink-0 w-16 h-16 rounded-lg bg-muted border border-foreground/30" />
                  <div className="flex-shrink-0 w-16 h-16 rounded-lg bg-muted border border-foreground/30" />
                  <div className="flex-shrink-0 w-16 h-16 rounded-lg bg-muted border border-foreground/30" />
                </>
              )}
            </div>
          </div>

          {/* Right column: Variant selectors, purchase options, quantity */}
          <div className="w-full lg:w-1/2 flex flex-col">
            <div className="flex-1 overflow-y-auto px-4 py-5 lg:px-6 lg:py-6 space-y-5 scrollbar-hide">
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
              {/* Desktop heading — mobile has its own compact header. */}
              <div className="hidden lg:block space-y-2 pr-12">
                <h2 className="text-xl font-bold leading-snug text-foreground">{product?.name}</h2>
                <ProductPrice
                  price={displayPrice}
                  originalPrice={
                    displayOriginalPrice != null
                      ? displayOriginalPrice
                      : null
                  }
                  afterVoucherPrice={displayAfterVoucherPrice}
                  voucherDiscountType={displayAfterVoucherPrice != null ? voucherType : null}
                  voucherValue={displayAfterVoucherPrice != null ? voucherValue : null}
                  size="lg"
                />
                {product?.description && (
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {product.description}
                  </p>
                )}
              </div>

              {/* Product Info Card - Desktop Only */}
              <div className="hidden lg:block rounded-xl border border-border bg-muted/30 p-4 space-y-3">
                {/* Stock status */}
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-muted-foreground">Availability</span>
                  {isOutOfStock ? (
                    <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                      Pre-order Available
                    </span>
                  ) : allowPreorder ? (
                    <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                      Pre-order
                    </span>
                  ) : typeof totalStock === 'number' && totalStock <= 5 ? (
                    <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">
                      Low Stock ({totalStock} left)
                    </span>
                  ) : (
                    <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                      In Stock
                    </span>
                  )}
                </div>

                {/* Category */}
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-muted-foreground">Category</span>
                  <span className="font-semibold text-foreground">
                    {product?.category ? product.category.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ') : 'N/A'}
                  </span>
                </div>

                {/* Shipping info */}
                <div className="pt-3 border-t border-foreground/15">
                  <p className="text-xs font-bold text-foreground mb-3 uppercase tracking-wide">Shipping Information</p>
                  <div className="space-y-2">
                    <div className="flex items-start gap-3">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 flex-shrink-0" />
                      <p className="text-xs text-muted-foreground">
                        Free shipping on orders over ₱1,000
                      </p>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 flex-shrink-0" />
                      <p className="text-xs text-muted-foreground">
                        Standard delivery: 3-5 business days
                      </p>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 flex-shrink-0" />
                      <p className="text-xs text-muted-foreground">
                        Express delivery available
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Variant selectors */}
              {hasVariantAttributes && (
                <div className="space-y-4">
                  {attributeDefinitions.map((attr) => {
                    const isColor =
                      attr.name.trim().toLowerCase() === "color";
                    return (
                      <div key={attr.name}>
                        <p className="font-bold text-foreground text-sm mb-3 uppercase tracking-wide">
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
                                className={`px-5 py-2.5 rounded-lg border font-semibold text-sm transition-all duration-200 ${
                                  selectedAttributes[attr.name] === value
                                    ? "bg-primary text-primary-foreground border-primary shadow-md"
                                    : "border-foreground/30 text-foreground hover:border-primary hover:bg-primary/5"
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
                <div className="space-y-4">
                  <p className="font-bold text-foreground text-sm uppercase tracking-wide">Purchase Option</p>
                  <div className="border-b border-foreground/20 flex items-center gap-8">
                    <button
                      onClick={() => setSelectedDesignType("default")}
                      className={`pb-3 text-sm font-bold transition-all ${
                        selectedDesignType === "default"
                          ? "text-foreground border-b-2 border-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Default
                    </button>
                    <button
                      onClick={() => setSelectedDesignType("your-designs")}
                      className={`pb-3 text-sm font-bold transition-all ${
                        selectedDesignType === "your-designs"
                          ? "text-foreground border-b-2 border-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Your Designs
                    </button>
                  </div>

                  {/* Default option — the plain product. Rendered as a tile on
                      the same grid as the saved designs so switching tabs does
                      not change the panel height. */}
                  {selectedDesignType === "default" && (
                    <div className="grid grid-cols-4 gap-3">
                      <div className="relative aspect-square overflow-hidden rounded-lg border-2 border-primary ring-2 ring-primary ring-inset bg-muted">
                        {product?.image ? (
                          <img
                            src={product.image}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <span className="text-xl font-black text-primary/30">
                              {product?.name?.charAt(0)}
                            </span>
                          </div>
                        )}
                        <span className="absolute inset-x-0 bottom-0 bg-primary/90 py-0.5 text-center text-[10px] font-bold uppercase tracking-wide text-primary-foreground">
                          Default
                        </span>
                      </div>
                    </div>
                  )}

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
                          className="relative aspect-square rounded-lg border border-dashed border-foreground/30 flex items-center justify-center hover:border-primary hover:bg-primary/5 transition-all"
                        >
                          <Plus className="w-6 h-6 text-primary/60" />
                        </Link>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-3 max-h-[200px] overflow-y-auto scrollbar-hide">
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
                          className="relative aspect-square rounded-lg border border-dashed border-foreground/30 flex items-center justify-center hover:border-primary hover:bg-primary/5 transition-all"
                        >
                          <Plus className="w-5 h-5 text-primary/60" />
                        </Link>
                      </div>
                    )
                  )}
                </div>
              )}
              
              {/* Quantity - Mobile Only */}
              <div className="lg:hidden space-y-3 pt-4">
                <p className="font-semibold text-foreground text-sm">Quantity</p>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={quantity <= 1}
                    className="size-10 shrink-0 flex items-center justify-center rounded-full border border-border text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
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
                    className="w-16 text-center text-lg font-bold py-2 rounded-full border border-border bg-transparent text-foreground focus:outline-none focus:ring-2 focus:ring-primary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button
                    onClick={() => {
                      if (quantity < maxAddable) setQuantity(quantity + 1);
                    }}
                    disabled={quantity >= maxAddable}
                    className="size-10 shrink-0 flex items-center justify-center rounded-full border border-border text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    +
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Buttons footer - Mobile Only */}
        <div className="flex lg:hidden px-4 py-4 pb-8 border-t border-border flex-shrink-0 bg-background">
          <button
            onClick={() => void handleConfirm()}
            disabled={isAdding || loadingProduct}
            className="w-full h-14 rounded-full bg-primary text-primary-foreground font-bold text-base transition-all hover:brightness-95 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {buttonLabel}
          </button>
        </div>

        {/* Sticky footer with quantity, total price, and buttons - Desktop Only */}
        <div className="hidden lg:block px-4 py-4 pb-4 border-t border-foreground/20 flex-shrink-0 bg-background">
          {/* Quantity and Total Price */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                disabled={quantity <= 1}
                className="size-10 flex items-center justify-center rounded-full border border-foreground/30 text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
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
                className="w-16 text-center text-lg font-bold py-2 rounded-full border border-foreground/30 bg-transparent text-foreground focus:outline-none focus:ring-2 focus:ring-primary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance:none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                onClick={() => {
                  if (quantity < maxAddable) setQuantity(quantity + 1);
                }}
                disabled={quantity >= maxAddable}
                className="size-10 flex items-center justify-center rounded-full border border-foreground/30 text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                +
              </button>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="text-xl font-bold text-primary">
                ₱{Number(effectiveUnitPrice * quantity).toFixed(2)}
              </p>
            </div>
          </div>

          {/* Separator */}
          <div className="border-t border-foreground/20 my-2" />

          {/* Buttons */}
          <div className="flex gap-3">
            {isOutOfStock ? (
              <>
                <button
                  onClick={() => void handleConfirm()}
                  disabled={isAdding || loadingProduct}
                  className="flex-1 h-14 rounded-full bg-primary text-primary-foreground font-bold text-base transition-all hover:brightness-95 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  Pre-order
                </button>
                <button
                  onClick={async () => {
                    if (!product) return;
                    const productId = parseInt(product.id);
                    if (isInWishlist(productId)) {
                      const item = wishlistItems.find(item => item.product_id === productId);
                      if (item) {
                        await removeFromWishlist(item.id);
                        addToast("Removed from wishlist", "info");
                      }
                    } else {
                      await addToWishlist(productId, {
                        product_name: product.name,
                        product_image: product.image,
                        product_price: product.price,
                      });
                      addToast("Added to wishlist", "success");
                    }
                  }}
                  className="size-14 rounded-full border border-foreground/30 text-foreground transition-all hover:border-primary hover:bg-primary/5 flex items-center justify-center flex-shrink-0"
                  aria-label={isInWishlist(parseInt(product?.id || '0')) ? 'Remove from Wishlist' : 'Add to Wishlist'}
                >
                  <Heart className={`size-5 ${isInWishlist(parseInt(product?.id || '0')) ? 'fill-red-500 text-red-500' : ''}`} />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => void handleBuyNow()}
                  disabled={isAdding || loadingProduct}
                  className="flex-1 h-14 rounded-full bg-primary text-primary-foreground font-bold text-base transition-all hover:brightness-95 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  Buy Now
                </button>
                <button
                  onClick={() => void handleConfirm()}
                  disabled={isAdding || loadingProduct}
                  className="flex-1 h-14 rounded-full border-2 border-primary text-primary font-bold text-base transition-all hover:bg-primary/10 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  Add to Cart
                </button>
                <button
                  onClick={async () => {
                    if (!product) return;
                    const productId = parseInt(product.id);
                    if (isInWishlist(productId)) {
                      const item = wishlistItems.find(item => item.product_id === productId);
                      if (item) {
                        await removeFromWishlist(item.id);
                        addToast("Removed from wishlist", "info");
                      }
                    } else {
                      await addToWishlist(productId, {
                        product_name: product.name,
                        product_image: product.image,
                        product_price: product.price,
                      });
                      addToast("Added to wishlist", "success");
                    }
                  }}
                  className="size-14 rounded-full border border-foreground/30 text-foreground transition-all hover:border-primary hover:bg-primary/5 flex items-center justify-center flex-shrink-0"
                  aria-label={isInWishlist(parseInt(product?.id || '0')) ? 'Remove from Wishlist' : 'Add to Wishlist'}
                >
                  <Heart className={`size-5 ${isInWishlist(parseInt(product?.id || '0')) ? 'fill-red-500 text-red-500' : ''}`} />
                </button>
              </>
            )}
          </div>
        </div>
        </div>
        </div>
      </div>
    </div>
  );
}
