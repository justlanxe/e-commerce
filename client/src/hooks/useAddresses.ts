import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiService, type UserAddressInput } from "../services/api";

export function useAddresses(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["addresses"],
    queryFn: () => apiService.addresses.getAll(),
    staleTime: 60_000,
    ...options,
  });
}

export function useAddressById(id: number | undefined) {
  return useQuery({
    queryKey: ["addresses", id],
    queryFn: () => apiService.addresses.getById(id!),
    enabled: !!id,
    staleTime: 60_000,
  });
}

export function useCreateAddress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UserAddressInput) => apiService.addresses.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
    },
  });
}

export function useUpdateAddress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<UserAddressInput> }) =>
      apiService.addresses.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
    },
  });
}

export function useDeleteAddress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => apiService.addresses.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
    },
  });
}

export function useSetDefaultAddress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => apiService.addresses.setDefault(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["addresses"] });
    },
  });
}
