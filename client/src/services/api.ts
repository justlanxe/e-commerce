import axios from "axios";
import type { AxiosProgressEvent } from "axios";
import { auth } from "../config/firebase";
import type {
  Product as AdminProduct,
  SalesAnalyticsQuery,
  SalesAnalyticsResponse,
  DashboardStats,
  InventoryEconomicsSummary,
  ProductPricingHistoryEntry,
  TransferOrder,
  WarehouseInventoryMovement,
  User as AdminPanelUser,
  UserFormData,
  RecentActivity,
  Warehouse,
  InventoryItem,
} from "../types/admin";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api";

const BACKEND_ORIGIN = (() => {
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return "";
  }
})();

const DEFAULT_API_TIMEOUT_MS = Number(import.meta.env.VITE_API_TIMEOUT_MS || 30000);
const UPLOAD_REQUEST_TIMEOUT_MS = Number(import.meta.env.VITE_UPLOAD_TIMEOUT_MS || 90000);
const UPLOAD_URL_PATTERN = /\/upload-(image|asset)\/?$/;
const RETRYABLE_STATUS_CODES = new Set([502, 503, 504]);
const MAX_RETRY_ATTEMPTS = Number(import.meta.env.VITE_API_MAX_RETRIES || 1);
const MAX_FILE_UPLOAD_BYTES = 25 * 1024 * 1024; // 25MB

type UploadProgressHandler = (progressPercent: number) => void;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const validateFileUploadSize = (file: File, limitBytes = MAX_FILE_UPLOAD_BYTES) => {
  if (file.size > limitBytes) {
    throw new Error("File must be 25MB or smaller.");
  }
};

const toProgressPercent = (event: AxiosProgressEvent): number => {
  if (!event.total || event.total <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100)));
};

const createUploadProgressConfig = (onProgress?: UploadProgressHandler) => {
  if (!onProgress) {
    return undefined;
  }

  return {
    onUploadProgress: (event: AxiosProgressEvent) => {
      onProgress(toProgressPercent(event));
    },
  };
};

function optimizeCloudinaryImageUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const isCloudinaryImage =
      parsed.hostname === "res.cloudinary.com" &&
      parsed.pathname.includes("/image/upload/");

    if (!isCloudinaryImage) {
      return rawUrl;
    }

    if (
      parsed.pathname.includes("/image/upload/f_auto") ||
      parsed.pathname.includes("/image/upload/q_auto")
    ) {
      return rawUrl;
    }

    parsed.pathname = parsed.pathname.replace(
      "/image/upload/",
      "/image/upload/f_auto,q_auto/",
    );
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function resolveBackendAssetUrl(value?: string): string {
  const raw = (value || "").trim();
  if (!raw) return "";

  if (raw.startsWith("data:") || raw.startsWith("blob:")) {
    return raw;
  }

  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      const parsed = new URL(raw);
      const isLocal =
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "0.0.0.0" ||
        parsed.hostname.startsWith("192.168.") ||
        parsed.hostname.startsWith("10.") ||
        parsed.hostname.startsWith("172.");
      if (isLocal && BACKEND_ORIGIN) {
        const backendParsed = new URL(BACKEND_ORIGIN);
        parsed.hostname = backendParsed.hostname;
        parsed.port = backendParsed.port;
        parsed.protocol = backendParsed.protocol;
        return optimizeCloudinaryImageUrl(parsed.toString());
      }
    } catch {
      // fall through
    }
    return optimizeCloudinaryImageUrl(raw);
  }

  const normalizedPath = raw.startsWith("/") ? raw : `/${raw}`;
  return BACKEND_ORIGIN ? `${BACKEND_ORIGIN}${normalizedPath}` : normalizedPath;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: DEFAULT_API_TIMEOUT_MS,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor to add Firebase auth token
api.interceptors.request.use(
  async (config) => {
    if (
      typeof config.url === "string" &&
      UPLOAD_URL_PATTERN.test(config.url) &&
      (typeof config.timeout !== "number" || config.timeout < UPLOAD_REQUEST_TIMEOUT_MS)
    ) {
      // Cloud uploads can exceed cold-start latency on hosted backends.
      config.timeout = UPLOAD_REQUEST_TIMEOUT_MS;
    }

    // Let browser set multipart boundaries for FormData requests.
    if (config.data instanceof FormData && config.headers) {
      delete (config.headers as Record<string, unknown>)["Content-Type"];
      delete (config.headers as Record<string, unknown>)["content-type"];
    }

    // Skip if Authorization header is already set (e.g., manually passed)
    if (!config.headers.Authorization) {
      const user = auth?.currentUser;
      if (user) {
        try {
          const token = await user.getIdToken();
          config.headers.Authorization = `Bearer ${token}`;
        } catch (error) {
          console.error("Error getting auth token:", error);
        }
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Token refresh utility
const refreshToken = async () => {
  try {
    const user = auth?.currentUser;
    if (user) {
      const token = await user.getIdToken(true); // Force refresh
      return token;
    }
    return null;
  } catch (error) {
    console.error("Token refresh failed:", error);
    return null;
  }
};

// Response interceptor for handling auth errors with token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (!originalRequest) {
      return Promise.reject(error);
    }

    const method = String(originalRequest.method || "get").toLowerCase();
    const statusCode = Number(error?.response?.status || 0);
    const isTimeout = error?.code === "ECONNABORTED";
    const isNetworkIssue = !error?.response;
    const isRetryableStatus = RETRYABLE_STATUS_CODES.has(statusCode);
    const isUploadRequest =
      typeof originalRequest.url === "string" &&
      UPLOAD_URL_PATTERN.test(originalRequest.url);
    const isSafeRetryMethod = ["get", "head", "options"].includes(method);
    const canRetryRequest = isSafeRetryMethod || isUploadRequest;
    const currentRetryCount = Number((originalRequest as { _networkRetryCount?: number })._networkRetryCount || 0);

    if (
      canRetryRequest &&
      (isTimeout || isNetworkIssue || isRetryableStatus) &&
      currentRetryCount < MAX_RETRY_ATTEMPTS
    ) {
      (originalRequest as { _networkRetryCount?: number })._networkRetryCount =
        currentRetryCount + 1;
      const waitMs = 1200 * (currentRetryCount + 1);
      await sleep(waitMs);
      return api(originalRequest);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      // If the admin preview iframe is active, skip global sign-out so that
      // a 401 triggered by the embedded customer page doesn't log the admin
      // out of their session.
      const isAdminPreviewActive =
        typeof window !== "undefined" &&
        window.localStorage?.getItem("__kst_admin_preview_active") === "1";

      try {
        const newToken = await refreshToken();
        if (newToken) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return api(originalRequest);
        } else if (!isAdminPreviewActive) {
          // If refresh fails, sign out user
          try {
            await auth?.signOut();
          } catch (signOutError) {
            console.error("Error signing out:", signOutError);
          }
        }
      } catch {
        if (!isAdminPreviewActive) {
          try {
            await auth?.signOut();
          } catch (signOutError) {
            console.error("Error signing out:", signOutError);
          }
        }
      }
    }

    return Promise.reject(error);
  },
);

// Backend API Product response
export interface BackendProduct {
  id: number;
  name: string;
  slug: string;
  description: string;
  price: number;
  sale_price?: string | number | null;
  effective_price?: string | number;
  is_on_sale?: boolean;
  after_voucher_price?: string | number | null;
  voucher_code?: string | null;
  voucher_discount_type?: "percentage" | "fixed" | null;
  voucher_value?: string | number | null;
  sale_starts_at?: string | null;
  sale_ends_at?: string | null;
  category?: string;
  category_slug?: string;
  category_name?: string;
  image_url: string;
  in_stock: boolean;
  variant_attributes: Array<{ name: string; values: string[] }>;
  available_attribute_values: Record<string, string[]>;
  rating: number;
  review_count: number;
  allow_preorder?: boolean;
  preorder_message?: string;
  is_active: boolean;
  is_personalized: boolean;
  is_customizable?: boolean;
  material?: 'wood' | 'slate' | 'glass';
  customization_display_name?: string;
  customization_preview_image_url?: string;
  customization_supports_3d?: boolean;
  customization_3d_model_url?: string;
  customization_placements?: Array<{
    id: string;
    label: string;
    description?: string;
    svgX: number;
    svgY: number;
    width?: number;
    height?: number;
    rotation?: number;
    shape?: string;
    cornerRadius?: number;
    imageIndex?: number;
  }>;
  customization_image_rotations?: Record<string, number>;
  customization_image_scale?: number;
  customization_available_images?: string[];
}

export interface CustomizationPlacementZone {
  id: string;
  label: string;
  description?: string;
  svgX: number;
  svgY: number;
  width: number;
  height: number;
  rotation?: number;
  shape?: 'rectangle' | 'circle';
  cornerRadius?: number;
  imageIndex?: number;
  material?: 'wood' | 'slate' | 'glass';
}

export interface CustomizableProductOption {
  id: number;
  name: string;
  categorySlug: string;
  material?: 'wood' | 'slate' | 'glass';
  displayName: string;
  description: string;
  price: number;
  previewImageUrl: string;
  supports3d: boolean;
  model3dUrl: string;
  placements: CustomizationPlacementZone[];
  imageRotations: Record<number, number>;
  imageScale: number;
  customizableImages: string[];
  inStock?: boolean;
  totalStock?: number;
}

// Backend Product Image
export interface BackendProductImage {
  id: number;
  url: string;
  alt_text: string;
  is_primary: boolean;
  display_order: number;
}

// Backend Product Detail response (with variants and images)
export interface BackendProductDetail extends BackendProduct {
  variants: ProductVariant[];
  images: BackendProductImage[];
  total_stock: number;
  total_sold: number;
  created_at: string;
  updated_at: string;
}

export interface ProductVariant {
  id: number;
  product: number;
  sku: string;
  attributes: Record<string, string>;
  image_url: string;
  image_urls?: string[];
  price: number;
  /** Pre-sale price including this variant's adjustment; null when not on sale. */
  original_price?: number | null;
  stock_quantity: number;
  is_available: boolean;
  is_personalized: boolean;
}

// Frontend Product interface (for compatibility with existing code)
export interface Product {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  isOnSale?: boolean;
  /** Cheapest achievable price for one unit using an advertised voucher. */
  afterVoucherPrice?: number;
  voucherCode?: string;
  /** 'percentage' | 'fixed' — how to word the coupon label. */
  voucherDiscountType?: CouponDiscountType;
  /** Percent off, or pesos off, matching voucherDiscountType. */
  voucherValue?: number;
  image: string;
  images?: string[];
  category: string;
  description: string;
  rating: number;
  reviews: number;
  inStock: boolean;
  variantAttributes?: Array<{ name: string; values: string[] }>;
  availableAttributeValues?: Record<string, string[]>;
  slug?: string;
  variants?: ProductVariant[];
  allowPreorder?: boolean;
  preorderMessage?: string;
  isPersonalized: boolean;
  isCustomizable?: boolean;
  material?: 'wood' | 'slate' | 'glass';
  customizationDisplayName?: string;
  customizationSupports3d?: boolean;
  customizationAvailableImages?: string[];
  totalStock?: number;
  totalSold?: number;
}

