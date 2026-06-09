import React, { useState, useEffect } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { usePageTitle } from "../hooks/usePageTitle";
import { Breadcrumb } from "../components/Breadcrumb";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import { useToast } from "../context/ToastContext";
import { apiService } from "../services/api";
import type { Product as ProductType, ReviewResponse } from "../services/api";
import { Star, MessageSquare, Heart, PenLine, Plus, X } from "lucide-react";

type DesignProductType = string;

interface SavedDesignSummary {
  id: number | string;
  name: string;
  product_type: DesignProductType;
  thumbnail_url: string;
  updated_at: string;
}

interface SavedDesignDetail extends SavedDesignSummary {
  preview_url?: string;
  design_payload?: Record<string, unknown>;
}

interface GuestDesign {
  id: string;
  name: string;
  productType: string;
  productId: number | null;
  payload: {
    source: string;
    tabs: Array<{
      productType: string;
      layers: Array<{
        text: string;
        font: string;
        fontSize: number;
        fontStyle: "normal" | "italic";
        fontWeight: "400" | "700";
        textDecoration: "none" | "underline";
        textColor: string;
        designPosition: string;
        textPosition: { x: number; y: number } | null;
        designImage: string | null;
        hasOwnDesign: boolean;
        designImageSource: "upload" | "element" | null;
        elementPresetId: string | null;
        premadeFont: string;
        imageTransform: { x: number; y: number; width: number; height: number; rotation: number } | null;
        readyMadeTemplateId: number | null;
        readyMadePayload: Record<string, unknown> | null;
        readyMadeValues: Array<Record<string, unknown>> | null;
      }>;
    }>;
    createdAt: string;
  };
  previewUrl: string;
  thumbnailUrl: string;
  createdAt: string;
}

const GUEST_DESIGNS_STORAGE_PREFIX = "guest_designs";

const getGuestDesignsStorageKey = (productId: number | null): string | null => {
  if (!productId || !Number.isFinite(productId)) return null;
  return `${GUEST_DESIGNS_STORAGE_PREFIX}:${productId}`;
};

const getGuestDesignsFromStorage = (productId: number | null): GuestDesign[] => {
  const key = getGuestDesignsStorageKey(productId);
  if (!key) return [];

  try {
    const existing = localStorage.getItem(key);
    return existing ? JSON.parse(existing) : [];
  } catch (error) {
    console.error("Failed to load guest designs from localStorage:", error);
    return [];
  }
};

const deleteGuestDesignFromStorage = (productId: number | null, designId: string): void => {
  const key = getGuestDesignsStorageKey(productId);
  if (!key) return;

  try {
    const existing = localStorage.getItem(key);
    if (!existing) return;

    const designs: GuestDesign[] = JSON.parse(existing);
    const filtered = designs.filter((d) => d.id !== designId);
    localStorage.setItem(key, JSON.stringify(filtered));
  } catch (error) {
    console.error("Failed to delete guest design from localStorage:", error);
  }
};

const resolveDesignProductType = (
  product: ProductType | null,
): DesignProductType | null => {
  if (!product) return null;

  // Only use the explicit customizationProductType set by admin.
  // If not set or not one of the supported types, no saved designs will show.
  if (
    product.customizationProductType === "chopping-board" ||
    product.customizationProductType === "knife-handle" ||
    product.customizationProductType === "mug-lid"
  ) {
    return product.customizationProductType;
  }

  return null;
};

const inferAttributeDefinitions = (
  product: ProductType | null,
): Array<{ name: string; values: string[] }> => {
  if (!product) return [];
  if (product.variantAttributes && product.variantAttributes.length > 0) {
    return product.variantAttributes
      .map((attr) => ({
        name: String(attr.name || "").trim(),
        values: Array.from(
          new Set((attr.values || []).map((value) => String(value).trim())),
        ).filter(Boolean),
      }))
      .filter((attr) => attr.name);
  }

  const map = new Map<string, Set<string>>();
  (product.variants || []).forEach((variant) => {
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
    name: String(name).trim(),
    values: Array.from(values).map((value) => String(value).trim()),
  }));
};

const resolveColorSwatchStyle = (rawValue: string) => {
  const value = String(rawValue || "").trim();
  const normalized = value.toLowerCase();

  const namedColors: Record<string, string> = {
    black: "#111111",
    white: "#ffffff",
    blue: "#3b82f6",
    navy: "#1e3a8a",
    red: "#ef4444",
    green: "#22c55e",
    yellow: "#eab308",
    pink: "#ec4899",
    gray: "#6b7280",
    grey: "#6b7280",
    brown: "#8b5a2b",
    maroon: "#7f1d1d",
    beige: "#d6c7a1",
    tan: "#d2b48c",
    natural: "#e9d5a1",
    orange: "#f97316",
    purple: "#7c3aed",
    violet: "#7c3aed",
    teal: "#0d9488",
    cyan: "#06b6d4",
  };

  const colorAliases: Record<string, string> = {
    beigh: "beige",
    beig: "beige",
    beigee: "beige",
    gry: "gray",
    grrey: "gray",
    blu: "blue",
    bleu: "blue",
    gren: "green",
    grn: "green",
    yelow: "yellow",
    purpel: "purple",
    violett: "violet",
  };

  const levenshteinDistance = (a: string, b: string) => {
    const rows = a.length + 1;
    const cols = b.length + 1;
    const dp: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));

    for (let i = 0; i < rows; i += 1) dp[i][0] = i;
    for (let j = 0; j < cols; j += 1) dp[0][j] = j;

    for (let i = 1; i < rows; i += 1) {
      for (let j = 1; j < cols; j += 1) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + cost,
        );
      }
    }

    return dp[a.length][b.length];
  };

  const resolveNamedColor = (candidate: string): string | null => {
    if (!candidate) return null;

    const direct = namedColors[candidate];
    if (direct) return direct;

    const alias = colorAliases[candidate];
    if (alias && namedColors[alias]) return namedColors[alias];

    const keys = Object.keys(namedColors);
    let closestKey = "";
    let closestDistance = Number.POSITIVE_INFINITY;

    for (const key of keys) {
      const distance = levenshteinDistance(candidate, key);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestKey = key;
      }
    }

    if (closestKey && closestDistance <= 2) {
      return namedColors[closestKey];
    }

    return null;
  };

  const cssColorPattern = /^(#([0-9a-f]{3}|[0-9a-f]{6})|rgb\(|rgba\(|hsl\(|hsla\()/i;

  let backgroundColor = "#9ca3af";
  if (cssColorPattern.test(value)) {
    backgroundColor = value;
  } else {
    const resolvedPrimary = resolveNamedColor(normalized);
    if (resolvedPrimary) {
      backgroundColor = resolvedPrimary;
    } else {
    const tokens = normalized.split(/[^a-z]+/).filter(Boolean);
      const matchedToken = tokens
        .map((token) => resolveNamedColor(token))
        .find(Boolean);
      if (matchedToken) {
        backgroundColor = matchedToken;
      }
    }
  }

  const borderColor = backgroundColor === "#ffffff" ? "#d1d5db" : backgroundColor;
  return { backgroundColor, borderColor };
};


