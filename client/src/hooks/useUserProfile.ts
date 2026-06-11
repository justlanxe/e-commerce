import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiService } from "../services/api";

export function useUserProfile(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["user-profile"],
    queryFn: () => apiService.getUserProfile(),
    staleTime: 300_000,
    ...options,
  });
}

export function useUpdateUserProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Parameters<typeof apiService.updateUserProfile>[0]) =>
      apiService.updateUserProfile(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-profile"] });
    },
  });
}

export function useSyncUserProfile() {
  return useMutation({
    mutationFn: (idToken?: string) => apiService.syncUserProfile(idToken),
  });
}

export function useAcknowledgePasswordChange() {
  return useMutation({
    mutationFn: () => apiService.acknowledgePasswordChange(),
  });
}

export function useSendPasswordResetEmail() {
  return useMutation({
    mutationFn: (email: string) => apiService.sendPasswordResetEmail(email),
  });
}
