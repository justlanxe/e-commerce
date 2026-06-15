import { useQuery, useMutation } from "@tanstack/react-query";
import { apiService } from "../services/api";

type ProductQueryParams = {
  category?: string;
  page?: number;
  page_size?: number;
  ordering?: string;
  search?: string;
};

type QueryOptions = { enabled?: boolean; staleTime?: number };

export function useProducts(params?: ProductQueryParams, options?: QueryOptions) {
  return useQuery({
    queryKey: ["products", params],
    queryFn: () => apiService.getProducts(params),
    staleTime: options?.staleTime ?? (params?.search ? 10_000 : 30_000),
    enabled: options?.enabled ?? true,
  });
}

export function useProductsPaginated(params?: ProductQueryParams, options?: QueryOptions) {
  return useQuery({
    queryKey: ["products", "paginated", params],
    queryFn: () => apiService.getProductsPaginated(params),
    staleTime: options?.staleTime ?? 30_000,
    enabled: options?.enabled ?? true,
  });
}

export function useProductById(id: number | string | undefined) {
  return useQuery({
    queryKey: ["product", id],
    queryFn: () => apiService.getProductById(id!),
    enabled: !!id,
    staleTime: 30_000,
  });
}

export function useCategoryProducts(slug: string, params?: { page?: number; page_size?: number }) {
  return useQuery({
    queryKey: ["products", "category", slug, params],
    queryFn: () => apiService.getCategoryProducts(slug, params),
    staleTime: 30_000,
  });
}

export function useCustomizableProducts(params?: {
  category?: string;
  product_type?: string;
  supports_3d?: boolean;
  page?: number;
  page_size?: number;
}) {
  return useQuery({
    queryKey: ["products", "customizable", params],
    queryFn: () => apiService.getCustomizableProducts(params),
    staleTime: 300_000,
  });
}

export function useUploadProductImage() {
  return useMutation({
    mutationFn: (file: File) => apiService.uploadProductImage(file),
  });
}

export function useUploadProductAsset() {
  return useMutation({
    mutationFn: ({ file, assetType, onProgress }: { file: File; assetType?: "image" | "model"; onProgress?: (pct: number) => void }) =>
      apiService.uploadProductAsset(file, assetType, onProgress),
  });
}

export function useUploadVariantImage() {
  return useMutation({
    mutationFn: (file: File) => apiService.uploadVariantImage(file),
  });
}