// Paginated response from backend
export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// Transform backend product to frontend format
export function transformProduct(
  backendProduct: BackendProduct | BackendProductDetail,
): Product {
  // Extract image URLs from images array if available
  const images =
    "images" in backendProduct && backendProduct.images
      ? backendProduct.images
          .sort((a, b) => a.display_order - b.display_order)
          .map((img) => resolveBackendAssetUrl(img.url))
      : [];

  return {
    id: String(backendProduct.id),
    name: backendProduct.name,
    // effective_price is what checkout will charge; price is the pre-sale
    // figure kept only for the struck-through comparison.
    price: Number(backendProduct.effective_price ?? backendProduct.price),
    originalPrice: backendProduct.is_on_sale ? Number(backendProduct.price) : undefined,
    isOnSale: backendProduct.is_on_sale === true,
    afterVoucherPrice:
      backendProduct.after_voucher_price != null
        ? Number(backendProduct.after_voucher_price)
        : undefined,
    voucherCode: backendProduct.voucher_code ?? undefined,
    voucherDiscountType: backendProduct.voucher_discount_type ?? undefined,
    voucherValue:
      backendProduct.voucher_value != null ? Number(backendProduct.voucher_value) : undefined,
    image:
      resolveBackendAssetUrl(backendProduct.image_url) ||
      (images.length > 0 ? images[0] : ""),
    images: images.length > 0 ? images : undefined,
    category:
      backendProduct.category_slug ||
      backendProduct.category ||
      backendProduct.category_name ||
      "",
    description: backendProduct.description,
    rating: backendProduct.rating,
    reviews: backendProduct.review_count,
    inStock: backendProduct.in_stock,
    variantAttributes:
      "variant_attributes" in backendProduct
        ? (backendProduct as unknown as Record<string, unknown>).variant_attributes as Product["variantAttributes"]
        : undefined,
    availableAttributeValues:
      "available_attribute_values" in backendProduct
        ? (backendProduct as unknown as Record<string, unknown>).available_attribute_values as Product["availableAttributeValues"]
        : undefined,
    slug: backendProduct.slug,
    variants:
      "variants" in backendProduct ? backendProduct.variants : undefined,
    allowPreorder: Boolean(backendProduct.allow_preorder),
    preorderMessage: backendProduct.preorder_message || undefined,
    isPersonalized: backendProduct.is_personalized,
    isCustomizable: backendProduct.is_customizable,
    material: backendProduct.material,
    customizationDisplayName: backendProduct.customization_display_name,
    customizationSupports3d: backendProduct.customization_supports_3d,
    customizationAvailableImages: Array.isArray(backendProduct.customization_available_images)
      ? backendProduct.customization_available_images.map((url) => resolveBackendAssetUrl(url))
      : [],
    totalStock:
      "total_stock" in backendProduct ? backendProduct.total_stock : undefined,
    totalSold:
      "total_sold" in backendProduct ? backendProduct.total_sold : undefined,
  };
}

const ALLOWED_IMAGE_ROTATIONS = [0, 90, 180, 270];

// Normalizes a {"<imageIndex>": degrees} JSON object into a Record<number, number>,
// clamping each value to an allowed rotation and defaulting invalid entries to 0.
function normalizeImageRotations(raw: unknown): Record<number, number> {
  const result: Record<number, number> = {};
  if (!raw || typeof raw !== "object") return result;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const index = Number(key);
    if (!Number.isFinite(index)) continue;
    const degrees = Number(value);
    const normalized = Number.isFinite(degrees) ? ((degrees % 360) + 360) % 360 : 0;
    result[index] = ALLOWED_IMAGE_ROTATIONS.includes(normalized) ? normalized : 0;
  }
  return result;
}

// Transform backend product to admin format
function transformAdminProduct(
  backendProduct: Record<string, any>, // eslint-disable-line @typescript-eslint/no-explicit-any -- raw API response
): AdminProduct {
  // Transform images array if it exists (array of objects with url property)
  const images = backendProduct.images
    ? backendProduct.images.map((img: string | Record<string, string>) => 
        resolveBackendAssetUrl(typeof img === "string" ? img : img.url || String(img))
      )
    : [];

  const variantStockTotal = Array.isArray(backendProduct.variants)
    ? backendProduct.variants.reduce(
        (sum: number, variant: Record<string, unknown>) =>
          sum + (typeof variant.stock_quantity === "number"
            ? variant.stock_quantity
            : typeof variant.stock_quantity === "string"
              ? parseInt(variant.stock_quantity, 10) || 0
              : 0),
        0,
      )
    : 0;

  const normalizedTotalStock =
    typeof backendProduct.total_stock === "number"
      ? backendProduct.total_stock
      : typeof backendProduct.total_stock === "string"
        ? parseInt(backendProduct.total_stock, 10)
        : variantStockTotal;
  
  return {
    id: String(backendProduct.id),
    name: backendProduct.name || "",
    description: backendProduct.description || "",
    category: backendProduct.category_name || "other",
    price: parseFloat(backendProduct.base_price || backendProduct.price || 0),
    discountPrice:
      backendProduct.sale_price != null ? parseFloat(backendProduct.sale_price) : undefined,
    saleStartsAt: backendProduct.sale_starts_at ?? null,
    saleEndsAt: backendProduct.sale_ends_at ?? null,
    stock: Number.isFinite(normalizedTotalStock)
      ? Math.max(0, normalizedTotalStock)
      : 0,
    image:
      resolveBackendAssetUrl(backendProduct.image_url) ||
      (images.length > 0 ? images[0] : ""),
    images: images,
    status: backendProduct.status || (backendProduct.is_active !== false ? "active" : "inactive"),
    sku: backendProduct.sku || `PROD-${backendProduct.id}`,
    createdAt: backendProduct.created_at || new Date().toISOString(),
    updatedAt: backendProduct.updated_at || new Date().toISOString(),
    allowPreorder: Boolean(backendProduct.allow_preorder),
    preorderMessage:
      typeof backendProduct.preorder_message === "string"
        ? backendProduct.preorder_message
        : "",
    isPersonalized: backendProduct.is_personalized || false,
    isCustomizable: Boolean(backendProduct.is_customizable),
    material: backendProduct.material || "wood",
    customizationDisplayName:
      typeof backendProduct.customization_display_name === "string"
        ? backendProduct.customization_display_name
        : "",
    customizationPreviewImageUrl:
      typeof backendProduct.customization_preview_image_url === "string"
        ? backendProduct.customization_preview_image_url
        : "",
    customizationSupports3d: Boolean(backendProduct.customization_supports_3d),
    customization3dModelUrl:
      typeof backendProduct.customization_3d_model_url === "string"
        ? backendProduct.customization_3d_model_url
        : "",
    customizationAvailableImages: Array.isArray(backendProduct.customization_available_images)
      ? backendProduct.customization_available_images.map((url: string) => resolveBackendAssetUrl(url))
      : [],
    customizationPlacements: Array.isArray(backendProduct.customization_placements)
      ? (backendProduct.customization_placements as Array<{
          id?: unknown;
          label?: unknown;
          description?: unknown;
          svgX?: unknown;
          svgY?: unknown;
          rotation?: unknown;
          width?: unknown;
          height?: unknown;
        }>)
          .filter(
            (entry) =>
              entry &&
              typeof entry.id === "string" &&
              typeof entry.label === "string" &&
              Number.isFinite(Number(entry.svgX)) &&
              Number.isFinite(Number(entry.svgY)),
          )
          .map((entry) => {
            const rotation = Number.isFinite(Number(entry.rotation)) ? Number(entry.rotation) : 0;
            const rawW = Number(entry.width);
            const rawH = Number(entry.height);
            return {
              id: String(entry.id),
              label: String(entry.label),
              description:
                typeof entry.description === "string" ? entry.description : undefined,
              svgX: Number(entry.svgX),
              svgY: Number(entry.svgY),
              width: Number.isFinite(rawW) && rawW > 0 ? rawW : 200,
              height: Number.isFinite(rawH) && rawH > 0 ? rawH : 120,
              rotation,
            };
          })
      : [],
    customizationImageRotations: normalizeImageRotations(backendProduct.customization_image_rotations),
    totalSold: typeof backendProduct.total_sold === "number"
      ? backendProduct.total_sold
      : typeof backendProduct.total_sold === "string"
        ? parseInt(backendProduct.total_sold, 10) || 0
        : 0,
    variantAttributes: Array.isArray(backendProduct.variant_attributes)
      ? backendProduct.variant_attributes
      : undefined,
    variants: Array.isArray(backendProduct.variants)
      ? backendProduct.variants
      : undefined,
  };
}

// Helper function to safely parse decimal fields (Django DecimalField sends as string)
function parseDecimal(value: unknown): number {
  if (typeof value === "string") {
    return parseFloat(value);
  }
  return typeof value === "number" ? value : 0;
}

// Transform cart item response to ensure numeric prices
function transformCartItem(item: any): CartItemResponse { // eslint-disable-line @typescript-eslint/no-explicit-any -- raw API response
  return {
    ...item,
    product_image: resolveBackendAssetUrl(item.product_image),
    is_preorder: Boolean(item.is_preorder),
    preorder_message:
      typeof item.preorder_message === "string" ? item.preorder_message : "",
    unit_price: parseDecimal(item.unit_price),
    line_total: parseDecimal(item.line_total),
  };
}

// Transform cart response to ensure numeric prices
function transformCart(cart: any): CartResponse { // eslint-disable-line @typescript-eslint/no-explicit-any -- raw API response
  return {
    ...cart,
    items: cart.items ? cart.items.map(transformCartItem) : [],
    subtotal: parseDecimal(cart.subtotal),
  };
}

// Transform order item response to ensure numeric prices
function transformOrderItem(item: any): OrderItemResponse { // eslint-disable-line @typescript-eslint/no-explicit-any -- raw API response
  return {
    ...item,
    product_image: resolveBackendAssetUrl(item.product_image),
    unit_price: parseDecimal(item.unit_price),
    line_total: parseDecimal(item.line_total),
    cogs_unit_snapshot:
      item.cogs_unit_snapshot === null || item.cogs_unit_snapshot === undefined
        ? null
        : parseDecimal(item.cogs_unit_snapshot),
    cogs_total_snapshot:
      item.cogs_total_snapshot === null || item.cogs_total_snapshot === undefined
        ? null
        : parseDecimal(item.cogs_total_snapshot),
    cogs_locked_at:
      typeof item.cogs_locked_at === "string" ? item.cogs_locked_at : null,
  };
}

function transformDelivery(delivery: any): DeliveryResponse { // eslint-disable-line @typescript-eslint/no-explicit-any -- raw API response
  return {
    ...delivery,
    fee_amount:
      delivery.fee_amount === null || delivery.fee_amount === undefined
        ? null
        : parseDecimal(delivery.fee_amount),
  };
}

// Transform order response to ensure numeric prices
function transformOrder(order: any): OrderResponse { // eslint-disable-line @typescript-eslint/no-explicit-any -- raw API response
  return {
    ...order,
    items: order.items ? order.items.map(transformOrderItem) : [],
    subtotal: parseDecimal(order.subtotal),
    shipping_cost: parseDecimal(order.shipping_cost),
    total: parseDecimal(order.total),
    delivery: order.delivery ? transformDelivery(order.delivery) : null,
  };
}

function transformReview(review: ReviewResponse): ReviewResponse {
  return {
    ...review,
    user_avatar_url: review.user_avatar_url
      ? resolveBackendAssetUrl(review.user_avatar_url)
      : review.user_avatar_url,
    product_image_url: review.product_image_url
      ? resolveBackendAssetUrl(review.product_image_url)
      : review.product_image_url,
    image_url: resolveBackendAssetUrl(review.image_url),
    image_urls: Array.isArray(review.image_urls)
      ? review.image_urls.map(resolveBackendAssetUrl)
      : review.image_urls,
  };
}

function transformRecentActivity(activity: any): RecentActivity { // eslint-disable-line @typescript-eslint/no-explicit-any -- raw API response
  const normalizedType =
    activity?.type === "order" ||
    activity?.type === "product" ||
    activity?.type === "user" ||
    activity?.type === "warehouse" ||
    activity?.type === "review" ||
    activity?.type === "category" ||
    activity?.type === "system"
      ? activity.type
      : "system";

  const normalizedStatus =
    activity?.status === "success" ||
    activity?.status === "warning" ||
    activity?.status === "error" ||
    activity?.status === "info"
      ? activity.status
      : "info";

  return {
    id: String(activity?.id ?? ""),
    type: normalizedType,
    message: String(activity?.message ?? ""),
    timestamp: String(
      activity?.timestamp ?? activity?.created_at ?? new Date().toISOString(),
    ),
    user:
      typeof activity?.user === "string"
        ? activity.user
        : typeof activity?.user_name === "string"
          ? activity.user_name
          : undefined,
    status: normalizedStatus,
  };
}

function transformAdminWarehouse(raw: any): Warehouse { // eslint-disable-line @typescript-eslint/no-explicit-any -- raw API response
  const location = raw?.location || {};
  const warehouseRole: "supply" | "fulfillment" =
    raw?.warehouse_role === "supply" ? "supply" : "fulfillment";

  return {
    id: String(raw?.id ?? ""),
    name: String(raw?.name ?? ""),
    warehouseRole,
    description: String(raw?.description ?? ""),
    flowPosition: Number(raw?.flow_position ?? 100),
    flowStage: String(raw?.flow_stage ?? ""),
    flowRole:
      raw?.flow_role === "source" ||
      raw?.flow_role === "node" ||
      raw?.flow_role === "destination"
        ? raw.flow_role
        : undefined,
    location: {
      address: String(location?.address ?? raw?.address ?? ""),
      city: String(location?.city ?? raw?.city ?? ""),
      state: String(location?.state ?? raw?.state ?? ""),
      zipCode: String(location?.zipCode ?? raw?.zip_code ?? ""),
      country: String(location?.country ?? raw?.country ?? ""),
    },
    manager: String(raw?.manager ?? ""),
    totalProducts: Number(raw?.total_products ?? 0),
    totalValue: parseDecimal(raw?.total_value),
    capacity: Number(raw?.capacity ?? 0),
    utilizationRate: Number(raw?.utilization_rate ?? 0),
    status:
      raw?.status === "active" ||
      raw?.status === "inactive" ||
      raw?.status === "maintenance"
        ? raw.status
        : "inactive",
    createdAt: String(raw?.created_at ?? new Date().toISOString()),
    lastUpdated: String(raw?.updated_at ?? new Date().toISOString()),
  };
}

