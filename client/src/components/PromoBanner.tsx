import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useActivePromotions } from "../hooks/usePromotions";
import { filterDismissed } from "../lib/promotionDismissal";
import { getPromotionColors } from "../lib/promotionStyles";
import type { Promotion, PromotionPlacement } from "../services/api";

interface PromoBannerProps {
  placement?: PromotionPlacement;
  category?: string;
  className?: string;
}

const ROTATE_INTERVAL_MS = 6000;
const RESUME_AFTER_MS = 10000;

const isExternal = (url: string) => /^https?:\/\//i.test(url);

const BannerContent = ({ promotion }: { promotion: Promotion }) => {
  const colors = getPromotionColors(promotion);
  const hasText = Boolean(promotion.message || promotion.subtitle || promotion.cta_label);

  if (!hasText) return null;

  const cta = promotion.cta_label && promotion.cta_url ? promotion.cta_label : null;

  return (
    <div
      className={`absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center ${
        promotion.image_url ? "bg-black/35" : ""
      }`}
      style={promotion.image_url ? { color: "#ffffff" } : { color: colors.text }}
    >
      {promotion.message && (
        <p className="text-2xl md:text-4xl font-bold tracking-tight drop-shadow-sm">
          {promotion.message}
        </p>
      )}
      {promotion.subtitle && (
        <p className="text-sm md:text-lg opacity-90 drop-shadow-sm">{promotion.subtitle}</p>
      )}
      {cta && (
        isExternal(promotion.cta_url) ? (
          <a
            href={promotion.cta_url}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-2 inline-flex items-center rounded-full bg-white px-5 py-2 text-sm font-semibold text-gray-900 shadow-lg transition-transform hover:scale-105"
          >
            {cta}
          </a>
        ) : (
          <Link
            to={promotion.cta_url}
            className="mt-2 inline-flex items-center rounded-full bg-white px-5 py-2 text-sm font-semibold text-gray-900 shadow-lg transition-transform hover:scale-105"
          >
            {cta}
          </Link>
        )
      )}
    </div>
  );
};

/**
 * Full-width image banner.
 *
 * Renders nothing when no banner promo is live — the page simply starts at its
 * own content instead of showing an empty decorative slab.
 */
const PromoBanner = ({ placement = "global", category, className = "" }: PromoBannerProps) => {
  const { data } = useActivePromotions({ placement, category, kind: "banner" });
  const [rawIndex, setIndex] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const resumeTimer = useRef<number | null>(null);

  const promotions = useMemo(() => filterDismissed(data ?? []), [data]);

  // Derived rather than clamped in an effect, so the index stays valid even on
  // the render where the promo list shrinks underneath us.
  const index = promotions.length > 0 ? rawIndex % promotions.length : 0;

  useEffect(() => {
    if (promotions.length < 2 || !autoRotate) return;
    const interval = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % promotions.length);
    }, ROTATE_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [promotions.length, autoRotate]);

  useEffect(() => {
    return () => {
      if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
    };
  }, []);

  // Manual navigation pauses rotation so a reader isn't yanked to the next
  // slide mid-sentence, then hands control back after a beat.
  const pauseRotation = useCallback(() => {
    setAutoRotate(false);
    if (resumeTimer.current) window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => setAutoRotate(true), RESUME_AFTER_MS);
  }, []);

  const goTo = useCallback(
    (next: number) => {
      pauseRotation();
      setIndex((next + promotions.length) % promotions.length);
    },
    [pauseRotation, promotions.length],
  );

  if (promotions.length === 0) return null;

  const active = promotions[index] ?? promotions[0];
  const colors = getPromotionColors(active);

  return (
    <section
      aria-label="Promotion"
      className={`relative w-full overflow-hidden h-40 md:h-56 ${className}`}
      style={active.image_url ? undefined : { backgroundColor: colors.background }}
    >
      {promotions.map((promotion, slideIndex) => (
        <div
          key={promotion.id}
          className={`absolute inset-0 transition-opacity duration-500 ${
            slideIndex === index ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
          aria-hidden={slideIndex === index ? undefined : true}
          style={
            promotion.image_url
              ? undefined
              : { backgroundColor: getPromotionColors(promotion).background }
          }
        >
          {promotion.image_url && (
            <img
              src={promotion.image_url}
              alt={promotion.message || "Promotion"}
              className="h-full w-full object-cover"
              loading={slideIndex === 0 ? "eager" : "lazy"}
            />
          )}
          <BannerContent promotion={promotion} />
        </div>
      ))}

      {promotions.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            className="absolute left-3 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 shadow-lg transition-all hover:bg-white hover:scale-110"
            aria-label="Previous promotion"
          >
            <ChevronLeft className="size-5 text-gray-800" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            className="absolute right-3 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 shadow-lg transition-all hover:bg-white hover:scale-110"
            aria-label="Next promotion"
          >
            <ChevronRight className="size-5 text-gray-800" aria-hidden="true" />
          </button>

          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
            {promotions.map((promotion, dotIndex) => (
              <button
                key={promotion.id}
                type="button"
                onClick={() => goTo(dotIndex)}
                className={`h-2 rounded-full transition-all ${
                  dotIndex === index ? "w-6 bg-white" : "w-2 bg-white/50"
                }`}
                aria-label={`Go to promotion ${dotIndex + 1}`}
                aria-current={dotIndex === index}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
};

export default PromoBanner;