const Product: React.FC = () => {
  const { productSlug = "" } = useParams<{ productSlug: string }>();
  const { user } = useAuth();
  const { addToCart, cartItems } = useCart();
  const { addToWishlist, removeFromWishlist, isInWishlist, wishlistItems } =
    useWishlist();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();


  const [product, setProduct] = useState<ProductType | null>(null);
  usePageTitle(product?.name || "Product");
  const [relatedProducts, setRelatedProducts] = useState<ProductType[]>([]);
  const [reviews, setReviews] = useState<ReviewResponse[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedAttributes, setSelectedAttributes] = useState<
    Record<string, string>
  >({});
  const [selectedDesignType, setSelectedDesignType] =
    useState<"default" | "your-designs">("default");
  const [savedDesigns, setSavedDesigns] = useState<SavedDesignSummary[]>([]);
  const [selectedSavedDesignId, setSelectedSavedDesignId] = useState<number | string | null>(null);
  const [selectedSavedDesign, setSelectedSavedDesign] =
    useState<SavedDesignDetail | null>(null);
  const [loadingSavedDesigns, setLoadingSavedDesigns] = useState(false);
  const [loadingSavedDesignDetail, setLoadingSavedDesignDetail] = useState(false);
  const [savedDesignsError, setSavedDesignsError] = useState<string | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedReviewImage, setSelectedReviewImage] = useState<string | null>(null);
  const [likingReviewId, setLikingReviewId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [showVariantValidationHint, setShowVariantValidationHint] =
    useState(false);
  const [showVariantSheet, setShowVariantSheet] = useState(false);
  const [sheetMode, setSheetMode] = useState<"cart" | "buynow">("cart");

  const getMinQuantity = (): number => 1;

  // Get max quantity based on stock
  const getMaxQuantity = (): number => {
    if (!product) return 1;

    const currentStock = selectedVariant ? selectedVariant.stock_quantity : (product.totalStock ?? 0);
    // Allow large range for pre-orders (when out of stock)
    if (currentStock <= 0) {
      return 999;
    }

    if (selectedVariant) {
      return Math.max(1, selectedVariant.stock_quantity);
    }

    if (typeof product?.totalStock === "number" && product.totalStock > 0) {
      return Math.max(1, product.totalStock);
    }

    return 100;
  };

  // Scroll to top when productSlug changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [productSlug]);

  // Keep quantity within valid range when product mode/selection changes.
  useEffect(() => {
    if (!product) return;

    const minQty = getMinQuantity();
    const maxQty = getMaxQuantity();
    const nextQty = Math.min(Math.max(quantity, minQty), maxQty);

    if (nextQty !== quantity) {
      setQuantity(nextQty);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAttributes, selectedDesignType, product]);

  // Reset image to first when attributes change
  useEffect(() => {
    setSelectedImageIndex(0);
    setShowVariantValidationHint(false);
  }, [selectedAttributes]);

  // Fetch product data
  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);
        const data = await apiService.getProductById(productSlug);
        setProduct(data);

        // Check if design parameter is in URL to auto-open Your Designs tab
        const designId = searchParams.get("design");
        if (designId && data.isCustomizable) {
          setSelectedDesignType("your-designs");
          setSelectedSavedDesignId(designId);
        } else {
          setSelectedDesignType("default");
        }

        // Start with no preselected variant options; user can choose if needed.
        setSelectedAttributes({});
        setShowVariantValidationHint(false);

        setQuantity(1);

        // Fetch related products (same category, exclude current product)
        try {
          const related = await apiService.getProducts({
            category: data.category,
            page_size: 5,
          });
          setRelatedProducts(
            related.filter((p) => p.id !== data.id).slice(0, 4),
          );
        } catch {
          // Fallback: get any products if category filter fails
          const allProducts = await apiService.getProducts({ page_size: 5 });
          setRelatedProducts(
            allProducts.filter((p) => p.id !== data.id).slice(0, 4),
          );
        }
      } catch (error) {
        console.error("Error fetching product:", error);
        addToast("Failed to load product.", "error");
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [productSlug, addToast, searchParams]);

  // Fetch reviews
  useEffect(() => {
    const fetchReviews = async () => {
      try {
        setReviewsLoading(true);
        const data = await apiService.reviews.getByProduct(productSlug);
        setReviews(data);
      } catch (error) {
        console.error("Error fetching reviews:", error);
      } finally {
        setReviewsLoading(false);
      }
    };

    fetchReviews();
  }, [productSlug]);

  const designProductType = resolveDesignProductType(product);

  useEffect(() => {
    const loadSavedDesigns = async () => {
      if (selectedDesignType !== "your-designs") {
        setSavedDesignsError(null);
        return;
      }

      if (!product?.id) {
        setSavedDesigns([]);
        return;
      }

      const productIdNum = Number(product.id);

      // Guest: Load from localStorage
      if (!user) {
        const guestDesigns = getGuestDesignsFromStorage(productIdNum);
        const mappedDesigns: SavedDesignSummary[] = guestDesigns.map((gd) => ({
          id: gd.id, // Keep as string UUID for guest designs
          name: gd.name,
          product_type: gd.productType as DesignProductType,
          thumbnail_url: gd.thumbnailUrl,
          updated_at: gd.createdAt,
        }));

        setSavedDesigns(mappedDesigns);
        setLoadingSavedDesigns(false);
        setSavedDesignsError(null);

        if (mappedDesigns.length === 0) {
          setSavedDesignsError("No designs saved yet. Create one in the editor!");
        }
        return;
      }

      // Authenticated: Load from backend
      setLoadingSavedDesigns(true);
      setSavedDesignsError(null);

      try {
        const response = await apiService.designs.list({
          page_size: 50,
          product: productIdNum,
        });
        const rawList = Array.isArray(response?.results)
          ? response.results
          : Array.isArray(response)
            ? response
            : [];

        const filtered: SavedDesignSummary[] = rawList
          .filter(
            (item: Record<string, unknown>) =>
              Number(item.product) === productIdNum,
          )
          .map((item: Record<string, unknown>) => ({
            id: Number(item.id) || 0,
            name: typeof item.name === "string" ? item.name : "Untitled Design",
            product_type:
              (item.product_type as DesignProductType) ||
              (designProductType ?? "chopping-board"),
            thumbnail_url:
              typeof item.thumbnail_url === "string" ? item.thumbnail_url : "",
            updated_at:
              typeof item.updated_at === "string"
                ? item.updated_at
                : new Date().toISOString(),
          }))
          .filter((item: SavedDesignSummary) => item.id !== null && item.id !== undefined && item.id !== "" && item.id !== 0);

        setSavedDesigns(filtered);

        setSelectedSavedDesignId((prevId) => {
          if (prevId && filtered.some((item) => item.id === prevId)) {
            return prevId;
          }
          setSelectedSavedDesign(null);
          return null;
        });
      } catch (error) {
        console.error("Failed to load saved designs:", error);
        setSavedDesigns([]);
        setSelectedSavedDesignId(null);
        setSelectedSavedDesign(null);
        setSavedDesignsError("Could not load your saved designs right now.");
      } finally {
        setLoadingSavedDesigns(false);
      }
    };

    loadSavedDesigns();
  }, [selectedDesignType, product?.id, designProductType, user]);

  const handleDeleteDesign = async (e: React.MouseEvent, designId: number | string) => {
    e.stopPropagation();
    e.preventDefault();

    const productIdNum = product?.id ? Number(product.id) : null;

    if (!user) {
      deleteGuestDesignFromStorage(productIdNum, String(designId));
      setSavedDesigns((prev) => prev.filter((d) => d.id !== designId));
      if (selectedSavedDesignId === designId) {
        setSelectedSavedDesignId(null);
        setSelectedSavedDesign(null);
      }
      addToast("Design deleted.", "success");
    } else {
      try {
        await apiService.designs.delete(designId);
        setSavedDesigns((prev) => prev.filter((d) => d.id !== designId));
        if (selectedSavedDesignId === designId) {
          setSelectedSavedDesignId(null);
          setSelectedSavedDesign(null);
        }
        addToast("Design deleted.", "success");
      } catch (error) {
        console.error("Failed to delete design:", error);
        addToast("Failed to delete design.", "error");
      }
    }
  };

  useEffect(() => {
    const loadSelectedDesignDetail = async () => {
      if (!selectedSavedDesignId) {
        setSelectedSavedDesign(null);
        return;
      }

      setLoadingSavedDesignDetail(true);

      // Guest: Load from localStorage
      if (!user) {
        const productIdNum = product?.id ? Number(product.id) : null;
        const guestDesigns = getGuestDesignsFromStorage(productIdNum);
        const guestDesign = guestDesigns.find((gd) => gd.id === String(selectedSavedDesignId) || gd.id === selectedSavedDesignId);

        if (guestDesign) {
          setSelectedSavedDesign({
            id: guestDesign.id, // Keep as string UUID
            name: guestDesign.name,
            product_type: guestDesign.productType as DesignProductType,
            thumbnail_url: guestDesign.thumbnailUrl,
            preview_url: guestDesign.previewUrl,
            design_payload: guestDesign.payload as Record<string, unknown>,
            updated_at: guestDesign.createdAt,
          });
        } else {
          setSelectedSavedDesign(null);
        }
        setLoadingSavedDesignDetail(false);
        return;
      }

      // Authenticated: Load from backend
      try {
        const detail = (await apiService.designs.get(
          selectedSavedDesignId,
        )) as Record<string, unknown>;

        setSelectedSavedDesign({
          id: Number(detail.id) || Number(selectedSavedDesignId) || 0,
          name: typeof detail.name === "string" ? detail.name : "Untitled Design",
          product_type:
            (detail.product_type as DesignProductType) ||
            (designProductType || "chopping-board"),
          thumbnail_url:
            typeof detail.thumbnail_url === "string" ? detail.thumbnail_url : "",
          preview_url:
            typeof detail.preview_url === "string" ? detail.preview_url : "",
          design_payload:
            detail.design_payload && typeof detail.design_payload === "object"
              ? (detail.design_payload as Record<string, unknown>)
              : {},
          updated_at:
            typeof detail.updated_at === "string"
              ? detail.updated_at
              : new Date().toISOString(),
        });
      } catch (error) {
        console.error("Failed to load selected design:", error);
        setSelectedSavedDesign(null);
        addToast("Could not load selected design details.", "error");
      } finally {
        setLoadingSavedDesignDetail(false);
      }
    };

    loadSelectedDesignDetail();
  }, [selectedSavedDesignId, addToast, designProductType, user, product?.id]);

  const isUsableImageUrl = (value: string): boolean => {
    const normalized = String(value || "").trim();
    if (!normalized) return false;
    if (normalized === "null" || normalized === "undefined") return false;
    return true;
  };

  const sanitizeGallery = (items: string[]): string[] => {
    const seen = new Set<string>();
    const cleaned: string[] = [];

    items.forEach((item) => {
      const normalized = String(item || "").trim();
      if (!isUsableImageUrl(normalized) || seen.has(normalized)) {
        return;
      }
      seen.add(normalized);
      cleaned.push(normalized);
    });

    return cleaned;
  };

  const isNetworkImageUrl = (value: string): boolean => {
    const normalized = String(value || "").trim().toLowerCase();
    return normalized.startsWith("http://") || normalized.startsWith("https://");
  };

  // Get all images (prefer primary image first, then gallery)
  const getProductImages = (): string[] => {
    if (!product) return [];

    const primary = String(product.image || "").trim();
    const gallery = Array.isArray(product.images)
      ? product.images.map((url) => String(url || "").trim())
      : [];

    return sanitizeGallery([primary, ...gallery]);
  };

  const productImages = getProductImages();
  const hasNetworkProductImage = productImages.some(isNetworkImageUrl);
  const attributeDefinitions = inferAttributeDefinitions(product);
  const hasVariantAttributes = attributeDefinitions.length > 0;
  const hasCompleteAttributeSelection = hasVariantAttributes
    ? attributeDefinitions.every((attr) => Boolean(selectedAttributes[attr.name]))
    : true;

  const isAttributeValueSelectable = (attributeName: string, value: string) => {
    if (!product?.variants || product.variants.length === 0) {
      return true;
    }

    return product.variants.some((variant) => {
      if (!variant.is_available || variant.stock_quantity <= 0) {
        return false;
      }

      if ((variant.attributes || {})[attributeName] !== value) {
        return false;
      }

      return attributeDefinitions.every((attr) => {
        if (attr.name === attributeName) {
          return true;
        }

        const selectedValue = selectedAttributes[attr.name];
        if (!selectedValue) {
          return true;
        }

        return (variant.attributes || {})[attr.name] === selectedValue;
      });
    });
  };

  const matchingVariants = hasCompleteAttributeSelection
    ? (product?.variants || []).filter((variant) =>
        attributeDefinitions.every(
          (attr) => (variant.attributes || {})[attr.name] === selectedAttributes[attr.name],
        ),
      )
    : [];

  // Prefer a purchasable variant when multiple variants match the same selection.
  const selectedVariant =
    matchingVariants.find(
      (variant) => variant.is_available && variant.stock_quantity > 0,
    ) || matchingVariants[0];

  const shouldUseVariantGallery = hasCompleteAttributeSelection && Boolean(selectedVariant);
  const selectedVariantImage = String(selectedVariant?.image_url || "").trim();
  const selectedVariantGallery = sanitizeGallery(
    (selectedVariant?.image_urls || []).map((url) => String(url || "").trim()),
  );
  const rawVariantImages = sanitizeGallery([
    ...selectedVariantGallery,
    selectedVariantImage,
  ]);
  const variantImages = hasNetworkProductImage
    ? rawVariantImages.filter((url) => !url.startsWith("/media/"))
    : rawVariantImages;
  const activeGallery =
    shouldUseVariantGallery && variantImages.length > 0
      ? variantImages
        : productImages;

  const safeSelectedImageIndex =
    activeGallery.length > 0
      ? Math.min(selectedImageIndex, activeGallery.length - 1)
      : 0;

  useEffect(() => {
    setSelectedImageIndex(0);
  }, [shouldUseVariantGallery, selectedVariant?.id]);

  const displayPrice = selectedVariant?.price ?? product?.price ?? 0;
  const formatPrice = (value: number) => `₱${Number(value || 0).toFixed(2)}`;

  const hasValidVariantSelection = !hasVariantAttributes || Boolean(selectedVariant);
  const requiresOptionSelection = hasVariantAttributes && !hasCompleteAttributeSelection;
  const shouldShowVariantWarnings = showVariantValidationHint && hasVariantAttributes;

  const selectedVariantInStock = selectedVariant
    ? selectedVariant.is_available && selectedVariant.stock_quantity > 0
    : product?.inStock ?? false;
  const selectedVariantSupportsPreorder = selectedVariant
    ? selectedVariant.stock_quantity <= 0
    : !product?.inStock;
  const isPreorderMode =
    hasValidVariantSelection &&
    !requiresOptionSelection &&
    selectedVariantSupportsPreorder;


  const canCustomizeDesign = Boolean(product?.isCustomizable || product?.isPersonalized);
  const isYourDesignsMode = canCustomizeDesign && selectedDesignType === "your-designs";
  const hasAnySavedDesigns = savedDesigns.length > 0;
  const requiresCustomization = isYourDesignsMode && !hasAnySavedDesigns;
  const requiresSavedDesignSelection =
    isYourDesignsMode && hasAnySavedDesigns && !selectedSavedDesign;

  const selectedBusinessLimit = getMaxQuantity();

  const currentCartQuantity = hasValidVariantSelection
    ? cartItems
        .filter(
          (item) =>
            item.productId === parseInt(product?.id || "0") &&
            item.variantId === selectedVariant?.id,
        )
        .reduce((sum, item) => sum + item.quantity, 0)
    : 0;

  const selectedStockLimit = selectedVariant
    ? selectedVariant.stock_quantity
    : hasVariantAttributes
      ? undefined
      : product?.totalStock;

  const selectedLimit =
    typeof selectedStockLimit === "number" && selectedStockLimit > 0
      ? Math.min(selectedStockLimit, selectedBusinessLimit)
      : selectedBusinessLimit;

  const remainingAddableQuantity = Math.max(selectedLimit - currentCartQuantity, 0);
  const hasRoomForMinimum = remainingAddableQuantity >= getMinQuantity();

  const reachedStockLimit =
    selectedLimit > 0 &&
    (!hasRoomForMinimum || currentCartQuantity >= selectedLimit);

  const maxAddableQuantityNow = reachedStockLimit
    ? getMinQuantity()
    : Math.max(
        getMinQuantity(),
        Math.min(getMaxQuantity(), remainingAddableQuantity),
      );

  useEffect(() => {
    if (!product) return;

    const minQty = getMinQuantity();
    const maxQty = Math.max(minQty, maxAddableQuantityNow);
    const nextQty = Math.min(Math.max(quantity, minQty), maxQty);

    if (nextQty !== quantity) {
      setQuantity(nextQty);
    }
  }, [product, quantity, maxAddableQuantityNow]);

  const stockStatusText = requiresCustomization
    ? null
    : loadingSavedDesignDetail
        ? "Loading selected design..."
    : shouldShowVariantWarnings && requiresOptionSelection
      ? "Required: select a color/option before adding to cart"
    : shouldShowVariantWarnings && hasCompleteAttributeSelection && !hasValidVariantSelection
        ? "Selected option combination is unavailable"
      : isPreorderMode
        ? product?.preorderMessage || "Available for pre-order"
      : !product?.inStock || !selectedVariantInStock
        ? "Selected option is out of stock and unavailable for pre-order"
        : reachedStockLimit
          ? `Per-order limit reached (${selectedLimit})`
      : typeof selectedStockLimit === "number" && selectedStockLimit <= 3
        ? `Low stock: only ${selectedStockLimit} left`
        : null;

  const canAddToCart = Boolean(
    (selectedVariantInStock || isPreorderMode) &&
      !reachedStockLimit &&
      hasValidVariantSelection &&
      !requiresOptionSelection &&
        !requiresCustomization &&
        !requiresSavedDesignSelection &&
        !loadingSavedDesignDetail,
  );

  const addToCartButtonLabel = isAddingToCart
    ? "Adding..."
    : canAddToCart
      ? isPreorderMode
        ? "Pre-order"
        : "Add to Cart"
      : requiresCustomization
        ? "Customize First"
        : requiresSavedDesignSelection
          ? "Select a Design"
          : loadingSavedDesignDetail
            ? "Loading Design..."
        : requiresOptionSelection
          ? "Select Options"
          : !hasValidVariantSelection
            ? "Unavailable Combination"
            : reachedStockLimit
              ? "Order Limit Reached"
              : "Pre-order";

  // Calculate average rating from reviews
  const averageRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  // Render star rating
  const renderStars = (rating: number, size: "sm" | "md" = "md") => {
    const sizeClass = size === "sm" ? "size-4" : "size-5";
    return (
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`${sizeClass} ${
              star <= Math.round(rating)
                ? "fill-yellow-400 text-yellow-400"
                : "fill-gray-200 text-gray-200 dark:fill-gray-700 dark:text-gray-700"
            }`}
          />
        ))}
      </div>
    );
  };

  // Format date
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const handleToggleReviewLike = async (reviewId: number) => {
    const currentReview = reviews.find((review) => review.id === reviewId);
    if (!currentReview) return;

    const optimisticLiked = !currentReview.liked_by_current_user;
    const currentLikes = Number(currentReview.likes_count || 0);
    const optimisticLikes = Math.max(0, currentLikes + (optimisticLiked ? 1 : -1));

    setLikingReviewId(reviewId);
    setReviews((prevReviews) =>
      prevReviews.map((review) =>
        review.id === reviewId
          ? {
              ...review,
              liked_by_current_user: optimisticLiked,
              likes_count: optimisticLikes,
            }
          : review,
      ),
    );

    try {
      const response = await apiService.reviews.toggleLike(reviewId);
      setReviews((prevReviews) =>
        prevReviews.map((review) =>
          review.id === reviewId
            ? {
                ...review,
                liked_by_current_user: response.liked_by_current_user,
                likes_count: response.likes_count,
              }
            : review,
        ),
      );
    } catch (error: unknown) {
      setReviews((prevReviews) =>
        prevReviews.map((review) =>
          review.id === reviewId
            ? {
                ...review,
                liked_by_current_user: Boolean(currentReview.liked_by_current_user),
                likes_count: currentLikes,
              }
            : review,
        ),
      );

      const status =
        typeof error === "object" &&
        error !== null &&
        "response" in error &&
        typeof (error as { response?: { status?: number } }).response?.status === "number"
          ? (error as { response?: { status?: number } }).response?.status
          : undefined;

      if (status === 401) {
        addToast("Please log in to like reviews.", "error");
      } else {
        addToast("Failed to update review like.", "error");
      }
    } finally {
      setLikingReviewId(null);
    }
  };

  const handleSheetConfirm = async (modeOverride?: "cart" | "buynow") => {
    const mode = modeOverride ?? sheetMode;
    if (!product) return;
    if (requiresCustomization) {
      navigate(`/design?category=${product.category}&productId=${product.id}&productSlug=${product.slug || ""}&locked=true`);
      return;
    }
    if (requiresSavedDesignSelection) {
      addToast("Select a saved design first.", "info");
      return;
    }
    if (requiresOptionSelection) {
      setShowVariantValidationHint(true);
      addToast("Please choose all required product options.", "info");
      return;
    }
    if (!hasValidVariantSelection) {
      setShowVariantValidationHint(true);
      addToast("Selected option combination is unavailable.", "error");
      return;
    }
    if (reachedStockLimit) {
      addToast(`Per-order limit reached for ${product.name}`, "info");
      return;
    }
    if (quantity > remainingAddableQuantity) {
      setQuantity(maxAddableQuantityNow);
      addToast(`Only ${remainingAddableQuantity} item(s) can still be added.`, "info");
      return;
    }
    const variantParts = Object.entries(selectedAttributes).map(([k, v]) => `${k}: ${v}`);
    const variant = variantParts.length > 0 ? variantParts.join(" - ") : undefined;
    const variantId = hasCompleteAttributeSelection && hasValidVariantSelection ? selectedVariant?.id : undefined;
    const isCustomDesignOrder = isYourDesignsMode && Boolean(selectedSavedDesign);
    const selectedDesignImage = selectedSavedDesign?.thumbnail_url || selectedSavedDesign?.preview_url || product.image;
    const selectedDesignPreview = selectedSavedDesign?.preview_url || selectedSavedDesign?.thumbnail_url || "";
    const selectedDesignPayload = selectedSavedDesign?.design_payload && typeof selectedSavedDesign.design_payload === "object" ? selectedSavedDesign.design_payload : {};
    const itemToAdd = {
      id: product.id,
      productId: parseInt(product.id),
      variantId,
      name: product.name,
      price: selectedVariant?.price ?? product.price,
      quantity,
      variant,
      image: isCustomDesignOrder ? selectedDesignImage : product.image,
      isAvailable: canAddToCart,
      isPreorder: isPreorderMode,
      preorderMessage: product.preorderMessage,
      availableStock: selectedVariant ? selectedVariant.stock_quantity : product.totalStock,
      isPersonalized: isCustomDesignOrder,
      designName: isCustomDesignOrder ? selectedSavedDesign?.name || `${product.name} Custom` : undefined,
      designPreviewUrl: isCustomDesignOrder ? selectedDesignPreview : undefined,
      designPayload: isCustomDesignOrder ? selectedDesignPayload : undefined,
    };
    try {
      setIsAddingToCart(true);
      await addToCart(itemToAdd);
      setShowVariantValidationHint(false);
      setShowVariantSheet(false);
      if (mode === "buynow") {
        navigate("/checkout");
      } else {
        addToast("Added to cart!", "success", 3000, "Your item is ready for checkout.");
      }
    } catch (error: unknown) {
      const backendMessage = (() => {
        if (!error || typeof error !== "object") return null;
        const maybeError = (error as { response?: { data?: { error?: unknown } } }).response?.data?.error;
        return typeof maybeError === "string" ? maybeError : null;
      })();
      addToast(backendMessage || "Failed to add to cart", "error", 3000, "Please try again or refresh the page.");
    } finally {
      setIsAddingToCart(false);
    }
  };

  if (loading) {
    return (
      <div className="relative flex min-h-screen flex-col">
        <Header />
        <section className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            <div className="space-y-4 animate-pulse">
              <div className="aspect-square rounded-2xl bg-gray-200 dark:bg-gray-700"></div>
              <div className="grid grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="aspect-square rounded-lg bg-gray-200 dark:bg-gray-700"
                  ></div>
                ))}
              </div>
            </div>
            <div className="space-y-6 animate-pulse">
              <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
              <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/4"></div>
              <div className="h-24 bg-gray-200 dark:bg-gray-700 rounded"></div>
              <div className="h-12 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
            </div>
          </div>
        </section>
        <div className="hidden md:block"><Footer /></div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="relative flex min-h-screen flex-col">
        <Header />
        <section className="max-w-7xl mx-auto px-4 md:px-10 py-16 text-center">
          <h1 className="text-2xl font-bold mb-4">Product Not Found</h1>
          <p className="text-muted-foreground mb-6">
            The product you're looking for doesn't exist.
          </p>
          <Link to="/category/all" className="text-primary hover:underline">
            Browse all products
          </Link>
        </section>
        <div className="hidden md:block"><Footer /></div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col">
      <Header />

      <section className="max-w-7xl mx-auto w-full px-4 md:px-10 pt-2 pb-8 md:pt-3 lg:pt-3 md:pb-4 lg:pb-4">
        <div className="pb-2 md:pb-3 border-b border-border/30 mb-2 md:mb-3">
          <Breadcrumb
            items={[
              { label: "Home", href: "/" },
              { label: "Products", href: "/category/all" },
              { label: product.name },
            ]}
          />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10">
          {/* Product Images */}
          <div className="flex flex-col gap-3 md:gap-4 lg:gap-3 animate-slideInLeft">
            {/* Main Image - Fixed Aspect Ratio */}
            <div className="relative w-full aspect-[4/3] lg:aspect-[4/3] md:aspect-square rounded-2xl bg-gradient-to-br from-primary/10 to-primary/5 dark:from-primary/5 dark:to-transparent border border-border overflow-hidden shadow-md transition-all duration-300 hover:shadow-lg hover:border-primary/50 flex items-center justify-center">
              {canCustomizeDesign && (
                <Link
                  to={`/design?category=${product.category}&productId=${product.id}&productSlug=${product.slug || ""}&locked=true`}
                  className="absolute top-4 left-4 z-20 h-10 px-4 rounded-full bg-white/90 dark:bg-black/70 border border-border text-foreground text-sm font-semibold hover:scale-105 hover:shadow-md transition-all duration-300 flex items-center gap-2"
                >
                  <PenLine className="w-4 h-4" aria-hidden="true" />
                  Customize
                </Link>
              )}

              {selectedSavedDesign && (selectedSavedDesign.preview_url || selectedSavedDesign.thumbnail_url) ? (
                <img
                  src={selectedSavedDesign.preview_url || selectedSavedDesign.thumbnail_url}
                  alt={selectedSavedDesign.name}
                  className="w-full h-full object-contain"
                  loading="lazy"
                />
              ) : activeGallery.length > 0 ? (
                <img
                  src={activeGallery[safeSelectedImageIndex]}
                  alt={product.name}
                  className="w-full h-full object-contain"
                  loading="lazy"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/20 to-transparent">
                  <span className="text-6xl font-black text-primary/30">
                    {product.name.charAt(0)}
                  </span>
                </div>
              )}
            </div>

            {/* Thumbnails Grid - Consistent Sizing */}
            <div className="w-full">
              <p className="text-xs uppercase tracking-widest text-muted-foreground font-semibold mb-3 opacity-75">
                Product Gallery
              </p>
              <div className="grid grid-cols-4 gap-3 auto-rows-max">
                {activeGallery.length > 0
                  ? [
                      ...activeGallery.slice(0, 4).map((img, i) => (
                        <button
                          key={i}
                          onClick={() => setSelectedImageIndex(i)}
                          className={`relative aspect-square rounded-lg border overflow-hidden transition-all duration-300 group ${
                            safeSelectedImageIndex === i
                              ? "border-primary ring-2 ring-primary ring-offset-2 shadow-md scale-105"
                              : "border-border hover:border-primary/60 shadow-sm hover:shadow-md hover:scale-105"
                          }`}
                        >
                          <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent z-0 group-hover:from-primary/20 transition-all duration-300" />
                          <img
                            src={img}
                            alt={`${product.name} ${i + 1}`}
                            className="w-full h-full object-cover relative z-1"
                            loading="lazy"
                          />
                        </button>
                      )),
                      ...Array.from({ length: Math.max(0, 4 - Math.min(activeGallery.length, 4)) }).map((_, i) => (
                        <div
                          key={`placeholder-${i}`}
                          className="aspect-square w-full rounded-lg bg-gradient-to-br from-primary/10 to-primary/5 border border-border/40 shadow-sm"
                        />
                      )),
                    ]
                  : [1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className="aspect-square w-full rounded-lg bg-gradient-to-br from-primary/10 to-primary/5 border border-border shadow-sm"
                      />
                    ))}
              </div>
            </div>
          </div>

          {/* Product Info */}
          <div className="space-y-3 md:space-y-4 lg:space-y-3 animate-slideInRight">
            {/* Product Header */}
            <div className="space-y-1 md:space-y-2 lg:space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h1 className="text-xl md:text-4xl lg:text-4xl font-bold text-foreground leading-tight tracking-tight">
                  {product.name}
                </h1>
                <span className="flex-shrink-0 text-sm text-muted-foreground font-medium whitespace-nowrap lg:hidden">
                  {(product.totalSold ?? 0).toLocaleString()} sold
                </span>
              </div>
              <div className="flex items-baseline gap-3">
                <p className="text-xl md:text-3xl lg:text-3xl font-bold text-primary">
                  {formatPrice(displayPrice)}
                </p>
                <p className="text-sm text-muted-foreground font-medium opacity-80">
                  Free shipping on orders over ₱1000
                </p>
              </div>
              <p className="text-base text-muted-foreground leading-relaxed line-clamp-2 max-h-[5rem] overflow-hidden block">
                {product.description}
              </p>

              {/* Rating + Sold summary card — desktop only */}
              <div className="hidden lg:flex items-center justify-between rounded-xl border border-border bg-muted/30 px-4 py-2">
                <div className="flex items-center gap-3">
                  {renderStars(averageRating)}
                  <span className="font-bold text-foreground text-sm">{averageRating.toFixed(1)}</span>
                  <span className="text-sm text-muted-foreground">
                    {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
                  </span>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-foreground text-sm">{(product.totalSold ?? 0).toLocaleString()} sold</p>
                  <p className="text-xs text-muted-foreground">Popular choice</p>
                </div>
              </div>
            </div>





            {/* Variant Selectors — desktop only */}
            {hasVariantAttributes && (
              <div className="hidden lg:block space-y-3 border-t border-b border-border/50 py-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {attributeDefinitions.map((attr) => {
                    if (attr.name.trim().toLowerCase() === "color") {
                      return (
                        <div key={attr.name}>
                          <label className="font-semibold text-foreground text-sm block mb-2 tracking-wide uppercase opacity-90">{attr.name}</label>
                          <div className="grid grid-cols-3 gap-3">
                            {attr.values.map((value) => {
                              const isSelectable = isAttributeValueSelectable(attr.name, value);
                              const colorStyle = resolveColorSwatchStyle(value);
                              return (
                                <button key={value} onClick={() => { if (!isSelectable) return; setSelectedAttributes((prev) => ({ ...prev, [attr.name]: prev[attr.name] === value ? "" : value })); }} disabled={!isSelectable}
                                  className={`h-12 w-full rounded-full border-2 transition-all duration-300 ${selectedAttributes[attr.name] === value ? "ring-2 ring-offset-2 ring-primary scale-110 shadow-md" : "hover:scale-110 hover:ring-2 hover:ring-offset-2 hover:ring-primary/50"} ${!isSelectable ? "opacity-35 cursor-not-allowed grayscale" : "cursor-pointer"}`}
                                  style={{ backgroundColor: colorStyle.backgroundColor, borderColor: colorStyle.borderColor }} aria-label={value} title={value} />
                              );
                            })}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div key={attr.name}>
                        <label className="font-semibold text-foreground text-sm block mb-4 tracking-wide uppercase opacity-90">{attr.name}</label>
                        <div className="grid grid-cols-3 gap-3">
                          {attr.values.map((value) => {
                            const isSelectable = isAttributeValueSelectable(attr.name, value);
                            return (
                              <button key={value} onClick={() => { if (!isSelectable) return; setSelectedAttributes((prev) => ({ ...prev, [attr.name]: prev[attr.name] === value ? "" : value })); }} disabled={!isSelectable}
                                className={`px-4 py-3 rounded-full border-2 font-semibold text-sm transition-all duration-300 truncate ${selectedAttributes[attr.name] === value ? "bg-primary text-primary-foreground border-primary scale-105 shadow-lg" : "border-border text-foreground hover:border-primary hover:scale-105 hover:shadow-md"} ${!isSelectable ? "opacity-45 cursor-not-allowed line-through" : ""}`}>
                                {value}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {shouldShowVariantWarnings && requiresOptionSelection && (
                  <p className="text-sm font-medium text-red-600 dark:text-red-400">Required: Please select all options before adding to cart.</p>
                )}
              </div>
            )}

            {/* Purchase Option — desktop only */}
            {canCustomizeDesign && (
              <div className="hidden lg:block space-y-2">
                <h3 className="font-semibold text-foreground text-sm tracking-wide uppercase opacity-90">Purchase Option</h3>
                <div className="border-b border-border/60 flex items-center gap-8">
                  <button onClick={() => { setSelectedDesignType("default"); setSelectedSavedDesignId(null); setSelectedSavedDesign(null); }} className={`pb-3 text-sm font-semibold transition-all duration-300 ${selectedDesignType === "default" ? "text-foreground border-b-2 border-foreground" : "text-muted-foreground hover:text-foreground"}`}>Default</button>
                  <button onClick={() => setSelectedDesignType("your-designs")} className={`pb-3 text-sm font-semibold transition-all duration-300 ${selectedDesignType === "your-designs" ? "text-foreground border-b-2 border-foreground" : "text-muted-foreground hover:text-foreground"}`}>Your Designs</button>
                </div>
                {selectedDesignType === "default" && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(85px,1fr))] gap-3 auto-rows-max max-h-[280px] overflow-y-auto overflow-x-hidden pr-1">
                      {activeGallery.map((img, i) => (
                        <button key={i} onClick={() => { setSelectedImageIndex(i); setSelectedSavedDesignId(null); setSelectedSavedDesign(null); }}
                          className={`relative aspect-square rounded-lg border overflow-hidden transition-all duration-300 ${safeSelectedImageIndex === i ? "border-primary ring-2 ring-primary ring-inset shadow-sm" : "border-border hover:border-primary/60 shadow-sm hover:shadow-md"}`} title={`${product.name} design ${i + 1}`}>
                          <img src={img} alt={`${product.name} design ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {selectedDesignType === "your-designs" && (
                  <div className="space-y-3">
                    {loadingSavedDesigns ? (
                      <div className="grid grid-cols-[repeat(auto-fill,minmax(85px,1fr))] gap-3 auto-rows-max">{[1,2,3,4].map((i) => <div key={i} className="aspect-square rounded-lg border border-border animate-pulse"><div className="w-full h-full rounded-lg bg-muted/40" /></div>)}</div>
                    ) : savedDesignsError ? (
                      <div className="rounded-xl border border-amber-300/60 bg-amber-50/60 dark:bg-amber-900/20 px-4 py-3"><p className="text-sm font-medium text-amber-700 dark:text-amber-300">{savedDesignsError}</p></div>
                    ) : savedDesigns.length === 0 ? (
                      <div className="grid grid-cols-[repeat(auto-fill,minmax(85px,1fr))] gap-3 auto-rows-max">
                        <Link to={`/design?category=${product.category}&productId=${product.id}&productSlug=${product.slug || ""}&locked=true`} className="relative aspect-square rounded-lg border-2 border-dashed border-primary/40 overflow-hidden transition-all duration-300 group hover:border-primary hover:bg-primary/5 flex items-center justify-center"><Plus className="w-6 h-6 text-primary/60 group-hover:text-primary group-hover:scale-110 transition-all duration-300" /></Link>
                      </div>
                    ) : (
                      <div className="grid grid-cols-[repeat(auto-fill,minmax(85px,1fr))] gap-3 auto-rows-max max-h-[280px] overflow-y-auto overflow-x-hidden pr-1">
                        {savedDesigns.map((design) => (
                          <button key={design.id} onClick={() => { if (selectedSavedDesignId === design.id) { setSelectedSavedDesignId(null); setSelectedSavedDesign(null); return; } setSelectedSavedDesignId(design.id); if (!user) setSelectedSavedDesign({ ...design, preview_url: design.thumbnail_url, design_payload: {} }); }}
                            className={`relative aspect-square rounded-lg overflow-hidden transition-all duration-300 ${selectedSavedDesignId === design.id ? "border-[2.5px] border-primary ring-2 ring-primary ring-inset shadow-sm" : "border border-border hover:border-primary/60 shadow-sm hover:shadow-md"}`} title={design.name}>
                            {design.thumbnail_url ? <img src={design.thumbnail_url} alt={design.name} className="w-full h-full object-cover" loading="lazy" /> : <div className="w-full h-full flex items-center justify-center text-muted-foreground text-[11px] font-medium">No Preview</div>}
                            <button onClick={(e) => handleDeleteDesign(e, design.id)} className="absolute top-0.5 right-0.5 size-5 flex items-center justify-center rounded-full bg-black/50 hover:bg-black/70 text-white transition-all z-10" title="Delete design">
                              <X className="size-3" />
                            </button>
                          </button>
                        ))}
                        <Link to={`/design?category=${product.category}&productId=${product.id}&productSlug=${product.slug || ""}&locked=true`} className="relative aspect-square rounded-lg border-2 border-dashed border-primary/40 overflow-hidden transition-all duration-300 group hover:border-primary hover:bg-primary/5 flex items-center justify-center"><Plus className="w-5 h-5 text-primary/60 group-hover:text-primary transition-all" /></Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Quantity — desktop only */}
            <div className="hidden lg:block space-y-2">
              <label className="font-semibold text-foreground text-sm block tracking-wide uppercase opacity-90">Quantity</label>
              <div className="flex items-center gap-3">
                <button onClick={() => setQuantity(Math.max(getMinQuantity(), quantity - 1))} disabled={quantity <= getMinQuantity()} className="size-10 flex items-center justify-center rounded-full border-2 border-border text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-md">−</button>
                <input id="product-quantity" type="number" value={quantity} onChange={(e) => { const val = parseInt(e.target.value) || getMinQuantity(); setQuantity(Math.min(Math.max(val, getMinQuantity()), maxAddableQuantityNow)); }} min={getMinQuantity()} max={maxAddableQuantityNow}
                  className="w-16 text-center text-lg font-bold py-2 rounded-full border-2 border-border bg-transparent text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-300 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                <button onClick={() => { if (quantity < maxAddableQuantityNow) setQuantity(quantity + 1); }} disabled={quantity >= maxAddableQuantityNow} className="size-10 flex items-center justify-center rounded-full border-2 border-border text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-md">+</button>
              </div>
              <p className="text-xs text-muted-foreground">{reachedStockLimit ? `Per-order limit reached (${selectedLimit}).` : `Order range: ${getMinQuantity()}-${maxAddableQuantityNow}`}</p>
            </div>

            {/* Action Buttons */}
            <div className="fixed bottom-0 left-0 right-0 z-[45] bg-background/95 backdrop-blur-sm border-t border-border px-4 py-3 lg:static lg:bg-transparent lg:backdrop-blur-none lg:border-0 lg:px-0 lg:py-0 lg:z-auto space-y-2 lg:space-y-2 lg:pt-1">
              <div className="flex items-center gap-2">
                {/* Mobile: opens bottom sheet */}
                <button
                  onClick={() => { setSheetMode("buynow"); setSelectedDesignType("default"); setShowVariantSheet(true); }}
                  disabled={isPreorderMode || !selectedVariantInStock}
                  className={`flex-1 min-w-0 h-12 lg:hidden rounded-full border-2 text-sm font-bold transition-all duration-300 whitespace-nowrap${(isPreorderMode || !selectedVariantInStock) ? " bg-muted border-muted text-muted-foreground cursor-not-allowed pointer-events-none" : " border-primary text-primary hover:bg-primary/10"}`}
                >
                  Buy Now
                </button>
                <button
                  onClick={() => { setSheetMode("cart"); setSelectedDesignType("default"); setShowVariantSheet(true); }}
                  className="flex-1 min-w-0 h-12 lg:hidden rounded-full bg-primary text-primary-foreground text-sm font-bold shadow-md hover:shadow-lg hover:brightness-95 transition-all duration-300 whitespace-nowrap"
                >
                  {addToCartButtonLabel}
                </button>
                {/* Desktop: direct action */}
                <button
                  onClick={() => handleSheetConfirm("buynow")}
                  disabled={isAddingToCart || isPreorderMode || !selectedVariantInStock}
                  className={`flex-1 min-w-0 hidden lg:block h-12 rounded-full border-2 text-sm font-bold transition-all duration-300 whitespace-nowrap${(isPreorderMode || !selectedVariantInStock) ? " bg-muted border-muted text-muted-foreground cursor-not-allowed pointer-events-none" : " border-primary text-primary hover:bg-primary/10 disabled:opacity-50 disabled:cursor-not-allowed"}`}
                >
                  Buy Now
                </button>
                <button
                  onClick={() => handleSheetConfirm("cart")}
                  disabled={isAddingToCart}
                  className="flex-1 min-w-0 hidden lg:block h-12 rounded-full bg-primary text-primary-foreground text-sm font-bold shadow-md hover:shadow-lg hover:brightness-95 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {isAddingToCart ? "Adding..." : addToCartButtonLabel}
                </button>

                {/* Wishlist Button */}
                <button
                  onClick={async () => {
                    try {
                      const productIdNum = parseInt(product.id);
                      if (isInWishlist(productIdNum)) {
                        const wishlistItem = wishlistItems.find(
                          (item) => item.product_id === productIdNum,
                        );
                        if (wishlistItem) {
                          await removeFromWishlist(wishlistItem.id);
                          addToast("Removed from wishlist", "success", 3000, "The item has been removed from your wishlist.");
                        }
                      } else {
                        await addToWishlist(productIdNum, {
                          product_name: product.name,
                          product_price: product.price,
                          product_image: product.image,
                          product_category: product.category,
                          product_description: product.description,
                        });
                        addToast("Added to wishlist!", "success", 3000, "You can find it in your wishlist anytime.");
                      }
                    } catch {
                      addToast("Failed to update wishlist", "error", 3000, "Please try again or refresh the page.");
                    }
                  }}
                  className={`flex-shrink-0 size-12 lg:size-12 rounded-full border-2 flex items-center justify-center transition-all duration-300 shadow-md hover:shadow-lg ${
                    isInWishlist(parseInt(product.id))
                      ? "bg-red-50 dark:bg-red-900/20 border-red-500 text-red-500"
                      : "border-border text-foreground hover:border-red-500 hover:text-red-500 hover:scale-105"
                  }`}
                  aria-label={
                    isInWishlist(parseInt(product.id))
                      ? "Remove from wishlist"
                      : "Add to wishlist"
                  }
                >
                  <Heart
                    className={`h-6 w-6 transition-all duration-300 ${
                      isInWishlist(parseInt(product.id))
                        ? "fill-red-500 scale-110"
                        : ""
                    }`}
                  />
                </button>
              </div>
              {(stockStatusText || canAddToCart) && (
                <div className="space-y-1">
                  {stockStatusText && (
                    <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
                      {stockStatusText}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Spacer for sticky action bar on mobile */}
            <div className="h-14 lg:hidden" />

            {/* Product Features */}
            <div className="border-t border-border/50 pt-8 grid grid-cols-2 gap-4">
              {[
                { icon: "✓", text: "High-quality materials" },
                { icon: "✓", text: "Customizable design" },
                { icon: "✓", text: "Fast shipping" },
                { icon: "✓", text: "30-day returns" },
              ].map((feature, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 text-sm text-foreground p-3 rounded-lg bg-gray-50/50 dark:bg-gray-900/30 hover:bg-gray-100 dark:hover:bg-gray-800/50 transition-all duration-300"
                  style={{
                    animation: `slideInUp 0.6s ease-out ${i * 0.1}s backwards`,
                  }}
                >
                  <span className="size-6 flex-shrink-0 flex items-center justify-center rounded-full bg-primary/20 text-primary font-bold text-xs">
                    {feature.icon}
                  </span>
                  <span className="font-medium">{feature.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Customer Reviews */}
        <section className="mt-20">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <svg className="size-4 fill-yellow-400 flex-shrink-0" viewBox="0 0 20 20">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
              <span className="text-sm font-bold text-foreground">{averageRating.toFixed(1)}</span>
              <span className="text-sm font-semibold text-foreground">Product Ratings</span>
              <span className="text-sm text-muted-foreground">({reviews.length} {reviews.length === 1 ? "review" : "reviews"})</span>
            </div>
            {/* Desktop toggle */}
            <button
              onClick={() => setShowAllReviews((prev) => !prev)}
              className="hidden lg:inline text-sm font-semibold text-primary hover:underline"
            >
              {showAllReviews ? "Show less" : "View all"}
            </button>
            {/* Mobile: navigate to full reviews page */}
            {reviews.length > 2 && (
              <Link
                to={`/product/${productSlug}/reviews`}
                className="lg:hidden text-sm font-semibold text-primary hover:underline"
              >
                View all
              </Link>
            )}
          </div>

          {reviewsLoading ? (
            <div className="space-y-4 animate-pulse">
              {[1, 2].map((i) => (
                <div key={i} className="rounded-2xl border border-border p-6">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="size-10 rounded-full bg-gray-200 dark:bg-gray-700" />
                    <div className="space-y-2">
                      <div className="h-4 w-24 bg-gray-200 dark:bg-gray-700 rounded" />
                      <div className="h-3 w-20 bg-gray-200 dark:bg-gray-700 rounded" />
                    </div>
                  </div>
                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
                </div>
              ))}
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-12 text-center">
              <MessageSquare className="size-12 mx-auto mb-4 text-muted-foreground/40" />
              <h3 className="text-lg font-semibold text-foreground mb-2">
                No reviews yet
              </h3>
              <p className="text-muted-foreground">
                Be the first to review this product! Purchase it and share your
                experience.
              </p>
            </div>
          ) : (
            <div id="reviews-list" className="space-y-4">
              {(showAllReviews ? reviews : reviews.slice(0, window.innerWidth < 1024 ? 2 : 3)).map((review, i) => (
                <div
                  key={review.id}
                  className="rounded-2xl border border-border p-7 bg-gray-50/30 dark:bg-gray-900/20 hover:border-primary/40 hover:shadow-md transition-all duration-300"
                  style={{
                    animation: `slideInUp 0.5s ease-out ${i * 0.08}s backwards`,
                  }}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="size-12 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
                        <span className="text-sm font-bold text-primary">
                          {review.user_display_name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="font-semibold text-foreground">
                          {review.user_display_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(review.created_at)}
                        </p>
                      </div>
                    </div>
                    {renderStars(review.rating, "sm")}
                  </div>

                  {review.title && (
                    <h4 className="font-bold text-foreground mb-2">
                      {review.title}
                    </h4>
                  )}

                  <p className="text-muted-foreground/90 leading-relaxed text-sm">
                    {review.comment}
                  </p>

                  <div className="mt-4 flex items-end justify-between gap-3">
                    {(() => {
                      const reviewImages =
                        Array.isArray(review.image_urls) && review.image_urls.length > 0
                          ? review.image_urls
                          : review.image_url
                            ? [review.image_url]
                            : [];

                      if (reviewImages.length === 0) {
                        return <div />;
                      }

                      return (
                        <div className="flex flex-wrap gap-2">
                          {reviewImages.slice(0, 5).map((imageUrl, imageIndex) => (
                            <button
                              key={`${review.id}-image-${imageIndex}`}
                              type="button"
                              onClick={() => setSelectedReviewImage(imageUrl)}
                              className="group"
                              aria-label={`View review photo ${imageIndex + 1}`}
                            >
                              <img
                                src={imageUrl}
                                alt={`Review photo ${imageIndex + 1}`}
                                className="h-20 w-20 rounded-lg border border-border object-cover transition-all duration-200 group-hover:scale-105 group-hover:border-primary"
                              />
                            </button>
                          ))}
                        </div>
                      );
                    })()}

                    <button
                      type="button"
                      onClick={() => handleToggleReviewLike(review.id)}
                      disabled={likingReviewId === review.id}
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-all disabled:opacity-50"
                      aria-label="Like this review"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          review.liked_by_current_user
                            ? "fill-red-500 text-red-500"
                            : "text-muted-foreground"
                        }`}
                      />
                      <span>{review.likes_count || 0}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-24 pb-28 lg:pb-0">
            <h2 className="text-3xl md:text-4xl font-bold mb-10 text-foreground animate-slideInUp">
              You May Also Like
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
              {relatedProducts.map((relatedProduct, i) => {
                return (
                  <Link
                    key={relatedProduct.id}
                    to={`/product/${relatedProduct.slug}`}
                    className="group bg-card rounded-2xl overflow-hidden border border-border hover:border-primary/50 hover:shadow-lg hover:scale-105 transform transition-all duration-300 cursor-pointer relative"
                    style={{
                      animation: `slideInUp 0.6s ease-out ${
                        1.2 + i * 0.1
                      }s backwards`,
                    }}
                  >
                    <div className="aspect-square bg-gradient-to-br from-primary/15 to-primary/5 group-hover:from-primary/25 transition-all duration-300 relative overflow-hidden">
                      {relatedProduct.image ? (
                        <img
                          src={relatedProduct.image}
                          alt={relatedProduct.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-4xl font-black text-primary/30">
                            {relatedProduct.name.charAt(0)}
                          </span>
                        </div>
                      )}

                    </div>
                    <div className="p-4">
                      <h3 className="font-semibold mb-1 text-foreground group-hover:text-primary transition-colors duration-300 line-clamp-1">
                        {relatedProduct.name}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-2 line-clamp-1">
                        {relatedProduct.description}
                      </p>
                      <p className="text-lg font-bold text-foreground">
                        {formatPrice(relatedProduct.price)}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </section>

      {/* Shopee-style Variant / Action Bottom Sheet */}
      {showVariantSheet && product && (
        <div className="fixed inset-0 z-[110] flex flex-col justify-end lg:hidden">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowVariantSheet(false)}
          />
          {/* Sheet */}
          <div className="relative bg-background rounded-t-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl animate-sheet-slide-up">
            {/* Sheet header — product image + price + close */}
            <div className="flex items-center gap-3 px-4 py-4 border-b border-border flex-shrink-0">
              <div className="w-20 h-20 rounded-xl overflow-hidden bg-muted flex-shrink-0 border border-border">
                {activeGallery.length > 0 ? (
                  <img src={activeGallery[0]} alt={product.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <span className="text-2xl font-black text-primary/30">{product.name.charAt(0)}</span>
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-2xl font-bold text-primary">{formatPrice(displayPrice)}</p>
                {selectedVariant && (
                  <p className="text-xs text-muted-foreground mt-0.5">Stock: {selectedVariant.stock_quantity}</p>
                )}
                {stockStatusText && (
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400 mt-0.5">{stockStatusText}</p>
                )}
              </div>
              <button
                onClick={() => setShowVariantSheet(false)}
                className="size-9 flex items-center justify-center rounded-full hover:bg-muted transition-colors flex-shrink-0"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Scrollable body */}
            <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
              {/* Variant selectors */}
              {hasVariantAttributes && (
                <div className="space-y-5">
                  {attributeDefinitions.map((attr) => {
                    const isColor = attr.name.trim().toLowerCase() === "color";
                    return (
                      <div key={attr.name}>
                        <p className="font-semibold text-foreground text-sm mb-3">
                          {attr.name}
                          {selectedAttributes[attr.name] && (
                            <span className="ml-2 font-normal text-muted-foreground">{selectedAttributes[attr.name]}</span>
                          )}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {attr.values.map((value) => {
                            const isSelectable = isAttributeValueSelectable(attr.name, value);
                            if (isColor) {
                              const colorStyle = resolveColorSwatchStyle(value);
                              return (
                                <button
                                  key={value}
                                  onClick={() => {
                                    if (!isSelectable) return;
                                    setSelectedAttributes((prev) => ({ ...prev, [attr.name]: prev[attr.name] === value ? "" : value }));
                                  }}
                                  disabled={!isSelectable}
                                  className={`w-10 h-10 rounded-full border-2 transition-all duration-200 ${selectedAttributes[attr.name] === value ? "ring-2 ring-offset-2 ring-primary scale-110 shadow-md" : "hover:scale-110"} ${!isSelectable ? "opacity-35 cursor-not-allowed grayscale" : "cursor-pointer"}`}
                                  style={{ backgroundColor: colorStyle.backgroundColor, borderColor: colorStyle.borderColor }}
                                  title={value}
                                />
                              );
                            }
                            return (
                              <button
                                key={value}
                                onClick={() => {
                                  if (!isSelectable) return;
                                  setSelectedAttributes((prev) => ({ ...prev, [attr.name]: prev[attr.name] === value ? "" : value }));
                                }}
                                disabled={!isSelectable}
                                className={`px-5 py-2 rounded-full border-2 font-medium text-sm transition-all duration-200 ${selectedAttributes[attr.name] === value ? "bg-primary text-primary-foreground border-primary shadow-md" : "border-border text-foreground hover:border-primary"} ${!isSelectable ? "opacity-45 cursor-not-allowed line-through" : ""}`}
                              >
                                {value}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  {shouldShowVariantWarnings && requiresOptionSelection && (
                    <p className="text-sm font-medium text-red-500">Please select all options before proceeding.</p>
                  )}
                </div>
              )}

              {/* Purchase option (for customizable products) */}
              {canCustomizeDesign && (
                <div className="space-y-3">
                  <p className="font-semibold text-foreground text-sm">Purchase Option</p>
                  <div className="border-b border-border/60 flex items-center gap-8">
                    <button
                      onClick={() => { setSelectedDesignType("default"); setSelectedSavedDesignId(null); setSelectedSavedDesign(null); }}
                      className={`pb-3 text-sm font-semibold transition-all ${selectedDesignType === "default" ? "text-foreground border-b-2 border-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >Default</button>
                    <button
                      onClick={() => setSelectedDesignType("your-designs")}
                      className={`pb-3 text-sm font-semibold transition-all ${selectedDesignType === "your-designs" ? "text-foreground border-b-2 border-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >Your Designs</button>
                  </div>
                  {selectedDesignType === "default" && (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(85px,1fr))] gap-3 auto-rows-max max-h-[200px] overflow-y-auto">
                      {activeGallery.map((img, i) => (
                        <button key={i} onClick={() => { setSelectedImageIndex(i); setSelectedSavedDesignId(null); setSelectedSavedDesign(null); }}
                          className={`relative aspect-square rounded-lg border overflow-hidden transition-all ${safeSelectedImageIndex === i ? "border-primary ring-2 ring-primary ring-inset shadow-sm" : "border-border hover:border-primary/60"}`} title={`${product.name} design ${i + 1}`}>
                          <img src={img} alt={`${product.name} design ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
                        </button>
                      ))}
                    </div>
                  )}
                  {selectedDesignType === "your-designs" && (
                    <div className="space-y-3">
                      {loadingSavedDesigns ? (
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(85px,1fr))] gap-3 auto-rows-max">
                          {[1,2,3,4].map(i => <div key={i} className="aspect-square rounded-lg bg-muted animate-pulse" />)}
                        </div>
                      ) : savedDesignsError ? (
                        <div className="rounded-xl border border-amber-300/60 bg-amber-50/60 dark:bg-amber-900/20 px-4 py-3">
                          <p className="text-sm font-medium text-amber-700 dark:text-amber-300">{savedDesignsError}</p>
                        </div>
                      ) : savedDesigns.length === 0 ? (
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(85px,1fr))] gap-3 auto-rows-max">
                          <Link
                            to={`/design?category=${product.category}&productId=${product.id}&productSlug=${product.slug || ""}&locked=true`}
                            onClick={() => setShowVariantSheet(false)}
                            className="relative aspect-square rounded-lg border-2 border-dashed border-primary/40 flex items-center justify-center hover:border-primary hover:bg-primary/5 transition-all"
                          >
                            <Plus className="w-6 h-6 text-primary/60" />
                          </Link>
                        </div>
                      ) : (
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(85px,1fr))] gap-3 auto-rows-max max-h-[200px] overflow-y-auto">
                          {savedDesigns.map((design) => (
                            <button
                              key={design.id}
                              onClick={() => {
                                if (selectedSavedDesignId === design.id) {
                                  setSelectedSavedDesignId(null);
                                  setSelectedSavedDesign(null);
                                  return;
                                }
                                setSelectedSavedDesignId(design.id);
                                if (!user) setSelectedSavedDesign({ ...design, preview_url: design.thumbnail_url, design_payload: {} });
                              }}
                              className={`relative aspect-square rounded-lg overflow-hidden transition-all ${selectedSavedDesignId === design.id ? "border-[2.5px] border-primary ring-2 ring-primary ring-inset shadow-sm" : "border border-border hover:border-primary/60"}`}
                            >
                              {design.thumbnail_url ? (
                                <img src={design.thumbnail_url} alt={design.name} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-muted-foreground text-[11px]">No Preview</div>
                              )}
                              <button onClick={(e) => handleDeleteDesign(e, design.id)} className="absolute top-0.5 right-0.5 size-5 flex items-center justify-center rounded-full bg-black/50 hover:bg-black/70 text-white transition-all z-10" title="Delete design">
                                <X className="size-3" />
                              </button>
                            </button>
                          ))}
                          <Link
                            to={`/design?category=${product.category}&productId=${product.id}&productSlug=${product.slug || ""}&locked=true`}
                            onClick={() => setShowVariantSheet(false)}
                            className="relative aspect-square rounded-lg border-2 border-dashed border-primary/40 flex items-center justify-center hover:border-primary hover:bg-primary/5 transition-all"
                          >
                            <Plus className="w-5 h-5 text-primary/60" />
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Quantity */}
              <div className="space-y-3">
                <p className="font-semibold text-foreground text-sm">Quantity</p>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setQuantity(Math.max(getMinQuantity(), quantity - 1))}
                    disabled={quantity <= getMinQuantity()}
                    className="size-10 flex items-center justify-center rounded-full border-2 border-border text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >−</button>
                  <input
                    type="number"
                    value={quantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value) || getMinQuantity();
                      setQuantity(Math.min(Math.max(val, getMinQuantity()), maxAddableQuantityNow));
                    }}
                    min={getMinQuantity()}
                    max={maxAddableQuantityNow}
                    className="w-16 text-center text-lg font-bold py-2 rounded-full border-2 border-border bg-transparent text-foreground focus:outline-none focus:ring-2 focus:ring-primary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button
                    onClick={() => { if (quantity < maxAddableQuantityNow) setQuantity(quantity + 1); }}
                    disabled={quantity >= maxAddableQuantityNow}
                    className="size-10 flex items-center justify-center rounded-full border-2 border-border text-foreground font-bold text-lg hover:border-primary hover:bg-primary/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >+</button>
                </div>
                <p className="text-xs text-muted-foreground">Order range: {getMinQuantity()}–{maxAddableQuantityNow}</p>
              </div>
            </div>

            {/* Confirm button */}
            <div className="px-4 py-4 pb-8 border-t border-border flex-shrink-0">
              <button
                onClick={() => handleSheetConfirm()}
                disabled={isAddingToCart}
                className="w-full h-14 rounded-full bg-primary text-primary-foreground font-bold text-base transition-all hover:brightness-95 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isAddingToCart ? "Processing..." : sheetMode === "buynow" ? "Buy Now" : addToCartButtonLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedReviewImage && (
        <div
          className="fixed inset-0 !m-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedReviewImage(null)}
        >
          <button
            type="button"
            onClick={() => setSelectedReviewImage(null)}
            className="absolute top-4 right-4 inline-flex items-center justify-center rounded-full bg-black/50 p-2 text-white hover:bg-black/70 transition-colors"
            aria-label="Close image preview"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={selectedReviewImage}
            alt="Full review photo"
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      <div className="hidden md:block"><Footer /></div>
    </div>
  );
};

export default Product;
