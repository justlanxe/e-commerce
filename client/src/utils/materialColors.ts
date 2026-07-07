export type ProductMaterial = "wood" | "slate" | "glass";

export const MATERIAL_DEFAULT_COLORS: Record<ProductMaterial, string> = {
  wood: "#422518", // matches the "engraved wood" tone already used as a fallback in ChoppingBoard3DPreview
  slate: "#f5f5f0",
  glass: "#f2f7fa", // pale frosted tone, not black — reads as etched glass rather than printed text
};

export function getDefaultLayerColor(material?: string | null): string {
  return MATERIAL_DEFAULT_COLORS[material as ProductMaterial] ?? MATERIAL_DEFAULT_COLORS.wood;
}

// Maps each material to one of the existing (previously unused) SVG engrave
// filters defined in Editor.tsx's <defs> block.
export const MATERIAL_ENGRAVE_FILTER: Record<ProductMaterial, string> = {
  wood: "text-engraving-soft", // subtle carve, suits organic wood grain
  slate: "text-engraving-deep", // higher-contrast carve, suits polished stone
  glass: "text-engraving-stamped", // lightest effect, avoids a heavy dark shadow on pale glass color
};

export function getEngraveFilterId(material?: string | null): string {
  return MATERIAL_ENGRAVE_FILTER[material as ProductMaterial] ?? MATERIAL_ENGRAVE_FILTER.wood;
}
