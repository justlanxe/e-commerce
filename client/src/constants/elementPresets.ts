export interface ElementPreset {
  id: string;
  label: string;
  value?: string;
  iconifyIcon?: string;
  /** Set for elements coming from the admin-managed element library (any provider). */
  source?: string;
  iconRef?: string;
  previewUrl?: string;
  recolorable?: boolean;
}

export const ELEMENT_PRESETS: ElementPreset[] = [
  { id: "icon-knife", label: "Chef Knife", iconifyIcon: "mdi:knife" },
  { id: "icon-coffee", label: "Coffee", iconifyIcon: "mdi:coffee" },
  { id: "icon-leaf", label: "Leaf", iconifyIcon: "mdi:leaf" },
  { id: "icon-cupcake", label: "Cupcake", iconifyIcon: "mdi:cupcake" },
  { id: "icon-chef-hat", label: "Chef Hat", iconifyIcon: "mdi:chef-hat" },
  { id: "icon-fire", label: "Flame", iconifyIcon: "mdi:fire" },
  { id: "icon-cutlery", label: "Cutlery", iconifyIcon: "mdi:silverware-fork-knife" },
  { id: "badge-hex", label: "Hex Badge", iconifyIcon: "mdi:hexagon-outline" },
  { id: "badge-seal", label: "Seal Badge", iconifyIcon: "mdi:seal-variant" },
  { id: "badge-star-circle", label: "Star Circle", iconifyIcon: "mdi:star-circle-outline" },
  { id: "badge-octagon", label: "Octagon Badge", iconifyIcon: "mdi:octagon-outline" },
  { id: "badge-bookmark", label: "Bookmark Badge", iconifyIcon: "mdi:bookmark-box-outline" },
  { id: "graphic-flower", label: "Floral", iconifyIcon: "mdi:flower" },
  { id: "graphic-star", label: "Star", iconifyIcon: "mdi:star-four-points-outline" },
  { id: "graphic-sparkles", label: "Sparkles", iconifyIcon: "mdi:sparkles" },
  { id: "graphic-mandala", label: "Mandala", iconifyIcon: "mdi:flower-outline" },
  { id: "graphic-wave", label: "Wave", iconifyIcon: "mdi:waves" },
  { id: "graphic-crown", label: "Crown", iconifyIcon: "mdi:crown-outline" },
  { id: "graphic-heart", label: "Heart", iconifyIcon: "mdi:heart-outline" },
];

export const ELEMENT_PRESET_DRAG_MIME = "application/x-kst-element-preset";

export const buildIconifySvgUrl = (iconifyIcon: string, colorHex: string): string => {
  const normalized = iconifyIcon.replace(":", "/");
  return `https://api.iconify.design/${normalized}.svg?width=512&height=512&color=${encodeURIComponent(colorHex)}`;
};

/**
 * Resolves the image URL for any element preset regardless of which icon
 * provider it came from. Iconify is rendered on the fly (recolorable);
 * other providers use their snapshotted previewUrl as-is.
 */
export const resolveElementImageUrl = (
  preset: Pick<ElementPreset, "iconifyIcon" | "source" | "iconRef" | "previewUrl">,
  colorHex: string,
): string => {
  const isIconify = !preset.source || preset.source === "iconify";
  const iconRef = preset.iconifyIcon ?? preset.iconRef;
  if (isIconify) {
    return iconRef ? buildIconifySvgUrl(iconRef, colorHex) : "";
  }
  return preset.previewUrl ?? "";
};

export const isElementRecolorable = (
  preset: Pick<ElementPreset, "source" | "recolorable">,
): boolean => preset.recolorable ?? (!preset.source || preset.source === "iconify");
