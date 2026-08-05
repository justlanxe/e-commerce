import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiService } from "../services/api";
import type { DeliveryBookingPayload } from "../services/api";
import type { UserFormData } from "../types/admin";

export function useAdminMe() {
  return useQuery({
    queryKey: ["admin", "me"],
    queryFn: () => apiService.admin.me(),
    staleTime: 300_000,
  });
}

export function useAdminAllProducts() {
  return useQuery({
    queryKey: ["admin", "products"],
    queryFn: () => apiService.admin.getAllProducts(),
    staleTime: 30_000,
  });
}

export function useAdminDashboardStats() {
  return useQuery({
    queryKey: ["admin", "dashboard-stats"],
    queryFn: () => apiService.admin.getDashboardStats(),
    staleTime: 30_000,
  });
}

// Admin mutations
export function useAdminCreateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Record<string, unknown>) => apiService.admin.createProduct(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
    },
  });
}

export function useAdminUpdateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      apiService.admin.updateProduct(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
    },
  });
}

export function useAdminDeleteProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => apiService.admin.deleteProduct(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "products"] });
    },
  });
}

// Admin: Orders
export function useAdminOrders() {
  return useQuery({
    queryKey: ["admin", "orders"],
    queryFn: () => apiService.admin.orders.getAll(),
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

export function useAdminUpdateOrderStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ orderId, data }: { orderId: number; data: { status: string; admin_notes?: string } }) =>
      apiService.admin.orders.updateStatus(orderId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
    },
  });
}

export function useAdminBookDelivery() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      orderId,
      data,
    }: {
      orderId: number;
      data: DeliveryBookingPayload;
    }) => apiService.admin.orders.bookDelivery(orderId, data),
    onSuccess: () => {
      // Booking flips the order to `shipped`, so the customer's own order list
      // is stale too, not just the admin table.
      queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

// Admin: Users
export function useAdminUsers(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => apiService.admin.users.getAll(),
    staleTime: 60_000,
    ...options,
  });
}

export function useAdminCreateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UserFormData) => apiService.admin.users.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

export function useAdminUpdateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<UserFormData> }) =>
      apiService.admin.users.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

export function useAdminDeleteUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => apiService.admin.users.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

// Admin: Reviews
export function useAdminReviews() {
  return useQuery({
    queryKey: ["admin", "reviews"],
    queryFn: () => apiService.admin.reviews.getAll(),
    staleTime: 60_000,
  });
}

export function useAdminToggleLandingReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => apiService.admin.reviews.toggleLanding(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "reviews"] });
    },
  });
}

export function useAdminApproveReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => apiService.admin.reviews.approve(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "reviews"] });
    },
  });
}

export function useAdminRejectReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => apiService.admin.reviews.reject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "reviews"] });
    },
  });
}

export function useAdminDeleteReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => apiService.admin.reviews.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "reviews"] });
    },
  });
}

export function useAdminCreateExternalReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: {
      rating: number;
      product_name: string;
      user_name: string;
      title?: string;
      comment: string;
      image_urls?: string[];
    }) => apiService.admin.reviews.createExternal(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "reviews"] });
    },
  });
}

// Admin: Activities
export function useAdminActivities(params?: { type?: string; status?: string; search?: string }) {
  return useQuery({
    queryKey: ["admin", "activities", params],
    queryFn: () => apiService.admin.activities.getAll(params),
    staleTime: 30_000,
  });
}

export function useAdminRecentActivities(limit?: number) {
  return useQuery({
    queryKey: ["admin", "activities", "recent", limit],
    queryFn: () => apiService.admin.activities.getRecent(limit),
    staleTime: 30_000,
  });
}

// Admin: Notifications
export function useAdminNotifications(params?: { type?: string; is_read?: boolean; limit?: number }) {
  return useQuery({
    queryKey: ["admin", "notifications", params],
    queryFn: () => apiService.admin.notifications.getAll(params),
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

export function useAdminUnreadNotificationCount() {
  return useQuery({
    queryKey: ["admin", "notifications", "unread-count"],
    queryFn: () => apiService.admin.notifications.getUnreadCount(),
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

export function useAdminMarkNotificationRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => apiService.admin.notifications.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "notifications"] });
    },
  });
}

export function useAdminMarkAllNotificationsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => apiService.admin.notifications.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "notifications"] });
    },
  });
}

// Admin: Storefront settings
export function useAdminStorefrontSettings() {
  return useQuery({
    queryKey: ["admin", "storefront-settings"],
    queryFn: () => apiService.admin.storefrontSettings.get(),
    staleTime: 300_000,
  });
}

export function useAdminUpdateHeroCategories() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (slugs: string[]) => apiService.admin.storefrontSettings.updateHeroCategories(slugs),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "storefront-settings"] });
      queryClient.invalidateQueries({ queryKey: ["storefront-settings"] });
    },
  });
}

export function useAdminUpdateTrustStats() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: Record<string, unknown>) => apiService.admin.storefrontSettings.updateTrustStats(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "storefront-settings"] });
      queryClient.invalidateQueries({ queryKey: ["storefront-settings"] });
    },
  });
}

// Admin: Password reset requests
export function useAdminPasswordResetRequests(statusFilter?: string) {
  return useQuery({
    queryKey: ["admin", "password-reset-requests", statusFilter],
    queryFn: () => apiService.getPasswordResetRequests(statusFilter),
    staleTime: 60_000,
  });
}

export function useAdminReviewResetRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, action, adminNote }: { id: number; action: "approve" | "deny"; adminNote?: string }) =>
      apiService.reviewPasswordResetRequest(id, action, adminNote),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "password-reset-requests"] });
    },
  });
}

export function useAdminResetUserPassword() {
  return useMutation({
    mutationFn: (userId: number) => apiService.adminResetUserPassword(userId),
  });
}