function transformAdminInventoryItem(raw: any): InventoryItem { // eslint-disable-line @typescript-eslint/no-explicit-any -- raw API response
  const quantity = Number(raw?.quantity ?? 0);
  const reservedQuantity = Number(raw?.reserved_quantity ?? 0);

  return {
    id: String(raw?.id ?? ""),
    productId: String(raw?.product ?? raw?.external_product_id ?? ""),
    productName: String(raw?.product_name ?? ""),
    sku: String(raw?.sku ?? ""),
    warehouseId: String(raw?.warehouse ?? ""),
    warehouseName: String(raw?.warehouse_name ?? ""),
    quantity,
    reservedQuantity,
    availableQuantity: Number(raw?.available_quantity ?? Math.max(quantity - reservedQuantity, 0)),
    reorderPoint: Number(raw?.reorder_point ?? 0),
    maxStock: Number(raw?.max_stock ?? 0),
    unitCost: parseDecimal(raw?.unit_cost),
    totalValue: parseDecimal(raw?.total_value),
    lastRestocked: String(raw?.last_restocked ?? new Date().toISOString()),
    supplier: String(raw?.supplier ?? ""),
    category: String(raw?.category ?? ""),
    status:
      raw?.status === "in-stock" ||
      raw?.status === "low-stock" ||
      raw?.status === "out-of-stock" ||
      raw?.status === "discontinued"
        ? raw.status
        : "out-of-stock",
  };
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  image_url?: string;
  product_count: number;
  display_order?: number;
  is_active?: boolean;
}

export interface TrustStatsOverrides {
  happy_customers: number | null;
  show_happy_customers: boolean;
  show_average_rating: boolean;
  show_products_created: boolean;
}

export interface SampleDesign {
  id: string;
  title: string;
  description: string;
  image_url: string;
  product_slug: string;
}

export interface StorefrontBranding {
  site_name: string;
  site_logo_url: string;
  hero_headline: string;
  hero_subtitle: string;
  hero_image_url: string;
}

export interface StorefrontRevision {
  id: number;
  section: string;
  saved_by_email: string;
  created_at: string;
}

export interface StorefrontSettingsResponse {
  hero_category_limit: number;
  hero_category_slugs: string[];
  hero_categories: Category[];
  source: "custom" | "fallback";
  updated_at?: string;
  total_customers: number;
  total_products: number;
  average_rating: number;
  trust_stats_overrides: TrustStatsOverrides;
  landing_theme: string | null;
  custom_background_image: string | null;
  christmas_theme_date: string | null;
  new_year_theme_date: string | null;
  anniversary_theme_date: string | null;
  custom_theme_date: string | null;
  site_name: string;
  site_logo_url: string;
  hero_headline: string;
  hero_subtitle: string;
  hero_image_url: string;
  sample_designs: SampleDesign[];
}

// Coupon types
export type CouponDiscountType = "percentage" | "fixed";

export interface Coupon {
  id: number;
  code: string;
  description: string;
  discount_type: CouponDiscountType;
  value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  max_uses: number | null;
  max_uses_per_customer: number | null;
  used_count: number;
  remaining_uses: number | null;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
  is_expired: boolean;
  show_on_products: boolean;
}

/** Server-computed preview of what a code is worth for the caller's cart. */
export interface CouponPreview {
  /** True when the server applied this without the shopper typing a code. */
  autoApplied?: boolean;
  code: string;
  description: string;
  discount_type: CouponDiscountType;
  value: number;
  subtotal: number;
  discount_amount: number;
  new_total: number;
}

/** A voucher option in the checkout picker. */
export interface VoucherOption {
  code: string;
  description: string;
  discount_type: CouponDiscountType;
  value: number;
  min_order_amount: number;
  discount_amount: number;
  eligible: boolean;
  /** Why it cannot be used — shown under a greyed-out option. */
  reason: string;
  /** The one auto-applied when the shopper has not chosen. */
  is_best: boolean;
}

export type CouponInput = Partial<Omit<Coupon, "id" | "used_count" | "remaining_uses" | "is_expired">>;

const transformCoupon = (data: any): Coupon => ({
  id: Number(data?.id ?? 0),
  code: typeof data?.code === "string" ? data.code : "",
  description: typeof data?.description === "string" ? data.description : "",
  discount_type: data?.discount_type === "fixed" ? "fixed" : "percentage",
  value: parseFloat(data?.value ?? 0),
  min_order_amount: parseFloat(data?.min_order_amount ?? 0),
  max_discount_amount:
    data?.max_discount_amount != null ? parseFloat(data.max_discount_amount) : null,
  max_uses: data?.max_uses != null ? Number(data.max_uses) : null,
  max_uses_per_customer:
    data?.max_uses_per_customer != null ? Number(data.max_uses_per_customer) : null,
  used_count: Number(data?.used_count ?? 0),
  remaining_uses: data?.remaining_uses != null ? Number(data.remaining_uses) : null,
  starts_at: typeof data?.starts_at === "string" ? data.starts_at : null,
  expires_at: typeof data?.expires_at === "string" ? data.expires_at : null,
  is_active: data?.is_active !== false,
  is_expired: data?.is_expired === true,
  show_on_products: data?.show_on_products === true,
});

// Promotion types
export type PromotionKind = "announcement" | "banner";
export type PromotionPlacement = "global" | "home" | "category";
export type PromotionStyle = "sale" | "info" | "success" | "holiday" | "custom";

/** What the storefront receives — schedule already resolved server-side. */
export interface Promotion {
  id: number;
  kind: PromotionKind;
  message: string;
  subtitle: string;
  discount_code: string;
  cta_label: string;
  cta_url: string;
  image_url: string;
  style: PromotionStyle;
  background_color: string;
  text_color: string;
  placement: PromotionPlacement;
  dismissible: boolean;
  priority: number;
  updated_at: string;
}

/** Whether the advertised code still resolves to a usable coupon. */
export type DiscountCodeStatus =
  | "none"
  | "live"
  | "missing"
  | "inactive"
  | "expired"
  | "used_up";

/** Admin view — adds the scheduling and targeting fields. */
export interface AdminPromotion extends Promotion {
  name: string;
  discount_code_status: DiscountCodeStatus;
  category_slugs: string[];
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  is_live: boolean;
  created_at: string;
}

export type PromotionInput = Partial<
  Omit<AdminPromotion, "id" | "is_live" | "discount_code_status" | "created_at" | "updated_at">
>;

const PROMOTION_KINDS: PromotionKind[] = ["announcement", "banner"];
const PROMOTION_PLACEMENTS: PromotionPlacement[] = ["global", "home", "category"];
const PROMOTION_STYLES: PromotionStyle[] = ["sale", "info", "success", "holiday", "custom"];

const asString = (value: unknown): string => (typeof value === "string" ? value : "");

const transformPromotion = (data: any): Promotion => ({
  id: Number(data?.id ?? 0),
  kind: PROMOTION_KINDS.includes(data?.kind) ? data.kind : "announcement",
  message: asString(data?.message),
  subtitle: asString(data?.subtitle),
  discount_code: asString(data?.discount_code),
  cta_label: asString(data?.cta_label),
  cta_url: asString(data?.cta_url),
  image_url: asString(data?.image_url),
  style: PROMOTION_STYLES.includes(data?.style) ? data.style : "sale",
  background_color: asString(data?.background_color),
  text_color: asString(data?.text_color),
  placement: PROMOTION_PLACEMENTS.includes(data?.placement) ? data.placement : "global",
  dismissible: data?.dismissible !== false,
  priority: typeof data?.priority === "number" ? data.priority : 0,
  updated_at: asString(data?.updated_at),
});

const DISCOUNT_CODE_STATUSES: DiscountCodeStatus[] = [
  "none",
  "live",
  "missing",
  "inactive",
  "expired",
  "used_up",
];

const transformAdminPromotion = (data: any): AdminPromotion => ({
  ...transformPromotion(data),
  name: asString(data?.name),
  discount_code_status: DISCOUNT_CODE_STATUSES.includes(data?.discount_code_status)
    ? data.discount_code_status
    : "none",
  category_slugs: Array.isArray(data?.category_slugs)
    ? data.category_slugs.filter((slug: unknown): slug is string => typeof slug === "string")
    : [],
  starts_at: typeof data?.starts_at === "string" ? data.starts_at : null,
  ends_at: typeof data?.ends_at === "string" ? data.ends_at : null,
  is_active: data?.is_active !== false,
  is_live: data?.is_live === true,
  created_at: asString(data?.created_at),
});

// Cart types
export interface CartItemResponse {
  id: number;
  product_id: number;
  product_name: string;
  product_image: string;
  variant_id: number | null;
  variant_info: string;
  is_available: boolean;
  available_stock: number;
  is_preorder?: boolean;
  preorder_message?: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  is_personalized: boolean;
  design_name: string;
  design_preview_url: string;
  design_payload: Record<string, unknown>;
}

export interface CartResponse {
  id: number;
  items: CartItemResponse[];
  total_items: number;
  subtotal: number;
  updated_at: string;
}

export interface LocalCartItem {
  product_id: number;
  variant_id?: number;
  quantity: number;
  is_personalized?: boolean;
  design_name?: string;
  design_preview_url?: string;
  design_payload?: Record<string, unknown>;
}

// Order types
export interface OrderItemResponse {
  id: number;
  product_id: number | null;
  product_name: string;
  product_image: string;
  variant_info: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  is_personalized: boolean;
  design_name: string;
  design_preview_url: string;
  design_payload: Record<string, unknown>;
  is_preorder?: boolean;
  preorder_message?: string;
  preorder_queue_position?: number | null;
  fulfilled_quantity?: number;
  cogs_unit_snapshot?: number | null;
  cogs_total_snapshot?: number | null;
  cogs_locked_at?: string | null;
  has_review: boolean;
}

export type CourierCode =
  | "lalamove"
  | "grab_express"
  | "jnt"
  | "flash"
  | "ninjavan"
  | "entrego"
  | "lbc"
  | "other";

/** A third-party courier booking recorded by an admin.
 *
 * `fee_amount` is what the customer hands the rider on arrival — it is NOT
 * part of `OrderResponse.total` and must never be added to it.
 */
export interface DeliveryResponse {
  id: number;
  courier: CourierCode;
  courier_display: string;
  courier_other_name: string;
  tracking_number: string;
  booking_reference: string;
  tracking_url: string;
  /** Parsed to a number by `transformDelivery`, per the client-side Decimal convention. */
  fee_amount: number | null;
  estimated_delivery_date: string | null;
  notes: string;
  booked_by_name: string;
  booked_at: string;
  updated_at: string;
}

export interface DeliveryBookingPayload {
  courier: CourierCode;
  courier_other_name?: string;
  tracking_number?: string;
  booking_reference?: string;
  tracking_url?: string;
  fee_amount?: string | number | null;
  estimated_delivery_date?: string | null;
  notes?: string;
}

export const COURIER_OPTIONS: ReadonlyArray<{ value: CourierCode; label: string }> = [
  { value: "lalamove", label: "Lalamove" },
  { value: "grab_express", label: "Grab Express" },
  { value: "jnt", label: "J&T Express" },
  { value: "flash", label: "Flash Express" },
  { value: "ninjavan", label: "Ninja Van" },
  { value: "entrego", label: "Entrego" },
  { value: "lbc", label: "LBC" },
  { value: "other", label: "Other" },
];

