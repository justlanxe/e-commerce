import axios from "axios";
import { auth } from "../config/firebase";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor to add Firebase auth token
api.interceptors.request.use(
  async (config) => {
    // Skip if Authorization header is already set (e.g., manually passed)
    if (!config.headers.Authorization) {
      const user = auth.currentUser;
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
    const user = auth.currentUser;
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

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const newToken = await refreshToken();
        if (newToken) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return api(originalRequest);
        } else {
          // If refresh fails, sign out user
          try {
            await auth.signOut();
          } catch (signOutError) {
            console.error("Error signing out:", signOutError);
          }
        }
      } catch (refreshError) {
        try {
          await auth.signOut();
        } catch (signOutError) {
          console.error("Error signing out:", signOutError);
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
  category: string;
  image_url: string;
  in_stock: boolean;
  colors: string[];
  sizes: string[];
  rating: number;
  review_count: number;
  is_active: boolean;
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
  created_at: string;
  updated_at: string;
}

export interface ProductVariant {
  id: number;
  product: number;
  sku: string;
  color: string | null;
  size: string | null;
  price: number;
  price_adjustment: number;
  stock_quantity: number;
  is_available: boolean;
}

// Frontend Product interface (for compatibility with existing code)
export interface Product {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  image: string;
  images?: string[];
  category: string;
  description: string;
  rating: number;
  reviews: number;
  inStock: boolean;
  colors?: string[];
  sizes?: string[];
  tags?: string[];
  slug?: string;
  variants?: ProductVariant[];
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
          .map((img) => img.url)
      : [];

  return {
    id: String(backendProduct.id),
    name: backendProduct.name,
    price: backendProduct.price,
    image: backendProduct.image_url || (images.length > 0 ? images[0] : ""),
    images: images.length > 0 ? images : undefined,
    category: backendProduct.category,
    description: backendProduct.description,
    rating: backendProduct.rating,
    reviews: backendProduct.review_count,
    inStock: backendProduct.in_stock,
    colors: backendProduct.colors,
    sizes: backendProduct.sizes,
    slug: backendProduct.slug,
    variants:
      "variants" in backendProduct ? backendProduct.variants : undefined,
  };
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  product_count: number;
}

// Cart types
export interface CartItemResponse {
  id: number;
  product_id: number;
  product_name: string;
  product_image: string;
  variant_id: number | null;
  variant_info: string;
  quantity: number;
  unit_price: number;
  line_total: number;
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
}

// Wishlist types
export interface WishlistItemResponse {
  id: number;
  product_id: number;
  product_name: string;
  product_image: string;
  product_price: number;
  product_category: string;
  added_at: string;
}

export interface WishlistResponse {
  id: number;
  items: WishlistItemResponse[];
  total_items: number;
  updated_at: string;
}

export interface LocalWishlistItem {
  product_id: number;
}

// Order types
export interface OrderItemResponse {
  id: number;
  product_id: number | null;
  product_name: string;
  variant_info: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface OrderResponse {
  id: number;
  order_number: string;
  status: string;
  items: OrderItemResponse[];
  total_amount: number;
  shipping_name: string;
  shipping_address: string;
  shipping_city: string;
  shipping_postal_code: string;
  shipping_country: string;
  shipping_phone: string;
  created_at: string;
  updated_at: string;
}

export interface ShippingInfo {
  shipping_name: string;
  shipping_address: string;
  shipping_city: string;
  shipping_postal_code: string;
  shipping_country: string;
  shipping_phone?: string;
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

    // Handle paginated response
    if (data.results) {
      return data.results.map(transformProduct);
    }

    // Handle non-paginated response (array)
    if (Array.isArray(data)) {
      return data.map(transformProduct);
    }

    return [];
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

    // Fallback for non-paginated response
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

  // Categories
  getCategories: async (): Promise<Category[]> => {
    const response = await api.get("/categories/");
    return response.data;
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

  // Auth - Sync user profile with backend
  syncUserProfile: async (
    idToken?: string,
  ): Promise<{ user: any; created: boolean }> => {
    const headers: Record<string, string> = {};
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const response = await api.post("/auth/sync-profile/", {}, { headers });
    return response.data;
  },

  // Get current user profile from backend
  getUserProfile: async (): Promise<any> => {
    const response = await api.get("/auth/profile/");
    return response.data;
  },

  // Cart API
  getCart: async (): Promise<CartResponse> => {
    const response = await api.get("/cart/");
    return response.data;
  },

  addToCart: async (
    productId: number,
    quantity: number = 1,
    variantId?: number,
  ): Promise<CartItemResponse> => {
    const response = await api.post("/cart/items/", {
      product_id: productId,
      quantity,
      variant_id: variantId,
    });
    return response.data;
  },

  updateCartItem: async (
    itemId: number,
    quantity: number,
  ): Promise<CartItemResponse> => {
    const response = await api.patch(`/cart/items/${itemId}/`, { quantity });
    return response.data;
  },

  removeCartItem: async (itemId: number): Promise<void> => {
    await api.delete(`/cart/items/${itemId}/remove/`);
  },

  clearCart: async (): Promise<void> => {
    await api.delete("/cart/clear/");
  },

  mergeCart: async (items: LocalCartItem[]): Promise<CartResponse> => {
    const response = await api.post("/cart/merge/", { items });
    return response.data;
  },

  // Wishlist API
  getWishlist: async (): Promise<WishlistResponse> => {
    const response = await api.get("/wishlist/");
    return response.data;
  },

  addToWishlist: async (productId: number): Promise<WishlistItemResponse> => {
    const response = await api.post("/wishlist/items/", {
      product_id: productId,
    });
    return response.data;
  },

  removeWishlistItem: async (itemId: number): Promise<void> => {
    await api.delete(`/wishlist/items/${itemId}/remove/`);
  },

  removeWishlistItemByProduct: async (productId: number): Promise<void> => {
    await api.delete(`/wishlist/items/by-product/${productId}/remove/`);
  },

  clearWishlist: async (): Promise<void> => {
    await api.delete("/wishlist/clear/");
  },

  mergeWishlist: async (
    items: LocalWishlistItem[],
  ): Promise<WishlistResponse> => {
    const response = await api.post("/wishlist/merge/", { items });
    return response.data;
  },

  // Orders API
  getOrders: async (): Promise<OrderResponse[]> => {
    const response = await api.get("/orders/");
    return response.data;
  },

  getOrder: async (orderId: number): Promise<OrderResponse> => {
    const response = await api.get(`/orders/${orderId}/`);
    return response.data;
  },

  createOrder: async (shippingInfo: ShippingInfo): Promise<OrderResponse> => {
    const response = await api.post("/orders/", shippingInfo);
    return response.data;
  },
};

export default api;
