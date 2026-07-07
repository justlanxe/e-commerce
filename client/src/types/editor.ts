import type { ReadyMadeDesignPayload } from "../services/api";
import type { ReadyMadeFieldValue } from "../utils/readyMadeSvg";

// ---------------------------------------------------------------------------
// Core editor types – shared across Editor, FloatingToolbar, and previews
// ---------------------------------------------------------------------------

export type DesignPosition = string;

export interface PositionConfig {
  id: string;
  label: string;
  description: string;
  svgX: number;
  svgY: number;
  width: number;
  height: number;
  rotation?: number;
  shape?: string;
  cornerRadius?: number;
  imageIndex?: number;
  material?: 'wood' | 'slate' | 'glass';
}

export interface ImageTransform {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export type DragType =
  | "move"
  | "resize-nw"
  | "resize-ne"
  | "resize-sw"
  | "resize-se"
  | "rotate";

export interface DragState {
  type: DragType;
  startMouse: { x: number; y: number };
  startTransform: ImageTransform;
}

export interface DesignLayer {
  id: string;
  name?: string;
  isLocked?: boolean;
  isVisible?: boolean;
  text: string;
  font: string;
  fontSize: number;
  fontStyle: "normal" | "italic";
  fontWeight: "400" | "700";
  textDecoration: "none" | "underline";
  textColor: string;
  designPosition: DesignPosition;
  textPosition: { x: number; y: number } | null;
  textRotation: number;
  textBoxWidth: number;
  hasOwnDesign: boolean;
  designImageSource?: "upload" | "element" | null;
  elementPresetId?: string | null;
  designImageFile: File | null;
  designImagePreview: string | null;
  designImageTransform: ImageTransform | null;
  premadeFont: string;
  readyMadeTemplateId?: number | null;
  readyMadePayload?: ReadyMadeDesignPayload | null;
  readyMadeValues?: ReadyMadeFieldValue[] | null;
}

export interface DesignTab {
  id: string;
  label: string;
  productType: string;
  layers: DesignLayer[];
  activeLayerIndex: number;
}

/** Which kind of design the active layer represents */
export type DesignType = "text" | "element" | "readymade";

/** Resolved position + metrics for the floating toolbar */
export interface ActiveLayerPosition {
  x: number;
  y: number;
  boxW: number;
  boxH: number;
  rotation: number;
  layer: DesignLayer;
  layerIndex: number;
}
