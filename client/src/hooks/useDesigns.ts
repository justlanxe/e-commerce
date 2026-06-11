import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiService } from "../services/api";
import type { DesignTemplateKind, DesignElementCategory } from "../services/api";

type DesignListParams = {
  page?: number;
  page_size?: number;
  product_type?: string;
  product?: number | string;
};

export function useDesigns(params?: DesignListParams, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["designs", params],
    queryFn: () => apiService.designs.list(params),
    staleTime: 30_000,
    ...options,
  });
}

export function useDesign(id: number | string | undefined) {
  return useQuery({
    queryKey: ["designs", id],
    queryFn: () => apiService.designs.get(id!),
    enabled: !!id,
    staleTime: 30_000,
  });
}

export function useDesignDrafts(params?: { page?: number; page_size?: number }) {
  return useQuery({
    queryKey: ["designs", "drafts", params],
    queryFn: () => apiService.designs.getDrafts(params),
    staleTime: 30_000,
  });
}

export function useDesignPublished(params?: { page?: number; page_size?: number }) {
  return useQuery({
    queryKey: ["designs", "published", params],
    queryFn: () => apiService.designs.getPublished(params),
    staleTime: 30_000,
  });
}

export function useCreateDesign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Parameters<typeof apiService.designs.create>[0]) =>
      apiService.designs.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["designs"] });
    },
  });
}

export function useUpdateDesign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number | string; data: Parameters<typeof apiService.designs.update>[1] }) =>
      apiService.designs.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["designs"] });
    },
  });
}

export function useDeleteDesign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number | string) => apiService.designs.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["designs"] });
    },
  });
}

export function usePublishDesign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number | string) => apiService.designs.publish(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["designs"] });
    },
  });
}

export function useUnpublishDesign() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number | string) => apiService.designs.unpublish(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["designs"] });
    },
  });
}

// Design Templates
export function useDesignTemplates(params?: {
  page?: number;
  page_size?: number;
  product_type?: string;
  template_kind?: DesignTemplateKind;
  include_inactive?: 0 | 1;
}, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["design-templates", params],
    queryFn: () => apiService.designTemplates.list(params),
    staleTime: 300_000,
    ...options,
  });
}

export function useDesignTemplate(id: number | string | undefined) {
  return useQuery({
    queryKey: ["design-templates", id],
    queryFn: () => apiService.designTemplates.get(id!),
    enabled: !!id,
    staleTime: 300_000,
  });
}

export function useCreateDesignTemplate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Parameters<typeof apiService.designTemplates.create>[0]) =>
      apiService.designTemplates.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["design-templates"] });
    },
  });
}

// Design Elements
export function useDesignElements(params?: {
  page?: number;
  page_size?: number;
  category?: DesignElementCategory;
  include_inactive?: 0 | 1;
}, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["design-elements", params],
    queryFn: () => apiService.designElements.list(params),
    staleTime: 300_000,
    ...options,
  });
}

export function useDesignElement(id: number | string | undefined) {
  return useQuery({
    queryKey: ["design-elements", id],
    queryFn: () => apiService.designElements.get(id!),
    enabled: !!id,
    staleTime: 300_000,
  });
}
