import { useQuery } from "@tanstack/react-query";
import { apiService } from "../services/api";
import type { PromotionKind, PromotionPlacement } from "../services/api";

interface ActivePromotionsOptions {
  placement?: PromotionPlacement;
  category?: string;
  kind?: PromotionKind;
  enabled?: boolean;
}

/**
 * Promotions that are live right now for a placement.
 *
 * The schedule and category targeting are resolved server-side, so anything
 * returned here is safe to render as-is.
 */
export function useActivePromotions({
  placement,
  category,
  kind,
  enabled = true,
}: ActivePromotionsOptions = {}) {
  return useQuery({
    queryKey: ["promotions", "active", placement ?? null, category ?? null, kind ?? null],
    queryFn: () => apiService.getActivePromotions({ placement, category, kind }),
    // Promos change rarely; a stale window keeps the bar from refetching on
    // every route change while still picking up admin edits within a session.
    staleTime: 300_000,
    enabled,
  });
}
