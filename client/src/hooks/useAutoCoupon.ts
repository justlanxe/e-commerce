import { useQuery } from "@tanstack/react-query";
import { apiService } from "../services/api";
import type { CouponPreview } from "../services/api";

/**
 * The voucher checkout will apply on its own for a set of cart items.
 *
 * Shared by the cart page and the cart drawer so both quote the same saving
 * the checkout will actually give, rather than each computing their own.
 * Returns null when nothing qualifies.
 */
export function useAutoCoupon(cartItemIds: number[], enabled = true) {
  const key = [...cartItemIds].sort((a, b) => a - b).join(",");

  return useQuery<CouponPreview | null>({
    queryKey: ["coupons", "auto", key],
    queryFn: () => apiService.getAutoCoupon(cartItemIds),
    enabled: enabled && cartItemIds.length > 0,
    // Cheap to recompute and cart contents change often; keep it briefly.
    staleTime: 30_000,
    retry: false,
  });
}