export interface OrderResponse {
  id: number;
  order_number: string;
  status: string;
  items: OrderItemResponse[];
  subtotal: number;
  shipping_cost: number;
  total: number;
  shipping_address_id: number | null;
  shipping_recipient_name: string;
  shipping_phone: string;
  shipping_street_address: string;
  shipping_barangay: string;
  shipping_city: string;
  shipping_province: string;
  shipping_region: string;
  shipping_postal_code: string;
  shipping_country: string;
  shipping_latitude: number | null;
  shipping_longitude: number | null;
  shipping_full_address: string;
  payment_method: string;
  customer_notes: string;
  has_preorder_items?: boolean;
  preorder_items_count?: number;
  in_stock_items_count?: number;
  fulfillment_split?: "in_stock_only" | "preorder_only" | "mixed";
  preorder_confirmation?: string;
  delivery?: DeliveryResponse | null;
  checkout_url?: string;
  checkout_session_id?: string;
  payment_error?: string;
  created_at: string;
  paid_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  skipped_items?: Array<{
    cart_item_id?: number;
    product_id?: number;
    product_name?: string;
    variant_id?: number;
    reason: string;
    message: string;
    available_stock?: number;
    requested_quantity?: number;
  }>;
}

export interface AdminOrderResponse extends OrderResponse {
  user_id: number | null;
  user_email: string;
  user_name: string;
  admin_notes: string;
  updated_at: string;
}

// Admin notification types
export interface AdminNotificationItem {
  id: number;
  notification_type: string;
  notification_type_display: string;
  severity: "info" | "success" | "warning" | "error";
  title: string;
  message: string;
  is_read: boolean;
  target_type: string;
  target_id: string;
  created_at: string;
}

export interface AdminNotificationsResponse {
  results: AdminNotificationItem[];
  unread_count: number;
}

export interface ShippingInfo {
  address_id: number;
  customer_notes?: string;
  payment_method?: string;
  cart_item_ids?: number[];
  coupon_code?: string;
  /** False when the shopper removed the auto-applied coupon. */
  apply_best_coupon?: boolean;
}

// Review types
export interface ReviewResponse {
  id: number;
  user: number;
  user_display_name: string;
  user_avatar_url?: string;
  product: number;
  product_name: string;
  product_image_url?: string;
  order_item: number | null;
  order_number: string | null;
  rating: number;
  title: string;
  comment: string;
  image_url: string;
  image_urls?: string[];
  likes_count: number;
  liked_by_current_user: boolean;
  is_approved: boolean;
  show_on_landing?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReviewLikeResponse {
  liked: boolean;
  liked_by_current_user: boolean;
  likes_count: number;
}

export interface ReviewCreateInput {
  order_item_id: number;
  rating: number;
  title?: string;
  comment: string;
  image_url?: string;
  image_urls?: string[];
}

export interface ReviewUpdateInput {
  rating?: number;
  title?: string;
  comment?: string;
  image_url?: string;
  image_urls?: string[];
}

export type DesignTemplateKind = "kst-design" | "kst-pre-design" | "kst-ready-made";

export interface ReadyMadeEditableField {
  id: string;
  label: string;
  placeholder: string;
  font_family: string;
  font_size: number;
  font_weight: string;
  font_style: string;
  color: string;
  x_percent: number;
  y_percent: number;
  text_anchor: "start" | "middle" | "end";
  letter_spacing: number;
  max_chars: number;
  required: boolean;
  /** Width of the text container as a percentage of canvas width (auto-shrink area). */
  text_container_width_percent?: number;
  /** Height of the text container as a percentage of canvas height (auto-shrink area). */
  text_container_height_percent?: number;
  /** Whether the customer is allowed to change the font for this field. */
  allow_font_change?: boolean;
}

export interface ReadyMadeDesignPayload {
  background_url: string;
  width: number;
  height: number;
  editable_fields: ReadyMadeEditableField[];
  /** Artwork position/size as a percentage of canvas, centered box model. Defaults to 50/50/90/90. */
  image_x?: number;
  image_y?: number;
  image_width?: number;
  image_height?: number;
}

export interface DesignTemplateResponse {
  id: number;
  name: string;
  slug: string;
  description: string;
  template_kind: DesignTemplateKind;
  is_editable: boolean;
  design_payload: Record<string, unknown>;
  preview_url: string;
  thumbnail_url: string;
  is_active: boolean;
  created_by?: number | null;
  created_by_username?: string;
  created_at: string;
  updated_at: string;
}

export interface DesignTemplateCreateInput {
  name: string;
  description?: string;
  template_kind: DesignTemplateKind;
  design_payload?: Record<string, unknown>;
  preview_url?: string;
  thumbnail_url?: string;
  is_active?: boolean;
}

export type DesignElementSource = "iconify";

export interface DesignElementResponse {
  id: number;
  name: string;
  slug: string;
  source: DesignElementSource;
  icon_ref: string;
  preview_url?: string | null;
  is_active: boolean;
  created_by?: number | null;
  created_by_username?: string;
  created_at: string;
  updated_at: string;
}

export interface DesignElementCreateInput {
  name: string;
  source: DesignElementSource;
  icon_ref: string;
  preview_url?: string;
  is_active?: boolean;
}

export interface IconProviderInfo {
  key: DesignElementSource;
  label: string;
  client_side: boolean;
  configured: boolean;
  recolorable: boolean;
}

export interface ProviderIconSearchResult {
  id: string;
  label: string;
  preview_url: string;
  attribution?: string | null;
}

export interface SystemFontResponse {
  id: number;
  name: string;
  font_data?: string;
  is_active: boolean;
  uploaded_by?: number | null;
  uploaded_by_username?: string;
  created_at: string;
  updated_at: string;
}

export interface SystemFontCreateInput {
  name: string;
  font_data: string;
  is_active?: boolean;
}

// Wishlist types
export interface WishlistItem {
  id: number;
  product_id: number;
  product_name: string;
  product_price: number;
  product_image?: string;
  product_category?: string;
  product_description?: string;
  product_in_stock?: boolean;
  product_total_stock?: number;
  added_at: string;
}

// User Address types
export interface UserAddress {
  id: number;
  label: string;
  label_display: string;
  recipient_name: string;
  phone: string;
  street_address: string;
  barangay: string;
  city: string;
  province: string;
  region: string;
  postal_code: string;
  country: string;
  region_code: string;
  province_code: string;
  city_code: string;
  barangay_code: string;
  is_default: boolean;
  notes: string;
  full_address: string;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  updated_at: string;
}

export interface UserAddressInput {
  label: string;
  recipient_name: string;
  phone: string;
  street_address: string;
  barangay: string;
  city: string;
  province: string;
  region: string;
  postal_code: string;
  country?: string;
  region_code: string;
  province_code: string;
  city_code: string;
  barangay_code: string;
  is_default?: boolean;
  notes?: string;
  latitude?: number | null;
  longitude?: number | null;
}

function normalizeStorefrontSettings(data: any): StorefrontSettingsResponse { // eslint-disable-line @typescript-eslint/no-explicit-any -- raw API response
  const rawOverrides = data?.trust_stats_overrides ?? {};
  return {
    hero_category_limit:
      typeof data?.hero_category_limit === "number" && data.hero_category_limit > 0
        ? data.hero_category_limit
        : 4,
    hero_category_slugs: Array.isArray(data?.hero_category_slugs)
      ? data.hero_category_slugs.filter(
          (value: unknown): value is string =>
            typeof value === "string" && value.trim().length > 0,
        )
      : [],
    hero_categories: Array.isArray(data?.hero_categories)
      ? data.hero_categories
      : [],
    source: data?.source === "custom" ? "custom" : "fallback",
    updated_at: typeof data?.updated_at === "string" ? data.updated_at : undefined,
    total_customers:
      typeof data?.total_customers === "number" && data.total_customers >= 0
        ? data.total_customers
        : 0,
    total_products:
      typeof data?.total_products === "number" && data.total_products >= 0
        ? data.total_products
        : 0,
    average_rating:
      typeof data?.average_rating === "number" && data.average_rating >= 0
        ? data.average_rating
        : 0,
    trust_stats_overrides: {
      happy_customers:
        typeof rawOverrides.happy_customers === "number" && rawOverrides.happy_customers >= 0
          ? rawOverrides.happy_customers
          : null,
      show_happy_customers: rawOverrides.show_happy_customers !== false,
      show_average_rating: rawOverrides.show_average_rating !== false,
      show_products_created: rawOverrides.show_products_created !== false,
    },
    landing_theme: typeof data?.landing_theme === "string" ? data.landing_theme : null,
    custom_background_image: typeof data?.custom_background_image === "string" ? data.custom_background_image : null,
    christmas_theme_date: typeof data?.christmas_theme_date === "string" ? data.christmas_theme_date : null,
    new_year_theme_date: typeof data?.new_year_theme_date === "string" ? data.new_year_theme_date : null,
    anniversary_theme_date: typeof data?.anniversary_theme_date === "string" ? data.anniversary_theme_date : null,
    custom_theme_date: typeof data?.custom_theme_date === "string" ? data.custom_theme_date : null,
    site_name: typeof data?.site_name === "string" ? data.site_name : "",
    site_logo_url: typeof data?.site_logo_url === "string" ? data.site_logo_url : "",
    hero_headline: typeof data?.hero_headline === "string" ? data.hero_headline : "",
    hero_subtitle: typeof data?.hero_subtitle === "string" ? data.hero_subtitle : "",
    hero_image_url: typeof data?.hero_image_url === "string" ? data.hero_image_url : "",
    sample_designs: Array.isArray(data?.sample_designs)
      ? data.sample_designs
          .filter(
            (entry: unknown): entry is Record<string, unknown> =>
              typeof entry === "object" && entry !== null,
          )
          .map(
            (entry: Record<string, unknown>, index: number): SampleDesign => ({
              id: typeof entry.id === "string" && entry.id ? entry.id : `sample-${index + 1}`,
              title: typeof entry.title === "string" ? entry.title : "",
              description: typeof entry.description === "string" ? entry.description : "",
              image_url: typeof entry.image_url === "string" ? entry.image_url : "",
              product_slug: typeof entry.product_slug === "string" ? entry.product_slug : "",
            }),
          )
          .filter((entry: SampleDesign) => entry.title && entry.image_url)
      : [],
  };
}

// API functions
export const apiService = {
  // Health check
  checkHealth: async () => {
    const response = await api.get("/health/");
    return response.data;
  },

  // Products
  getProducts: async (params?: {
    category?: string;
    page?: number;
    page_size?: number;
    ordering?: string;
    search?: string;
  }): Promise<Product[]> => {
    const response = await api.get("/products/", { params });
    const data = response.data;

    let transformed: Product[] = [];

    if (data.results) {
      transformed = data.results.map(transformProduct);
    } else if (Array.isArray(data)) {
      transformed = data.map(transformProduct);
    }

    return transformed;
  },

  getProductsPaginated: async (params?: {
    category?: string;
    page?: number;
    page_size?: number;
    ordering?: string;
    search?: string;
  }): Promise<PaginatedResponse<Product>> => {
    const response = await api.get("/products/", { params });
    const data = response.data;

    if (data.results) {
      return {
        count: data.count,
        next: data.next,
        previous: data.previous,
        results: data.results.map(transformProduct),
      };
    }

    return {
      count: data.length,
      next: null,
      previous: null,
      results: data.map(transformProduct),
    };
  },

  getProductById: async (id: number | string): Promise<Product> => {
    const response = await api.get(`/products/${id}/`);
    return transformProduct(response.data);
  },

  getProductsByIds: async (ids: (number | string)[]): Promise<Product[]> => {
    if (ids.length === 0) return [];
    const response = await api.get('/products/batch/', {
      params: { ids: ids.join(',') },
    });
    return (response.data as BackendProduct[]).map(transformProduct);
  },

  // Categories
  getCategories: async (): Promise<Category[]> => {
    const response = await api.get("/categories/");
    const data = response.data;
    const categories = Array.isArray(data) ? data : (data.results || []);
    const sorted = [...categories].sort((a, b) => {
      const orderDiff = (a.display_order ?? 9999) - (b.display_order ?? 9999);
      if (orderDiff !== 0) return orderDiff;
      return a.name.localeCompare(b.name);
    });

    return sorted.map((category) => ({
      ...category,
      image_url: resolveBackendAssetUrl(category.image_url),
    }));
  },

  getStorefrontSettings: async (): Promise<StorefrontSettingsResponse> => {
    const response = await api.get("/storefront-settings/");
    return normalizeStorefrontSettings(response.data);
  },

  /**
   * Ask the server what a coupon is worth for the current cart.
   *
   * Preview only — checkout recomputes the discount from the code, so the
   * amount returned here is never what gets charged, just what gets shown.
   */
  previewCoupon: async (code: string, cartItemIds?: number[]): Promise<CouponPreview> => {
    const response = await api.post("/coupons/preview/", {
      code,
      ...(cartItemIds && cartItemIds.length > 0 ? { cart_item_ids: cartItemIds } : {}),
    });
    return {
      code: response.data?.code ?? "",
      description: response.data?.description ?? "",
      discount_type: response.data?.discount_type === "fixed" ? "fixed" : "percentage",
      value: parseFloat(response.data?.value ?? 0),
      subtotal: parseFloat(response.data?.subtotal ?? 0),
      discount_amount: parseFloat(response.data?.discount_amount ?? 0),
      new_total: parseFloat(response.data?.new_total ?? 0),
    };
  },

  /**
   * The coupon checkout will apply on its own for the caller's cart.
   *
   * Uses the same resolver as checkout, so the preview and the charge cannot
   * disagree. Returns null when nothing qualifies.
   */
  getAutoCoupon: async (cartItemIds?: number[]): Promise<CouponPreview | null> => {
    const response = await api.post("/coupons/auto/", {
      ...(cartItemIds && cartItemIds.length > 0 ? { cart_item_ids: cartItemIds } : {}),
    });
    const data = response.data?.coupon;
    if (!data) return null;
    return {
      autoApplied: true,
      code: data.code ?? "",
      description: data.description ?? "",
      discount_type: data.discount_type === "fixed" ? "fixed" : "percentage",
      value: parseFloat(data.value ?? 0),
      subtotal: parseFloat(data.subtotal ?? 0),
      discount_amount: parseFloat(data.discount_amount ?? 0),
      new_total: parseFloat(data.new_total ?? 0),
    };
  },

  /** Vouchers the customer can choose between for their cart. */
  getAvailableVouchers: async (cartItemIds?: number[]): Promise<VoucherOption[]> => {
    const response = await api.post("/coupons/available/", {
      ...(cartItemIds && cartItemIds.length > 0 ? { cart_item_ids: cartItemIds } : {}),
    });
    const rows = response.data?.vouchers;
    if (!Array.isArray(rows)) return [];
    return rows.map((row: any) => ({
      code: row?.code ?? "",
      description: row?.description ?? "",
      discount_type: row?.discount_type === "fixed" ? "fixed" : "percentage",
      value: parseFloat(row?.value ?? 0),
      min_order_amount: parseFloat(row?.min_order_amount ?? 0),
      discount_amount: parseFloat(row?.discount_amount ?? 0),
      eligible: row?.eligible === true,
      reason: row?.reason ?? "",
      is_best: row?.is_best === true,
    }));
  },

  getActivePromotions: async (params?: {
    placement?: PromotionPlacement;
    category?: string;
    kind?: PromotionKind;
  }): Promise<Promotion[]> => {
    const response = await api.get("/promotions/active/", { params });
    return Array.isArray(response.data) ? response.data.map(transformPromotion) : [];
  },

  getCategoryProducts: async (
    slug: string,
    params?: {
      page?: number;
      page_size?: number;
    },
  ): Promise<Product[]> => {
    // For now, use the products endpoint with category filter
    const response = await api.get("/products/", {
      params: { category: slug, ...params },
    });
    const data = response.data;

    if (data.results) {
      return data.results.map(transformProduct);
    }

    if (Array.isArray(data)) {
      return data.map(transformProduct);
    }

    return [];
  },

  getCustomizableProducts: async (params?: {
    category?: string;
    supports_3d?: boolean;
    page?: number;
    page_size?: number;
  }): Promise<{ results: CustomizableProductOption[]; count: number; next?: number; previous?: number }> => {
    const response = await api.get("/products/customizable/", { params });
    const data = response.data;
    const list: BackendProduct[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.results)
        ? data.results
        : [];

    const mapped = list
      .filter((item) => Boolean(item.is_customizable))
      .map((item) => {
        const mapped = {
          id: item.id,
          name: item.name,
          categorySlug: item.category_slug || item.category || "",
          material: (item.material || "wood") as "wood" | "slate" | "glass",
          displayName:
            item.customization_display_name?.trim() || item.name,
          description: item.description || "Personalized product ready for custom engraving.",
          price: Number(item.price || 0),
          previewImageUrl:
            resolveBackendAssetUrl(item.customization_preview_image_url?.trim()) ||
            resolveBackendAssetUrl(item.image_url) ||
            "",
          supports3d: Boolean(item.customization_supports_3d),
          model3dUrl: item.customization_3d_model_url || "",
          placements: Array.isArray(item.customization_placements)
            ? item.customization_placements
                .filter(
                  (zone) =>
                    zone &&
                    typeof zone.id === "string" &&
                    typeof zone.label === "string" &&
                    Number.isFinite(Number(zone.svgX)) &&
                    Number.isFinite(Number(zone.svgY)),
                )
                .map((zone) => {
                  const rawW = Number((zone as { width?: unknown }).width);
                  const rawH = Number((zone as { height?: unknown }).height);
                  return {
                    id: String(zone.id),
                    label: String(zone.label),
                    description:
                      typeof zone.description === "string" ? zone.description : undefined,
                    svgX: Number(zone.svgX),
                    svgY: Number(zone.svgY),
                    width: Number.isFinite(rawW) && rawW > 0 ? rawW : 200,
                    height: Number.isFinite(rawH) && rawH > 0 ? rawH : 120,
                    rotation: Number.isFinite(Number((zone as { rotation?: unknown }).rotation)) ? Number((zone as { rotation?: unknown }).rotation) : 0,
                    shape: ((zone as { shape?: string }).shape === 'rounded-rectangle' || (zone as { shape?: string }).shape === 'circle' ? (zone as { shape?: string }).shape === 'circle' ? 'circle' : 'rectangle' : 'rectangle') as CustomizationPlacementZone['shape'],
                    cornerRadius: Number.isFinite(Number((zone as { cornerRadius?: unknown }).cornerRadius)) ? Number((zone as { cornerRadius?: unknown }).cornerRadius) : ((zone as { shape?: string }).shape === 'rounded-rectangle' ? 6 : 0),
                    imageIndex: Number.isFinite(Number((zone as { imageIndex?: unknown }).imageIndex)) ? Number((zone as { imageIndex?: unknown }).imageIndex) : 0,
                    material: (['wood', 'slate', 'glass'].includes((zone as { material?: string }).material as string)
                      ? (zone as { material?: string }).material
                      : undefined) as CustomizationPlacementZone['material'],
                  };
                })
            : [],
          imageRotations: normalizeImageRotations(item.customization_image_rotations),
          imageScale: ((): number => {
            const raw = Number(item.customization_image_scale);
            if (!Number.isFinite(raw)) return 1;
            if (raw < 0.5) return 0.5;
            if (raw > 2) return 2;
            return raw;
          })(),
          customizableImages: Array.isArray(item.customization_available_images)
            ? item.customization_available_images.map((url) => resolveBackendAssetUrl(url))
            : [],
          inStock: item.in_stock,
          totalStock:
            typeof (item as BackendProductDetail).total_stock === "number"
              ? (item as BackendProductDetail).total_stock
              : undefined,
        };
        return mapped;
      });

    // Return paginated response
    if (data && typeof data === 'object' && 'results' in data && 'count' in data) {
      return {
        results: mapped,
        count: data.count || 0,
        next: data.next,
        previous: data.previous,
      };
    }

    // Fallback for non-paginated response
    return {
      results: mapped,
      count: mapped.length,
    };
  },

  // Auth - Sync user profile with backend
  syncUserProfile: async (
    idToken?: string,
  ): Promise<{ user: unknown; created: boolean }> => {
    const headers: Record<string, string> = {};
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const response = await api.post("/auth/sync-profile/", {}, { headers });
    return response.data;
  },

// Acknowledge password change (clears must_change_password flag)
  acknowledgePasswordChange: async (): Promise<void> => {
    await api.post("/auth/acknowledge-password-change/", {});
  },

// Staff password reset request (unauthenticated)
  staffRequestPasswordReset: async (email: string, reason?: string): Promise<{ message: string }> => {
    const response = await api.post("/auth/staff-reset-request/", { email, reason });
    return response.data;
  },

// Send branded password reset email via backend
  sendPasswordResetEmail: async (email: string): Promise<{ message: string }> => {
    const response = await api.post("/auth/send-password-reset/", { email });
    return response.data;
  },

  // Admin: list password reset requests
  getPasswordResetRequests: async (statusFilter?: string): Promise<unknown[]> => {
    const params = statusFilter ? { status: statusFilter } : {};
    const response = await api.get("/admin/password-reset-requests/", { params });
    return response.data;
  },

  // Admin: approve or deny a password reset request
  reviewPasswordResetRequest: async (id: number, action: 'approve' | 'deny', adminNote?: string): Promise<unknown> => {
    const response = await api.patch("/admin/password-reset-requests/", { id, action, adminNote });
    return response.data;
  },

  // Admin: directly reset a staff user's password to default
  adminResetUserPassword: async (userId: number): Promise<{ message: string }> => {
    const response = await api.post(`/admin/users/${userId}/reset-password/`, {});
    return response.data;
  },

// Get current user profile from backend
  getUserProfile: async (): Promise<unknown> => {
    const response = await api.get("/auth/profile/");
    return response.data;
  },

  // Update user profile on backend
  updateUserProfile: async (data: {
    first_name?: string;
    last_name?: string;
    photo_url?: string;
    avatar_url?: string;
    phone_number?: string;
    phoneNumber?: string;
    uploaded_fonts?: Array<{
      name: string;
      source: string;
    }>;
    uploaded_images?: Array<{
      id: string;
      name: string;
      source: string;
    }>;
  }): Promise<unknown> => {
    const response = await api.patch("/auth/profile/", data);
    return response.data;
  },

  uploadCategoryImage: async (
    file: File,
    onProgress?: UploadProgressHandler,
  ): Promise<{ image_url: string }> => {
    validateFileUploadSize(file);
    const formData = new FormData();
    formData.append("image", file);
    const response = await api.post(
      "/categories/upload-image/",
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
        ...createUploadProgressConfig(onProgress),
      },
    );
    return response.data;
  },

