import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiService, type SystemFontCreateInput } from "../services/api";

export function useSystemFonts(params?: {
  include_inactive?: 0 | 1;
  include_data?: 0 | 1;
  enabled?: boolean;
}) {
  const { enabled, ...queryParams } = params || {};
  return useQuery({
    queryKey: ["system-fonts", queryParams],
    queryFn: () => apiService.systemFonts.list(queryParams),
    staleTime: 300_000,
    ...(enabled !== undefined ? { enabled } : {}),
  });
}

export function useSystemFont(id: number | string | undefined) {
  return useQuery({
    queryKey: ["system-fonts", id],
    queryFn: () => apiService.systemFonts.get(id!),
    enabled: !!id,
    staleTime: 300_000,
  });
}

export function useFontData(id: number | string | undefined) {
  return useQuery({
    queryKey: ["system-fonts", id, "data"],
    queryFn: () => apiService.systemFonts.getFontData(id!),
    enabled: !!id,
    staleTime: 300_000,
  });
}

export function useCreateSystemFont() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: SystemFontCreateInput) => apiService.systemFonts.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-fonts"] });
    },
  });
}

export function useUpdateSystemFont() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number | string; data: Partial<SystemFontCreateInput> }) =>
      apiService.systemFonts.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-fonts"] });
    },
  });
}

export function useDeleteSystemFont() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number | string) => apiService.systemFonts.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-fonts"] });
    },
  });
}
