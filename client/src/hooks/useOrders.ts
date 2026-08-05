import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiService, type ShippingInfo } from "../services/api";

export function useOrders(options?: { enabled?: boolean; refetchInterval?: number | false }) {
  return useQuery({
    queryKey: ["orders"],
    queryFn: () => apiService.getOrders(),
    staleTime: 30_000,
    refetchInterval: options?.refetchInterval ?? false,
    enabled: options?.enabled ?? true,
  });
}

export function useOrder(orderId: number | undefined) {
  return useQuery({
    queryKey: ["order", orderId],
    queryFn: () => apiService.getOrder(orderId!),
    enabled: !!orderId,
    staleTime: 15_000,
  });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (shippingInfo: ShippingInfo) => apiService.createOrder(shippingInfo),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
  });
}

export function useMarkOrderDelivered() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (orderId: number) => apiService.markOrderDelivered(orderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function usePayOrderNow() {
  return useMutation({
    mutationFn: (orderId: number) => apiService.payOrderNow(orderId),
  });
}

export function useVerifyPaymongoPayment() {
  return useMutation({
    mutationFn: (sessionId: string) => apiService.verifyPaymongoPayment(sessionId),
  });
}

export function useRequestOrderReturn() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ orderId, reason }: { orderId: number; reason?: string }) =>
      apiService.requestOrderReturn(orderId, reason ? { reason } : undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export function useConfirmOrderReceived() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (orderId: number) => apiService.confirmOrderReceived(orderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

// `useUpdateOrderStatus` was removed along with the customer-facing
// `update-status` endpoint it wrapped: that endpoint let a customer set their
// own order to `paid`. Customers change order state through the purpose-built
// actions (`pay-now`, `confirm-received`, `request-return`) instead.
