import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiService, type ReviewCreateInput, type ReviewUpdateInput } from "../services/api";

export function useReviewsAll() {
  return useQuery({
    queryKey: ["reviews"],
    queryFn: () => apiService.reviews.getAll(),
    staleTime: 60_000,
  });
}

export function useReviewsByProduct(productId: number | string | undefined) {
  return useQuery({
    queryKey: ["reviews", "product", productId],
    queryFn: () => apiService.reviews.getByProduct(productId!),
    enabled: !!productId,
    staleTime: 30_000,
  });
}

export function useMyReviews() {
  return useQuery({
    queryKey: ["reviews", "my"],
    queryFn: () => apiService.reviews.getMyReviews(),
    staleTime: 30_000,
  });
}

export function useReviewableItems() {
  return useQuery({
    queryKey: ["reviews", "reviewable"],
    queryFn: () => apiService.reviews.getReviewableItems(),
    staleTime: 30_000,
  });
}

export function useTestimonials() {
  return useQuery({
    queryKey: ["testimonials"],
    queryFn: () => apiService.reviews.getTestimonials(),
    staleTime: 300_000,
  });
}

export function useCreateReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: ReviewCreateInput) => apiService.reviews.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reviews"] });
    },
  });
}

export function useUpdateReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: ReviewUpdateInput }) =>
      apiService.reviews.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reviews"] });
    },
  });
}

export function useDeleteReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => apiService.reviews.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reviews"] });
    },
  });
}

export function useToggleReviewLike() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => apiService.reviews.toggleLike(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["reviews", "product"] });
    },
  });
}

export function useUploadReviewImage() {
  return useMutation({
    mutationFn: (file: File) => apiService.reviews.uploadImage(file),
  });
}
