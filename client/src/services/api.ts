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

// Response interceptor for handling auth errors
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid - sign out user
      try {
        await auth.signOut();
      } catch (signOutError) {
        console.error("Error signing out:", signOutError);
      }
    }
    return Promise.reject(error);
  },
);

export interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
  image_url?: string;
  in_stock: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  product_count: number;
}

// API functions
export const apiService = {
  // Health check
  checkHealth: async () => {
    const response = await api.get("/health/");
    return response.data;
  },

  // Products
  getProducts: async (): Promise<Product[]> => {
    const response = await api.get("/products/");
    return response.data;
  },

  getProductById: async (id: number): Promise<Product> => {
    const response = await api.get(`/products/${id}/`);
    return response.data;
  },

  // Categories
  getCategories: async (): Promise<Category[]> => {
    const response = await api.get("/categories/");
    return response.data;
  },

  getCategoryProducts: async (slug: string): Promise<Product[]> => {
    const response = await api.get(`/categories/${slug}/products/`);
    return response.data;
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
};

export default api;
