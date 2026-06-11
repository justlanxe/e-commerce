import { useQuery } from "@tanstack/react-query";
import { apiService } from "../services/api";

export function useStorefrontSettings() {
  return useQuery({
    queryKey: ["storefront-settings"],
    queryFn: () => apiService.getStorefrontSettings(),
    staleTime: 300_000,
  });
}