  uploadProfileAvatar: async (
    file: File,
    onProgress?: UploadProgressHandler,
  ): Promise<unknown> => {
    validateFileUploadSize(file);
    const formData = new FormData();
    formData.append("avatar", file);
    const response = await api.post("/auth/profile/avatar/", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      ...createUploadProgressConfig(onProgress),
    });
    return response.data;
  },

  uploadVariantImage: async (
    file: File,
    onProgress?: UploadProgressHandler,
  ): Promise<{ image_url: string }> => {
    validateFileUploadSize(file);
    const formData = new FormData();
    formData.append("image", file);
    const response = await api.post("/variants/upload-image/", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      ...createUploadProgressConfig(onProgress),
    });
    return response.data;
  },

  uploadProductAsset: async (
    file: File,
    assetType: "image" | "model" = "image",
    onProgress?: UploadProgressHandler,
  ): Promise<{
    asset_url: string;
    asset_type: "image" | "model";
    image_url?: string;
    model_url?: string;
  }> => {
    validateFileUploadSize(file);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("asset_type", assetType);
    const response = await api.post("/products/upload-asset/", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      ...createUploadProgressConfig(onProgress),
    });
    return response.data;
  },

  uploadProductImage: async (
    file: File,
    onProgress?: UploadProgressHandler,
  ): Promise<{ image_url: string }> => {
    validateFileUploadSize(file);
    const formData = new FormData();
    formData.append("image", file);
    const response = await api.post("/products/upload-image/", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      ...createUploadProgressConfig(onProgress),
    });
    return response.data;
  },

  // Send email verification
  verifyEmail: async (targetEmail?: string): Promise<void> => {
    await api.post("/auth/verify-email/", targetEmail ? { target_email: targetEmail } : {});
  },

  updateLinkedEmail: async (email: string): Promise<void> => {
    await api.post("/auth/update-linked-email/", { email });
  },

  checkEmailAvailability: async (
    email: string,
  ): Promise<{ available: boolean; exists: boolean; message?: string }> => {
    const response = await api.post("/auth/check-email-availability/", { email });
    return response.data;
  },

  requestEmailChangeVerification: async (
    email: string,
  ): Promise<{ message: string; email: string }> => {
    const response = await api.post("/auth/email-change/request/", { email });
    return response.data;
  },

  // Cart API
  getCart: async (): Promise<CartResponse> => {
    const response = await api.get("/cart/");
    return transformCart(response.data);
  },

  addToCart: async (
    productId: number,
    quantity: number = 1,
    variantId?: number,
    isPreorder?: boolean,
    isPersonalized?: boolean,
    designName?: string,
    designPreviewUrl?: string,
    designPayload?: Record<string, unknown>,
  ): Promise<CartItemResponse> => {
    const response = await api.post("/cart/items/", {
      product_id: productId,
      quantity,
      variant_id: variantId,
      is_preorder: isPreorder ?? false,
      is_personalized: isPersonalized ?? false,
      design_name: designName ?? "",
      design_preview_url: designPreviewUrl ?? "",
      design_payload: designPayload ?? {},
    });
    return transformCartItem(response.data);
  },

  updateCartItem: async (
    itemId: number,
    quantity: number,
  ): Promise<CartItemResponse> => {
    const response = await api.patch(`/cart/items/${itemId}/`, { quantity });
    return transformCartItem(response.data);
  },

  removeCartItem: async (itemId: number): Promise<void> => {
    await api.delete(`/cart/items/${itemId}/remove/`);
  },

  clearCart: async (): Promise<void> => {
    await api.delete("/cart/clear/");
  },

  mergeCart: async (items: LocalCartItem[]): Promise<CartResponse> => {
    const response = await api.post("/cart/merge/", { items });
    return transformCart(response.data);
  },

  // Orders API
  getOrders: async (): Promise<OrderResponse[]> => {
    const response = await api.get("/orders/");
    const orders = response.data;
    return Array.isArray(orders) ? orders.map(transformOrder) : [];
  },

  getOrder: async (orderId: number): Promise<OrderResponse> => {
    const response = await api.get(`/orders/${orderId}/`);
    return transformOrder(response.data);
  },

  createOrder: async (shippingInfo: ShippingInfo): Promise<OrderResponse> => {
    const response = await api.post("/orders/", shippingInfo);
    return transformOrder(response.data);
  },

  markOrderDelivered: async (orderId: number): Promise<OrderResponse> => {
    const response = await api.post(`/orders/${orderId}/mark-delivered/`);
    return transformOrder(response.data);
  },

  payOrderNow: async (
    orderId: number,
  ): Promise<{ checkout_url: string; checkout_session_id: string }> => {
    const response = await api.post(`/orders/${orderId}/pay-now/`, {});
    return response.data;
  },

  verifyPaymongoPayment: async (sessionId: string): Promise<OrderResponse> => {
    const response = await api.get(`/payments/verify/`, {
      params: { session_id: sessionId },
    });
    return transformOrder(response.data);
  },

  requestOrderReturn: async (
    orderId: number,
    payload?: { reason?: string },
  ): Promise<OrderResponse> => {
    const response = await api.post(`/orders/${orderId}/request-return/`, payload || {});
    return transformOrder(response.data);
  },

  confirmOrderReceived: async (orderId: number): Promise<OrderResponse> => {
    const response = await api.post(`/orders/${orderId}/confirm-received/`);
    return transformOrder(response.data);
  },

  // Wishlist API
  getWishlist: async (): Promise<WishlistItem[]> => {
    const response = await api.get("/wishlist/");
    const items = response.data.items || [];
    // Transform product_price from string to number (Django DecimalField sends as string)
    return items.map((item: Record<string, unknown>) => {
      const rawPrice = item.product_price;
      const rawTotalStock = item.product_total_stock;

      return {
        id: Number(item.id) || 0,
        product_id: Number(item.product_id) || 0,
        product_name:
          typeof item.product_name === "string" ? item.product_name : "",
        product_price:
          typeof rawPrice === "string"
            ? parseFloat(rawPrice)
            : typeof rawPrice === "number"
              ? rawPrice
              : 0,
        product_image:
          typeof item.product_image === "string"
            ? resolveBackendAssetUrl(item.product_image)
            : undefined,
        product_category:
          typeof item.product_category === "string"
            ? item.product_category
            : undefined,
        product_description:
          typeof item.product_description === "string"
            ? item.product_description
            : undefined,
        product_in_stock:
          typeof item.product_in_stock === "boolean"
            ? item.product_in_stock
            : undefined,
        product_total_stock:
          typeof rawTotalStock === "number"
            ? rawTotalStock
            : typeof rawTotalStock === "string"
              ? parseInt(rawTotalStock, 10)
              : undefined,
        added_at:
          typeof item.added_at === "string"
            ? item.added_at
            : new Date().toISOString(),
      };
    });
  },

  addToWishlist: async (productId: number): Promise<WishlistItem> => {
    const response = await api.post("/wishlist/items/", {
      product_id: productId,
    });
    const item = response.data;
    // Transform product_price from string to number (Django DecimalField sends as string)
    return {
      ...(item as WishlistItem),
      product_image:
        typeof item.product_image === "string"
          ? resolveBackendAssetUrl(item.product_image)
          : undefined,
      product_price:
        typeof item.product_price === "string"
          ? parseFloat(item.product_price)
          : typeof item.product_price === "number"
            ? item.product_price
            : 0,
      product_total_stock:
        typeof item.product_total_stock === "number"
          ? item.product_total_stock
          : typeof item.product_total_stock === "string"
            ? parseInt(item.product_total_stock, 10)
            : undefined,
    };
  },

  removeFromWishlist: async (itemId: number): Promise<void> => {
    await api.delete(`/wishlist/items/${itemId}/remove/`);
  },

  mergeWishlist: async (items: { product_id: number }[]): Promise<WishlistItem[]> => {
    const response = await api.post("/wishlist/merge/", { items });
    const result = response.data.items || [];
    return result.map((item: Record<string, unknown>) => ({
      id: Number(item.id) || 0,
      product_id: Number(item.product_id) || 0,
      product_name: typeof item.product_name === "string" ? item.product_name : "",
      product_price:
        typeof item.product_price === "string"
          ? parseFloat(item.product_price)
          : typeof item.product_price === "number"
            ? item.product_price
            : 0,
      product_image:
        typeof item.product_image === "string"
          ? resolveBackendAssetUrl(item.product_image)
          : undefined,
      product_category:
        typeof item.product_category === "string" ? item.product_category : undefined,
      product_description:
        typeof item.product_description === "string" ? item.product_description : undefined,
      product_in_stock:
        typeof item.product_in_stock === "boolean" ? item.product_in_stock : undefined,
      product_total_stock:
        typeof item.product_total_stock === "number"
          ? item.product_total_stock
          : typeof item.product_total_stock === "string"
            ? parseInt(item.product_total_stock, 10)
            : undefined,
      added_at:
        typeof item.added_at === "string" ? item.added_at : new Date().toISOString(),
    }));
  },

  clearWishlist: async (): Promise<void> => {
    await api.delete("/wishlist/clear/");
  },

  // Admin API functions
  admin: {
    me: async (): Promise<{ role: string; assignedWarehouseIds: string[] }> => {
      const response = await api.get("/admin/me/");
      return response.data;
    },

    coupons: {
      list: async (): Promise<Coupon[]> => {
        const response = await api.get("/coupons/");
        return Array.isArray(response.data) ? response.data.map(transformCoupon) : [];
      },

      create: async (payload: CouponInput): Promise<Coupon> => {
        const response = await api.post("/coupons/", payload);
        return transformCoupon(response.data);
      },

      update: async (id: number, payload: CouponInput): Promise<Coupon> => {
        const response = await api.patch(`/coupons/${id}/`, payload);
        return transformCoupon(response.data);
      },

      remove: async (id: number): Promise<void> => {
        await api.delete(`/coupons/${id}/`);
      },
    },

    promotions: {
      list: async (): Promise<AdminPromotion[]> => {
        const response = await api.get("/promotions/");
        return Array.isArray(response.data) ? response.data.map(transformAdminPromotion) : [];
      },

      create: async (payload: PromotionInput): Promise<AdminPromotion> => {
        const response = await api.post("/promotions/", payload);
        return transformAdminPromotion(response.data);
      },

      update: async (id: number, payload: PromotionInput): Promise<AdminPromotion> => {
        const response = await api.patch(`/promotions/${id}/`, payload);
        return transformAdminPromotion(response.data);
      },

      remove: async (id: number): Promise<void> => {
        await api.delete(`/promotions/${id}/`);
      },

      uploadImage: async (file: File): Promise<string> => {
        const formData = new FormData();
        formData.append("image", file);
        const response = await api.post("/promotions/upload-image/", formData);
        return response.data?.image_url ?? "";
      },
    },

    storefrontSettings: {
      get: async (): Promise<StorefrontSettingsResponse> => {
        const response = await api.get("/storefront-settings/");
        return normalizeStorefrontSettings(response.data);
      },

      updateHeroCategories: async (
        heroCategorySlugs: string[],
      ): Promise<StorefrontSettingsResponse> => {
        const response = await api.patch("/storefront-settings/", {
          hero_category_slugs: heroCategorySlugs,
        });
        return normalizeStorefrontSettings(response.data);
      },

      updateTrustStats: async (
        overrides: Partial<TrustStatsOverrides>,
      ): Promise<StorefrontSettingsResponse> => {
        const response = await api.patch("/storefront-settings/", {
          trust_stats_overrides: overrides,
        });
        return normalizeStorefrontSettings(response.data);
      },

      updateLandingTheme: async (
        landingTheme: string | null,
        customBackgroundImage: string | null,
      ): Promise<StorefrontSettingsResponse> => {
        const response = await api.patch("/storefront-settings/", {
          landing_theme: landingTheme,
          custom_background_image: customBackgroundImage,
        });
        return normalizeStorefrontSettings(response.data);
      },

      updateBranding: async (
        branding: Partial<StorefrontBranding>,
      ): Promise<StorefrontSettingsResponse> => {
        const response = await api.patch("/storefront-settings/", branding);
        return normalizeStorefrontSettings(response.data);
      },

      updateSampleDesigns: async (
        sampleDesigns: SampleDesign[],
      ): Promise<StorefrontSettingsResponse> => {
        const response = await api.patch("/storefront-settings/", {
          sample_designs: sampleDesigns,
        });
        return normalizeStorefrontSettings(response.data);
      },

      updateThemeDates: async (dates: {
        christmas_theme_date?: string;
        new_year_theme_date?: string;
        anniversary_theme_date?: string;
        custom_theme_date?: string;
      }): Promise<StorefrontSettingsResponse> => {
        const response = await api.patch("/storefront-settings/", dates);
        return normalizeStorefrontSettings(response.data);
      },

      listRevisions: async (): Promise<StorefrontRevision[]> => {
        const response = await api.get("/storefront-settings/revisions/");
        const results = response.data?.results;
        return Array.isArray(results) ? results : [];
      },

      restoreRevision: async (
        revisionId: number,
      ): Promise<StorefrontSettingsResponse> => {
        const response = await api.post(
          `/storefront-settings/revisions/${revisionId}/restore/`,
        );
        return normalizeStorefrontSettings(response.data);
      },
    },

    // Products management
    getAllProducts: async (): Promise<AdminProduct[]> => {
      const response = await api.get("/products/", {
        params: { page_size: 1000, include_inactive: 'true' }, // Get all products for admin
      });
      const data = response.data;

      if (data.results) {
        return data.results.map(transformAdminProduct);
      }

      if (Array.isArray(data)) {
        return data.map(transformAdminProduct);
      }

      return [];
    },

    createProduct: async (
      productData: Record<string, unknown>,
    ): Promise<AdminProduct> => {
      const response = await api.post("/products/", productData);
      return transformAdminProduct(response.data);
    },

    updateProduct: async (
      id: string,
      productData: Record<string, unknown>,
    ): Promise<AdminProduct> => {
      const response = await api.patch(`/products/${id}/`, productData);
      return transformAdminProduct(response.data);
    },

    deleteProduct: async (id: string): Promise<void> => {
      await api.delete(`/products/${id}/`);
    },

    getRecentlyDeletedProducts: async (): Promise<AdminProduct[]> => {
      const response = await api.get("/products/", {
        params: { page_size: 1000, status: 'deleted' },
      });
      const data = response.data;
      if (data.results) {
        return data.results.map(transformAdminProduct);
      }
      if (Array.isArray(data)) {
        return data.map(transformAdminProduct);
      }
      return [];
    },

    // Dashboard stats
    getDashboardStats: async (): Promise<DashboardStats> => {
      try {
        const response = await api.get("/admin/dashboard-stats/");
        return response.data as DashboardStats;
      } catch (error) {
        console.error("Error fetching dashboard stats:", error);
        return {
          totalProducts: 0,
          totalSales: 0,
          revenue: 0,
          activeUsers: 0,
          salesGrowth: 0,
          revenueGrowth: 0,
          productsGrowth: 0,
          usersGrowth: 0,
        };
      }
    },

    getSalesAnalytics: async (
      query: SalesAnalyticsQuery,
    ): Promise<SalesAnalyticsResponse> => {
      const response = await api.get("/admin/analytics/sales/", {
        params: query,
      });
      return response.data as SalesAnalyticsResponse;
    },

    getProductPricingHistory: async (
      productId: string | number,
    ): Promise<ProductPricingHistoryEntry[]> => {
      const response = await api.get(`/products/${productId}/pricing-history/`);
      const data = response.data;
      const list = Array.isArray(data?.results)
        ? data.results
        : Array.isArray(data)
          ? data
          : [];
      return list as ProductPricingHistoryEntry[];
    },

    warehouses: {
      getAll: async (): Promise<Warehouse[]> => {
        const response = await api.get("/warehouses/", {
          params: { page_size: 1000 },
        });
        const data = response.data;
        const list = Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data)
            ? data
            : [];
        return list.map(transformAdminWarehouse);
      },

      create: async (payload: {
        name: string;
        warehouse_type?: "mighty-mart" | "kst" | "storage";
        description?: string;
        flow_stage?: string;
        address: string;
        city: string;
        state: string;
        zip_code?: string;
        country?: string;
        manager?: string;
        phone?: string;
        email?: string;
        capacity: number;
        flow_position?: number;
        status?: "active" | "inactive" | "maintenance";
      }): Promise<Warehouse> => {
        const response = await api.post("/warehouses/", payload);
        return transformAdminWarehouse(response.data);
      },

      update: async (
        id: string,
        payload: Partial<{
          name: string;
          warehouse_type: "mighty-mart" | "kst" | "storage";
          description: string;
          flow_stage: string;
          address: string;
          city: string;
          state: string;
          zip_code: string;
          country: string;
          manager: string;
          phone: string;
          email: string;
          capacity: number;
          flow_position: number;
          status: "active" | "inactive" | "maintenance";
        }>,
      ): Promise<Warehouse> => {
        const response = await api.patch(`/warehouses/${id}/`, payload);
        return transformAdminWarehouse(response.data);
      },

      delete: async (id: string): Promise<void> => {
        await api.delete(`/warehouses/${id}/`);
      },

      retire: async (
        id: string,
        payload: {
          mode: "delete" | "deactivate";
          reason: string;
        },
      ): Promise<{
        status: "deleted" | "deactivated";
        message: string;
        reason: string;
        warehouse?: Warehouse;
      }> => {
        const response = await api.post(`/warehouses/${id}/retire/`, payload);
        const data = response.data;
        return {
          status: data?.status,
          message: data?.message,
          reason: data?.reason,
          warehouse: data?.warehouse
            ? transformAdminWarehouse(data.warehouse)
            : undefined,
        };
      },
    },

    inventory: {
      getAll: async (params?: {
        warehouse?: string;
        status?: string;
        category?: string;
        search?: string;
      }): Promise<InventoryItem[]> => {
        const response = await api.get("/warehouse-inventory/", {
          params: { page_size: 1000, ...params },
        });
        const data = response.data;
        const list = Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data)
            ? data
            : [];
        return list.map(transformAdminInventoryItem);
      },

      create: async (payload: {
        warehouse: string | number;
        product?: string | number | null;
        external_product_id?: string;
        product_name: string;
        sku: string;
        quantity: number;
        reserved_quantity?: number;
        reorder_point: number;
        max_stock: number;
        unit_cost: number;
        supplier?: string;
        category?: string;
        status?: "in-stock" | "low-stock" | "out-of-stock" | "discontinued";
      }): Promise<InventoryItem> => {
        const response = await api.post("/warehouse-inventory/", payload);
        return transformAdminInventoryItem(response.data);
      },

      update: async (
        id: string,
        payload: Partial<{
          warehouse: string | number;
          product: string | number | null;
          external_product_id: string;
          product_name: string;
          sku: string;
          quantity: number;
          reserved_quantity: number;
          reorder_point: number;
          max_stock: number;
          unit_cost: number;
          supplier: string;
          category: string;
          status: "in-stock" | "low-stock" | "out-of-stock" | "discontinued";
        }>,
      ): Promise<InventoryItem> => {
        const response = await api.patch(`/warehouse-inventory/${id}/`, payload);
        return transformAdminInventoryItem(response.data);
      },

      delete: async (id: string): Promise<void> => {
        await api.delete(`/warehouse-inventory/${id}/`);
      },

      getMovements: async (params?: {
        warehouse?: string;
        sku?: string;
        movement_type?: "receipt" | "transfer_in" | "transfer_out" | "adjustment" | "issue";
      }): Promise<WarehouseInventoryMovement[]> => {
        const response = await api.get("/warehouse-inventory/movements/", {
          params,
        });
        const data = response.data;
        const list = Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data)
            ? data
            : [];
        return list as WarehouseInventoryMovement[];
      },

      receive: async (
        id: string,
        payload: { quantity: number; unit_cost?: number; notes?: string },
      ): Promise<{ inventory_item: InventoryItem; movement: WarehouseInventoryMovement }> => {
        const response = await api.post(`/warehouse-inventory/${id}/receive/`, payload);
        return {
          inventory_item: transformAdminInventoryItem(response.data.inventory_item),
          movement: response.data.movement as WarehouseInventoryMovement,
        };
      },

      adjust: async (
        id: string,
        payload: { quantity: number; notes?: string },
      ): Promise<{ inventory_item: InventoryItem; movement: WarehouseInventoryMovement }> => {
        const response = await api.post(`/warehouse-inventory/${id}/adjust/`, payload);
        return {
          inventory_item: transformAdminInventoryItem(response.data.inventory_item),
          movement: response.data.movement as WarehouseInventoryMovement,
        };
      },

      getSummary: async (): Promise<InventoryEconomicsSummary> => {
        const response = await api.get("/warehouse-inventory/summary/");
        return response.data as InventoryEconomicsSummary;
      },
    },

    productMovements: {
      getAll: async (params?: {
        status?: string;
        source_warehouse?: string | number;
        destination_warehouse?: string | number;
        search?: string;
      }): Promise<TransferOrder[]> => {
        const response = await api.get("/warehouse-product-movements/", { params });
        const data = response.data;
        const list = Array.isArray(data?.results)
          ? data.results
          : Array.isArray(data)
            ? data
            : [];
        return list as TransferOrder[];
      },

      create: async (payload: {
        source_warehouse: string | number;
        destination_warehouse: string | number;
        reason_code?: string;
        notes?: string;
        lines: Array<{
          source_inventory_item: string | number;
          requested_quantity: number;
          notes?: string;
        }>;
      }): Promise<TransferOrder> => {
        const response = await api.post("/warehouse-product-movements/", payload);
        return response.data as TransferOrder;
      },

      updateDraft: async (
        id: string | number,
        payload: {
          source_warehouse?: string | number;
          destination_warehouse?: string | number;
          reason_code?: string;
          notes?: string;
          lines?: Array<{
            source_inventory_item: string | number;
            requested_quantity: number;
            notes?: string;
          }>;
        },
      ): Promise<TransferOrder> => {
        const response = await api.patch(`/warehouse-product-movements/${id}/`, payload);
        return response.data as TransferOrder;
      },

      submit: async (id: string | number, notes?: string): Promise<TransferOrder> => {
        const response = await api.post(`/warehouse-product-movements/${id}/submit/`, {
          notes: notes || "",
        });
        return response.data as TransferOrder;
      },

      approve: async (
        id: string | number,
        payload?: {
          notes?: string;
          line_approvals?: Array<{ line_id: number; approved_quantity: number }>;
        },
      ): Promise<TransferOrder> => {
        const response = await api.post(`/warehouse-product-movements/${id}/approve/`, payload || {});
        return response.data as TransferOrder;
      },

      reject: async (id: string | number, notes?: string): Promise<TransferOrder> => {
        const response = await api.post(`/warehouse-product-movements/${id}/reject/`, {
          notes: notes || "",
        });
        return response.data as TransferOrder;
      },

      ship: async (id: string | number, notes?: string): Promise<TransferOrder> => {
        const response = await api.post(`/warehouse-product-movements/${id}/ship/`, {
          notes: notes || "",
        });
        return response.data as TransferOrder;
      },

      receive: async (
        id: string | number,
        payload: {
          notes?: string;
          lines: Array<{ line_id: number; received_quantity: number }>;
        },
      ): Promise<TransferOrder> => {
        const response = await api.post(`/warehouse-product-movements/${id}/receive/`, payload);
        return response.data as TransferOrder;
      },

      complete: async (id: string | number, notes?: string): Promise<TransferOrder> => {
        const response = await api.post(`/warehouse-product-movements/${id}/complete/`, {
          notes: notes || "",
        });
        return response.data as TransferOrder;
      },

      cancel: async (id: string | number, notes?: string): Promise<TransferOrder> => {
        const response = await api.post(`/warehouse-product-movements/${id}/cancel/`, {
          notes: notes || "",
        });
        return response.data as TransferOrder;
      },
    },

    transfers: {
      getAll: async (params?: {
        status?: string;
        source_warehouse?: string | number;
        destination_warehouse?: string | number;
        search?: string;
      }): Promise<TransferOrder[]> => apiService.admin.productMovements.getAll(params),

      create: async (payload: {
        source_warehouse: string | number;
        destination_warehouse: string | number;
        reason_code?: string;
        notes?: string;
        lines: Array<{
          source_inventory_item: string | number;
          requested_quantity: number;
          notes?: string;
        }>;
      }): Promise<TransferOrder> => apiService.admin.productMovements.create(payload),

      updateDraft: async (
        id: string | number,
        payload: {
          source_warehouse?: string | number;
          destination_warehouse?: string | number;
          reason_code?: string;
          notes?: string;
          lines?: Array<{
            source_inventory_item: string | number;
            requested_quantity: number;
            notes?: string;
          }>;
        },
      ): Promise<TransferOrder> => apiService.admin.productMovements.updateDraft(id, payload),

      submit: async (id: string | number, notes?: string): Promise<TransferOrder> =>
        apiService.admin.productMovements.submit(id, notes),

      approve: async (
        id: string | number,
        payload?: {
          notes?: string;
          line_approvals?: Array<{ line_id: number; approved_quantity: number }>;
        },
      ): Promise<TransferOrder> => apiService.admin.productMovements.approve(id, payload),

      reject: async (id: string | number, notes?: string): Promise<TransferOrder> =>
        apiService.admin.productMovements.reject(id, notes),

      ship: async (id: string | number, notes?: string): Promise<TransferOrder> =>
        apiService.admin.productMovements.ship(id, notes),

      receive: async (
        id: string | number,
        payload: {
          notes?: string;
          lines: Array<{ line_id: number; received_quantity: number }>;
        },
      ): Promise<TransferOrder> => apiService.admin.productMovements.receive(id, payload),

      complete: async (id: string | number, notes?: string): Promise<TransferOrder> =>
        apiService.admin.productMovements.complete(id, notes),

      cancel: async (id: string | number, notes?: string): Promise<TransferOrder> =>
        apiService.admin.productMovements.cancel(id, notes),
    },

    users: {
      getAll: async (): Promise<AdminPanelUser[]> => {
        const response = await api.get("/admin/users/");
        const data = response.data;
        return Array.isArray(data) ? data : [];
      },

      create: async (payload: UserFormData): Promise<AdminPanelUser> => {
        const response = await api.post("/admin/users/", payload);
        return response.data;
      },

      update: async (
        userId: string,
        payload: Partial<UserFormData>,
      ): Promise<AdminPanelUser> => {
        const response = await api.patch(`/admin/users/${userId}/`, payload);
        return response.data;
      },

      delete: async (userId: string): Promise<void> => {
        await api.delete(`/admin/users/${userId}/`);
      },
    },

    // Orders management
    orders: {
      getAll: async (params?: {
        status?: string;
        search?: string;
      }): Promise<AdminOrderResponse[]> => {
        const response = await api.get("/orders/admin/all/", { params });
        const data = response.data;
        if (!Array.isArray(data)) {
          return [];
        }

        return data.map((order) => {
          const transformed = transformOrder(order);
          return {
            ...transformed,
            user_id: order.user_id ?? null,
            user_email: order.user_email ?? "",
            user_name: order.user_name ?? "",
            admin_notes: order.admin_notes ?? "",
            updated_at: order.updated_at ?? transformed.created_at,
          };
        });
      },

      updateStatus: async (
        orderId: number,
        payload: { status: string; admin_notes?: string },
      ): Promise<AdminOrderResponse> => {
        const response = await api.post(
          `/orders/${orderId}/admin/update-status/`,
          payload,
        );
        const order = response.data;
        const transformed = transformOrder(order);
        return {
          ...transformed,
          user_id: order.user_id ?? null,
          user_email: order.user_email ?? "",
          user_name: order.user_name ?? "",
          admin_notes: order.admin_notes ?? "",
          updated_at: order.updated_at ?? transformed.created_at,
        };
      },

      /** Record a third-party courier booking; moves the order to `shipped`.
       *
       * Re-posting updates the existing booking rather than creating a second
       * one, so a mistyped tracking number can be corrected safely.
       */
      bookDelivery: async (
        orderId: number,
        payload: DeliveryBookingPayload,
      ): Promise<AdminOrderResponse> => {
        const response = await api.post(
          `/orders/${orderId}/admin/book-delivery/`,
          payload,
        );
        const order = response.data;
        const transformed = transformOrder(order);
        return {
          ...transformed,
          user_id: order.user_id ?? null,
          user_email: order.user_email ?? "",
          user_name: order.user_name ?? "",
          admin_notes: order.admin_notes ?? "",
          updated_at: order.updated_at ?? transformed.created_at,
        };
      },
    },

    // Reviews management
    reviews: {
      getAll: async (): Promise<ReviewResponse[]> => {
        const response = await api.get("/reviews/admin/all/");
        return response.data;
      },

      createExternal: async (data: {
        rating: number;
        product_name: string;
        user_name: string;
        title?: string;
        comment: string;
        image_urls?: string[];
      }): Promise<ReviewResponse> => {
        const response = await api.post("/reviews/admin/create-external/", data);
        return response.data;
      },

      toggleLanding: async (id: number): Promise<ReviewResponse> => {
        const response = await api.post(`/reviews/${id}/admin/toggle-landing/`);
        return response.data;
      },

      approve: async (id: number): Promise<ReviewResponse> => {
        const response = await api.post(`/reviews/${id}/admin/approve/`);
        return response.data;
      },

      reject: async (id: number): Promise<ReviewResponse> => {
        const response = await api.post(`/reviews/${id}/admin/reject/`);
        return response.data;
      },

      delete: async (id: number): Promise<void> => {
        await api.delete(`/reviews/${id}/`);
      },
    },

    // Activities management
    activities: {
      getAll: async (params?: {
        type?: string;
        status?: string;
        search?: string;
      }): Promise<RecentActivity[]> => {
        const response = await api.get("/activities/", { params });
        const data = response.data;
        
        // Handle paginated response
        if (data.results && Array.isArray(data.results)) {
          return data.results.map(transformRecentActivity);
        }
        
        // Handle array response
        if (Array.isArray(data)) {
          return data.map(transformRecentActivity);
        }
        
        return [];
      },

      getRecent: async (limit?: number): Promise<RecentActivity[]> => {
        const response = await api.get("/activities/recent/", {
          params: limit ? { limit } : {},
        });
        const activities = Array.isArray(response.data)
          ? response.data.map(transformRecentActivity)
          : [];
        return limit ? activities.slice(0, limit) : activities;
      },
    },

    // Admin notifications (bell icon)
    notifications: {
      getAll: async (params?: {
        type?: string;
        is_read?: boolean;
        limit?: number;
      }): Promise<AdminNotificationsResponse> => {
        const response = await api.get("/admin-notifications/", { params });
        const data = response.data;
        return {
          results: Array.isArray(data?.results) ? data.results : [],
          unread_count: typeof data?.unread_count === "number" ? data.unread_count : 0,
        };
      },

      getUnreadCount: async (): Promise<number> => {
        const response = await api.get("/admin-notifications/unread-count/");
        return response.data?.unread_count ?? 0;
      },

      markRead: async (id: number): Promise<AdminNotificationItem> => {
        const response = await api.post(`/admin-notifications/${id}/mark-read/`);
        return response.data;
      },

      markAllRead: async (): Promise<{ updated: number }> => {
        const response = await api.post("/admin-notifications/mark-all-read/");
        return response.data;
      },
    },
  },

  // User Addresses
  addresses: {
    getAll: async (): Promise<UserAddress[]> => {
      const response = await api.get("/addresses/");
      return response.data;
    },

    getById: async (id: number): Promise<UserAddress> => {
      const response = await api.get(`/addresses/${id}/`);
      return response.data;
    },

    create: async (data: UserAddressInput): Promise<UserAddress> => {
      const response = await api.post("/addresses/", data);
      return response.data;
    },

    update: async (
      id: number,
      data: Partial<UserAddressInput>,
    ): Promise<UserAddress> => {
      const response = await api.patch(`/addresses/${id}/`, data);
      return response.data;
    },

    delete: async (id: number): Promise<void> => {
      await api.delete(`/addresses/${id}/`);
    },

    setDefault: async (id: number): Promise<UserAddress> => {
      const response = await api.post(`/addresses/${id}/set-default/`);
      return response.data;
    },
  },

  // Reviews API
  reviews: {
    getAll: async (): Promise<ReviewResponse[]> => {
      const response = await api.get("/reviews/");
      return (response.data as ReviewResponse[]).map(transformReview);
    },

    getByProduct: async (
      productId: number | string,
    ): Promise<ReviewResponse[]> => {
      const response = await api.get("/reviews/", {
        params: { product_id: productId },
      });
      return (response.data as ReviewResponse[]).map(transformReview);
    },

    create: async (data: ReviewCreateInput): Promise<ReviewResponse> => {
      const response = await api.post("/reviews/", data);
      return transformReview(response.data as ReviewResponse);
    },

    uploadImage: async (file: File): Promise<{ image_url: string }> => {
      const formData = new FormData();
      formData.append("image", file);
      const response = await api.post("/reviews/upload-image/", formData);
      return response.data;
    },

    update: async (
      id: number,
      data: ReviewUpdateInput,
    ): Promise<ReviewResponse> => {
      const response = await api.put(`/reviews/${id}/`, data);
      return transformReview(response.data as ReviewResponse);
    },

    delete: async (id: number): Promise<void> => {
      await api.delete(`/reviews/${id}/`);
    },

    getMyReviews: async (): Promise<ReviewResponse[]> => {
      const response = await api.get("/reviews/my-reviews/");
      return (response.data as ReviewResponse[]).map(transformReview);
    },

    getReviewableItems: async (): Promise<OrderItemResponse[]> => {
      const response = await api.get("/reviews/reviewable/");
      return response.data;
    },

    toggleLike: async (id: number): Promise<ReviewLikeResponse> => {
      const response = await api.post(`/reviews/${id}/like/`);
      return response.data;
    },

    getTestimonials: async (): Promise<ReviewResponse[]> => {
      const response = await api.get("/reviews/testimonials/");
      return (response.data as ReviewResponse[]).map(transformReview);
    },
  },

  // Designs API
  designs: {
    list: async (params?: {
      page?: number;
      page_size?: number;
      product?: number | string;
    }): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped API response
      const response = await api.get("/designs/", { params });
      return response.data;
    },

    get: async (id: number | string): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped API response
      const response = await api.get(`/designs/${id}/`);
      return response.data;
    },

    create: async (data: {
      name: string;
      description?: string;
      product?: number | null;
      design_payload?: Record<string, unknown>;
      preview_url?: string;
      thumbnail_url?: string;
      is_draft?: boolean;
      is_public?: boolean;
    }): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped API response
      const response = await api.post("/designs/", data, {
        timeout: 60000,
      });
      return response.data;
    },

    update: async (
      id: number | string,
      data: Partial<{
        name: string;
        description: string;
        product: number | null;
        design_payload: Record<string, unknown>;
        preview_url: string;
        thumbnail_url: string;
        is_draft: boolean;
        is_public: boolean;
      }>,
    ): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped API response
      const response = await api.patch(`/designs/${id}/`, data);
      return response.data;
    },

    delete: async (id: number | string): Promise<void> => {
      await api.delete(`/designs/${id}/`);
    },

    getDrafts: async (params?: {
      page?: number;
      page_size?: number;
    }): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped API response
      const response = await api.get("/designs/drafts/", { params });
      return response.data;
    },

    getPublished: async (params?: {
      page?: number;
      page_size?: number;
    }): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped API response
      const response = await api.get("/designs/published/", { params });
      return response.data;
    },

    publish: async (id: number | string): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped API response
      const response = await api.post(`/designs/${id}/publish/`);
      return response.data;
    },

    unpublish: async (id: number | string): Promise<any> => { // eslint-disable-line @typescript-eslint/no-explicit-any -- untyped API response
      const response = await api.post(`/designs/${id}/unpublish/`);
      return response.data;
    },
  },

  // Public templates API + admin template management
  designTemplates: {
    list: async (params?: {
      page?: number;
      page_size?: number;
      template_kind?: DesignTemplateKind;
      include_inactive?: 0 | 1;
    }): Promise<DesignTemplateResponse[]> => {
      const response = await api.get("/design-templates/", { params });
      const data = response.data;

      if (Array.isArray(data?.results)) {
        return data.results;
      }

      return Array.isArray(data) ? data : [];
    },

    get: async (id: number | string): Promise<DesignTemplateResponse> => {
      const response = await api.get(`/design-templates/${id}/`);
      return response.data;
    },

    create: async (
      payload: DesignTemplateCreateInput,
    ): Promise<DesignTemplateResponse> => {
      const response = await api.post("/design-templates/", payload, {
        timeout: 60000,
      });
      return response.data;
    },

    update: async (
      id: number | string,
      payload: Partial<DesignTemplateCreateInput>,
    ): Promise<DesignTemplateResponse> => {
      const response = await api.patch(`/design-templates/${id}/`, payload);
      return response.data;
    },

    delete: async (id: number | string): Promise<void> => {
      await api.delete(`/design-templates/${id}/`);
    },
  },

  // Public elements API + admin element management
  designElements: {
    list: async (params?: {
      page?: number;
      page_size?: number;
      include_inactive?: 0 | 1;
    }): Promise<DesignElementResponse[]> => {
      const response = await api.get("/design-elements/", { params });
      const data = response.data;

      if (Array.isArray(data?.results)) {
        return data.results;
      }

      return Array.isArray(data) ? data : [];
    },

    get: async (id: number | string): Promise<DesignElementResponse> => {
      const response = await api.get(`/design-elements/${id}/`);
      return response.data;
    },

    create: async (
      payload: DesignElementCreateInput,
    ): Promise<DesignElementResponse> => {
      const response = await api.post("/design-elements/", payload);
      return response.data;
    },

    update: async (
      id: number | string,
      payload: Partial<DesignElementCreateInput>,
    ): Promise<DesignElementResponse> => {
      const response = await api.patch(`/design-elements/${id}/`, payload);
      return response.data;
    },

    delete: async (id: number | string): Promise<void> => {
      await api.delete(`/design-elements/${id}/`);
    },

    listProviders: async (): Promise<IconProviderInfo[]> => {
      const response = await api.get("/design-elements/providers/");
      return response.data;
    },

    searchProviderIcons: async (
      provider: DesignElementSource,
      query: string,
    ): Promise<ProviderIconSearchResult[]> => {
      const response = await api.get("/design-elements/search/", {
        params: { provider, q: query },
      });
      return response.data?.results ?? [];
    },
  },

  // System fonts API (admin font management + editor loading)
  systemFonts: {
    list: async (params?: {
      include_inactive?: 0 | 1;
      include_data?: 0 | 1;
    }): Promise<SystemFontResponse[]> => {
      const response = await api.get("/system-fonts/", { params });
      const data = response.data;
      return Array.isArray(data) ? data : [];
    },

    get: async (id: number | string): Promise<SystemFontResponse> => {
      const response = await api.get(`/system-fonts/${id}/`);
      return response.data;
    },

    getFontData: async (id: number | string): Promise<{ id: number; name: string; font_data: string }> => {
      const response = await api.get(`/system-fonts/${id}/font-data/`);
      return response.data;
    },

    create: async (
      payload: SystemFontCreateInput,
    ): Promise<SystemFontResponse> => {
      const response = await api.post("/system-fonts/", payload, {
        timeout: 120000,
      });
      return response.data;
    },

    update: async (
      id: number | string,
      payload: Partial<SystemFontCreateInput>,
    ): Promise<SystemFontResponse> => {
      const response = await api.patch(`/system-fonts/${id}/`, payload);
      return response.data;
    },

    delete: async (id: number | string): Promise<void> => {
      await api.delete(`/system-fonts/${id}/`);
    },
  },
};

export default api;
