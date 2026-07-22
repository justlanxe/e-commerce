import type { PromotionStyle } from "../services/api";

/** Only the fields that affect colour — lets the admin preview pass a draft form. */
export interface PromotionColorSource {
  style: PromotionStyle;
  background_color: string;
  text_color: string;
}

/**
 * Preset colour pairs for promotions.
 *
 * Explicit hex values rather than theme tokens: a promo bar is meant to stand
 * out against the page chrome, and these are chosen to stay legible in both
 * light and dark mode. The `custom` preset defers to the admin's own colours.
 */
const STYLE_PRESETS: Record<Exclude<PromotionStyle, "custom">, { background: string; text: string }> = {
  sale: { background: "#7f1d1d", text: "#fef2f2" },
  info: { background: "#1e3a5f", text: "#eff6ff" },
  success: { background: "#14532d", text: "#f0fdf4" },
  holiday: { background: "#134e4a", text: "#f0fdfa" },
};

const DEFAULT_COLORS = STYLE_PRESETS.sale;

const HEX_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const sanitizeHex = (value: string): string | null =>
  HEX_PATTERN.test(value.trim()) ? value.trim() : null;

export interface PromotionColors {
  background: string;
  text: string;
}

export function getPromotionColors(promotion: PromotionColorSource): PromotionColors {
  if (promotion.style === "custom") {
    return {
      background: sanitizeHex(promotion.background_color) ?? DEFAULT_COLORS.background,
      text: sanitizeHex(promotion.text_color) ?? DEFAULT_COLORS.text,
    };
  }
  return STYLE_PRESETS[promotion.style] ?? DEFAULT_COLORS;
}

export const PROMOTION_STYLE_OPTIONS: Array<{ value: PromotionStyle; label: string }> = [
  { value: "sale", label: "Sale" },
  { value: "info", label: "Info" },
  { value: "success", label: "Success" },
  { value: "holiday", label: "Holiday" },
  { value: "custom", label: "Custom colours" },
];

export { STYLE_PRESETS };
