import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Check, Copy, X } from "lucide-react";
import { useActivePromotions } from "../hooks/usePromotions";
import { dismissPromotion, filterDismissed, getDismissalKey } from "../lib/promotionDismissal";
import { getPromotionColors } from "../lib/promotionStyles";
import type { Promotion, PromotionPlacement } from "../services/api";

interface PromoBarProps {
  placement?: PromotionPlacement;
  category?: string;
}

const isExternal = (url: string) => /^https?:\/\//i.test(url);

/**
 * Work out which promos apply from the URL, so the bar can live inside Header
 * and be correct on every route without each page passing props down.
 */
const usePlacementFromRoute = (): { placement: PromotionPlacement; category?: string } => {
  const { pathname } = useLocation();
  if (pathname === "/") return { placement: "home" };
  const categoryMatch = pathname.match(/^\/category\/([^/]+)/);
  if (categoryMatch) return { placement: "category", category: categoryMatch[1] };
  return { placement: "global" };
};

/**
 * Slim announcement bar shown under the header.
 *
 * Renders nothing at all when there is no live promo — no placeholder, no
 * reserved height. Only announcement-kind promos appear here; image banners
 * are handled by PromoBanner.
 */
const PromoBar = ({ placement, category }: PromoBarProps) => {
  const route = usePlacementFromRoute();
  const resolvedPlacement = placement ?? route.placement;
  const resolvedCategory = category ?? route.category;
  const { data } = useActivePromotions({
    placement: resolvedPlacement,
    category: resolvedCategory,
    kind: "announcement",
  });
  const [dismissedKeys, setDismissedKeys] = useState<string[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const promotion: Promotion | null = useMemo(() => {
    const visible = filterDismissed(data ?? []).filter(
      (item) => !dismissedKeys.includes(getDismissalKey(item)),
    );
    // Highest priority wins — the API already returns them in order. Showing a
    // stack of bars would push the page content too far down.
    return visible[0] ?? null;
  }, [data, dismissedKeys]);

  useEffect(() => {
    if (!copiedCode) return;
    const timer = window.setTimeout(() => setCopiedCode(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedCode]);

  if (!promotion) return null;

  const colors = getPromotionColors(promotion);

  const handleDismiss = () => {
    dismissPromotion(promotion);
    setDismissedKeys((prev) => [...prev, getDismissalKey(promotion)]);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(promotion.discount_code);
      setCopiedCode(promotion.discount_code);
    } catch {
      // Clipboard blocked — the code is still visible on screen to type out.
    }
  };

  const ctaClasses =
    "inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:no-underline transition-all";

  return (
    <div
      role="region"
      aria-label="Promotion"
      style={{ backgroundColor: colors.background, color: colors.text }}
      className="relative w-full"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-x-3 gap-y-1 flex-wrap px-10 py-2.5 text-center text-sm">
        <span className="font-medium">{promotion.message}</span>

        {promotion.discount_code && (
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            style={{ borderColor: colors.text }}
            className="inline-flex items-center gap-1.5 rounded-full border border-dashed px-2.5 py-0.5 text-xs font-bold tracking-wider transition-opacity hover:opacity-80"
            aria-label={`Copy discount code ${promotion.discount_code}`}
          >
            {promotion.discount_code}
            {copiedCode === promotion.discount_code ? (
              <Check className="size-3" aria-hidden="true" />
            ) : (
              <Copy className="size-3" aria-hidden="true" />
            )}
          </button>
        )}

        {promotion.cta_label && promotion.cta_url && (
          isExternal(promotion.cta_url) ? (
            <a
              href={promotion.cta_url}
              target="_blank"
              rel="noreferrer noopener"
              className={ctaClasses}
            >
              {promotion.cta_label}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </a>
          ) : (
            <Link to={promotion.cta_url} className={ctaClasses}>
              {promotion.cta_label}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          )
        )}
      </div>

      {promotion.dismissible && (
        <button
          type="button"
          onClick={handleDismiss}
          style={{ color: colors.text }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 transition-colors hover:bg-black/20"
          aria-label="Dismiss promotion"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

export default PromoBar;
