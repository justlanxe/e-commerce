import React, {
  useState,
  useMemo,
  useRef,
  useCallback,
  useEffect,
} from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { usePageTitle } from "../hooks/usePageTitle";
import {
  Upload,
  Trash2,
  Type,
  MapPin,
  ShoppingCart,
  Image as ImageIcon,
  AlertCircle,
  ChevronRight,
  ArrowLeft,
  Plus,
  X,
  Copy,
  Shapes,
  Layers,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Bold,
  Italic,
  Underline,
  Palette,
  ChevronDown,
  Check,
  Undo2,
  Redo2,
  MoreHorizontal,
  Save,
  ChevronUp,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  PenLine,
} from "lucide-react";
import Header from "../components/Header";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ScrollArea } from "../components/ui/scroll-area";
import { useToast } from "../context/ToastContext";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { apiService } from "../services/api";
import type {
  CustomizableProductOption,
  DesignElementResponse,
  DesignTemplateKind,
  DesignTemplateResponse,
  ReadyMadeDesignPayload,
  SystemFontResponse,
} from "../services/api";
import ChoppingBoard3DPreview from "../components/ChoppingBoard3DPreview";
import { renderReadyMadeBlobUrl } from "../utils/readyMadeSvg";
import type { ReadyMadeFieldValue } from "../utils/readyMadeSvg";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type DesignPosition = "lower-left" | "lower-right" | "center";
type WoodProductType = "chopping-board" | "knife-handle" | "mug-lid";
type KnifeOrientation = "vertical" | "horizontal";

const PRODUCT_TYPE_TO_CATEGORY: Record<WoodProductType, string> = {
  "chopping-board": "chopping-boards",
  "knife-handle": "kitchen-knives",
  "mug-lid": "mugs",
};

const categoryToProductType = (category: string | null): WoodProductType => {
  const source = (category ?? "").toLowerCase();
  if (source.includes("knife")) return "knife-handle";
  if (source.includes("mug")) return "mug-lid";
  return "chopping-board";
};

const isWoodProductType = (value: string | null): value is WoodProductType => {
  return value === "chopping-board" || value === "knife-handle" || value === "mug-lid";
};

const normalizeCategoryKey = (value: string | null | undefined): string => {
  const raw = (value ?? "").toLowerCase().trim();
  if (!raw) return "";
  if (raw.includes("mug")) return "mug";
  if (raw.includes("knife")) return "knife";
  if (raw.includes("board")) return "board";
  if (raw.includes("cheese")) return "cheese";
  if (raw.includes("open")) return "opener";
  return raw.replace(/[^a-z0-9]/g, "");
};

interface EditorProductOption {
  id: string;
  productId: number | null;
  productType: WoodProductType;
  label: string;
  description: string;
  price: number;
  categorySlug: string;
  previewImageUrl: string;
  supports3d: boolean;
  placements: PositionConfig[];
  imageRotation: number;
  imageScale: number;
  inStock?: boolean;
  minimumQuantity?: number;
  maximumQuantity?: number;
  totalStock?: number;
}

interface PositionConfig {
  id: DesignPosition;
  label: string;
  description: string;
  svgX: number;
  svgY: number;
  rotation?: number;
}

interface PremadeTextLayer {
  id: string;
  content: string;
  x: number;
  y: number;
  fontSize: number;
  anchor: "start" | "middle" | "end";
}

interface ProductShapeConfig {
  id: WoodProductType;
  label: string;
  description: string;
  positions: PositionConfig[];
  premadeText: PremadeTextLayer[];
  lockBadge: { x: number; y: number };
}

interface ImageTransform {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

type DragType =
  | "move"
  | "resize-nw"
  | "resize-ne"
  | "resize-sw"
  | "resize-se"
  | "rotate";

interface DragState {
  type: DragType;
  startMouse: { x: number; y: number };
  startTransform: ImageTransform;
}

type TextLineRole = "primary" | "secondary";

interface DesignLayer {
  id: string;
  name?: string;
  isLocked?: boolean;
  isVisible?: boolean;
  text: string;
  font: string;
  fontSize: number;
  fontStyle: "normal" | "italic";
  fontWeight: "400" | "500" | "600" | "700";
  textDecoration: "none" | "underline";
  textAlign: "left" | "center" | "right";
  textColor: string;
  textEffect: "none" | "shadow" | "outline" | "engraving";
  outlineWidth: number;
  shadowDepth: number;
  shadowBlur: number;
  engravingStyle: "soft" | "deep" | "stamped";
  curveAmount: number;
  letterSpacing: number;
  designPosition: DesignPosition;
  textPosition: { x: number; y: number } | null;
  textLineRole?: TextLineRole | null;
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

interface FontCombination {
  id: string;
  label: string;
  vibe: string;
  headline: {
    font: string;
    fontWeight: "400" | "500" | "600" | "700";
    fontStyle: "normal" | "italic";
    fontSize: number;
    letterSpacing: number;
    textByProduct: Partial<Record<WoodProductType, string>>;
    fallbackText: string;
  };
  subline: {
    font: string;
    fontWeight: "400" | "500" | "600" | "700";
    fontStyle: "normal" | "italic";
    fontSize: number;
    letterSpacing: number;
    textByProduct: Partial<Record<WoodProductType, string>>;
    fallbackText: string;
  };
}

type FontCategory = "all" | "headlines" | "body" | "elegant" | "display" | "decorative";

interface FontLibraryItem {
  label: string;
  value: string;
  stack: string;
  category: Exclude<FontCategory, "all">;
  description: string;
  styles: Array<"normal" | "italic">;
  weights: Array<"400" | "500" | "600" | "700">;
}

interface UploadedFontItem {
  name: string;
  source: string;
}

interface EditorDraftLayer {
  name?: string;
  isLocked?: boolean;
  isVisible?: boolean;
  text: string;
  font: string;
  fontSize: number;
  fontStyle: "normal" | "italic";
  fontWeight: "400" | "500" | "600" | "700";
  textDecoration: "none" | "underline";
  textAlign: "left" | "center" | "right";
  textColor: string;
  textEffect: "none" | "shadow" | "outline" | "engraving";
  outlineWidth: number;
  shadowDepth: number;
  shadowBlur: number;
  engravingStyle: "soft" | "deep" | "stamped";
  curveAmount: number;
  letterSpacing: number;
  designPosition: DesignPosition;
  textPosition: { x: number; y: number } | null;
  textLineRole?: TextLineRole | null;
  hasOwnDesign: boolean;
  designImageSource?: "upload" | "element" | null;
  elementPresetId?: string | null;
  designImagePreview: string | null;
  designImageTransform: ImageTransform | null;
  premadeFont: string;
  readyMadeTemplateId?: number | null;
  readyMadePayload?: ReadyMadeDesignPayload | null;
  readyMadeValues?: ReadyMadeFieldValue[] | null;
}

interface EditorDraftTab {
  label: string;
  productType: WoodProductType;
  knifeOrientation: KnifeOrientation;
  activeLayerIndex: number;
  layers: EditorDraftLayer[];
}

interface EditorDraftState {
  version: 1;
  tabs: EditorDraftTab[];
  activeTabIndex: number;
  selectedEditorProductId: number | null;
  selectedProductCategory: string;
  previewMode: "flat" | "3d";
  activeTool: EditorTool;
  textSidebarView: TextSidebarView;
  sidebarWidthStep: number;
  quantity: number;
  fontSearch: string;
  recentFontValues: string[];
}

interface EditorHistorySnapshot {
  tabs: DesignTab[];
  activeTabIndex: number;
}

interface EditorHistoryEntry {
  label: string;
  snapshot: EditorHistorySnapshot;
}

interface DesignTab {
  id: string;
  label: string;
  productType: WoodProductType;
  knifeOrientation: KnifeOrientation;
  layers: DesignLayer[];
  activeLayerIndex: number;
}

type EditorTool =
  | "templates"
  | "layers"
  | "text"
  | "elements"
  | "uploads";

type TextSidebarView = "default" | "fonts" | "effects";
type CanvasBottomTool = "placement" | EditorTool | "font-combinations";
type EditorStage = "selection" | "canvas" | "editor";

const createNewLayer = (position: DesignPosition = "center"): DesignLayer => ({
  id: crypto.randomUUID(),
  name: "Layer",
  isLocked: false,
  isVisible: true,
  text: "",
  font: "Inter",
  fontSize: 16,
  fontStyle: "normal",
  fontWeight: "600",
  textDecoration: "none",
  textAlign: "center",
  textColor: "#ffffff",
  textEffect: "engraving",
  outlineWidth: 1,
  shadowDepth: 2,
  shadowBlur: 1.8,
  engravingStyle: "soft",
  curveAmount: 0,
  letterSpacing: 0,
  designPosition: position,
  textPosition: null,
  textLineRole: null,
  hasOwnDesign: false,
  designImageSource: null,
  elementPresetId: null,
  designImageFile: null,
  designImagePreview: null,
  designImageTransform: null,
  premadeFont: "Inter",
  readyMadeTemplateId: null,
  readyMadePayload: null,
  readyMadeValues: null,
});

const createNewTab = (
  label = "Design",
  productType: WoodProductType = "chopping-board",
): DesignTab => ({
  id: crypto.randomUUID(),
  label,
  productType,
  knifeOrientation: productType === "knife-handle" ? "horizontal" : "vertical",
  layers: [createNewLayer()],
  activeLayerIndex: 0,
});

const hydrateTabsFromPayload = (rawPayload: unknown): DesignTab[] | null => {
  if (!rawPayload || typeof rawPayload !== "object") {
    return null;
  }

  const payload = rawPayload as {
    tabs?: Array<{
      productType?: WoodProductType;
      knifeOrientation?: KnifeOrientation;
      layers?: Array<{
        text?: string;
        font?: string;
        fontSize?: number;
        fontStyle?: "normal" | "italic";
        fontWeight?: "400" | "500" | "600" | "700";
        textDecoration?: "none" | "underline";
        textAlign?: "left" | "center" | "right";
        textColor?: string;
        textEffect?: "none" | "shadow" | "outline" | "engraving";
        outlineWidth?: number;
        shadowDepth?: number;
        shadowBlur?: number;
        engravingStyle?: "soft" | "deep" | "stamped";
        curveAmount?: number;
        letterSpacing?: number;
        designPosition?: DesignPosition;
        textPosition?: { x: number; y: number } | null;
        designImage?: string | null;
        hasOwnDesign?: boolean;
        designImageSource?: "upload" | "element" | null;
        elementPresetId?: string | null;
        premadeFont?: string;
        imageTransform?: ImageTransform | null;
        readyMadeTemplateId?: number | null;
        readyMadePayload?: ReadyMadeDesignPayload | null;
        readyMadeValues?: ReadyMadeFieldValue[] | null;
      }>;
    }>;
  };

  if (!Array.isArray(payload.tabs) || payload.tabs.length === 0) {
    return null;
  }

  return payload.tabs.map((tab, index) => ({
    id: crypto.randomUUID(),
    label: `Design ${index + 1}`,
    productType: tab.productType ?? "chopping-board",
    knifeOrientation:
      tab.productType === "knife-handle"
        ? (tab.knifeOrientation ?? "horizontal")
        : "vertical",
    activeLayerIndex: 0,
    layers:
      tab.layers?.map((layer) => ({
        id: crypto.randomUUID(),
        text: layer.text ?? "",
        font: layer.font ?? "Inter",
        fontSize: layer.fontSize ?? 16,
        fontStyle: layer.fontStyle ?? "normal",
        fontWeight: layer.fontWeight ?? "600",
        textDecoration: layer.textDecoration ?? "none",
        textAlign: layer.textAlign ?? "center",
        textColor: layer.textColor ?? "#ffffff",
        textEffect: layer.textEffect ?? "engraving",
        outlineWidth: layer.outlineWidth ?? 1,
        shadowDepth: layer.shadowDepth ?? 2,
        shadowBlur: layer.shadowBlur ?? 1.8,
        engravingStyle: layer.engravingStyle ?? "soft",
        curveAmount: layer.curveAmount ?? 0,
        letterSpacing: layer.letterSpacing ?? 0,
        designPosition: layer.designPosition ?? "center",
        textPosition: layer.textPosition ?? null,
        hasOwnDesign: layer.hasOwnDesign ?? false,
        designImageSource: layer.designImageSource ?? null,
        elementPresetId: layer.elementPresetId ?? null,
        designImageFile: null,
        designImagePreview: layer.designImage ?? null,
        designImageTransform: layer.imageTransform ?? null,
        premadeFont: layer.premadeFont ?? "Inter",
        readyMadeTemplateId: layer.readyMadeTemplateId ?? null,
        readyMadePayload: layer.readyMadePayload ?? null,
        readyMadeValues: layer.readyMadeValues ?? null,
      })) ?? [createNewLayer()],
  }));
};

const DESIGN_LABEL_REGEX = /^Design\s+(\d+)$/i;

const getNextDesignNumber = (tabs: DesignTab[]): number => {
  const usedNumbers = new Set<number>();
  tabs.forEach((tab) => {
    const match = tab.label.trim().match(DESIGN_LABEL_REGEX);
    if (match) {
      usedNumbers.add(Number(match[1]));
    }
  });

  let next = 1;
  while (usedNumbers.has(next)) {
    next += 1;
  }
  return next;
};

const buildDuplicateTabLabel = (sourceLabel: string, tabs: DesignTab[]): string => {
  const baseLabel = `${sourceLabel} copy`;
  const hasExact = tabs.some(
    (tab) => tab.label.toLowerCase() === baseLabel.toLowerCase(),
  );

  if (!hasExact) {
    return baseLabel;
  }

  let suffix = 2;
  while (
    tabs.some(
      (tab) => tab.label.toLowerCase() === `${baseLabel} ${suffix}`.toLowerCase(),
    )
  ) {
    suffix += 1;
  }
  return `${baseLabel} ${suffix}`;
};

const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read design image"));
    reader.readAsDataURL(file);
  });

const isPersistableImageUrl = (value: string): boolean => {
  const normalized = value.trim().toLowerCase();
  return (
    normalized.startsWith("data:") ||
    normalized.startsWith("http://") ||
    normalized.startsWith("https://") ||
    normalized.startsWith("/")
  );
};

const resolveLayerImageForSave = async (
  layer: DesignLayer,
): Promise<string | null> => {
  if (!layer.hasOwnDesign) {
    return null;
  }

  if (layer.designImageFile) {
    return fileToDataUrl(layer.designImageFile);
  }

  const preview = (layer.designImagePreview || "").trim();
  if (!preview || preview.startsWith("blob:")) {
    return null;
  }

  return isPersistableImageUrl(preview) ? preview : null;
};

const dataUrlToFile = (dataUrl: string, fallbackName: string): File | null => {
  try {
    const [meta, base64] = dataUrl.split(",", 2);
    if (!meta || !base64 || !meta.includes(";base64")) {
      return null;
    }

    const mimeMatch = /^data:([^;]+);base64$/i.exec(meta);
    const mimeType = mimeMatch?.[1] || "application/octet-stream";
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }

    return new File([bytes], fallbackName, { type: mimeType });
  } catch {
    return null;
  }
};

const getProductPositions = (
  productType: WoodProductType,
  knifeOrientation: KnifeOrientation,
): PositionConfig[] => {
  const basePositions = PRODUCT_SHAPES[productType].positions;
  if (productType !== "knife-handle") return basePositions;

  return basePositions.map((position) => {
    if (position.id !== "center") return position;
    if (knifeOrientation === "horizontal") {
      return {
        ...position,
        label: "Handle Center",
        description: "Horizontal handle center",
        svgX: 210,
        svgY: 336,
      };
    }
    return {
      ...position,
      label: "Handle Center",
      description: "Vertical handle center",
      svgX: 400,
      svgY: 548,
    };
  });
};

const getPlacementAnchor = (
  productType: WoodProductType,
  position: DesignPosition,
  knifeOrientation: KnifeOrientation,
): PositionConfig => {
  const positions = getProductPositions(productType, knifeOrientation);
  return positions.find((p) => p.id === position) ?? positions[0];
};

const getTextLineRoleRank = (layer: DesignLayer): number => {
  if (layer.textLineRole === "primary") return 0;
  if (layer.textLineRole === "secondary") return 1;
  return 2;
};

const getPlacementTextLayerIndexes = (
  layers: DesignLayer[],
  position: DesignPosition,
): { primaryIndex: number | null; secondaryIndex: number | null } => {
  const entries = layers
    .map((layer, index) => ({ layer, index }))
    .filter(
      ({ layer }) => !layer.hasOwnDesign && layer.designPosition === position,
    );

  if (entries.length === 0) {
    return { primaryIndex: null, secondaryIndex: null };
  }

  const primaryByRole = entries.find(
    ({ layer }) => layer.textLineRole === "primary",
  );
  const primaryIndex = primaryByRole?.index ?? entries[0].index;

  const secondaryByRole = entries.find(
    ({ layer, index }) =>
      index !== primaryIndex && layer.textLineRole === "secondary",
  );
  const secondaryFallback = entries.find(({ index }) => index !== primaryIndex);
  const secondaryIndex = secondaryByRole?.index ?? secondaryFallback?.index ?? null;

  return { primaryIndex, secondaryIndex };
};

const applyPlacementTextLineRoles = (
  layers: DesignLayer[],
  position: DesignPosition,
  preferredPrimaryIndex: number | null,
  preferredSecondaryIndex: number | null,
): DesignLayer[] => {
  const entries = layers
    .map((layer, index) => ({ layer, index }))
    .filter(
      ({ layer }) => !layer.hasOwnDesign && layer.designPosition === position,
    );

  if (entries.length === 0) {
    return layers;
  }

  const entryIndexes = new Set(entries.map(({ index }) => index));
  const primaryIndex =
    preferredPrimaryIndex !== null && entryIndexes.has(preferredPrimaryIndex)
      ? preferredPrimaryIndex
      : entries.find(({ layer }) => layer.textLineRole === "primary")?.index ?? entries[0].index;

  const secondaryIndex =
    preferredSecondaryIndex !== null &&
    preferredSecondaryIndex !== primaryIndex &&
    entryIndexes.has(preferredSecondaryIndex)
      ? preferredSecondaryIndex
      : entries.find(
          ({ layer, index }) =>
            index !== primaryIndex && layer.textLineRole === "secondary",
        )?.index ?? entries.find(({ index }) => index !== primaryIndex)?.index ?? null;

  let changed = false;
  const nextLayers = [...layers];

  entries.forEach(({ layer, index }) => {
    const nextRole: TextLineRole | null =
      index === primaryIndex
        ? "primary"
        : index === secondaryIndex
          ? "secondary"
          : null;

    if ((layer.textLineRole ?? null) !== nextRole) {
      nextLayers[index] = {
        ...nextLayers[index],
        textLineRole: nextRole,
      };
      changed = true;
    }
  });

  return changed ? nextLayers : layers;
};

const getDefaultTransform = (
  productType: WoodProductType,
  position: DesignPosition,
  knifeOrientation: KnifeOrientation = "vertical",
): ImageTransform => {
  const pos = getPlacementAnchor(productType, position, knifeOrientation);
  const sizes: Record<WoodProductType, { w: number; h: number }> = {
    "chopping-board": { w: 160, h: 120 },
    "knife-handle": { w: 90, h: 90 },
    "mug-lid": { w: 130, h: 130 },
  };
  const s = sizes[productType];
  return { x: pos.svgX, y: pos.svgY, width: s.w, height: s.h, rotation: 0 };
};

const IMAGE_LAYOUT_ANCHOR_RATIOS: Record<
  WoodProductType,
  Partial<Record<DesignPosition, { x: number; y: number }>>
> = {
  "chopping-board": {
    // Keep engraving anchors on the top face area for perspective board photos.
    "lower-left": { x: 0.3077, y: 0.61 },
    center: { x: 0.5, y: 0.48 },
    "lower-right": { x: 0.6923, y: 0.61 },
  },
  "knife-handle": {
    center: { x: 0.5, y: 0.8 },
  },
  "mug-lid": {
    center: { x: 0.5, y: 0.5 },
  },
};

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const FONT_COMBINATIONS: FontCombination[] = [
  {
    id: "golden-hour",
    label: "Golden Hour",
    vibe: "Warm editorial",
    headline: {
      font: "Playfair Display",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 30,
      letterSpacing: 0.5,
      textByProduct: {
        "chopping-board": "GOLDEN HOUR",
        "knife-handle": "CHEF'S EDGE",
        "mug-lid": "SIP SLOW",
      },
      fallbackText: "GOLDEN HOUR",
    },
    subline: {
      font: "Montserrat",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 14,
      letterSpacing: 1.2,
      textByProduct: {
        "chopping-board": "CRAFTED KITCHEN",
        "knife-handle": "SINCE 2026",
        "mug-lid": "WARM MOMENTS",
      },
      fallbackText: "CRAFTED KITCHEN",
    },
  },
  {
    id: "studio-bold",
    label: "Studio Bold",
    vibe: "Modern impact",
    headline: {
      font: "Space Grotesk",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 30,
      letterSpacing: 0.8,
      textByProduct: {
        "chopping-board": "KITCHEN STUDIO",
        "knife-handle": "PRO SERIES",
        "mug-lid": "MORNING BREW",
      },
      fallbackText: "KITCHEN STUDIO",
    },
    subline: {
      font: "Inter",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 13,
      letterSpacing: 0.8,
      textByProduct: {
        "chopping-board": "BATCH 01",
        "knife-handle": "HAND FINISHED",
        "mug-lid": "SMALL DAILY RITUAL",
      },
      fallbackText: "BATCH 01",
    },
  },
  {
    id: "craft-house",
    label: "Craft House",
    vibe: "Heritage serif",
    headline: {
      font: "Merriweather",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 28,
      letterSpacing: 0.35,
      textByProduct: {
        "chopping-board": "THE CRAFT HOUSE",
        "knife-handle": "MASTER CUT",
        "mug-lid": "SLOW SIPS",
      },
      fallbackText: "THE CRAFT HOUSE",
    },
    subline: {
      font: "DM Sans",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 13,
      letterSpacing: 1,
      textByProduct: {
        "chopping-board": "WOOD & STEEL EDIT",
        "knife-handle": "CUSTOM ENGRAVE",
        "mug-lid": "YOUR DAILY BREW",
      },
      fallbackText: "WOOD & STEEL EDIT",
    },
  },
  {
    id: "coastal-club",
    label: "Coastal Club",
    vibe: "Soft premium",
    headline: {
      font: "Raleway",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 30,
      letterSpacing: 1.1,
      textByProduct: {
        "chopping-board": "COASTAL CLUB",
        "knife-handle": "SIGNATURE KNIFE",
        "mug-lid": "SEA SALT LATTE",
      },
      fallbackText: "COASTAL CLUB",
    },
    subline: {
      font: "Open Sans",
      fontWeight: "600",
      fontStyle: "normal",
      fontSize: 13,
      letterSpacing: 0.9,
      textByProduct: {
        "chopping-board": "EST. 2026",
        "knife-handle": "LIMITED RUN",
        "mug-lid": "WEEKEND EDITION",
      },
      fallbackText: "EST. 2026",
    },
  },
  {
    id: "luxe-minimal",
    label: "Luxe Minimal",
    vibe: "Elegant contrast",
    headline: {
      font: "Cormorant Garamond",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 32,
      letterSpacing: 0.4,
      textByProduct: {
        "chopping-board": "AUBURN & OAK",
        "knife-handle": "CHEF NO. 8",
        "mug-lid": "NOIR COFFEE",
      },
      fallbackText: "AUBURN & OAK",
    },
    subline: {
      font: "Manrope",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1.35,
      textByProduct: {
        "chopping-board": "KITCHEN COLLECTION",
        "knife-handle": "PRECISION CRAFT",
        "mug-lid": "HANDCRAFTED LID",
      },
      fallbackText: "KITCHEN COLLECTION",
    },
  },
  {
    id: "butcher-block",
    label: "Butcher Block",
    vibe: "Rustic workshop",
    headline: {
      font: "Bebas Neue",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 33,
      letterSpacing: 1.1,
      textByProduct: {
        "chopping-board": "BUTCHER BLOCK",
        "knife-handle": "EDGE WORKS",
        "mug-lid": "ROAST HOUSE",
      },
      fallbackText: "BUTCHER BLOCK",
    },
    subline: {
      font: "DM Sans",
      fontWeight: "600",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1.15,
      textByProduct: {
        "chopping-board": "HANDCRAFTED PREP BOARD",
        "knife-handle": "CUSTOM GRIP SERIES",
        "mug-lid": "BREWED FRESH DAILY",
      },
      fallbackText: "HANDCRAFTED PREP BOARD",
    },
  },
  {
    id: "chef-signature",
    label: "Chef Signature",
    vibe: "Professional kitchen",
    headline: {
      font: "Georgia",
      fontWeight: "700",
      fontStyle: "italic",
      fontSize: 29,
      letterSpacing: 0.25,
      textByProduct: {
        "chopping-board": "CHEF SIGNATURE",
        "knife-handle": "PREP KNIFE",
        "mug-lid": "MORNING SHIFT",
      },
      fallbackText: "CHEF SIGNATURE",
    },
    subline: {
      font: "Inter",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1,
      textByProduct: {
        "chopping-board": "PRIVATE KITCHEN EDITION",
        "knife-handle": "BALANCED STEEL FEEL",
        "mug-lid": "FUEL FOR SERVICE",
      },
      fallbackText: "PRIVATE KITCHEN EDITION",
    },
  },
  {
    id: "brew-counter",
    label: "Brew Counter",
    vibe: "Cafe-forward",
    headline: {
      font: "Syne",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 31,
      letterSpacing: 0.8,
      textByProduct: {
        "chopping-board": "SERVE & SAVOR",
        "knife-handle": "CLEAN SLICE",
        "mug-lid": "BREW COUNTER",
      },
      fallbackText: "BREW COUNTER",
    },
    subline: {
      font: "Open Sans",
      fontWeight: "600",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1.1,
      textByProduct: {
        "chopping-board": "PLATTER READY",
        "knife-handle": "SHARPENED DAILY",
        "mug-lid": "COFFEE FIRST",
      },
      fallbackText: "COFFEE FIRST",
    },
  },
  {
    id: "artisan-line",
    label: "Artisan Line",
    vibe: "Clean premium",
    headline: {
      font: "Manrope",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 30,
      letterSpacing: 0.7,
      textByProduct: {
        "chopping-board": "ARTISAN LINE",
        "knife-handle": "PRECISION CUT",
        "mug-lid": "DAILY POUR",
      },
      fallbackText: "ARTISAN LINE",
    },
    subline: {
      font: "Merriweather",
      fontWeight: "400",
      fontStyle: "italic",
      fontSize: 13,
      letterSpacing: 0.55,
      textByProduct: {
        "chopping-board": "PREP, PLATE, SERVE",
        "knife-handle": "BUILT FOR CONTROL",
        "mug-lid": "HANDCRAFTED SIP",
      },
      fallbackText: "PREP, PLATE, SERVE",
    },
  },
  {
    id: "timber-stamp",
    label: "Timber Stamp",
    vibe: "Bold utility",
    headline: {
      font: "Montserrat",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 30,
      letterSpacing: 1,
      textByProduct: {
        "chopping-board": "TIMBER STAMP",
        "knife-handle": "KITCHEN TOOL",
        "mug-lid": "BEAN STAMP",
      },
      fallbackText: "TIMBER STAMP",
    },
    subline: {
      font: "Roboto",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1.05,
      textByProduct: {
        "chopping-board": "CUSTOM ENGRAVED BOARD",
        "knife-handle": "ENGINEERED GRIP",
        "mug-lid": "SHOP BLEND",
      },
      fallbackText: "CUSTOM ENGRAVED BOARD",
    },
  },
  {
    id: "heritage-atelier",
    label: "Heritage Atelier",
    vibe: "Refined classic",
    headline: {
      font: "Garamond",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 31,
      letterSpacing: 0.35,
      textByProduct: {
        "chopping-board": "HERITAGE ATELIER",
        "knife-handle": "STEEL & WOOD",
        "mug-lid": "HOUSE ROAST",
      },
      fallbackText: "HERITAGE ATELIER",
    },
    subline: {
      font: "Poppins",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1.25,
      textByProduct: {
        "chopping-board": "MADE FOR EVERYDAY PREP",
        "knife-handle": "CRAFTED BALANCE",
        "mug-lid": "SLOW BREW RITUAL",
      },
      fallbackText: "MADE FOR EVERYDAY PREP",
    },
  },
  {
    id: "signature-studio",
    label: "Signature Studio",
    vibe: "Premium clean",
    headline: {
      font: "Playfair Display",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 31,
      letterSpacing: 0.45,
      textByProduct: {
        "chopping-board": "SIGNATURE STUDIO",
        "knife-handle": "SIGNATURE STUDIO",
        "mug-lid": "SIGNATURE STUDIO",
      },
      fallbackText: "SIGNATURE STUDIO",
    },
    subline: {
      font: "Inter",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1.15,
      textByProduct: {
        "chopping-board": "CUSTOM ENGRAVED SERIES",
        "knife-handle": "CUSTOM ENGRAVED SERIES",
        "mug-lid": "CUSTOM ENGRAVED SERIES",
      },
      fallbackText: "CUSTOM ENGRAVED SERIES",
    },
  },
  {
    id: "maker-mark",
    label: "Maker Mark",
    vibe: "Workshop modern",
    headline: {
      font: "Space Grotesk",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 30,
      letterSpacing: 0.95,
      textByProduct: {
        "chopping-board": "MAKER MARK",
        "knife-handle": "MAKER MARK",
        "mug-lid": "MAKER MARK",
      },
      fallbackText: "MAKER MARK",
    },
    subline: {
      font: "Open Sans",
      fontWeight: "600",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1.05,
      textByProduct: {
        "chopping-board": "BUILT FOR DAILY USE",
        "knife-handle": "BUILT FOR DAILY USE",
        "mug-lid": "BUILT FOR DAILY USE",
      },
      fallbackText: "BUILT FOR DAILY USE",
    },
  },
  {
    id: "everyday-craft",
    label: "Everyday Craft",
    vibe: "Warm utility",
    headline: {
      font: "Merriweather",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 29,
      letterSpacing: 0.4,
      textByProduct: {
        "chopping-board": "EVERYDAY CRAFT",
        "knife-handle": "EVERYDAY CRAFT",
        "mug-lid": "EVERYDAY CRAFT",
      },
      fallbackText: "EVERYDAY CRAFT",
    },
    subline: {
      font: "DM Sans",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 0.95,
      textByProduct: {
        "chopping-board": "MADE TO PERSONALIZE",
        "knife-handle": "MADE TO PERSONALIZE",
        "mug-lid": "MADE TO PERSONALIZE",
      },
      fallbackText: "MADE TO PERSONALIZE",
    },
  },
  {
    id: "urban-batch",
    label: "Urban Batch",
    vibe: "Contemporary bold",
    headline: {
      font: "Montserrat",
      fontWeight: "700",
      fontStyle: "normal",
      fontSize: 30,
      letterSpacing: 1.05,
      textByProduct: {
        "chopping-board": "URBAN BATCH",
        "knife-handle": "URBAN BATCH",
        "mug-lid": "URBAN BATCH",
      },
      fallbackText: "URBAN BATCH",
    },
    subline: {
      font: "Roboto",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1.15,
      textByProduct: {
        "chopping-board": "LIMITED DROP COLLECTION",
        "knife-handle": "LIMITED DROP COLLECTION",
        "mug-lid": "LIMITED DROP COLLECTION",
      },
      fallbackText: "LIMITED DROP COLLECTION",
    },
  },
  {
    id: "atelier-script",
    label: "Atelier Script",
    vibe: "Elegant artisan",
    headline: {
      font: "Cormorant Garamond",
      fontWeight: "700",
      fontStyle: "italic",
      fontSize: 32,
      letterSpacing: 0.35,
      textByProduct: {
        "chopping-board": "ATELIER SCRIPT",
        "knife-handle": "ATELIER SCRIPT",
        "mug-lid": "ATELIER SCRIPT",
      },
      fallbackText: "ATELIER SCRIPT",
    },
    subline: {
      font: "Manrope",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1.25,
      textByProduct: {
        "chopping-board": "PERSONALIZED HAND FINISH",
        "knife-handle": "PERSONALIZED HAND FINISH",
        "mug-lid": "PERSONALIZED HAND FINISH",
      },
      fallbackText: "PERSONALIZED HAND FINISH",
    },
  },
  {
    id: "clean-label",
    label: "Clean Label",
    vibe: "Minimal neutral",
    headline: {
      font: "Poppins",
      fontWeight: "600",
      fontStyle: "normal",
      fontSize: 29,
      letterSpacing: 0.75,
      textByProduct: {
        "chopping-board": "CLEAN LABEL",
        "knife-handle": "CLEAN LABEL",
        "mug-lid": "CLEAN LABEL",
      },
      fallbackText: "CLEAN LABEL",
    },
    subline: {
      font: "Inter",
      fontWeight: "500",
      fontStyle: "normal",
      fontSize: 12,
      letterSpacing: 1.2,
      textByProduct: {
        "chopping-board": "DESIGNED FOR CUSTOM TEXT",
        "knife-handle": "DESIGNED FOR CUSTOM TEXT",
        "mug-lid": "DESIGNED FOR CUSTOM TEXT",
      },
      fallbackText: "DESIGNED FOR CUSTOM TEXT",
    },
  },
];

const getCombinationPreviewText = (
  line: FontCombination["headline"] | FontCombination["subline"],
  productType: WoodProductType,
): string => line.textByProduct[productType] ?? line.fallbackText;

const getDefaultTextYOffset = (
  productType: WoodProductType,
  hasImage: boolean,
): number => {
  if (!hasImage) return 0;
  if (productType === "knife-handle") return 45;
  if (productType === "mug-lid") return 35;
  return 30;
};

const FONT_COMBINATION_LINE_GAP = 6;

const POPULAR_FONT_VALUES = [
  "Allura",
  "Great Vibes",
  "Dancing Script",
  "Pacifico",
  "Cinzel",
  "Montserrat",
  "Playfair Display",
  "Lobster",
  "Kaushan Script",
  "Sacramento",
] as const;

const EDITOR_TOOL_ITEMS: Array<{
  id: EditorTool;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "layers", label: "Layers", icon: Layers },
  { id: "text", label: "Text", icon: Type },
  { id: "elements", label: "Elements", icon: Shapes },
  { id: "uploads", label: "Uploads", icon: Upload },
];

const CANVAS_BOTTOM_TOOLS: Array<{ id: CanvasBottomTool; label: string }> = [
  { id: "font-combinations", label: "Font Combinations" },
  { id: "text", label: "Fonts" },
  { id: "placement", label: "Text Placement" },
  { id: "elements", label: "Elements" },
  { id: "uploads", label: "Upload Image" },
  { id: "layers", label: "Layers" },
];

const CANVAS_NORMAL_FONT_STYLES: Array<{ label: string; stack: string }> = [
  // Exact catalog fonts available on Google Fonts
  { label: "Allura", stack: "'Allura', cursive" },
  { label: "Gaegu", stack: "'Gaegu', cursive" },
  { label: "Atma", stack: "'Atma', display" },
  { label: "Spicy Rice", stack: "'Spicy Rice', display" },
];

const SIDEBAR_WIDTH_CLASSES = [
  "lg:w-[380px]",
  "lg:w-[420px]",
  "lg:w-[460px]",
  "lg:w-[500px]",
  "lg:w-[540px]",
  "lg:w-[580px]",
] as const;

const EDITOR_LOCAL_DRAFT_STORAGE_PREFIX = "editor-local-draft-v1";
const EDITOR_UPLOADED_FONTS_STORAGE_PREFIX = "editor-uploaded-fonts-v1";
const EDITOR_UPLOADED_IMAGES_STORAGE_PREFIX = "editor-uploaded-images-v1";
const DESIGNS_NOTIFICATION_EVENT = "designs-notification-updated";
const ENABLE_EDITOR_LOCAL_DRAFT_RESTORE = false;
const EDITOR_HISTORY_LIMIT = 80;
const EDITOR_HISTORY_GROUP_WINDOW_MS = 1200;

const EDITOR_HISTORY_LABEL_BY_TOOL: Record<EditorTool, string> = {
  templates: "Template change",
  layers: "Layer change",
  text: "Text edit",
  elements: "Placement change",
  uploads: "Image change",
};

type ElementCategory = "graphics" | "ready-made";

interface ElementPreset {
  id: string;
  label: string;
  category: ElementCategory;
  value?: string;
  iconifyIcon?: string;
  suggestedCurve?: number;
}

const ELEMENT_CATEGORY_LABELS: Record<ElementCategory, string> = {
  graphics: "Graphics",
  "ready-made": "Ready-Made",
};

const ELEMENT_PRESETS: ElementPreset[] = [
  { id: "icon-knife", label: "Chef Knife", category: "graphics", iconifyIcon: "mdi:knife" },
  { id: "icon-coffee", label: "Coffee", category: "graphics", iconifyIcon: "mdi:coffee" },
  { id: "icon-leaf", label: "Leaf", category: "graphics", iconifyIcon: "mdi:leaf" },
  { id: "icon-cupcake", label: "Cupcake", category: "graphics", iconifyIcon: "mdi:cupcake" },
  { id: "icon-chef-hat", label: "Chef Hat", category: "graphics", iconifyIcon: "mdi:chef-hat" },
  { id: "icon-fire", label: "Flame", category: "graphics", iconifyIcon: "mdi:fire" },
  { id: "icon-cutlery", label: "Cutlery", category: "graphics", iconifyIcon: "mdi:silverware-fork-knife" },
  { id: "badge-hex", label: "Hex Badge", category: "graphics", iconifyIcon: "mdi:hexagon-outline", suggestedCurve: 0 },
  { id: "badge-ribbon", label: "Ribbon Badge", category: "graphics", iconifyIcon: "mdi:ribbon-outline", suggestedCurve: 0 },
  { id: "badge-seal", label: "Seal Badge", category: "graphics", iconifyIcon: "mdi:seal-variant", suggestedCurve: 0 },
  { id: "badge-star-circle", label: "Star Circle", category: "graphics", iconifyIcon: "mdi:star-circle-outline", suggestedCurve: 0 },
  { id: "badge-octagon", label: "Octagon Badge", category: "graphics", iconifyIcon: "mdi:octagon-outline", suggestedCurve: 0 },
  { id: "badge-bookmark", label: "Bookmark Badge", category: "graphics", iconifyIcon: "mdi:bookmark-box-outline", suggestedCurve: 0 },
  { id: "graphic-flower", label: "Floral", category: "graphics", iconifyIcon: "mdi:flower" },
  { id: "graphic-star", label: "Star", category: "graphics", iconifyIcon: "mdi:star-four-points-outline" },
  { id: "graphic-sparkles", label: "Sparkles", category: "graphics", iconifyIcon: "mdi:sparkles" },
  { id: "graphic-mandala", label: "Mandala", category: "graphics", iconifyIcon: "mdi:flower-outline" },
  { id: "graphic-wave", label: "Wave", category: "graphics", iconifyIcon: "mdi:waves" },
  { id: "graphic-crown", label: "Crown", category: "graphics", iconifyIcon: "mdi:crown-outline" },
  { id: "graphic-heart", label: "Heart", category: "graphics", iconifyIcon: "mdi:heart-outline" },
];

const ELEMENT_PRESET_DRAG_MIME = "application/x-kst-element-preset";

const buildIconifySvgUrl = (iconifyIcon: string, colorHex: string): string => {
  const normalized = iconifyIcon.replace(":", "/");
  return `https://api.iconify.design/${normalized}.svg?width=512&height=512&color=${encodeURIComponent(colorHex)}`;
};

const cloneHistorySnapshot = (
  snapshot: EditorHistorySnapshot,
): EditorHistorySnapshot => JSON.parse(JSON.stringify(snapshot)) as EditorHistorySnapshot;

const getLayerLabel = (layer: DesignLayer | undefined, fallbackIndex: number): string => {
  if (!layer) return `Layer ${fallbackIndex + 1}`;
  return layer.name?.trim() || `Layer ${fallbackIndex + 1}`;
};

const getFriendlyHistoryLabel = (
  previous: EditorHistorySnapshot,
  current: EditorHistorySnapshot,
  activeTool: EditorTool,
): string => {
  if (current.tabs.length > previous.tabs.length) return "Added design tab";
  if (current.tabs.length < previous.tabs.length) return "Removed design tab";
  if (current.activeTabIndex !== previous.activeTabIndex) return "Switched design tab";

  const prevTab = previous.tabs[previous.activeTabIndex] ?? previous.tabs[0];
  const currTab = current.tabs[current.activeTabIndex] ?? current.tabs[0];
  if (!prevTab || !currTab) {
    return EDITOR_HISTORY_LABEL_BY_TOOL[activeTool];
  }

  if (currTab.layers.length > prevTab.layers.length) return "Added layer";
  if (currTab.layers.length < prevTab.layers.length) return "Deleted layer";

  if (prevTab.activeLayerIndex !== currTab.activeLayerIndex) {
    return `Selected ${getLayerLabel(currTab.layers[currTab.activeLayerIndex], currTab.activeLayerIndex)}`;
  }

  const prevLayer = prevTab.layers[prevTab.activeLayerIndex] ?? prevTab.layers[0];
  const currLayer = currTab.layers[currTab.activeLayerIndex] ?? currTab.layers[0];
  if (!prevLayer || !currLayer) {
    return EDITOR_HISTORY_LABEL_BY_TOOL[activeTool];
  }

  if (prevLayer.name !== currLayer.name) return "Renamed layer";
  if ((prevLayer.isVisible !== false) !== (currLayer.isVisible !== false)) {
    return currLayer.isVisible === false ? "Hid layer" : "Showed layer";
  }
  if ((prevLayer.isLocked === true) !== (currLayer.isLocked === true)) {
    return currLayer.isLocked ? "Locked layer" : "Unlocked layer";
  }
  if (prevLayer.font !== currLayer.font) return `Changed font to ${currLayer.font}`;
  if (prevLayer.fontSize !== currLayer.fontSize) return "Adjusted font size";
  if (prevLayer.textColor !== currLayer.textColor) return "Changed text color";
  if (prevLayer.textAlign !== currLayer.textAlign) return "Changed text alignment";
  if (prevLayer.textEffect !== currLayer.textEffect) return "Changed text effect";
  if (prevLayer.outlineWidth !== currLayer.outlineWidth) return "Adjusted outline thickness";
  if (prevLayer.shadowDepth !== currLayer.shadowDepth) return "Adjusted shadow depth";
  if (prevLayer.shadowBlur !== currLayer.shadowBlur) return "Adjusted shadow blur";
  if (prevLayer.engravingStyle !== currLayer.engravingStyle) return "Changed engraving style";
  if (prevLayer.curveAmount !== currLayer.curveAmount) return "Adjusted text curve";
  if (prevLayer.text !== currLayer.text) return "Edited text";
  if (prevLayer.designPosition !== currLayer.designPosition) return "Changed design placement";

  const hadImage = Boolean(prevLayer.designImagePreview);
  const hasImage = Boolean(currLayer.designImagePreview);
  if (hadImage !== hasImage) {
    return hasImage ? "Uploaded design image" : "Removed design image";
  }

  if (
    JSON.stringify(prevLayer.designImageTransform) !==
    JSON.stringify(currLayer.designImageTransform)
  ) {
    return "Moved or resized design";
  }

  return EDITOR_HISTORY_LABEL_BY_TOOL[activeTool];
};

const FONT_LIBRARY: FontLibraryItem[] = [
  // HEADLINES - Bold, commanding fonts
  {
    label: "Bebas Neue",
    value: "Bebas Neue",
    stack: "Bebas Neue, Impact, sans-serif",
    category: "headlines",
    description: "Ultra-bold, geometric sans-serif",
    styles: ["normal"],
    weights: ["400", "600", "700"],
  },
  {
    label: "Montserrat",
    value: "Montserrat",
    stack: "Montserrat, sans-serif",
    category: "headlines",
    description: "Modern, urban, strong",
    styles: ["normal", "italic"],
    weights: ["600", "700"],
  },
  {
    label: "Playfair Display",
    value: "Playfair Display",
    stack: "Playfair Display, serif",
    category: "headlines",
    description: "High-contrast serif, luxury feel",
    styles: ["normal", "italic"],
    weights: ["400", "700"],
  },
  {
    label: "Space Grotesk",
    value: "Space Grotesk",
    stack: "Space Grotesk, sans-serif",
    category: "headlines",
    description: "Geometric, futuristic, sharp",
    styles: ["normal"],
    weights: ["500", "600", "700"],
  },

  // BODY TEXT - Readable, professional fonts
  {
    label: "Inter",
    value: "Inter",
    stack: "Inter, system-ui, -apple-system, sans-serif",
    category: "body",
    description: "Optimized for screens, highly readable",
    styles: ["normal", "italic"],
    weights: ["400", "500", "600", "700"],
  },
  {
    label: "DM Sans",
    value: "DM Sans",
    stack: "DM Sans, sans-serif",
    category: "body",
    description: "Geometric, friendly, modern",
    styles: ["normal", "italic"],
    weights: ["400", "500", "600", "700"],
  },
  {
    label: "Roboto",
    value: "Roboto",
    stack: "Roboto, sans-serif",
    category: "body",
    description: "Versatile, professional, web-safe",
    styles: ["normal", "italic"],
    weights: ["400", "500", "700"],
  },
  {
    label: "Open Sans",
    value: "Open Sans",
    stack: "Open Sans, sans-serif",
    category: "body",
    description: "Generous letterforms, highly legible",
    styles: ["normal", "italic"],
    weights: ["400", "600", "700"],
  },

  // ELEGANT - Sophisticated, classic fonts
  {
    label: "Merriweather",
    value: "Merriweather",
    stack: "Merriweather, serif",
    category: "elegant",
    description: "Warm serif, classic and timeless",
    styles: ["normal", "italic"],
    weights: ["400", "700"],
  },
  {
    label: "Georgia",
    value: "Georgia",
    stack: "Georgia, serif",
    category: "elegant",
    description: "Elegant serif, timeless elegance",
    styles: ["normal", "italic"],
    weights: ["400", "700"],
  },
  {
    label: "Garamond",
    value: "Garamond",
    stack: "Garamond, serif",
    category: "elegant",
    description: "Classic serif, sophisticated",
    styles: ["normal", "italic"],
    weights: ["400", "700"],
  },
  {
    label: "Cormorant Garamond",
    value: "Cormorant Garamond",
    stack: "Cormorant Garamond, serif",
    category: "elegant",
    description: "High-contrast serif, luxury",
    styles: ["normal", "italic"],
    weights: ["400", "600", "700"],
  },
  {
    label: "Manrope",
    value: "Manrope",
    stack: "Manrope, sans-serif",
    category: "elegant",
    description: "Modern humanist sans-serif",
    styles: ["normal", "italic"],
    weights: ["400", "500", "600", "700"],
  },

  // DISPLAY - Eye-catching, prominent fonts
  {
    label: "Syne",
    value: "Syne",
    stack: "Syne, sans-serif",
    category: "display",
    description: "Bold geometric, trendy",
    styles: ["normal"],
    weights: ["600", "700"],
  },
  {
    label: "Righteous",
    value: "Righteous",
    stack: "Righteous, sans-serif",
    category: "display",
    description: "Heavy, impactful, modern",
    styles: ["normal"],
    weights: ["400"],
  },
  {
    label: "Russo One",
    value: "Russo One",
    stack: "Russo One, sans-serif",
    category: "display",
    description: "Bold all-caps style",
    styles: ["normal"],
    weights: ["400"],
  },
  {
    label: "Raleway",
    value: "Raleway",
    stack: "Raleway, sans-serif",
    category: "display",
    description: "Elegant, thin geometric",
    styles: ["normal", "italic"],
    weights: ["400", "600", "700"],
  },

  // DECORATIVE - Creative, stylized fonts
  {
    label: "Pacifico",
    value: "Pacifico",
    stack: "Pacifico, cursive",
    category: "decorative",
    description: "Friendly script, tropical vibe",
    styles: ["normal"],
    weights: ["400"],
  },
  {
    label: "Dancing Script",
    value: "Dancing Script",
    stack: "Dancing Script, cursive",
    category: "decorative",
    description: "Lively script, handwritten feel",
    styles: ["normal"],
    weights: ["500", "700"],
  },
  {
    label: "Great Vibes",
    value: "Great Vibes",
    stack: "Great Vibes, cursive",
    category: "decorative",
    description: "Flowing script, elegant handwriting",
    styles: ["normal"],
    weights: ["400"],
  },
  {
    label: "Satisfy",
    value: "Satisfy",
    stack: "Satisfy, cursive",
    category: "decorative",
    description: "Brush script, artistic",
    styles: ["normal"],
    weights: ["400"],
  },
  {
    label: "Fredoka One",
    value: "Fredoka One",
    stack: "Fredoka One, sans-serif",
    category: "decorative",
    description: "Playful rounded, fun",
    styles: ["normal"],
    weights: ["400"],
  },
];

const getFontStack = (fontValue: string): string => {
  const preset = FONT_LIBRARY.find((font) => font.value === fontValue);
  if (preset) return preset.stack;

  if (!fontValue.trim()) return "Inter, system-ui, sans-serif";
  const escapedFont = fontValue.replace(/"/g, '\\"');
  return `"${escapedFont}", Inter, system-ui, sans-serif`;
};

const PREVIEW_CANVAS_WIDTH = 800;
const PREVIEW_CANVAS_HEIGHT = 660;

const loadCanvasImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();

    if (!src.startsWith("data:") && !src.startsWith("blob:")) {
      img.crossOrigin = "anonymous";
    }

    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load preview image"));
    img.src = src;
  });

const getPreviewImageLayout = (
  productType: WoodProductType,
  knifeOrientation: KnifeOrientation,
) => {
  switch (productType) {
    case "chopping-board":
      return { x: 10, y: 0, width: 780, height: 640, rotate: 0 };
    case "knife-handle":
      if (knifeOrientation === "horizontal") {
        return { x: 200, y: -30, width: 400, height: 720, rotate: 90 };
      }
      return { x: 200, y: -30, width: 400, height: 720, rotate: 0 };
    case "mug-lid":
      return { x: 150, y: 30, width: 500, height: 600, rotate: 0 };
  }
};

const getContainedPreviewBounds = (
  image: HTMLImageElement,
  layout: { x: number; y: number; width: number; height: number; rotate: number },
) => {
  const fallback = {
    x: layout.x,
    y: layout.y,
    width: layout.width,
    height: layout.height,
  };

  if (layout.rotate !== 0) {
    return fallback;
  }

  const boxRatio = layout.width / layout.height;
  const imageRatio = image.width / image.height;
  if (!Number.isFinite(boxRatio) || !Number.isFinite(imageRatio) || imageRatio <= 0) {
    return fallback;
  }

  if (imageRatio > boxRatio) {
    const fittedHeight = layout.width / imageRatio;
    return {
      x: layout.x,
      y: layout.y + (layout.height - fittedHeight) / 2,
      width: layout.width,
      height: fittedHeight,
    };
  }

  const fittedWidth = layout.height * imageRatio;
  return {
    x: layout.x + (layout.width - fittedWidth) / 2,
    y: layout.y,
    width: fittedWidth,
    height: layout.height,
  };
};

const resolveLayerPreviewSource = async (layer: DesignLayer): Promise<string | null> => {
  if (!layer.hasOwnDesign) {
    return null;
  }

  if (layer.designImageFile) {
    return fileToDataUrl(layer.designImageFile);
  }

  const preview = (layer.designImagePreview || "").trim();
  return preview.length > 0 ? preview : null;
};

const generateDesignPreviewDataUrl = async (
  tab: DesignTab,
  productImageUrl?: string,
): Promise<string> => {
  const canvas = document.createElement("canvas");
  canvas.width = PREVIEW_CANVAS_WIDTH;
  canvas.height = PREVIEW_CANVAS_HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return "";
  }

  ctx.fillStyle = "#eef2f7";
  ctx.fillRect(0, 0, PREVIEW_CANVAS_WIDTH, PREVIEW_CANVAS_HEIGHT);

  const previewLayout = getPreviewImageLayout(tab.productType, tab.knifeOrientation);
  let containedBounds = {
    x: previewLayout.x,
    y: previewLayout.y,
    width: previewLayout.width,
    height: previewLayout.height,
  };

  if (productImageUrl) {
    try {
      const productImage = await loadCanvasImage(productImageUrl);

      if (previewLayout.rotate !== 0) {
        ctx.save();
        ctx.translate(
          previewLayout.x + previewLayout.width / 2,
          previewLayout.y + previewLayout.height / 2,
        );
        ctx.rotate((previewLayout.rotate * Math.PI) / 180);
        ctx.drawImage(
          productImage,
          -previewLayout.width / 2,
          -previewLayout.height / 2,
          previewLayout.width,
          previewLayout.height,
        );
        ctx.restore();
      } else {
        containedBounds = getContainedPreviewBounds(productImage, previewLayout);
        ctx.drawImage(
          productImage,
          containedBounds.x,
          containedBounds.y,
          containedBounds.width,
          containedBounds.height,
        );
      }
    } catch {
      // Keep neutral fallback background when product image cannot be loaded.
    }
  }

  const basePositions = getProductPositions(tab.productType, tab.knifeOrientation);
  const positionedAnchors =
    productImageUrl && tab.productType !== "knife-handle"
      ? basePositions.map((position) => {
          const ratio = IMAGE_LAYOUT_ANCHOR_RATIOS[tab.productType][position.id];
          if (!ratio) {
            return position;
          }

          return {
            ...position,
            svgX: containedBounds.x + containedBounds.width * ratio.x,
            svgY: containedBounds.y + containedBounds.height * ratio.y,
          };
        })
      : basePositions;

  for (const layer of tab.layers) {
    if (!layer.hasOwnDesign) continue;

    const previewSource = await resolveLayerPreviewSource(layer);
    if (!previewSource) continue;

    const anchor =
      positionedAnchors.find((position) => position.id === layer.designPosition) ??
      positionedAnchors[0];
    const transform =
      layer.designImageTransform ??
      getDefaultTransform(tab.productType, layer.designPosition, tab.knifeOrientation);
    const centerX = transform.x || anchor.svgX;
    const centerY = transform.y || anchor.svgY;

    try {
      const designImage = await loadCanvasImage(previewSource);
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate((transform.rotation * Math.PI) / 180);
      ctx.drawImage(
        designImage,
        -transform.width / 2,
        -transform.height / 2,
        transform.width,
        transform.height,
      );
      ctx.restore();
    } catch {
      // Skip invalid layer image and keep rendering other layers.
    }
  }

  const stackOffsets = new Map<string, number>();
  const groupedLayersByPosition = new Map<
    DesignPosition,
    Array<{ layer: DesignLayer; index: number }>
  >();

  tab.layers.forEach((layer, index) => {
    if (!layer.text.trim()) return;
    if (layer.textPosition) return;

    const group = groupedLayersByPosition.get(layer.designPosition) ?? [];
    group.push({ layer, index });
    groupedLayersByPosition.set(layer.designPosition, group);
  });

  groupedLayersByPosition.forEach((groupedLayers) => {
    const orderedLayers = [...groupedLayers].sort((a, b) => {
      const rankDiff = getTextLineRoleRank(a.layer) - getTextLineRoleRank(b.layer);
      if (rankDiff !== 0) return rankDiff;
      return a.index - b.index;
    });

    if (orderedLayers.length <= 1) {
      orderedLayers.forEach(({ layer }) => stackOffsets.set(layer.id, 0));
      return;
    }

    if (orderedLayers.length === 2) {
      const [topEntry, bottomEntry] = orderedLayers;
      stackOffsets.set(
        topEntry.layer.id,
        -(bottomEntry.layer.fontSize / 2 + FONT_COMBINATION_LINE_GAP / 2),
      );
      stackOffsets.set(
        bottomEntry.layer.id,
        topEntry.layer.fontSize / 2 + FONT_COMBINATION_LINE_GAP / 2,
      );
      return;
    }

    orderedLayers.forEach(({ layer }, stackIndex) => {
      stackOffsets.set(layer.id, (stackIndex - (orderedLayers.length - 1) / 2) * 18);
    });
  });

  for (const layer of tab.layers) {
    const textValue = layer.text.trim();
    if (!textValue) continue;

    const anchor =
      positionedAnchors.find((position) => position.id === layer.designPosition) ??
      positionedAnchors[0];
    const hasImage = Boolean(layer.hasOwnDesign && layer.designImagePreview);
    const baseY = anchor.svgY + getDefaultTextYOffset(tab.productType, hasImage);
    const stackOffset = layer.textPosition ? 0 : stackOffsets.get(layer.id) ?? 0;
    const x = layer.textPosition?.x ?? anchor.svgX;
    const y = layer.textPosition?.y ?? baseY + stackOffset;
    const rotation = anchor.rotation ?? 0;

    ctx.save();
    
    // Apply rotation transform if rotation is set
    if (rotation !== 0) {
      ctx.translate(x, y);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.translate(-x, -y);
    }
    
    ctx.font = `${layer.fontStyle} ${layer.fontWeight} ${Math.max(10, Math.min(120, layer.fontSize))}px ${getFontStack(layer.font)}`;
    ctx.textBaseline = "middle";
    ctx.textAlign =
      layer.textAlign === "left"
        ? "right"
        : layer.textAlign === "right"
          ? "left"
          : "center";

    if (layer.textEffect === "shadow") {
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = Math.max(0, layer.shadowBlur);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.max(0, layer.shadowDepth);
    }

    if (layer.textEffect === "outline") {
      ctx.strokeStyle = "rgba(17,24,39,0.85)";
      ctx.lineWidth = Math.max(0.4, layer.outlineWidth);
      ctx.strokeText(textValue, x, y);
    }

    ctx.fillStyle = layer.textColor || "#ffffff";
    ctx.fillText(textValue, x, y);
    ctx.restore();
  }

  return canvas.toDataURL("image/jpeg", 0.9);
};

const PRODUCT_SHAPES: Record<WoodProductType, ProductShapeConfig> = {
  "chopping-board": {
    id: "chopping-board",
    label: "Chopping Board",
    description: "Rectangular cutting board with hanging hole",
    positions: [
      {
        id: "lower-left",
        label: "Lower Left",
        description: "Bottom-left area",
        svgX: 250,
        svgY: 480,
        rotation: 0,
      },
      {
        id: "lower-right",
        label: "Lower Right",
        description: "Bottom-right area",
        svgX: 550,
        svgY: 480,
        rotation: 0,
      },
      {
        id: "center",
        label: "Center",
        description: "Center of the board",
        svgX: 400,
        svgY: 350,
        rotation: 0,
      },
    ],
    premadeText: [
      {
        id: "brand",
        content: "KST Merchandising",
        x: 400,
        y: 170,
        fontSize: 26,
        anchor: "middle",
      },
      {
        id: "tagline",
        content: "Crafted with care",
        x: 400,
        y: 200,
        fontSize: 15,
        anchor: "middle",
      },
    ],
    lockBadge: { x: 275, y: 143 },
  },
  "knife-handle": {
    id: "knife-handle",
    label: "Knife Handle",
    description: "Wooden handle engraving",
    positions: [
      {
        id: "center",
        label: "Handle Center",
        description: "Center area of the handle",
        svgX: 400,
        svgY: 548,
        rotation: 0,
      },
    ],
    premadeText: [
      {
        id: "brand",
        content: "KST",
        x: 400,
        y: 400,
        fontSize: 18,
        anchor: "middle",
      },
      {
        id: "tagline",
        content: "Crafted with care",
        x: 400,
        y: 420,
        fontSize: 11,
        anchor: "middle",
      },
    ],
    lockBadge: { x: 360, y: 378 },
  },
  "mug-lid": {
    id: "mug-lid",
    label: "Mug Lid",
    description: "Round bamboo mug lid with notch",
    positions: [
      {
        id: "center",
        label: "Center",
        description: "Center of the lid",
        svgX: 400,
        svgY: 330,
        rotation: 0,
      },
    ],
    premadeText: [
      {
        id: "brand",
        content: "KST",
        x: 400,
        y: 260,
        fontSize: 20,
        anchor: "middle",
      },
      {
        id: "tagline",
        content: "Crafted with care",
        x: 400,
        y: 282,
        fontSize: 12,
        anchor: "middle",
      },
    ],
    lockBadge: { x: 370, y: 240 },
  },
};

// ---------------------------------------------------------------------------
// Helper Components
// ---------------------------------------------------------------------------

interface SectionProps {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}

const Section: React.FC<SectionProps> = ({ icon, title, children }) => (
  <div className="space-y-2.5">
    <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
      {icon}
      {title}
    </h4>
    <div>{children}</div>
  </div>
);

// ---------------------------------------------------------------------------
// WoodProductPreview
// ---------------------------------------------------------------------------

interface WoodProductPreviewProps {
  productType: WoodProductType;
  productImageUrl?: string;
  knifeOrientation: KnifeOrientation;
  layers: DesignLayer[];
  activeLayerIndex: number;
  showFrame?: boolean;
  showFloatingShadow?: boolean;
  presentationMode?: boolean;
  emphasizePlacementGuides?: boolean;
  showPlacementHintText?: boolean;
  visualSelectedPosition?: DesignPosition | null;
  showActiveDesignOverlay?: boolean;
  showPlacementInputOverlay?: boolean;
  showPlacementSecondaryInput?: boolean;
  placementInputValue?: string;
  placementInputPlaceholder?: string;
  placementInputDisabled?: boolean;
  placementSecondaryInputValue?: string;
  placementSecondaryInputPlaceholder?: string;
  placementSecondaryInputDisabled?: boolean;
  onPlacementInputFocus?: () => void;
  onPlacementSecondaryInputFocus?: () => void;
  onPlacementInputChange?: (value: string) => void;
  onPlacementSecondaryInputChange?: (value: string) => void;
  onPlacementSecondaryInputRemove?: () => void;
  onPlacementInputSubmit?: () => void;
  showPlacementTextControls?: boolean;
  placementStyleFontSizeInput?: string;
  placementStyleColor?: string;
  placementStyleFontWeight?: "400" | "500" | "600" | "700";
  placementStyleFontStyle?: "normal" | "italic";
  placementStyleTextDecoration?: "none" | "underline";
  onPlacementStyleFontSizeInputChange?: (value: string) => void;
  onPlacementStyleFontSizeCommit?: () => void;
  onPlacementStyleFontSizeDecrement?: () => void;
  onPlacementStyleFontSizeIncrement?: () => void;
  onPlacementStyleColorChange?: (value: string) => void;
  onPlacementStyleToggleBold?: () => void;
  onPlacementStyleToggleItalic?: () => void;
  onPlacementStyleToggleUnderline?: () => void;
  onDeleteActiveDesign?: () => void;
  onCanvasPointerDown?: () => void;
  onPlacementZoneSelect?: (position: DesignPosition) => void;
  selectedPlacement?: DesignPosition | null;
  initialScale?: number;
  zoomScale?: number;
  zoomTranslate?: { x: number; y: number };
  hideZoneBorders?: boolean;
  onImageTransformChange?: (t: ImageTransform) => void;
  onLayerSelect?: (index: number) => void;
  onLayerContextMenu?: (
    index: number,
    clientX: number,
    clientY: number,
  ) => void;
  onElementPresetDrop?: (
    presetId: string,
    position: DesignPosition | null,
  ) => void;
  placementsOverride?: PositionConfig[];
  imageRotationDeg?: number;
  imageScale?: number;
}

const WoodProductPreview: React.FC<WoodProductPreviewProps> = ({
  productType,
  productImageUrl,
  knifeOrientation,
  layers,
  activeLayerIndex,
  showFrame = true,
  showFloatingShadow = false,
  presentationMode = false,
  emphasizePlacementGuides = false,
  showPlacementHintText = false,
  visualSelectedPosition,
  showActiveDesignOverlay = true,
  showPlacementInputOverlay = false,
  showPlacementSecondaryInput = false,
  placementInputValue = "",
  placementInputPlaceholder = "Enter Primary Text",
  placementInputDisabled = false,
  placementSecondaryInputValue = "",
  placementSecondaryInputPlaceholder = "Enter Second line",
  placementSecondaryInputDisabled = false,
  onPlacementInputFocus,
  onPlacementSecondaryInputFocus,
  onPlacementInputChange,
  onPlacementSecondaryInputChange,
  onPlacementSecondaryInputRemove,
  onPlacementInputSubmit,
  showPlacementTextControls = false,
  placementStyleFontSizeInput = "16",
  placementStyleColor = "#ffffff",
  placementStyleFontWeight = "600",
  placementStyleFontStyle = "normal",
  placementStyleTextDecoration = "none",
  onPlacementStyleFontSizeInputChange,
  onPlacementStyleFontSizeCommit,
  onPlacementStyleFontSizeDecrement,
  onPlacementStyleFontSizeIncrement,
  onPlacementStyleColorChange,
  onPlacementStyleToggleBold,
  onPlacementStyleToggleItalic,
  onPlacementStyleToggleUnderline,
  onDeleteActiveDesign,
  onCanvasPointerDown,
  onPlacementZoneSelect,
  selectedPlacement = null,
  initialScale = 1,
  zoomScale = 1,
  zoomTranslate = { x: 0, y: 0 },
  hideZoneBorders = false,
  onImageTransformChange,
  onLayerSelect,
  onLayerContextMenu,
  onElementPresetDrop,
  placementsOverride,
  imageRotationDeg = 0,
  imageScale = 1,
}) => {
  const basePositions = useMemo(
    () => {
      const defaults = getProductPositions(productType, knifeOrientation);
      // If admin has defined placements, use only those (don't merge with defaults)
      if (placementsOverride && placementsOverride.length > 0) {
        return placementsOverride;
      }
      // Otherwise, use defaults
      return defaults;
    },
    [productType, knifeOrientation, placementsOverride],
  );

  // Derive active-layer values for drag / zone display
  const activeLayer = layers[activeLayerIndex] ?? layers[0];
  const designPosition = activeLayer?.designPosition ?? "center";
  const activeGuidePosition =
    visualSelectedPosition === undefined ? designPosition : visualSelectedPosition;
  const hasOwnDesign = activeLayer?.hasOwnDesign ?? false;
  const designImageUrl = activeLayer?.designImagePreview ?? null;
  const imageTransform = activeLayer?.designImageTransform ?? null;

  const svgRef = useRef<SVGSVGElement>(null);
  const placementPrimaryInputRef = useRef<HTMLInputElement | null>(null);
  const [isElementDragOver, setIsElementDragOver] = useState(false);
  const [imageIntrinsicSize, setImageIntrinsicSize] = useState<
    { width: number; height: number } | null
  >(null);

  // Clear intrinsic size when URL is removed — derived from props, no effect needed.
  if (!productImageUrl && imageIntrinsicSize !== null) {
    setImageIntrinsicSize(null);
  }

  useEffect(() => {
    if (!productImageUrl) return;

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      setImageIntrinsicSize({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      });
    };
    img.onerror = () => {
      if (cancelled) return;
      setImageIntrinsicSize(null);
    };
    img.src = productImageUrl;

    return () => {
      cancelled = true;
    };
  }, [productImageUrl]);

  // --- Interactive drag / resize / rotate state ---
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [liveTransform, setLiveTransform] = useState<ImageTransform | null>(
    null,
  );
  const latestTransformRef = useRef<ImageTransform | null>(null);

  const currentTransform = liveTransform ?? imageTransform ?? null;

  useEffect(() => {
    if (presentationMode) return;
    if (!showPlacementInputOverlay) return;
    if (activeGuidePosition === null) return;
    if (placementInputDisabled) return;

    const frame = window.requestAnimationFrame(() => {
      placementPrimaryInputRef.current?.focus();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [
    activeGuidePosition,
    placementInputDisabled,
    presentationMode,
    showPlacementInputOverlay,
  ]);

  const handleTextLayerClick = useCallback(
    (event: React.MouseEvent<SVGTextElement>, layerIndex: number, position: DesignPosition) => {
      if (presentationMode) {
        return;
      }

      event.stopPropagation();
      onLayerSelect?.(layerIndex);
      onPlacementZoneSelect?.(position);
    },
    [onLayerSelect, onPlacementZoneSelect, presentationMode],
  );

  const toSVGCoords = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const svgPt = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: svgPt.x, y: svgPt.y };
  }, []);

  const getClosestPositionForDrop = useCallback(
    (clientX: number, clientY: number): DesignPosition | null => {
      if (basePositions.length === 0) return null;
      const point = toSVGCoords(clientX, clientY);

      const closest = basePositions.reduce(
        (best, pos) => {
          const dx = pos.svgX - point.x;
          const dy = pos.svgY - point.y;
          const distanceSq = dx * dx + dy * dy;
          if (distanceSq < best.distanceSq) {
            return { id: pos.id, distanceSq };
          }
          return best;
        },
        {
          id: basePositions[0].id,
          distanceSq: Number.POSITIVE_INFINITY,
        },
      );

      return closest.id;
    },
    [basePositions, toSVGCoords],
  );

  const previewCanAcceptElementDrop =
    !presentationMode && Boolean(onElementPresetDrop);

  const handleElementDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      if (!previewCanAcceptElementDrop) return;
      const types = Array.from(event.dataTransfer.types);
      if (!types.includes(ELEMENT_PRESET_DRAG_MIME)) return;

      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      setIsElementDragOver(true);
    },
    [previewCanAcceptElementDrop],
  );

  const handleElementDragLeave = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      const nextTarget = event.relatedTarget;
      if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) {
        return;
      }
      setIsElementDragOver(false);
    },
    [],
  );

  const handleElementDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      if (!previewCanAcceptElementDrop) return;

      const types = Array.from(event.dataTransfer.types);
      if (!types.includes(ELEMENT_PRESET_DRAG_MIME)) {
        setIsElementDragOver(false);
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const presetId = event.dataTransfer.getData(ELEMENT_PRESET_DRAG_MIME);
      if (!presetId) {
        setIsElementDragOver(false);
        return;
      }

      const nearestPosition = getClosestPositionForDrop(event.clientX, event.clientY);
      onElementPresetDrop?.(presetId, nearestPosition);
      if (nearestPosition) {
        onPlacementZoneSelect?.(nearestPosition);
      }
      setIsElementDragOver(false);
    },
    [getClosestPositionForDrop, onElementPresetDrop, onPlacementZoneSelect, previewCanAcceptElementDrop],
  );

  // Reset drag-over state when preview can no longer accept drops — derived state.
  if (!previewCanAcceptElementDrop && isElementDragOver) {
    setIsElementDragOver(false);
  }

  const handleDragStart = useCallback(
    (type: DragType, e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!currentTransform) return;
      const mouse = toSVGCoords(e.clientX, e.clientY);
      setDragState({
        type,
        startMouse: mouse,
        startTransform: { ...currentTransform },
      });
    },
    [currentTransform, toSVGCoords],
  );

  useEffect(() => {
    if (!dragState) return;

    const handleMouseMove = (e: MouseEvent) => {
      const mouse = toSVGCoords(e.clientX, e.clientY);
      const { type, startMouse, startTransform } = dragState;
      let next: ImageTransform;

      if (type === "move") {
        next = {
          ...startTransform,
          x: startTransform.x + (mouse.x - startMouse.x),
          y: startTransform.y + (mouse.y - startMouse.y),
        };
      } else if (type.startsWith("resize")) {
        const startDist = Math.hypot(
          startMouse.x - startTransform.x,
          startMouse.y - startTransform.y,
        );
        const currentDist = Math.hypot(
          mouse.x - startTransform.x,
          mouse.y - startTransform.y,
        );
        const scale = Math.max(0.15, currentDist / Math.max(startDist, 1));
        next = {
          ...startTransform,
          width: startTransform.width * scale,
          height: startTransform.height * scale,
        };
      } else {
        // rotate
        const startAngle = Math.atan2(
          startMouse.y - startTransform.y,
          startMouse.x - startTransform.x,
        );
        const currentAngle = Math.atan2(
          mouse.y - startTransform.y,
          mouse.x - startTransform.x,
        );
        next = {
          ...startTransform,
          rotation:
            startTransform.rotation +
            ((currentAngle - startAngle) * 180) / Math.PI,
        };
      }

      latestTransformRef.current = next;
      setLiveTransform(next);
    };

    const handleMouseUp = () => {
      if (latestTransformRef.current && onImageTransformChange) {
        onImageTransformChange(latestTransformRef.current);
      }
      setDragState(null);
      setLiveTransform(null);
      latestTransformRef.current = null;
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [dragState, toSVGCoords, onImageTransformChange]);

  // Image dimensions per product type
  const getImageLayout = () => {
    switch (productType) {
      case "chopping-board":
        return { x: 10, y: 0, width: 780, height: 640, rotate: 0 };
      case "knife-handle":
        if (knifeOrientation === "horizontal") {
          return { x: 200, y: -30, width: 400, height: 720, rotate: 90 };
        }
        return { x: 200, y: -30, width: 400, height: 720, rotate: 0 };
      case "mug-lid":
        return { x: 150, y: 30, width: 500, height: 600, rotate: 0 };
    }
  };

  const imgLayout = getImageLayout();

  const containedImageBounds = useMemo(() => {
    const fallback = {
      x: imgLayout.x,
      y: imgLayout.y,
      width: imgLayout.width,
      height: imgLayout.height,
    };

    if (!imageIntrinsicSize || imgLayout.rotate !== 0) {
      return fallback;
    }

    const boxRatio = imgLayout.width / imgLayout.height;
    const imageRatio = imageIntrinsicSize.width / imageIntrinsicSize.height;

    if (!Number.isFinite(boxRatio) || !Number.isFinite(imageRatio) || imageRatio <= 0) {
      return fallback;
    }

    if (imageRatio > boxRatio) {
      const fittedHeight = imgLayout.width / imageRatio;
      return {
        x: imgLayout.x,
        y: imgLayout.y + (imgLayout.height - fittedHeight) / 2,
        width: imgLayout.width,
        height: fittedHeight,
      };
    }

    const fittedWidth = imgLayout.height * imageRatio;
    return {
      x: imgLayout.x + (imgLayout.width - fittedWidth) / 2,
      y: imgLayout.y,
      width: fittedWidth,
      height: imgLayout.height,
    };
  }, [imageIntrinsicSize, imgLayout.height, imgLayout.rotate, imgLayout.width, imgLayout.x, imgLayout.y]);

  const positions = useMemo(() => {
    // Skip anchor ratio application when admin overrides are present
    const hasAdminOverrides = placementsOverride && placementsOverride.length > 0;
    if (!productImageUrl || productType === "knife-handle" || hasAdminOverrides) {
      return basePositions;
    }

    const ratios = IMAGE_LAYOUT_ANCHOR_RATIOS[productType];
    return basePositions.map((position) => {
      const ratio = ratios[position.id];
      if (!ratio) return position;

      return {
        ...position,
        svgX: containedImageBounds.x + containedImageBounds.width * ratio.x,
        svgY: containedImageBounds.y + containedImageBounds.height * ratio.y,
      };
    });
  }, [basePositions, containedImageBounds.height, containedImageBounds.width, containedImageBounds.x, containedImageBounds.y, productImageUrl, productType, placementsOverride]);

  const activePos = positions.find((position) => position.id === designPosition) ?? positions[0];

  const placementInputOverlayMeta = useMemo(() => {
    if (activeGuidePosition === null) return null;

    const selectedPosition =
      positions.find((position) => position.id === activeGuidePosition) ?? null;
    if (!selectedPosition) return null;

    const bubbleWidth = 292;
    const baseBubbleHeight = showPlacementSecondaryInput ? 122 : 74;
    const bubbleHeight = baseBubbleHeight + (showPlacementTextControls ? 56 : 0);
    const side: "left" | "right" =
      selectedPosition.id === "lower-left" ? "left" : "right";
    const connectorGapByPosition: Partial<Record<DesignPosition, number>> = {
      center: 136,
      "lower-left": 96,
      "lower-right": 96,
    };
    const horizontalNudgeByPosition: Partial<Record<DesignPosition, number>> = {
      "lower-left": -8,
      "lower-right": -12,
    };
    // Auto-detect which side of the placement zone has more vertical room
    // and flip the bubble accordingly so it never gets clipped by either the
    // top header or the bottom Font Combinations toolbar.
    // SVG canvas is 660 tall; we treat 33% / 66% as the upper / lower thirds.
    const SVG_TOP_SAFE_AREA = 14;
    const SVG_BOTTOM_SAFE_AREA = 14;
    const SVG_HEIGHT = 660;
    const zoneY = selectedPosition.svgY;
    const isZoneInLowerHalf = zoneY > SVG_HEIGHT * 0.5;
    const isZoneInUpperHalf = zoneY < SVG_HEIGHT * 0.34;
    const connectorGap = connectorGapByPosition[selectedPosition.id] ?? 56;
    const horizontalNudge = horizontalNudgeByPosition[selectedPosition.id] ?? 0;

    const rawBubbleX =
      side === "right"
        ? selectedPosition.svgX + connectorGap + horizontalNudge
        : selectedPosition.svgX - connectorGap - bubbleWidth + horizontalNudge;
    const bubbleX = Math.max(
      -170,
      Math.min(800 - bubbleWidth + 170, rawBubbleX),
    );

    // Bubble vertical placement strategy:
    // - Lower-half zone  -> bubble above  (avoids bottom toolbar)
    // - Upper-half zone  -> bubble below  (avoids top header)
    // - Mid-canvas zone  -> bubble beside (centered with the zone)
    let rawBubbleY: number;
    if (isZoneInLowerHalf) {
      rawBubbleY = zoneY - bubbleHeight - 60;
    } else if (isZoneInUpperHalf) {
      rawBubbleY = zoneY + 60;
    } else {
      rawBubbleY = zoneY - bubbleHeight / 2;
    }
    const bubbleY = Math.max(
      SVG_TOP_SAFE_AREA,
      Math.min(SVG_HEIGHT - bubbleHeight - SVG_BOTTOM_SAFE_AREA, rawBubbleY),
    );

    const lineStartX = selectedPosition.svgX + (side === "right" ? 16 : -16);
    const lineStartY = selectedPosition.svgY + 10;
    const lineEndX = side === "right" ? bubbleX : bubbleX + bubbleWidth;
    const lineEndY = bubbleY + bubbleHeight / 2;

    return {
      bubbleLeftPercent: (bubbleX / 800) * 100,
      bubbleTopPercent: (bubbleY / 660) * 100,
      bubbleWidth,
      lineStartX,
      lineStartY,
      lineEndX,
      lineEndY,
    };
  }, [activeGuidePosition, positions, showPlacementSecondaryInput, showPlacementTextControls]);

  const renderShape = () => {
    if (!productImageUrl) {
      return (
        <g>
          <rect
            x="40"
            y="40"
            width="720"
            height="560"
            rx="18"
            fill="#f4f4f5"
            stroke="#d4d4d8"
            strokeWidth="2"
            strokeDasharray="8 6"
          />
          <text
            x="400"
            y="320"
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="16"
            fill="#71717a"
            fontFamily="Inter, sans-serif"
            fontWeight="500"
          >
            No preview image configured for this customizable product
          </text>
        </g>
      );
    }

    const imageNode = (
      <image
        href={productImageUrl}
        x={imgLayout.x}
        y={imgLayout.y}
        width={imgLayout.width}
        height={imgLayout.height}
        preserveAspectRatio="xMidYMid meet"
      />
    );

    const baseRotatedNode =
      imgLayout.rotate === 90 ? (
        <g transform="rotate(90 400 330)">{imageNode}</g>
      ) : (
        imageNode
      );

    const normalizedAdminRotation = ((imageRotationDeg % 360) + 360) % 360;
    const finalNode =
      normalizedAdminRotation !== 0 || imageScale !== 1 ? (
        <g transform={`translate(400 330) scale(${imageScale}) rotate(${normalizedAdminRotation}) translate(-400 -330)`}>
          {baseRotatedNode}
        </g>
      ) : (
        baseRotatedNode
      );

    return <g filter="url(#product-shadow)">{finalNode}</g>;
  };

  const renderFloatingShadow = () => {
    if (!showFloatingShadow || !productImageUrl) return null;

    if (productType === "chopping-board") {
      return (
        <ellipse
          cx="400"
          cy="574"
          rx="210"
          ry="24"
          fill="rgba(0,0,0,0.26)"
          filter="url(#floating-shadow-blur)"
        />
      );
    }

    if (productType === "knife-handle") {
      if (knifeOrientation === "horizontal") {
        return (
          <ellipse
            cx="400"
            cy="436"
            rx="180"
            ry="18"
            fill="rgba(0,0,0,0.22)"
            filter="url(#floating-shadow-blur)"
          />
        );
      }
      return (
        <ellipse
          cx="400"
          cy="602"
          rx="112"
          ry="14"
          fill="rgba(0,0,0,0.2)"
          filter="url(#floating-shadow-blur)"
        />
      );
    }

    return (
      <ellipse
        cx="400"
        cy="588"
        rx="170"
        ry="20"
        fill="rgba(0,0,0,0.24)"
        filter="url(#floating-shadow-blur)"
      />
    );
  };

  const renderClipPath = () => {
    switch (productType) {
      case "chopping-board":
        return (
          <rect
            x={imgLayout.x}
            y={imgLayout.y}
            width={imgLayout.width}
            height={imgLayout.height}
            rx={14}
          />
        );
      case "knife-handle":
        if (knifeOrientation === "horizontal") {
          return (
            <rect
              x={105}
              y={250}
              width={590}
              height={170}
              rx={10}
            />
          );
        }
        return (
          <rect
            x={imgLayout.x}
            y={imgLayout.y}
            width={imgLayout.width}
            height={imgLayout.height}
            rx={10}
          />
        );
      case "mug-lid":
        return (
          <circle
            cx={imgLayout.x + imgLayout.width / 2}
            cy={imgLayout.y + imgLayout.height / 2}
            r={imgLayout.width / 2}
          />
        );
    }
  };

  // --- Render transform handles ---
  const renderTransformOverlay = () => {
    if (!showActiveDesignOverlay || !currentTransform || !hasOwnDesign || !designImageUrl) return null;
    const t = currentTransform;
    const hw = t.width / 2;
    const hh = t.height / 2;
    const pad = 5;
    const deleteX = hw + pad + 18;
    const deleteY = -hh - pad - 18;

    const corners: { id: DragType; lx: number; ly: number }[] = [
      { id: "resize-nw", lx: -hw - pad, ly: -hh - pad },
      { id: "resize-ne", lx: hw + pad, ly: -hh - pad },
      { id: "resize-sw", lx: -hw - pad, ly: hh + pad },
      { id: "resize-se", lx: hw + pad, ly: hh + pad },
    ];

    return (
      <g transform={`translate(${t.x},${t.y}) rotate(${t.rotation})`}>
        {/* Dashed border */}
        <rect
          x={-hw - pad}
          y={-hh - pad}
          width={t.width + pad * 2}
          height={t.height + pad * 2}
          rx="4"
          fill="none"
          stroke="rgba(139,92,246,0.85)"
          strokeWidth="1.5"
          strokeDasharray="6 4"
          strokeLinecap="round"
        />
        {/* Transparent drag area for move */}
        <rect
          x={-hw}
          y={-hh}
          width={t.width}
          height={t.height}
          fill="transparent"
          style={{ cursor: "move" }}
          onMouseDown={(e) => handleDragStart("move", e)}
        />
        {/* Corner handles */}
        {corners.map((c) => (
          <circle
            key={c.id}
            cx={c.lx}
            cy={c.ly}
            r={6}
            fill="white"
            stroke="#8B5CF6"
            strokeWidth="1.5"
            style={{ cursor: "nwse-resize" }}
            onMouseDown={(e) => handleDragStart(c.id, e)}
          />
        ))}
        {/* Rotation handle connector */}
        <line
          x1={0}
          y1={-hh - pad}
          x2={0}
          y2={-hh - pad - 28}
          stroke="#8B5CF6"
          strokeWidth="1.5"
        />
        {/* Rotation handle circle */}
        <g
          style={{ cursor: "grab" }}
          onMouseDown={(e) => handleDragStart("rotate", e)}
        >
          <circle
            cx={0}
            cy={-hh - pad - 28}
            r={10}
            fill="white"
            stroke="#8B5CF6"
            strokeWidth="1.5"
          />
          <text
            x={0}
            y={-hh - pad - 23}
            textAnchor="middle"
            fontSize="12"
            fill="#8B5CF6"
            fontFamily="sans-serif"
          >
            {"\u21BB"}
          </text>
        </g>

        {onDeleteActiveDesign && !presentationMode && (
          <g
            style={{ cursor: "pointer" }}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onDeleteActiveDesign();
            }}
          >
            <circle
              cx={deleteX}
              cy={deleteY}
              r={22}
              fill="#fff5f5"
              stroke="#ef4444"
              strokeWidth="2.5"
            />
            <line
              x1={deleteX - 8}
              y1={deleteY - 5}
              x2={deleteX + 8}
              y2={deleteY - 5}
              stroke="#ef4444"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <rect
              x={deleteX - 7}
              y={deleteY - 4}
              width={14}
              height={14}
              rx={2}
              fill="none"
              stroke="#ef4444"
              strokeWidth="2.5"
            />
            <line
              x1={deleteX - 3}
              y1={deleteY - 2}
              x2={deleteX - 3}
              y2={deleteY + 8}
              stroke="#ef4444"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <line
              x1={deleteX + 3}
              y1={deleteY - 2}
              x2={deleteX + 3}
              y2={deleteY + 8}
              stroke="#ef4444"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        )}
      </g>
    );
  };

  return (
    <div
      className={[
        showFrame
          ? "relative rounded-2xl border border-border bg-white dark:bg-card/60 shadow-lg overflow-hidden"
          : "relative overflow-visible",
        isElementDragOver
          ? "ring-2 ring-zinc-900/30 ring-offset-2 ring-offset-background dark:ring-white/40"
          : "",
      ].join(" ")}
      onDragOver={handleElementDragOver}
      onDragLeave={handleElementDragLeave}
      onDrop={handleElementDrop}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 800 660"
        className="w-full transition-transform duration-1000 ease-in-out"
        onMouseDown={() => onCanvasPointerDown?.()}
        style={{
          display: "block",
          transform: `scale(${initialScale * zoomScale}) translate(${zoomTranslate.x}px, ${zoomTranslate.y}px)`,
          transformOrigin: "center center",
        }}
      >
        <defs>
          <filter
            id="product-shadow"
            x="-8%"
            y="-8%"
            width="116%"
            height="120%"
          >
            <feGaussianBlur in="SourceAlpha" stdDeviation="6" />
            <feOffset dx="0" dy="4" result="offsetblur" />
            <feComponentTransfer>
              <feFuncA type="linear" slope="0.2" />
            </feComponentTransfer>
            <feMerge>
              <feMergeNode />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="text-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="1.2" stdDeviation="1.1" floodColor="rgba(0,0,0,0.55)" />
          </filter>
          <filter id="text-engraving-soft" x="-15%" y="-15%" width="130%" height="130%">
            <feOffset dx="0" dy="1" result="offset" />
            <feGaussianBlur in="offset" stdDeviation="0.8" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="arithmetic" k1="0" k2="1" k3="-0.35" k4="0" />
          </filter>
          <filter id="text-engraving-deep" x="-20%" y="-20%" width="140%" height="140%">
            <feOffset dx="0" dy="1.4" result="offset" />
            <feGaussianBlur in="offset" stdDeviation="1.2" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="arithmetic" k1="0" k2="1" k3="-0.55" k4="0" />
          </filter>
          <filter id="text-engraving-stamped" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0.8" stdDeviation="0.5" floodColor="rgba(17,24,39,0.45)" />
          </filter>
          <filter id="floating-shadow-blur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
          <clipPath id="board-clip">{renderClipPath()}</clipPath>
        </defs>

        <rect width="800" height="660" fill="transparent" />

        {renderFloatingShadow()}

        {renderShape()}

        {/* Design zones clipped to shape - hidden when image uploaded or in presentation mode */}
        {!hideZoneBorders && !presentationMode && (
          <g clipPath="url(#board-clip)">
            {positions.map((pos) => {
              const isActive = activeGuidePosition !== null && activeGuidePosition === pos.id;
              const textLayersAtPos = layers.filter(
                (layer) => layer.designPosition === pos.id && layer.text.trim().length > 0,
              );
              const hasPlacementContentAtPos = layers.some(
                (layer) =>
                  layer.designPosition === pos.id &&
                  (layer.text.trim().length > 0 ||
                    (layer.hasOwnDesign && Boolean(layer.designImagePreview))),
              );
              const maxFontSizeAtPos = textLayersAtPos.reduce(
                (largest, layer) => Math.max(largest, layer.fontSize),
                0,
              );
              const lineCountAtPos = textLayersAtPos.length;

              const baseZoneW =
                productType === "knife-handle"
                  ? 180
                  : productType === "mug-lid"
                    ? 190
                    : 220;
              const baseZoneH =
                productType === "knife-handle"
                  ? 72
                  : productType === "mug-lid"
                    ? 86
                    : 96;
              const dynamicLineAllowance =
                lineCountAtPos > 1 ? Math.min(42, (lineCountAtPos - 1) * 18) : 0;
              const dynamicFontAllowance = Math.max(0, maxFontSizeAtPos - 18);
              const zoneW = baseZoneW;
              const zoneH = Math.min(
                baseZoneH + dynamicLineAllowance + dynamicFontAllowance,
                productType === "knife-handle" ? 130 : 160,
              );
              const x0 = pos.svgX - zoneW / 2;
              const y0 = pos.svgY - zoneH / 2;
              const x1 = pos.svgX + zoneW / 2;
              const y1 = pos.svgY + zoneH / 2;
              const arm = 14; // corner bracket arm length
              const canSelectPlacement = Boolean(onPlacementZoneSelect) && !presentationMode;
              return (
                <g
                  key={pos.id}
                  style={canSelectPlacement ? { cursor: "pointer" } : undefined}
                  onMouseDown={
                    canSelectPlacement
                      ? (event) => {
                          event.stopPropagation();
                        }
                      : undefined
                  }
                  onClick={
                    canSelectPlacement
                      ? (event) => {
                          event.stopPropagation();
                          onPlacementZoneSelect?.(pos.id);
                        }
                      : undefined
                  }
                >
                  {isActive ? (
                    // Active zone: stronger framing in placement-focused screens.
                    <>
                      <rect
                        x={x0}
                        y={y0}
                        width={zoneW}
                        height={zoneH}
                        rx="8"
                        fill={
                          emphasizePlacementGuides
                            ? "rgba(255,255,255,0.16)"
                            : "rgba(255,255,255,0.08)"
                        }
                        stroke={
                          emphasizePlacementGuides
                            ? "rgba(255,255,255,0.55)"
                            : "none"
                        }
                        strokeWidth={emphasizePlacementGuides ? "1.5" : "0"}
                      />
                      {/* Corner brackets */}
                      {[
                        // TL
                        `M${x0},${y0 + arm} L${x0},${y0} L${x0 + arm},${y0}`,
                        // TR
                        `M${x1 - arm},${y0} L${x1},${y0} L${x1},${y0 + arm}`,
                        // BL
                        `M${x0},${y1 - arm} L${x0},${y1} L${x0 + arm},${y1}`,
                        // BR
                        `M${x1 - arm},${y1} L${x1},${y1} L${x1},${y1 - arm}`,
                      ].map((d, i) => (
                        <path
                          key={i}
                          d={d}
                          fill="none"
                          stroke={
                            emphasizePlacementGuides
                              ? "rgba(255,255,255,0.98)"
                              : "rgba(255,255,255,0.9)"
                          }
                          strokeWidth={emphasizePlacementGuides ? "3" : "2"}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}
                    </>
                  ) : (
                    // Inactive zone: clean dotted border
                    <>
                      <rect
                        x={x0}
                        y={y0}
                        width={zoneW}
                        height={zoneH}
                        rx="8"
                        fill={
                          emphasizePlacementGuides
                            ? "rgba(255,255,255,0.08)"
                            : "rgba(255,255,255,0.03)"
                        }
                        stroke={
                          emphasizePlacementGuides
                            ? "rgba(255,255,255,0.7)"
                            : "rgba(255,255,255,0.45)"
                        }
                        strokeWidth={emphasizePlacementGuides ? "1.4" : "1"}
                        strokeDasharray="3 3"
                      />
                      {!hasPlacementContentAtPos && (
                        <text
                          x={pos.svgX}
                          y={pos.svgY}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize="10"
                          fill={
                            emphasizePlacementGuides
                              ? "rgba(255,255,255,0.9)"
                              : "rgba(255,255,255,0.65)"
                          }
                          fontFamily="Inter, sans-serif"
                          fontWeight={emphasizePlacementGuides ? "500" : "400"}
                        >
                          {pos.label}
                        </text>
                      )}
                    </>
                  )}
                </g>
              );
            })}
          </g>
        )}

        {(() => {
          const hintTextPos = selectedPlacement
            ? positions.find((p) => p.id === selectedPlacement)
            : activePos;
          if (!hintTextPos || !showPlacementHintText || presentationMode) return null;

          const hasContent = layers.some(
            (layer) =>
              layer.designPosition === hintTextPos.id &&
              (layer.text.trim().length > 0 ||
                (layer.hasOwnDesign && Boolean(layer.designImagePreview))),
          );
          if (hasContent) return null;

          return (
            <text
              x={hintTextPos.svgX}
              y={hintTextPos.svgY}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="14"
              fill="rgba(255,255,255,0.96)"
              fontFamily="Inter, sans-serif"
              fontWeight="600"
              filter="url(#text-shadow)"
            >
              {"Your text here"}
            </text>
          );
        })()}

        {/* Layer content rendered in true stack order (bottom to top). */}
        {layers.map((layer, idx) => {
          const layerPos = positions.find(
            (p) => p.id === layer.designPosition,
          );
          if (!layerPos) return null;
          const isActiveText = idx === activeLayerIndex;
          const hasOwnImage = layer.hasOwnDesign && Boolean(layer.designImagePreview);
          const t =
            idx === activeLayerIndex
              ? (liveTransform ?? layer.designImageTransform)
              : layer.designImageTransform;
          const showLayerImage = hasOwnImage && Boolean(t);
          const hw = t ? t.width / 2 : 0;
          const hh = t ? t.height / 2 : 0;

          const textAnchorValue =
            layer.textAlign === "left"
              ? "end"
              : layer.textAlign === "right"
                ? "start"
                : "middle";
          const effectFilter =
            layer.textEffect === "shadow"
              ? "url(#text-shadow)"
              : layer.textEffect === "engraving"
                ? layer.engravingStyle === "deep"
                  ? "url(#text-engraving-deep)"
                  : layer.engravingStyle === "stamped"
                    ? "url(#text-engraving-stamped)"
                    : "url(#text-engraving-soft)"
                : undefined;
          const strokeColor =
            layer.textEffect === "outline"
              ? "rgba(17,24,39,0.85)"
              : layer.textEffect === "engraving"
                ? layer.engravingStyle === "deep"
                  ? "rgba(28,25,23,0.72)"
                  : layer.engravingStyle === "stamped"
                    ? "rgba(17,24,39,0.5)"
                    : "rgba(28,25,23,0.45)"
                : "rgba(0,0,0,0.25)";
          const strokeW =
            layer.textEffect === "outline"
              ? Math.max(0.4, layer.outlineWidth)
              : layer.textEffect === "engraving" && layer.engravingStyle === "deep"
                ? 0.8
                : 0.45;
          const hasImage = hasOwnImage;
          const baseTextY =
            layerPos.svgY + getDefaultTextYOffset(productType, Boolean(hasImage && t));
          const samePositionTextEntries = layers
            .map((entry, entryIdx) => ({ entry, entryIdx }))
            .filter(
              ({ entry }) =>
                Boolean(entry.text) &&
                entry.designPosition === layer.designPosition &&
                entry.textPosition === null,
            );
          const orderedSamePositionTextEntries = [...samePositionTextEntries].sort((a, b) => {
            const roleDiff = getTextLineRoleRank(a.entry) - getTextLineRoleRank(b.entry);
            if (roleDiff !== 0) return roleDiff;
            return a.entryIdx - b.entryIdx;
          });
          const stackIndex = orderedSamePositionTextEntries.findIndex(
            ({ entryIdx }) => entryIdx === idx,
          );
          const stackOffset = (() => {
            if (stackIndex < 0) return 0;
            const count = orderedSamePositionTextEntries.length;
            if (count <= 1) return 0;
            if (count === 2) {
              const topLayer = orderedSamePositionTextEntries[0]?.entry;
              const bottomLayer = orderedSamePositionTextEntries[1]?.entry;

              if (!topLayer || !bottomLayer) {
                return stackIndex === 0 ? -12 : 12;
              }

              if (stackIndex === 0) {
                return -(bottomLayer.fontSize / 2 + FONT_COMBINATION_LINE_GAP / 2);
              }

              return topLayer.fontSize / 2 + FONT_COMBINATION_LINE_GAP / 2;
            }
            return (stackIndex - (count - 1) / 2) * 18;
          })();
          const textX = layer.textPosition?.x ?? layerPos.svgX;
          const textY = layer.textPosition?.y ?? baseTextY + stackOffset;
          const activeBoxHeight = Math.max(28, Math.round(layer.fontSize * 1.45));
          const hasCurve = Math.abs(layer.curveAmount) >= 5;
          const estimatedTextWidth = Math.max(
            100,
            Math.min(460, layer.text.length * Math.max(layer.fontSize * 0.58 + layer.letterSpacing, 6)),
          );
          const curvePathId = `curve-path-${layer.id}`;
          const curveStartX = textX - estimatedTextWidth / 2;
          const curveEndX = textX + estimatedTextWidth / 2;
          const curveControlY = textY - layer.curveAmount;
          const curveStartOffset =
            layer.textAlign === "left" ? "20%" : layer.textAlign === "right" ? "80%" : "50%";
          const shadowStyle =
            layer.textEffect === "shadow"
              ? {
                  filter: `drop-shadow(0px ${Math.max(0, layer.shadowDepth)}px ${Math.max(0, layer.shadowBlur)}px rgba(0,0,0,0.55))`,
                }
              : undefined;
          return (
            <React.Fragment key={layer.id}>
              {showLayerImage && layer.designImagePreview && t && (
                <g clipPath="url(#board-clip)">
                  <g
                    transform={`translate(${t.x},${t.y}) rotate(${t.rotation})`}
                    style={!presentationMode ? { cursor: "pointer" } : undefined}
                    onClick={
                      !presentationMode
                        ? (e) => {
                            e.stopPropagation();
                            onLayerSelect?.(idx);
                          }
                        : undefined
                    }
                    onContextMenu={
                      !presentationMode
                        ? (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onLayerSelect?.(idx);
                            onLayerContextMenu?.(idx, e.clientX, e.clientY);
                          }
                        : undefined
                    }
                  >
                    <image
                      href={layer.designImagePreview}
                      x={-hw}
                      y={-hh}
                      width={t.width}
                      height={t.height}
                      preserveAspectRatio="xMidYMid meet"
                      style={{ opacity: isActiveText ? 1 : 0.85 }}
                    />

                    {!isActiveText && !presentationMode && showActiveDesignOverlay && (
                      <rect
                        x={-hw - 3}
                        y={-hh - 3}
                        width={t.width + 6}
                        height={t.height + 6}
                        rx="4"
                        fill="none"
                        stroke="rgba(139,92,246,0.55)"
                        strokeWidth="1.5"
                        strokeDasharray="5 3"
                        strokeLinecap="round"
                        pointerEvents="none"
                      />
                    )}

                    {!isActiveText && !presentationMode && showActiveDesignOverlay && (
                      <g pointerEvents="none">
                        <rect
                          x={hw - 18}
                          y={-hh}
                          width={18}
                          height={16}
                          rx="3"
                          fill="rgba(139,92,246,0.85)"
                        />
                        <text
                          x={hw - 9}
                          y={-hh + 11}
                          textAnchor="middle"
                          fontSize="9"
                          fontFamily="Inter, sans-serif"
                          fontWeight="600"
                          fill="white"
                        >
                          L{idx + 1}
                        </text>
                      </g>
                    )}
                  </g>
                </g>
              )}

              {layer.text && (
                <g transform={`rotate(${layerPos.rotation ?? 0}, ${textX}, ${textY})`}>
                  {hasCurve ? (
                    <>
                      <defs>
                        <path
                          id={curvePathId}
                          d={`M ${curveStartX} ${textY} Q ${textX} ${curveControlY} ${curveEndX} ${textY}`}
                        />
                      </defs>
                      <text
                        dominantBaseline="middle"
                        fontSize={layer.fontSize}
                        fontFamily={getFontStack(layer.font)}
                        fontStyle={layer.fontStyle}
                        fill={layer.textColor}
                        fontWeight={layer.fontWeight}
                        letterSpacing={`${layer.letterSpacing}px`}
                        textDecoration={layer.textDecoration}
                        stroke={strokeColor}
                        strokeWidth={strokeW}
                        filter={effectFilter}
                        style={shadowStyle}
                        paintOrder="stroke"
                        className="cursor-text"
                        onClick={(e) => handleTextLayerClick(e, idx, layer.designPosition)}
                      >
                        <textPath href={`#${curvePathId}`} startOffset={curveStartOffset} textAnchor="middle">
                          {layer.text}
                        </textPath>
                      </text>
                    </>
                  ) : (
                    <text
                      x={textX}
                      y={textY}
                      textAnchor={textAnchorValue}
                      dominantBaseline="middle"
                      fontSize={layer.fontSize}
                      fontFamily={getFontStack(layer.font)}
                      fontStyle={layer.fontStyle}
                      fill={layer.textColor}
                      fontWeight={layer.fontWeight}
                      letterSpacing={`${layer.letterSpacing}px`}
                      textDecoration={layer.textDecoration}
                      stroke={strokeColor}
                      strokeWidth={strokeW}
                      filter={effectFilter}
                      style={shadowStyle}
                      paintOrder="stroke"
                      className="cursor-text"
                      onClick={
                        presentationMode
                          ? undefined
                          : (e) => handleTextLayerClick(e, idx, layer.designPosition)
                      }
                    >
                      {layer.text}
                    </text>
                  )}
                  {isActiveText && !presentationMode && (
                    <rect
                      x={textX - 110}
                      y={textY - activeBoxHeight / 2}
                      width={220}
                      height={activeBoxHeight}
                      fill="transparent"
                      stroke="rgba(148,163,184,0.55)"
                      strokeDasharray="4 3"
                      pointerEvents="none"
                    />
                  )}
                </g>
              )}
            </React.Fragment>
          );
        })}

        {/* Transform handles � above all layers, not clipped */}
        {renderTransformOverlay()}

      </svg>

      {showPlacementInputOverlay &&
        placementInputOverlayMeta &&
        !presentationMode && (
          <div className="pointer-events-none absolute inset-0 z-20 hidden overflow-visible sm:block">
            <svg
              viewBox="0 0 800 660"
              className="absolute inset-0 h-full w-full overflow-visible"
              aria-hidden="true"
            >
              <line
                x1={placementInputOverlayMeta.lineStartX}
                y1={placementInputOverlayMeta.lineStartY}
                x2={placementInputOverlayMeta.lineEndX}
                y2={placementInputOverlayMeta.lineEndY}
                stroke="rgba(161,161,170,0.9)"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>

            <div
              className="absolute"
              style={{
                left: `${placementInputOverlayMeta.bubbleLeftPercent}%`,
                top: `${placementInputOverlayMeta.bubbleTopPercent}%`,
              }}
            >
              <div
                className="pointer-events-auto rounded-[24px] border border-zinc-300 bg-white px-4 py-3 shadow-[0_10px_22px_rgba(0,0,0,0.16)]"
                style={{ width: `${placementInputOverlayMeta.bubbleWidth}px` }}
              >
                <div className="space-y-2">
                  <div className="space-y-1">
                    <p className="pl-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
                      Primary line
                    </p>
                    <input
                      ref={placementPrimaryInputRef}
                      type="text"
                      value={placementInputValue}
                      disabled={placementInputDisabled}
                      placeholder={placementInputPlaceholder}
                      onFocus={onPlacementInputFocus}
                      onClick={onPlacementInputFocus}
                      onChange={(e) => onPlacementInputChange?.(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          onPlacementInputSubmit?.();
                        }
                      }}
                      className="h-8 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
                      title="Primary text line"
                    />
                  </div>

                  {showPlacementSecondaryInput && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between pl-1">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
                          Second line
                        </p>
                        {onPlacementSecondaryInputRemove && (
                          <button
                            type="button"
                            onClick={onPlacementSecondaryInputRemove}
                            className="inline-flex h-5 w-5 items-center justify-center rounded-full text-red-600 transition-colors hover:bg-red-50 hover:text-red-700"
                            title="Remove second line"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={placementSecondaryInputValue}
                        disabled={placementSecondaryInputDisabled}
                        placeholder={placementSecondaryInputPlaceholder}
                        onFocus={onPlacementSecondaryInputFocus}
                        onClick={onPlacementSecondaryInputFocus}
                        onChange={(e) => onPlacementSecondaryInputChange?.(e.target.value)}
                        className="h-8 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
                        title="Second text line"
                      />
                    </div>
                  )}

                  {!showPlacementSecondaryInput && onPlacementSecondaryInputChange && (
                    <button
                      type="button"
                      onClick={() => onPlacementSecondaryInputChange(placementSecondaryInputValue)}
                      className="inline-flex items-center gap-2 pl-0.5 text-zinc-500 transition-colors hover:text-zinc-700"
                      title="Add second line"
                    >
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-100 text-zinc-500">
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-[0.08em]">
                        Second line
                      </span>
                    </button>
                  )}

                  {showPlacementTextControls && (
                    <div className="pt-1">
                      <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide">
                        <div className="flex items-center gap-1 rounded-xl border border-zinc-300 bg-zinc-50 px-1">
                          <button
                            type="button"
                            onClick={onPlacementStyleFontSizeDecrement}
                            className="h-7 w-6 rounded-lg text-sm text-zinc-700 hover:bg-zinc-200"
                            title="Decrease size"
                          >
                            -
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={placementStyleFontSizeInput}
                            onChange={(e) => onPlacementStyleFontSizeInputChange?.(e.target.value)}
                            onBlur={onPlacementStyleFontSizeCommit}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                onPlacementStyleFontSizeCommit?.();
                              }
                            }}
                            className="h-7 w-10 border-x border-zinc-300 bg-transparent px-1 text-center text-xs text-black dark:text-black caret-black selection:text-black [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            title="Font size"
                          />
                          <button
                            type="button"
                            onClick={onPlacementStyleFontSizeIncrement}
                            className="h-7 w-6 rounded-lg text-sm text-zinc-700 hover:bg-zinc-200"
                            title="Increase size"
                          >
                            +
                          </button>
                        </div>

                        {productType === "mug-lid" && (
                          <label
                            className="relative h-7 w-8 rounded-xl border hover:bg-zinc-100 flex items-center justify-center cursor-pointer"
                            style={{
                              color: placementStyleColor,
                              borderColor:
                                placementStyleColor.toLowerCase() === "#ffffff"
                                  ? "rgb(212 212 216)"
                                  : `${placementStyleColor}88`,
                              backgroundColor: `${placementStyleColor}1f`,
                            }}
                            title="Text color"
                          >
                            <Palette
                              className="h-3.5 w-3.5"
                              style={{
                                filter:
                                  "drop-shadow(0 0 1px rgba(0,0,0,0.5)) drop-shadow(0 0 1px rgba(255,255,255,0.35))",
                              }}
                            />
                            <input
                              type="color"
                              value={placementStyleColor}
                              onChange={(e) => onPlacementStyleColorChange?.(e.target.value)}
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                              title="Choose text color"
                            />
                          </label>
                        )}

                        <button
                          type="button"
                          onClick={onPlacementStyleToggleBold}
                          className={[
                            "h-7 w-7 rounded-xl border transition-colors flex items-center justify-center",
                            placementStyleFontWeight === "700"
                              ? "border-zinc-900 bg-zinc-900 text-white"
                              : "border-zinc-300 text-zinc-700 hover:bg-zinc-100",
                          ].join(" ")}
                          title="Bold"
                        >
                          <Bold className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={onPlacementStyleToggleItalic}
                          className={[
                            "h-7 w-7 rounded-xl border transition-colors flex items-center justify-center",
                            placementStyleFontStyle === "italic"
                              ? "border-zinc-900 bg-zinc-900 text-white"
                              : "border-zinc-300 text-zinc-700 hover:bg-zinc-100",
                          ].join(" ")}
                          title="Italic"
                        >
                          <Italic className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={onPlacementStyleToggleUnderline}
                          className={[
                            "h-7 w-7 rounded-xl border transition-colors flex items-center justify-center",
                            placementStyleTextDecoration === "underline"
                              ? "border-zinc-900 bg-zinc-900 text-white"
                              : "border-zinc-300 text-zinc-700 hover:bg-zinc-100",
                          ].join(" ")}
                          title="Underline"
                        >
                          <Underline className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Editor Component
// ---------------------------------------------------------------------------

const Editor: React.FC = () => {
  usePageTitle("Design Editor");
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const productCategory = searchParams.get("category") ?? "";
  const productId = searchParams.get("productId") ?? null;
  const designId = searchParams.get("design") ?? null;
  const templateMode = searchParams.get("templateMode") === "1";
  const requestedTemplateKind = searchParams.get("templateKind");
  const templateNameSeed = (searchParams.get("templateName") ?? "").trim();
  const requestedTemplateProductType = searchParams.get("templateProductType");
  const initialProductType = isWoodProductType(requestedTemplateProductType)
    ? requestedTemplateProductType
    : categoryToProductType(productCategory);
  const initialProductId = productId ? Number(productId) : null;
  const shouldStartInCanvas = initialProductId !== null || Boolean(designId);

  // ---- Tab-based state ----
  const [tabs, setTabs] = useState<DesignTab[]>(() => [
    createNewTab("Design 1", initialProductType),
  ]);
  const [editorProducts, setEditorProducts] = useState<EditorProductOption[]>([]);
  const [selectedEditorProductId, setSelectedEditorProductId] = useState<number | null>(
    Number.isFinite(initialProductId) ? initialProductId : null,
  );
  const [selectedProductCategory, setSelectedProductCategory] = useState(productCategory);
  const [editorStage, setEditorStage] = useState<EditorStage>(
    shouldStartInCanvas ? "canvas" : "selection",
  );
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const activeTab = tabs[activeTabIndex];
  const shapeConfig = PRODUCT_SHAPES[activeTab.productType];
  const [previewMode, setPreviewMode] = useState<"flat" | "3d">("flat");
  const [canvasPlacementSelection, setCanvasPlacementSelection] = useState<DesignPosition | null>(null);
  const [isCanvasPreviewOpen, setIsCanvasPreviewOpen] = useState(false);
  const [initialScale, setInitialScale] = useState(1);
  const [zoomScale, setZoomScale] = useState(1);
  const [zoomTranslate, setZoomTranslate] = useState({ x: 0, y: 0 });
  const [isCanvasActionMenuOpen, setIsCanvasActionMenuOpen] = useState(false);
  const [isCanvasStyleMenuOpen, setIsCanvasStyleMenuOpen] = useState(false);
  const [canvasBottomTool, setCanvasBottomTool] = useState<CanvasBottomTool>("placement");
  const [showCanvasDesignOverlay, setShowCanvasDesignOverlay] = useState(true);
  const [canvasElementSearch, setCanvasElementSearch] = useState("");
  const [canvasLayerSearch, setCanvasLayerSearch] = useState("");
  const [activeTool, setActiveTool] = useState<EditorTool>("text");
  const [textSidebarView, setTextSidebarView] = useState<TextSidebarView>("default");
  const [sidebarWidthStep, setSidebarWidthStep] = useState(0);
  const [isSidebarResizing, setIsSidebarResizing] = useState(false);
  const [isMobileToolsOpen, setIsMobileToolsOpen] = useState(false);
  const [historyPast, setHistoryPast] = useState<EditorHistoryEntry[]>([]);
  const [historyFuture, setHistoryFuture] = useState<EditorHistoryEntry[]>([]);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);
  const [isProductPickerOpen, setIsProductPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingTabLabel, setEditingTabLabel] = useState("");
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [dragOverTabId, setDragOverTabId] = useState<string | null>(null);
  const [draggingLayerId, setDraggingLayerId] = useState<string | null>(null);
  const [dragOverLayerId, setDragOverLayerId] = useState<string | null>(null);
  const tabBarScrollRef = useRef<HTMLDivElement | null>(null);
  const productPickerRef = useRef<HTMLDivElement | null>(null);
  const historyToggleRef = useRef<HTMLButtonElement | null>(null);
  const historyPopoverRef = useRef<HTMLDivElement | null>(null);
  const canvasActionMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const canvasActionMenuRef = useRef<HTMLDivElement | null>(null);
  const canvasStyleMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const canvasStyleMenuRef = useRef<HTMLDivElement | null>(null);
  const mobilePlacementPrimaryInputRef = useRef<HTMLInputElement | null>(null);
  const secondaryTextInputRef = useRef<HTMLInputElement | null>(null);
  const sidebarDragStartXRef = useRef(0);
  const sidebarDragStartStepRef = useRef(0);
  const historyRestoreRef = useRef(false);
  const historyLastSignatureRef = useRef("");
  const historyLastSnapshotRef = useRef<EditorHistorySnapshot | null>(null);
  const historyLastPushAtRef = useRef(0);
  const historyLastLabelRef = useRef("");
  const hasHydratedLocalDraftRef = useRef(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fontUploadInputRef = useRef<HTMLInputElement | null>(null);

  // ---- Quantity rules ----
  const { addToast } = useToast();
  const { addToCart, cartItems } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [fontSearch, setFontSearch] = useState("");
  const [canvasTextFontFilter, setCanvasTextFontFilter] = useState<"all" | "downloaded">("all");
  const [canvasImageFilter, setCanvasImageFilter] = useState<"current" | "uploaded">("current");
  const [recentFontValues, setRecentFontValues] = useState<string[]>([]);
  const [uploadedFonts, setUploadedFonts] = useState<UploadedFontItem[]>([]);
  const [hasHydratedAccountFonts, setHasHydratedAccountFonts] = useState(false);
  const [systemFonts, setSystemFonts] = useState<SystemFontResponse[]>([]);
  const [uploadedImages, setUploadedImages] = useState<{ id: string; name: string; source: string }[]>([]);
  const [fontSizeInput, setFontSizeInput] = useState("16");
  const [isLoadingDesign, setIsLoadingDesign] = useState(false);
  const [selectedElementCategory, setSelectedElementCategory] =
    useState<ElementCategory>("graphics");
  const [showUnsavedLeaveDialog, setShowUnsavedLeaveDialog] = useState(false);
  const pendingLeaveActionRef = useRef<(() => void) | null>(null);
  const [layerContextMenu, setLayerContextMenu] = useState<{
    x: number;
    y: number;
    layerIndex: number;
  } | null>(null);
  const [savedDesignSignature, setSavedDesignSignature] = useState<string | null>(null);
  const [savedDesignId, setSavedDesignId] = useState<number | string | null>(designId);
  const [designTemplates, setDesignTemplates] = useState<DesignTemplateResponse[]>([]);
  const [templateKindFilter, setTemplateKindFilter] = useState<
    "all" | DesignTemplateKind
  >("all");
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [designElements, setDesignElements] = useState<DesignElementResponse[]>([]);
  const [, setIsLoadingElements] = useState(false);
  const [, setIsSavingTemplate] = useState(false);

  useEffect(() => {
    if (editorStage !== "canvas" || isCanvasPreviewOpen) {
      setIsCanvasActionMenuOpen(false);
      setIsCanvasStyleMenuOpen(false);
    }
  }, [editorStage, isCanvasPreviewOpen]);

  useEffect(() => {
    if (!isCanvasActionMenuOpen && !isCanvasStyleMenuOpen) {
      return;
    }

    const handleDocumentPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        return;
      }

      const clickedActionTrigger =
        canvasActionMenuTriggerRef.current?.contains(target) ?? false;
      const clickedStyleTrigger =
        canvasStyleMenuTriggerRef.current?.contains(target) ?? false;

      if (isCanvasActionMenuOpen) {
        const clickedActionMenu =
          canvasActionMenuRef.current?.contains(target) ?? false;
        if (!clickedActionMenu && !clickedActionTrigger) {
          setIsCanvasActionMenuOpen(false);
        }
      }

      if (isCanvasStyleMenuOpen) {
        const clickedStyleMenu =
          canvasStyleMenuRef.current?.contains(target) ?? false;
        if (!clickedStyleMenu && !clickedStyleTrigger) {
          setIsCanvasStyleMenuOpen(false);
        }
      }
    };

    document.addEventListener("pointerdown", handleDocumentPointerDown);
    return () => {
      document.removeEventListener("pointerdown", handleDocumentPointerDown);
    };
  }, [isCanvasActionMenuOpen, isCanvasStyleMenuOpen]);

  const draftStorageKey = useMemo(() => {
    const owner = user?.uid || "guest";
    const categorySeed = selectedProductCategory || productCategory || "all";
    return `${EDITOR_LOCAL_DRAFT_STORAGE_PREFIX}:${owner}:${categorySeed}`;
  }, [productCategory, selectedProductCategory, user?.uid]);

  const uploadedFontsStorageKey = useMemo(
    () => (user?.uid ? `${EDITOR_UPLOADED_FONTS_STORAGE_PREFIX}:${user.uid}` : null),
    [user?.uid],
  );

  const uploadedImagesStorageKey = useMemo(
    () => (user?.uid ? `${EDITOR_UPLOADED_IMAGES_STORAGE_PREFIX}:${user.uid}` : null),
    [user?.uid],
  );

  const availableEditorProducts = useMemo(() => editorProducts, [editorProducts]);
  const hasAvailableEditorProducts = availableEditorProducts.length > 0;

  // Best-effort capture deterrents for the Design Your Own page.
  useEffect(() => {
    document.body.classList.add("design-own-print-blocked");

    const handleCopy = (event: ClipboardEvent) => {
      event.preventDefault();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const isPrintShortcut = (event.ctrlKey || event.metaKey) && key === "p";
      const isPrintScreen = event.key === "PrintScreen";

      if (isPrintShortcut || isPrintScreen) {
        event.preventDefault();
        addToast("Capture actions are restricted on this page.", "info", 1800);
      }
    };

    document.addEventListener("copy", handleCopy);
    document.addEventListener("cut", handleCopy);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("copy", handleCopy);
      document.removeEventListener("cut", handleCopy);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.classList.remove("design-own-print-blocked");
    };
  }, [addToast]);

  const filteredEditorProducts = useMemo(() => {
    const query = productSearch.trim().toLowerCase();
    if (!query) return availableEditorProducts;

    return availableEditorProducts.filter((item) => {
      const haystack = [item.label, item.categorySlug, item.productType]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [availableEditorProducts, productSearch]);

  const activeEditorProduct = useMemo(() => {
    if (selectedEditorProductId !== null) {
      const selected = availableEditorProducts.find(
        (item) => item.productId === selectedEditorProductId,
      );
      if (selected) return selected;
    }

    return (
      availableEditorProducts.find(
        (item) => item.productType === activeTab.productType,
      ) ?? availableEditorProducts[0] ?? null
    );
  }, [activeTab.productType, availableEditorProducts, selectedEditorProductId]);

  const editorMinQuantity = Math.max(activeEditorProduct?.minimumQuantity ?? 1, 1);
  const editorBusinessMaxQuantity = Math.max(activeEditorProduct?.maximumQuantity ?? 100, 1);
  const editorStockLimit =
    typeof activeEditorProduct?.totalStock === "number"
      ? Math.max(activeEditorProduct.totalStock, 0)
      : undefined;
  const editorMaxQuantity =
    typeof editorStockLimit === "number"
      ? Math.min(editorBusinessMaxQuantity, editorStockLimit)
      : editorBusinessMaxQuantity;

  const editorCurrentCartQuantity = useMemo(() => {
    const productIdForLimit = activeEditorProduct?.productId;
    if (!productIdForLimit) return 0;

    return cartItems
      .filter(
        (item) => item.productId === productIdForLimit && item.variantId == null,
      )
      .reduce((sum, item) => sum + item.quantity, 0);
  }, [activeEditorProduct?.productId, cartItems]);

  const editorRemainingAddableQuantity = Math.max(
    editorMaxQuantity - editorCurrentCartQuantity,
    0,
  );
  const editorHasRoomForMinimum =
    editorRemainingAddableQuantity >= editorMinQuantity;
  const editorReachedCartLimit =
    editorMaxQuantity > 0 &&
    (!editorHasRoomForMinimum || editorCurrentCartQuantity >= editorMaxQuantity);

  const editorEffectiveMaxQuantity = editorReachedCartLimit
    ? editorMinQuantity
    : Math.max(
        editorMinQuantity,
        Math.min(editorMaxQuantity, editorRemainingAddableQuantity),
      );

  const editorOutOfStock =
    activeEditorProduct?.inStock === false ||
    (typeof editorStockLimit === "number" && editorStockLimit < 1);

  const currentDesignSignature = useMemo(
    () => JSON.stringify({ tabs, activeTabIndex }),
    [activeTabIndex, tabs],
  );

  useEffect(() => {
    if (savedDesignSignature !== null || isLoadingDesign) {
      return;
    }

    setSavedDesignSignature(currentDesignSignature);
  }, [currentDesignSignature, isLoadingDesign, savedDesignSignature]);

  useEffect(() => {
    setSavedDesignId(designId);
  }, [designId]);

  useEffect(() => {
    const currentSnapshot: EditorHistorySnapshot = {
      tabs,
      activeTabIndex,
    };
    const signature = JSON.stringify(currentSnapshot);

    if (!historyLastSignatureRef.current) {
      historyLastSignatureRef.current = signature;
      historyLastSnapshotRef.current = cloneHistorySnapshot(currentSnapshot);
      return;
    }

    if (signature === historyLastSignatureRef.current) {
      return;
    }

    if (historyRestoreRef.current) {
      historyRestoreRef.current = false;
      historyLastSignatureRef.current = signature;
      historyLastSnapshotRef.current = cloneHistorySnapshot(currentSnapshot);
      historyLastPushAtRef.current = 0;
      historyLastLabelRef.current = "";
      return;
    }

    const previousSnapshot = historyLastSnapshotRef.current;
    if (previousSnapshot) {
      const nextLabel = getFriendlyHistoryLabel(
        previousSnapshot,
        currentSnapshot,
        activeTool,
      );
      const now = Date.now();
      const isGroupableLabel =
        nextLabel === "Edited text" || nextLabel === "Renamed layer";
      const shouldGroup =
        isGroupableLabel &&
        historyLastLabelRef.current === nextLabel &&
        now - historyLastPushAtRef.current < EDITOR_HISTORY_GROUP_WINDOW_MS;

      if (!shouldGroup) {
        setHistoryPast((prev) => {
          const next = [
            ...prev,
            {
              label: nextLabel,
              snapshot: cloneHistorySnapshot(previousSnapshot),
            },
          ];
          return next.slice(-EDITOR_HISTORY_LIMIT);
        });
        setHistoryFuture([]);
        historyLastPushAtRef.current = now;
        historyLastLabelRef.current = nextLabel;
      }
    }

    historyLastSignatureRef.current = signature;
    historyLastSnapshotRef.current = cloneHistorySnapshot(currentSnapshot);
  }, [activeTabIndex, activeTool, tabs]);

  const handleUndoHistory = useCallback(() => {
    if (historyPast.length === 0) return;

    const previous = historyPast[historyPast.length - 1];
    const currentSnapshot: EditorHistorySnapshot = {
      tabs,
      activeTabIndex,
    };

    historyRestoreRef.current = true;
    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((prev) => {
      const next = [
        ...prev,
        {
          label: previous.label,
          snapshot: cloneHistorySnapshot(currentSnapshot),
        },
      ];
      return next.slice(-EDITOR_HISTORY_LIMIT);
    });

    const restored = cloneHistorySnapshot(previous.snapshot);
    setTabs(restored.tabs);
    setActiveTabIndex(
      Math.max(0, Math.min(restored.activeTabIndex, restored.tabs.length - 1)),
    );
  }, [activeTabIndex, historyPast, tabs]);

  const handleRedoHistory = useCallback(() => {
    if (historyFuture.length === 0) return;

    const nextEntry = historyFuture[historyFuture.length - 1];
    const currentSnapshot: EditorHistorySnapshot = {
      tabs,
      activeTabIndex,
    };

    historyRestoreRef.current = true;
    setHistoryFuture((prev) => prev.slice(0, -1));
    setHistoryPast((prev) => {
      const next = [
        ...prev,
        {
          label: nextEntry.label,
          snapshot: cloneHistorySnapshot(currentSnapshot),
        },
      ];
      return next.slice(-EDITOR_HISTORY_LIMIT);
    });

    const restored = cloneHistorySnapshot(nextEntry.snapshot);
    setTabs(restored.tabs);
    setActiveTabIndex(
      Math.max(0, Math.min(restored.activeTabIndex, restored.tabs.length - 1)),
    );
  }, [activeTabIndex, historyFuture, tabs]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      const isTypingContext =
        tagName === "input" ||
        tagName === "textarea" ||
        Boolean(target?.closest("[contenteditable='true']"));

      if (isTypingContext) return;

      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "z") {
        event.preventDefault();
        handleUndoHistory();
        return;
      }

      if (
        (event.ctrlKey || event.metaKey) &&
        (event.key.toLowerCase() === "y" || (event.shiftKey && event.key.toLowerCase() === "z"))
      ) {
        event.preventDefault();
        handleRedoHistory();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRedoHistory, handleUndoHistory]);

  useEffect(() => {
    if (!isHistoryExpanded) return;

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (historyPopoverRef.current?.contains(target)) return;
      if (historyToggleRef.current?.contains(target)) return;
      setIsHistoryExpanded(false);
    };

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsHistoryExpanded(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onEscape);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onEscape);
    };
  }, [isHistoryExpanded]);

  useEffect(() => {
    if (!activeEditorProduct?.supports3d && previewMode === "3d") {
      setPreviewMode("flat");
    }
  }, [activeEditorProduct?.supports3d, previewMode]);

  useEffect(() => {
    if (!isProductPickerOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!productPickerRef.current) return;
      if (!productPickerRef.current.contains(event.target as Node)) {
        setIsProductPickerOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsProductPickerOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isProductPickerOpen]);

  useEffect(() => {
    if (!isSidebarResizing) return;

    const handleMouseMove = (event: MouseEvent) => {
      const deltaX = event.clientX - sidebarDragStartXRef.current;
      const stepsMoved = Math.round(deltaX / 36);
      const nextStep = Math.max(
        0,
        Math.min(
          SIDEBAR_WIDTH_CLASSES.length - 1,
          sidebarDragStartStepRef.current + stepsMoved,
        ),
      );
      setSidebarWidthStep(nextStep);
    };

    const handleMouseUp = () => setIsSidebarResizing(false);

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    document.body.classList.add("select-none", "cursor-col-resize");

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.classList.remove("select-none", "cursor-col-resize");
    };
  }, [isSidebarResizing]);

  const sidebarWidthClass = SIDEBAR_WIDTH_CLASSES[sidebarWidthStep];

  const handleSidebarResizeStart = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      sidebarDragStartXRef.current = event.clientX;
      sidebarDragStartStepRef.current = sidebarWidthStep;
      setIsSidebarResizing(true);
    },
    [sidebarWidthStep],
  );

  useEffect(() => {
    if (editorOutOfStock || editorReachedCartLimit) {
      return;
    }

    const nextQuantity = Math.min(
      Math.max(quantity, editorMinQuantity),
      editorEffectiveMaxQuantity,
    );

    if (nextQuantity !== quantity) {
      setQuantity(nextQuantity);
    }
  }, [
    editorOutOfStock,
    editorReachedCartLimit,
    editorMinQuantity,
    editorEffectiveMaxQuantity,
    quantity,
  ]);
  // ---- /Quantity rules ----

  const updateActiveTab = useCallback(
    (
      updates: Partial<
        Pick<DesignTab, "productType" | "label" | "activeLayerIndex" | "knifeOrientation">
      >,
    ) => {
      setTabs((prev) =>
        prev.map((tab, i) =>
          i === activeTabIndex ? { ...tab, ...updates } : tab,
        ),
      );
    },
    [activeTabIndex],
  );

  const switchActiveTabProductType = useCallback(
    (productType: WoodProductType) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;

          const nextKnifeOrientation: KnifeOrientation =
            productType === "knife-handle" ? tab.knifeOrientation : "vertical";
          const positions = getProductPositions(productType, nextKnifeOrientation);
          const fallbackPosition =
            (positions[0]?.id as DesignPosition | undefined) ?? "center";

          const nextLayers = tab.layers.map((layer) => {
            const isValidPosition = positions.some(
              (pos) => pos.id === layer.designPosition,
            );
            const nextPosition = isValidPosition
              ? layer.designPosition
              : fallbackPosition;
            const hasImage = Boolean(layer.hasOwnDesign && layer.designImagePreview);

            return {
              ...layer,
              designPosition: nextPosition,
              // Clear absolute coordinates so text snaps to the new product's anchors.
              textPosition: null,
              designImageTransform: hasImage
                ? getDefaultTransform(productType, nextPosition, nextKnifeOrientation)
                : null,
            };
          });

          return {
            ...tab,
            productType,
            knifeOrientation: nextKnifeOrientation,
            layers: nextLayers,
            activeLayerIndex: Math.min(tab.activeLayerIndex, nextLayers.length - 1),
          };
        }),
      );
    },
    [activeTabIndex],
  );

  useEffect(() => {
    let mounted = true;

    const mapCustomizableProduct = (
      item: CustomizableProductOption,
    ): EditorProductOption => ({
      id: `api-${item.id}`,
      productId: item.id,
      productType: item.productType,
      label: item.displayName || item.name,
      description: item.description,
      price: item.price,
      categorySlug: item.categorySlug,
      previewImageUrl: item.previewImageUrl,
      supports3d: item.supports3d,
      placements: item.placements.map((zone) => ({
        id: zone.id as DesignPosition,
        label: zone.label,
        description: zone.description ?? "",
        svgX: zone.svgX,
        svgY: zone.svgY,
        rotation: zone.rotation ?? 0,
      })),
      imageRotation: item.imageRotation,
      imageScale: item.imageScale,
      inStock: item.inStock,
      minimumQuantity: item.minimumQuantity,
      maximumQuantity: item.maximumQuantity,
      totalStock: item.totalStock,
    });

    const loadCustomizableProducts = async () => {
      try {
        const list = await apiService.getCustomizableProducts();
        if (!mounted) return;

        if (list.length === 0) {
          setEditorProducts([]);
          setSelectedEditorProductId(null);
          setSelectedProductCategory("");
          return;
        }

        const mapped = list.map(mapCustomizableProduct);
        setEditorProducts(mapped);

        if (selectedEditorProductId !== null) {
          const selected = mapped.find((p) => p.productId === selectedEditorProductId);
          if (selected) {
            setSelectedProductCategory(selected.categorySlug);
            if (selected.productType !== activeTab.productType) {
              switchActiveTabProductType(selected.productType);
            }
            return;
          }
        }

        const categoryKey = normalizeCategoryKey(productCategory);
        const byCategory = mapped.find(
          (p) => normalizeCategoryKey(p.categorySlug) === categoryKey,
        );
        const preferred = byCategory ?? mapped[0];
        setSelectedEditorProductId(preferred.productId);
        setSelectedProductCategory(preferred.categorySlug);
        if (preferred.productType !== activeTab.productType) {
          switchActiveTabProductType(preferred.productType);
        }
      } catch (error) {
        console.warn("Unable to load customizable products, using defaults", error);
      }
    };

    void loadCustomizableProducts();
    return () => {
      mounted = false;
    };
  }, [
    activeTab.productType,
    productCategory,
    selectedEditorProductId,
    switchActiveTabProductType,
  ]);

  // Convenience: derived active layer
  const activeLayer: DesignLayer =
    activeTab.layers[activeTab.activeLayerIndex] ?? activeTab.layers[0];

  const activeLayerLocked = Boolean(activeLayer?.isLocked);
  const visibleLayers = activeTab.layers.filter(
    (layer) => layer.isVisible !== false,
  );

  const hasEditedContent = useMemo(
    () =>
      tabs.some((tab) =>
        tab.layers.some(
          (layer) =>
            layer.text.trim().length > 0 ||
            Boolean(layer.designImagePreview) ||
            layer.designImageFile !== null ||
            layer.hasOwnDesign,
        ),
      ),
    [tabs],
  );

  useEffect(() => {
    if (!hasEditedContent) {
      setIsCanvasStyleMenuOpen(false);
    }
  }, [hasEditedContent]);

  const uploadedImageLayers = useMemo(
    () =>
      activeTab.layers
        .map((layer, index) => ({
          id: layer.id,
          layerIndex: index,
          preview: layer.designImagePreview,
          isLocked: layer.isLocked === true,
          isActive: index === activeTab.activeLayerIndex,
        }))
        .filter(
          (item) =>
            Boolean(item.preview) &&
            activeTab.layers[item.layerIndex]?.designImageSource === "upload",
        )
        .map((item, order) => ({
          ...item,
          label: `Image ${order + 1}`,
        })),
    [activeTab.activeLayerIndex, activeTab.layers],
  );

  const activeVisibleLayerIndex = Math.max(
    0,
    visibleLayers.findIndex((layer) => layer.id === activeLayer?.id),
  );

  const activeLayerDisplayName =
    activeLayer?.name?.trim() || `Layer ${activeTab.activeLayerIndex + 1}`;

  const placementInputLayerIndex = useMemo(() => {
    if (canvasPlacementSelection === null) return null;

    const { primaryIndex } = getPlacementTextLayerIndexes(
      activeTab.layers,
      canvasPlacementSelection,
    );
    return primaryIndex;
  }, [
    activeTab.layers,
    canvasPlacementSelection,
  ]);

  const placementInputLayer =
    placementInputLayerIndex !== null ? activeTab.layers[placementInputLayerIndex] : null;
  const placementInputTextValue = placementInputLayer?.text ?? "";
  const placementInputLocked = Boolean(placementInputLayer?.isLocked);

  const placementSecondaryInputLayerIndex = useMemo(() => {
    if (canvasPlacementSelection === null || placementInputLayerIndex === null) return null;

    const { secondaryIndex } = getPlacementTextLayerIndexes(
      activeTab.layers,
      canvasPlacementSelection,
    );

    return secondaryIndex;
  }, [
    activeTab.layers,
    canvasPlacementSelection,
    placementInputLayerIndex,
  ]);

  const placementSecondaryInputLayer =
    placementSecondaryInputLayerIndex !== null
      ? activeTab.layers[placementSecondaryInputLayerIndex]
      : null;
  const showPlacementSecondaryInput = placementSecondaryInputLayerIndex !== null;
  const placementSecondaryInputValue = placementSecondaryInputLayer?.text ?? "";
  const placementSecondaryInputLocked = Boolean(placementSecondaryInputLayer?.isLocked);

  const hasPlacementInputText =
    placementInputTextValue.trim().length > 0 ||
    placementSecondaryInputValue.trim().length > 0;

  const placementControlLayerIndex =
    activeTab.layers[activeTab.activeLayerIndex] &&
    !activeTab.layers[activeTab.activeLayerIndex].hasOwnDesign &&
    activeTab.layers[activeTab.activeLayerIndex].designPosition === canvasPlacementSelection
      ? activeTab.activeLayerIndex
      : placementInputLayerIndex ?? activeTab.activeLayerIndex;
  const placementControlLayer =
    activeTab.layers[placementControlLayerIndex] ?? activeLayer;
  const canAdjustPlacementTextStyle =
    canvasPlacementSelection !== null &&
    hasPlacementInputText &&
    !placementControlLayer.hasOwnDesign;
  const canAdjustPlacementElementColor =
    placementControlLayer.hasOwnDesign &&
    placementControlLayer.designImageSource === "element";
  const canShowMobileStyleControls =
    canAdjustPlacementTextStyle || canAdjustPlacementElementColor;

  const focusPlacementPrimaryLine = useCallback(() => {
    if (placementInputLayerIndex === null) return;
    if (activeTab.activeLayerIndex === placementInputLayerIndex) return;
    updateActiveTab({ activeLayerIndex: placementInputLayerIndex });
  }, [
    activeTab.activeLayerIndex,
    placementInputLayerIndex,
    updateActiveTab,
  ]);

  const focusPlacementSecondaryLine = useCallback(() => {
    if (placementSecondaryInputLayerIndex === null) return;
    if (activeTab.activeLayerIndex === placementSecondaryInputLayerIndex) return;
    updateActiveTab({ activeLayerIndex: placementSecondaryInputLayerIndex });
  }, [
    activeTab.activeLayerIndex,
    placementSecondaryInputLayerIndex,
    updateActiveTab,
  ]);

  const updatePlacementControlLayer = useCallback(
    (updates: Partial<DesignLayer>) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;

          const layer = tab.layers[placementControlLayerIndex];
          if (!layer || layer.isLocked) return tab;

          const nextLayers = tab.layers.map((item, li) =>
            li === placementControlLayerIndex ? { ...item, ...updates } : item,
          );

          return {
            ...tab,
            layers: nextLayers,
          };
        }),
      );
    },
    [activeTabIndex, placementControlLayerIndex],
  );

  const commitPlacementFontSizeInput = useCallback(() => {
    const parsed = Number(fontSizeInput);
    const next = Number.isFinite(parsed)
      ? Math.max(10, Math.min(64, Math.round(parsed)))
      : placementControlLayer.fontSize;

    updatePlacementControlLayer({ fontSize: next });
    setFontSizeInput(String(next));
  }, [fontSizeInput, placementControlLayer.fontSize, updatePlacementControlLayer]);

  useEffect(() => {
    if (canvasBottomTool !== "placement") {
      return;
    }

    setFontSizeInput(String(placementControlLayer.fontSize));
  }, [canvasBottomTool, placementControlLayer.fontSize, placementControlLayer.id]);

  const recentHistoryEntries = useMemo(
    () => historyPast.map((entry, index) => ({ entry, index })).reverse().slice(0, 25),
    [historyPast],
  );

  const jumpToHistoryEntry = useCallback(
    (historyIndex: number) => {
      if (historyIndex < 0 || historyIndex >= historyPast.length) return;

      const currentSnapshot: EditorHistorySnapshot = {
        tabs,
        activeTabIndex,
      };
      const target = historyPast[historyIndex];

      const forwardEntries = [
        ...historyPast.slice(historyIndex + 1),
        {
          label: "Returned from history",
          snapshot: cloneHistorySnapshot(currentSnapshot),
        },
      ].reverse();

      historyRestoreRef.current = true;
      historyLastPushAtRef.current = 0;
      historyLastLabelRef.current = "";

      setHistoryPast(historyPast.slice(0, historyIndex));
      setHistoryFuture(forwardEntries);
      setIsHistoryExpanded(false);

      const restored = cloneHistorySnapshot(target.snapshot);
      setTabs(restored.tabs);
      setActiveTabIndex(
        Math.max(0, Math.min(restored.activeTabIndex, restored.tabs.length - 1)),
      );
    },
    [activeTabIndex, historyPast, tabs],
  );

  const setKnifeOrientation = useCallback(
    (knifeOrientation: KnifeOrientation) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex || tab.productType !== "knife-handle") return tab;

          const fallbackPosition =
            (getProductPositions(tab.productType, knifeOrientation)[0]?.id as DesignPosition | undefined) ??
            "center";

          const nextLayers = tab.layers.map((layer) => {
            const nextPosition = layer.designPosition || fallbackPosition;
            const hasImage = Boolean(layer.hasOwnDesign && layer.designImagePreview);
            return {
              ...layer,
              designPosition: nextPosition,
              textPosition: null,
              designImageTransform: hasImage
                ? getDefaultTransform(tab.productType, nextPosition, knifeOrientation)
                : null,
            };
          });

          return {
            ...tab,
            knifeOrientation,
            layers: nextLayers,
          };
        }),
      );
    },
    [activeTabIndex],
  );

  const shapePositions = useMemo(
    () => {
      const defaults = getProductPositions(activeTab.productType, activeTab.knifeOrientation);
      const overrides = activeEditorProduct?.placements;
      // If admin has defined placements, use only those (don't merge with defaults)
      if (overrides && overrides.length > 0) {
        return overrides;
      }
      // Otherwise, use defaults
      return defaults;
    },
    [activeTab.productType, activeTab.knifeOrientation, activeEditorProduct?.placements],
  );

  const canvasPlacementPositions = useMemo(() => {
    const placementOrder: DesignPosition[] = ["lower-left", "center", "lower-right"];
    const lookup = new Map(shapePositions.map((position) => [position.id, position]));
    return placementOrder
      .map((id) => lookup.get(id))
      .filter((position): position is PositionConfig => Boolean(position));
  }, [shapePositions]);

  useEffect(() => {
    if (editorStage !== "canvas") return;
    setCanvasPlacementSelection("center");
    setIsCanvasPreviewOpen(false);
    setCanvasBottomTool("font-combinations");
    setShowCanvasDesignOverlay(true);
    setCanvasElementSearch("");
    setCanvasLayerSearch("");

    // Keep desktop at full scale and only run zoom-in animation on mobile.
    const isMobile = window.innerWidth < 640;
    if (!isMobile) {
      setInitialScale(1);
      setZoomScale(1);
      setZoomTranslate({ x: 0, y: 0 });
      return;
    }

    if (isMobile) {
      // Reset and trigger initial scale animation - start small and grow
      setInitialScale(0.5);
      setTimeout(() => {
        setInitialScale(1);
      }, 100);

      // Reset and trigger zoom to placement animation
      setZoomScale(1);
      setZoomTranslate({ x: 0, y: 0 });

      // Calculate zoom target based on selected placement position
      const shapePositions = PRODUCT_SHAPES[activeTab.productType].positions;
      const selectedPosition = shapePositions.find((p) => p.id === "center");
      const svgX = selectedPosition?.svgX ?? 400;
      const svgY = selectedPosition?.svgY ?? 350;

      // Calculate translate to center the target position
      // Center of viewBox is 400, 330
      const centerX = 400;
      const centerY = 330;
      const translateX = -(svgX - centerX) * 0.3;
      const translateY = -(svgY - centerY) * 0.3;

      // Zoom in slowly to the selected placement and stay there
      setTimeout(() => {
        setZoomScale(1.4);
        setZoomTranslate({ x: translateX, y: translateY });
      }, 300);
    }
  }, [editorStage, activeTab.productType]);

  // Update zoom when placement changes on mobile
  useEffect(() => {
    const isMobile = window.innerWidth < 640;
    if (!isMobile || !canvasPlacementSelection) return;

    const shapePositions = PRODUCT_SHAPES[activeTab.productType].positions;
    const selectedPosition = shapePositions.find((p) => p.id === canvasPlacementSelection);
    const svgX = selectedPosition?.svgX ?? 400;
    const svgY = selectedPosition?.svgY ?? 350;

    const centerX = 400;
    const centerY = 330;
    const translateX = -(svgX - centerX) * 0.3;
    const translateY = -(svgY - centerY) * 0.3;

    setZoomScale(1.4);
    setZoomTranslate({ x: translateX, y: translateY });
  }, [canvasPlacementSelection, activeTab.productType]);

  const handleEditorProductSelect = useCallback(
    (product: EditorProductOption) => {
      setSelectedEditorProductId(product.productId);
      setSelectedProductCategory(product.categorySlug);
      if (product.productType !== activeTab.productType) {
        switchActiveTabProductType(product.productType);
      }
      setIsProductPickerOpen(false);
      setProductSearch("");
    },
    [activeTab.productType, switchActiveTabProductType],
  );

  const recentlyUsedFonts = useMemo(() => {
    const uploadedFontItems: FontLibraryItem[] = uploadedFonts.map((font) => ({
      label: font.name,
      value: font.name,
      stack: getFontStack(font.name),
      category: "body",
      description: "Uploaded custom font",
      styles: ["normal"],
      weights: ["400", "500", "600", "700"],
    }));

    const lookup = new Map(
      [...FONT_LIBRARY, ...uploadedFontItems].map((font) => [font.value, font]),
    );

    return recentFontValues
      .map((value) => lookup.get(value))
      .filter((font): font is FontLibraryItem => Boolean(font));
  }, [recentFontValues, uploadedFonts]);

  const filteredUploadedFonts = useMemo(() => {
    const query = fontSearch.trim().toLowerCase();
    return uploadedFonts.filter((font) =>
      !query ? true : font.name.toLowerCase().includes(query),
    );
  }, [fontSearch, uploadedFonts]);

  const systemFontCards = useMemo(
    () =>
      systemFonts.map((font) => ({
        label: font.name,
        stack: getFontStack(font.name),
      })),
    [systemFonts],
  );

  const canvasTextStyleFonts = useMemo(() => {
    const query = fontSearch.trim().toLowerCase();
    const uploadedFontCards = uploadedFonts.map((font) => ({
      label: font.name,
      stack: getFontStack(font.name),
    }));

    const sourceFonts =
      canvasTextFontFilter === "downloaded"
        ? uploadedFontCards
        : [...uploadedFontCards, ...systemFontCards, ...CANVAS_NORMAL_FONT_STYLES];

    const seen = new Set<string>();
    const unique = sourceFonts.filter((font) => {
      const key = font.label.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    if (!query) return unique;

    return unique.filter((font) => font.label.toLowerCase().includes(query));
  }, [canvasTextFontFilter, fontSearch, systemFontCards, uploadedFonts]);

  const uploadedFontPreviewPrimaryText = useMemo(() => {
    const current = activeLayer?.text?.trim() || "";
    if (current) {
      return current.slice(0, 32);
    }
    return "Your Name";
  }, [activeLayer?.text]);

  const uploadedFontPreviewSecondaryText = useMemo(() => {
    const currentLayer = activeTab.layers[activeTab.activeLayerIndex];
    const secondaryLayer = activeTab.layers.find(
      (layer, index) =>
        index !== activeTab.activeLayerIndex &&
        !layer.hasOwnDesign &&
        layer.designPosition === currentLayer?.designPosition,
    );
    const secondary = secondaryLayer?.text?.trim() || "";
    if (secondary) {
      return secondary.slice(0, 32);
    }
    return "Custom Upload";
  }, [activeTab]);

  const fontPanelPreviewText = useMemo(() => {
    const current = activeLayer?.text?.trim() || "";
    if (current) {
      return current.slice(0, 28);
    }

    if (activeTab.productType === "knife-handle") return "Chef Signature";
    if (activeTab.productType === "mug-lid") return "Morning Brew";
    return "Family Kitchen";
  }, [activeLayer?.text, activeTab.productType]);

  const popularFonts = useMemo(() => {
    const query = fontSearch.trim().toLowerCase();
    const selected = POPULAR_FONT_VALUES
      .map((value) => FONT_LIBRARY.find((font) => font.value === value))
      .filter((font): font is FontLibraryItem => Boolean(font));
    return selected.filter((font) => {
      const searchMatch = !query || font.label.toLowerCase().includes(query);
      return searchMatch;
    });
  }, [fontSearch]);

  const filteredFontCombinations = useMemo(() => {
    const query = fontSearch.trim().toLowerCase();
    if (!query) return FONT_COMBINATIONS;

    return FONT_COMBINATIONS.filter((combo) => {
      const headlineText = getCombinationPreviewText(combo.headline, activeTab.productType);
      const sublineText = getCombinationPreviewText(combo.subline, activeTab.productType);
      const haystack = [
        combo.label,
        combo.vibe,
        combo.headline.font,
        combo.subline.font,
        headlineText,
        sublineText,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [activeTab.productType, fontSearch]);

  const usedFontsByPlacement = useMemo(() => {
    const byPlacement = new Map<DesignPosition, Set<string>>();

    activeTab.layers.forEach((layer) => {
      if (layer.hasOwnDesign || layer.text.trim().length === 0) {
        return;
      }

      const atPlacement = byPlacement.get(layer.designPosition) ?? new Set<string>();
      atPlacement.add(layer.font);
      byPlacement.set(layer.designPosition, atPlacement);
    });

    return byPlacement;
  }, [activeTab.layers]);

  const usedFontValues = useMemo(() => {
    const used = new Set<string>();
    usedFontsByPlacement.forEach((fontsAtPlacement) => {
      fontsAtPlacement.forEach((font) => used.add(font));
    });
    return used;
  }, [usedFontsByPlacement]);

  const isFontCombinationUsed = useCallback(
    (combo: FontCombination): boolean => {
      for (const fontsAtPlacement of usedFontsByPlacement.values()) {
        if (
          fontsAtPlacement.has(combo.headline.font) &&
          fontsAtPlacement.has(combo.subline.font)
        ) {
          return true;
        }
      }
      return false;
    },
    [usedFontsByPlacement],
  );

  const remoteElementPresets = useMemo(
    () =>
      designElements.map((element) => ({
        id: `element-${element.id}`,
        label: element.name,
        category: element.category,
        iconifyIcon: element.iconify_icon,
        value: element.name,
      })),
    [designElements],
  );

  const combinedElementPresets = useMemo(
    () => [...ELEMENT_PRESETS, ...remoteElementPresets],
    [remoteElementPresets],
  );

  const filteredElementPresets = useMemo(
    () =>
      combinedElementPresets.filter(
        (item) => item.category === selectedElementCategory,
      ),
    [combinedElementPresets, selectedElementCategory],
  );

  const filteredCanvasElementPresets = useMemo(() => {
    const query = canvasElementSearch.trim().toLowerCase();
    if (!query) return filteredElementPresets;
    return filteredElementPresets.filter((item) =>
      item.label.toLowerCase().includes(query),
    );
  }, [canvasElementSearch, filteredElementPresets]);

  const readyMadeTemplates = useMemo(
    () =>
      designTemplates.filter(
        (t) => t.template_kind === "kst-ready-made",
      ),
    [designTemplates],
  );

  const layerDisplayItems = useMemo(
    () =>
      [...activeTab.layers]
        .map((layer, layerIndex) => ({ layer, layerIndex }))
        .reverse()
        .map((item, displayIndex) => ({ ...item, displayIndex })),
    [activeTab.layers],
  );

  const filteredCanvasLayers = useMemo(() => {
    const query = canvasLayerSearch.trim().toLowerCase();
    if (!query) return layerDisplayItems;
    return layerDisplayItems.filter(({ layer, displayIndex }) => {
      const layerName = layer.name?.trim() || `Layer ${displayIndex + 1}`;
      return (
        layerName.toLowerCase().includes(query) ||
        layer.text.toLowerCase().includes(query)
      );
    });
  }, [canvasLayerSearch, layerDisplayItems]);

  const getLayerPreviewSummary = useCallback((layer: DesignLayer): string => {
    const text = layer.text.trim();
    if (text) return text;
    if (layer.hasOwnDesign && layer.designImagePreview) {
      return layer.designImageSource === "element" ? "Element" : "Image";
    }
    return "Empty layer";
  }, []);

  const openLayerContextMenu = useCallback(
    (event: React.MouseEvent, layerIndex: number) => {
      event.preventDefault();
      event.stopPropagation();
      updateActiveTab({ activeLayerIndex: layerIndex });
      setLayerContextMenu({
        x: event.clientX,
        y: event.clientY,
        layerIndex,
      });
    },
    [updateActiveTab],
  );

  const comboCardsGridClass = useMemo(
    () => (sidebarWidthStep <= 1 ? "grid-cols-1" : "grid-cols-2"),
    [sidebarWidthStep],
  );

  const activeCanvasToolIndex = useMemo(() => {
    const foundIndex = CANVAS_BOTTOM_TOOLS.findIndex(
      (tool) => tool.id === canvasBottomTool,
    );
    return foundIndex >= 0 ? foundIndex : 0;
  }, [canvasBottomTool]);

  const activeCanvasToolMeta = CANVAS_BOTTOM_TOOLS[activeCanvasToolIndex];

  const stepCanvasTool = useCallback((direction: -1 | 1) => {
    setCanvasBottomTool((prev) => {
      const currentIndex = CANVAS_BOTTOM_TOOLS.findIndex((tool) => tool.id === prev);
      const safeIndex = currentIndex >= 0 ? currentIndex : 0;
      const nextIndex =
        (safeIndex + direction + CANVAS_BOTTOM_TOOLS.length) % CANVAS_BOTTOM_TOOLS.length;
      const nextTool = CANVAS_BOTTOM_TOOLS[nextIndex].id;
      if (nextTool === "font-combinations") {
        setActiveTool("text");
      } else if (nextTool !== "placement") {
        setActiveTool(nextTool);
      }
      return nextTool;
    });
  }, []);

  const handleHorizontalWheelScroll = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      const el = event.currentTarget;
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

      event.preventDefault();
      el.scrollLeft += event.deltaY;
    },
    [],
  );

  const horizontalDragStateRef = useRef<{
    element: HTMLDivElement;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  } | null>(null);
  const suppressHorizontalClickRef = useRef(false);
  const suppressHorizontalClickTimeoutRef = useRef<number | null>(null);

  const handleHorizontalDragMove = useCallback((event: MouseEvent) => {
    const state = horizontalDragStateRef.current;
    if (!state) return;

    const deltaX = event.clientX - state.startX;
    if (!state.moved && Math.abs(deltaX) > 3) {
      state.moved = true;
      state.element.classList.add("cursor-grabbing");
      document.body.classList.add("select-none");
    }

    if (!state.moved) return;
    event.preventDefault();
    state.element.scrollLeft = state.startScrollLeft - deltaX;
  }, []);

  const stopHorizontalDrag = useCallback(() => {
    const state = horizontalDragStateRef.current;
    if (state?.moved) {
      suppressHorizontalClickRef.current = true;
      if (suppressHorizontalClickTimeoutRef.current !== null) {
        window.clearTimeout(suppressHorizontalClickTimeoutRef.current);
      }
      suppressHorizontalClickTimeoutRef.current = window.setTimeout(() => {
        suppressHorizontalClickRef.current = false;
        suppressHorizontalClickTimeoutRef.current = null;
      }, 0);
    }

    if (state?.element) {
      state.element.classList.remove("cursor-grabbing");
    }
    document.body.classList.remove("select-none");
    horizontalDragStateRef.current = null;
    document.removeEventListener("mousemove", handleHorizontalDragMove);
    document.removeEventListener("mouseup", stopHorizontalDrag);
  }, [handleHorizontalDragMove]);

  const handleHorizontalDragStart = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;

      const el = event.currentTarget;
      if (el.scrollWidth <= el.clientWidth) return;

      horizontalDragStateRef.current = {
        element: el,
        startX: event.clientX,
        startScrollLeft: el.scrollLeft,
        moved: false,
      };

      document.addEventListener("mousemove", handleHorizontalDragMove);
      document.addEventListener("mouseup", stopHorizontalDrag);
    },
    [handleHorizontalDragMove, stopHorizontalDrag],
  );

  const handleHorizontalDragClickCapture = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!suppressHorizontalClickRef.current) return;

      event.preventDefault();
      event.stopPropagation();
      suppressHorizontalClickRef.current = false;
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (suppressHorizontalClickTimeoutRef.current !== null) {
        window.clearTimeout(suppressHorizontalClickTimeoutRef.current);
      }
      document.removeEventListener("mousemove", handleHorizontalDragMove);
      document.removeEventListener("mouseup", stopHorizontalDrag);
      document.body.classList.remove("select-none");
    };
  }, [handleHorizontalDragMove, stopHorizontalDrag]);

  const updateActiveLayer = useCallback(
    (updates: Partial<DesignLayer>) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const layerIdx = tab.activeLayerIndex;
          const newLayers = tab.layers.map((layer, li) => {
            if (li !== layerIdx) return layer;
            if (layer.isLocked) return layer;
            return { ...layer, ...updates };
          });
          return { ...tab, layers: newLayers };
        }),
      );
    },
    [activeTabIndex],
  );

  const commitFontSizeInput = useCallback(() => {
    const parsed = Number(fontSizeInput);
    const next = Number.isFinite(parsed)
      ? Math.max(10, Math.min(64, Math.round(parsed)))
      : activeLayer.fontSize;
    updateActiveLayer({ fontSize: next });
    setFontSizeInput(String(next));
  }, [activeLayer.fontSize, fontSizeInput, updateActiveLayer]);

  useEffect(() => {
    setFontSizeInput(String(activeLayer.fontSize));
  }, [activeLayer.id, activeLayer.fontSize]);

  const getElementPresetForLayer = useCallback((layer: DesignLayer) => {
    const directPresetId = layer.elementPresetId?.trim();
    if (directPresetId) {
      const directMatch = ELEMENT_PRESETS.find(
        (preset) => preset.id === directPresetId && Boolean(preset.iconifyIcon),
      );
      if (directMatch) {
        return directMatch;
      }
    }

    const fileName = layer.designImageFile?.name?.trim() ?? "";
    if (fileName) {
      const inferredId = fileName.replace(/\.svg$/i, "");
      const fileMatch = ELEMENT_PRESETS.find(
        (preset) => preset.id === inferredId && Boolean(preset.iconifyIcon),
      );
      if (fileMatch) {
        return fileMatch;
      }
    }

    const normalizedName = layer.name?.trim().toLowerCase() ?? "";
    if (normalizedName) {
      const nameMatch = ELEMENT_PRESETS.find(
        (preset) =>
          preset.label.toLowerCase() === normalizedName && Boolean(preset.iconifyIcon),
      );
      if (nameMatch) {
        return nameMatch;
      }
    }

    return null;
  }, []);

  const updateLayerColor = useCallback(
    async (layerIndex: number, nextColor: string) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;

          const targetLayer = tab.layers[layerIndex];
          if (!targetLayer || targetLayer.isLocked) return tab;

          const nextLayers = tab.layers.map((layer, li) =>
            li === layerIndex ? { ...layer, textColor: nextColor } : layer,
          );

          return {
            ...tab,
            layers: nextLayers,
          };
        }),
      );

      const sourceLayer = activeTab.layers[layerIndex];
      if (
        !sourceLayer ||
        sourceLayer.isLocked ||
        !sourceLayer.hasOwnDesign ||
        sourceLayer.designImageSource !== "element"
      ) {
        return;
      }

      const preset = getElementPresetForLayer(sourceLayer);
      if (!preset?.iconifyIcon) {
        return;
      }

      try {
        const svgUrl = buildIconifySvgUrl(preset.iconifyIcon, nextColor);
        const response = await fetch(svgUrl);
        if (!response.ok) {
          throw new Error(`Icon request failed (${response.status})`);
        }

        const svgMarkup = await response.text();
        const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml" });
        const svgFile = new File([svgBlob], `${preset.id}.svg`, {
          type: "image/svg+xml",
        });
        const previewUrl = URL.createObjectURL(svgFile);

        setTabs((prev) =>
          prev.map((tab, i) => {
            if (i !== activeTabIndex) return tab;

            const targetLayer = tab.layers[layerIndex];
            if (
              !targetLayer ||
              targetLayer.isLocked ||
              targetLayer.designImageSource !== "element" ||
              targetLayer.textColor !== nextColor
            ) {
              return tab;
            }

            if (
              targetLayer.designImagePreview &&
              targetLayer.designImagePreview.startsWith("blob:")
            ) {
              URL.revokeObjectURL(targetLayer.designImagePreview);
            }

            const nextLayers = tab.layers.map((layer, li) =>
              li === layerIndex
                ? {
                    ...layer,
                    textColor: nextColor,
                    elementPresetId: preset.id,
                    designImageFile: svgFile,
                    designImagePreview: previewUrl,
                  }
                : layer,
            );

            return {
              ...tab,
              layers: nextLayers,
            };
          }),
        );
      } catch (error) {
        console.error("Failed to recolor element graphic", error);
        addToast("Could not update element color right now.", "error");
      }
    },
    [activeTab.layers, activeTabIndex, addToast, getElementPresetForLayer],
  );

  const handleActiveLayerColorChange = useCallback(
    (nextColor: string) => {
      void updateLayerColor(activeTab.activeLayerIndex, nextColor);
    },
    [activeTab.activeLayerIndex, updateLayerColor],
  );

  const handlePlacementControlColorChange = useCallback(
    (nextColor: string) => {
      void updateLayerColor(placementControlLayerIndex, nextColor);
    },
    [placementControlLayerIndex, updateLayerColor],
  );

  const setPlacementForActiveLayerGroup = useCallback(
    (position: PositionConfig) => {
      setCanvasPlacementSelection(position.id);

      setTabs((prev) =>
        prev.map((tab, tabIndex) => {
          if (tabIndex !== activeTabIndex) return tab;

          const existingTextLayerWithTextIndex = tab.layers.findIndex(
            (layer) =>
              !layer.hasOwnDesign &&
              layer.designPosition === position.id &&
              layer.text.trim().length > 0,
          );

          if (existingTextLayerWithTextIndex >= 0) {
            return {
              ...tab,
              activeLayerIndex: existingTextLayerWithTextIndex,
            };
          }

          const existingTextLayerIndex = tab.layers.findIndex(
            (layer) => !layer.hasOwnDesign && layer.designPosition === position.id,
          );

          if (existingTextLayerIndex >= 0) {
            return {
              ...tab,
              activeLayerIndex: existingTextLayerIndex,
            };
          }

          // Do not create a new layer just by clicking a placement zone.
          // New layers are created only when user provides content (text/image/element).
          return tab;
        }),
      );
    },
    [activeTabIndex],
  );

  const focusMobilePlacementPrimaryInput = useCallback(() => {
    if (typeof window === "undefined" || window.innerWidth >= 640) {
      return;
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        mobilePlacementPrimaryInputRef.current?.focus();
      });
    });
  }, []);

  const handleCanvasPlacementZoneSelect = useCallback(
    (positionId: DesignPosition) => {
      const position = shapePositions.find((item) => item.id === positionId);
      if (!position) return;

      setPlacementForActiveLayerGroup(position);

      if (typeof window !== "undefined" && window.innerWidth < 640) {
        setCanvasBottomTool("placement");
        focusMobilePlacementPrimaryInput();
      }
    },
    [focusMobilePlacementPrimaryInput, setPlacementForActiveLayerGroup, shapePositions],
  );

  const companionTextLayerIndex = useMemo(() => {
    const currentLayer = activeTab.layers[activeTab.activeLayerIndex];
    if (!currentLayer) return null;

    const candidates = activeTab.layers
      .map((layer, index) => ({ layer, index }))
      .filter(
        ({ layer, index }) =>
          index !== activeTab.activeLayerIndex &&
          !layer.hasOwnDesign &&
          layer.designPosition === currentLayer.designPosition,
      );

    if (candidates.length === 0) return null;

    if (currentLayer.textLineRole === "primary") {
      const secondary = candidates.find(
        ({ layer }) => layer.textLineRole === "secondary",
      );
      if (secondary) return secondary.index;
    }

    if (currentLayer.textLineRole === "secondary") {
      const primary = candidates.find(
        ({ layer }) => layer.textLineRole === "primary",
      );
      if (primary) return primary.index;
    }

    if (currentLayer.textPosition?.y === undefined || currentLayer.textPosition?.y === null) {
      return candidates[0].index;
    }

    const currentY = currentLayer.textPosition.y;
    return candidates.reduce((best, item) => {
      const bestY =
        activeTab.layers[best].textPosition?.y ?? Number.POSITIVE_INFINITY;
      const itemY = item.layer.textPosition?.y ?? Number.POSITIVE_INFINITY;
      return Math.abs(itemY - currentY) < Math.abs(bestY - currentY)
        ? item.index
        : best;
    }, candidates[0].index);
  }, [activeTab]);

  const companionTextLayer =
    companionTextLayerIndex !== null ? activeTab.layers[companionTextLayerIndex] : null;

  const hasTextInputValue = useMemo(
    () =>
      activeLayer.text.trim().length > 0 ||
      Boolean(companionTextLayer?.text.trim().length),
    [activeLayer.text, companionTextLayer?.text],
  );
  
  const setElementPlacementForActiveLayer = useCallback(
    (position: PositionConfig) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const layerIdx = tab.activeLayerIndex;
          const nextLayers = tab.layers.map((layer, li) => {
            if (li !== layerIdx) return layer;
            if (layer.isLocked) return layer;

            return {
              ...layer,
              designPosition: position.id,
              textPosition: null,
              designImageTransform: layer.hasOwnDesign
                ? getDefaultTransform(
                    tab.productType,
                    position.id,
                    tab.knifeOrientation,
                  )
                : layer.designImageTransform,
            };
          });

          return { ...tab, layers: nextLayers };
        }),
      );
    },
    [activeTabIndex],
  );

  const clearActiveLayerContent = useCallback(() => {
    setTabs((prev) =>
      prev.map((tab, i) => {
        if (i !== activeTabIndex) return tab;
        const layerIdx = tab.activeLayerIndex;
        const nextLayers = tab.layers.map((layer, li) => {
          if (li !== layerIdx) return layer;
          if (layer.isLocked) return layer;
          if (layer.designImagePreview) {
            URL.revokeObjectURL(layer.designImagePreview);
          }
          return {
            ...layer,
            text: "",
            textPosition: null,
            hasOwnDesign: false,
            designImageSource: null,
            elementPresetId: null,
            designImageFile: null,
            designImagePreview: null,
            designImageTransform: null,
          };
        });
        return { ...tab, layers: nextLayers };
      }),
    );
  }, [activeTabIndex]);

  const applyElementPreset = useCallback(
    async (preset: ElementPreset, dropPosition?: DesignPosition) => {
      if (preset.iconifyIcon) {
        try {
          const svgUrl = buildIconifySvgUrl(preset.iconifyIcon, activeLayer.textColor || "#ffffff");
          const response = await fetch(svgUrl);
          if (!response.ok) {
            throw new Error(`Icon request failed (${response.status})`);
          }

          const svgMarkup = await response.text();
          const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml" });
          const svgFile = new File([svgBlob], `${preset.id}.svg`, {
            type: "image/svg+xml",
          });
          const previewUrl = URL.createObjectURL(svgFile);

          setTabs((prev) =>
            prev.map((tab, i) => {
              if (i !== activeTabIndex) return tab;
              const newLayers = [...tab.layers];
              let layerIdx = tab.activeLayerIndex;
              const currentLayer = newLayers[layerIdx];

              if (!currentLayer) {
                const fallbackPosition =
                  (dropPosition ??
                    getProductPositions(tab.productType, tab.knifeOrientation)[0]?.id as
                    | DesignPosition
                    | undefined) ?? "center";
                newLayers.push(createNewLayer(fallbackPosition));
                layerIdx = newLayers.length - 1;
              } else {
                const shouldCreateLayer =
                  currentLayer.isLocked === true ||
                  currentLayer.hasOwnDesign ||
                  Boolean(currentLayer.designImagePreview) ||
                  currentLayer.text.trim().length > 0;

                if (shouldCreateLayer) {
                  newLayers.push(
                    createNewLayer(dropPosition ?? currentLayer.designPosition),
                  );
                  layerIdx = newLayers.length - 1;
                }
              }

              const targetLayer = newLayers[layerIdx];
              if (!targetLayer || targetLayer.isLocked) return tab;
              const targetPosition = dropPosition ?? targetLayer.designPosition;

              newLayers[layerIdx] = {
                ...targetLayer,
                name: preset.label,
                designPosition: targetPosition,
                textPosition: null,
                hasOwnDesign: true,
                designImageSource: "element" as const,
                elementPresetId: preset.id,
                designImageFile: svgFile,
                designImagePreview: previewUrl,
                designImageTransform: getDefaultTransform(
                  tab.productType,
                  targetPosition,
                  tab.knifeOrientation,
                ),
                curveAmount: preset.suggestedCurve ?? targetLayer.curveAmount,
              };

              return {
                ...tab,
                layers: newLayers,
                activeLayerIndex: layerIdx,
              };
            }),
          );

          addToast(`${preset.label} graphic added`, "success");
          setShowCanvasDesignOverlay(true);
          setActiveTool("elements");
          return;
        } catch (error) {
          console.error("Failed to load element graphic", error);
          addToast("Could not load this graphic element right now.", "error");
        }
      }

      if (preset.value) {
        updateActiveLayer({
          text: preset.value,
          hasOwnDesign: false,
          curveAmount: preset.suggestedCurve ?? activeLayer.curveAmount,
        });
        setActiveTool("text");
        setTextSidebarView("effects");
      }
    },
    [
      activeLayer.curveAmount,
      activeLayer.textColor,
      activeTabIndex,
      addToast,
      updateActiveLayer,
    ],
  );

  const applyReadyMadeTemplate = useCallback(
    (template: DesignTemplateResponse) => {
      const payload = template.design_payload as unknown as ReadyMadeDesignPayload | undefined;
      if (
        !payload ||
        !payload.background_url ||
        !Array.isArray(payload.editable_fields) ||
        payload.editable_fields.length === 0
      ) {
        addToast("This ready-made design has no editable content.", "info");
        return;
      }

      const initialValues: ReadyMadeFieldValue[] = payload.editable_fields.map((f) => ({
        id: f.id,
        value: "",
      }));

      const blobUrl = renderReadyMadeBlobUrl(payload, initialValues);

      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const newLayers = [...tab.layers];
          let layerIdx = tab.activeLayerIndex;
          const currentLayer = newLayers[layerIdx];

          if (!currentLayer) {
            const fallbackPosition =
              (getProductPositions(tab.productType, tab.knifeOrientation)[0]?.id as
                | DesignPosition
                | undefined) ?? "center";
            newLayers.push(createNewLayer(fallbackPosition));
            layerIdx = newLayers.length - 1;
          } else {
            const shouldCreateLayer =
              currentLayer.isLocked === true ||
              currentLayer.hasOwnDesign ||
              Boolean(currentLayer.designImagePreview) ||
              currentLayer.text.trim().length > 0;

            if (shouldCreateLayer) {
              newLayers.push(createNewLayer(currentLayer.designPosition));
              layerIdx = newLayers.length - 1;
            }
          }

          const targetLayer = newLayers[layerIdx];
          if (!targetLayer || targetLayer.isLocked) return tab;

          newLayers[layerIdx] = {
            ...targetLayer,
            name: template.name,
            hasOwnDesign: true,
            designImageSource: "element" as const,
            elementPresetId: `ready-made-${template.id}`,
            designImageFile: null,
            designImagePreview: blobUrl,
            designImageTransform: getDefaultTransform(
              tab.productType,
              targetLayer.designPosition,
              tab.knifeOrientation,
            ),
            readyMadeTemplateId: template.id,
            readyMadePayload: payload,
            readyMadeValues: initialValues,
          };

          return {
            ...tab,
            layers: newLayers,
            activeLayerIndex: layerIdx,
          };
        }),
      );

      addToast(`"${template.name}" added — edit text in the panel below`, "success");
      setShowCanvasDesignOverlay(true);
      setActiveTool("elements");
    },
    [activeTabIndex, addToast],
  );

  const updateReadyMadeFieldValue = useCallback(
    (fieldId: string, newValue: string) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const layer = tab.layers[tab.activeLayerIndex];
          if (!layer?.readyMadePayload || !layer.readyMadeValues) return tab;

          const nextValues = layer.readyMadeValues.map((v) =>
            v.id === fieldId ? { ...v, value: newValue } : v,
          );

          const newBlobUrl = renderReadyMadeBlobUrl(
            layer.readyMadePayload,
            nextValues,
            layer.designImagePreview,
          );

          const newLayers = [...tab.layers];
          newLayers[tab.activeLayerIndex] = {
            ...layer,
            readyMadeValues: nextValues,
            designImagePreview: newBlobUrl,
          };
          return { ...tab, layers: newLayers };
        }),
      );
    },
    [activeTabIndex],
  );

  const handleElementPresetDragStart = useCallback(
    (event: React.DragEvent<HTMLButtonElement>, preset: ElementPreset) => {
      if (activeLayerLocked) {
        event.preventDefault();
        return;
      }
      event.dataTransfer.effectAllowed = "copy";
      event.dataTransfer.setData(ELEMENT_PRESET_DRAG_MIME, preset.id);
      event.dataTransfer.setData("text/plain", preset.label);
      setShowCanvasDesignOverlay(true);
    },
    [activeLayerLocked],
  );

  const handleElementPresetDrop = useCallback(
    (presetId: string, dropPosition: DesignPosition | null) => {
      const preset = ELEMENT_PRESETS.find((item) => item.id === presetId);
      if (!preset) return;

      if (dropPosition) {
        setCanvasPlacementSelection(dropPosition);
      }

      void applyElementPreset(preset, dropPosition ?? undefined);
    },
    [applyElementPreset],
  );

  const updateLayerText = useCallback(
    (layerIndex: number, text: string) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          return {
            ...tab,
            layers: tab.layers.map((layer, li) =>
              li === layerIndex
                ? layer.isLocked
                  ? layer
                  : { ...layer, text }
                : layer,
            ),
          };
        }),
      );
    },
    [activeTabIndex],
  );

  const handlePlacementInputChange = useCallback(
    (value: string) => {
      if (canvasPlacementSelection === null) return;

      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;

          const {
            primaryIndex: placementPrimaryIndex,
            secondaryIndex: placementSecondaryIndex,
          } = getPlacementTextLayerIndexes(tab.layers, canvasPlacementSelection);

          const existingLayerIndex = placementPrimaryIndex ?? -1;

          if (existingLayerIndex >= 0) {
            const existingLayer = tab.layers[existingLayerIndex];
            if (existingLayer.isLocked) return tab;

            const updatedLayers = tab.layers.map((layer, idx) =>
              idx === existingLayerIndex
                ? { ...layer, text: value, textLineRole: "primary" as const }
                : layer,
            );

            const nextLayers = applyPlacementTextLineRoles(
              updatedLayers,
              canvasPlacementSelection,
              existingLayerIndex,
              placementSecondaryIndex,
            );

            return {
              ...tab,
              layers: nextLayers,
              activeLayerIndex: existingLayerIndex,
            };
          }

          const styleSource = tab.layers.find(
            (layer) => !layer.hasOwnDesign && !layer.isLocked,
          );
          const baseLayer = createNewLayer(canvasPlacementSelection);
          const nextLayer: DesignLayer = {
            ...baseLayer,
            text: value,
            textLineRole: "primary" as const,
            ...(styleSource
              ? {
                  font: styleSource.font,
                  fontSize: styleSource.fontSize,
                  fontStyle: styleSource.fontStyle,
                  fontWeight: styleSource.fontWeight,
                  textDecoration: styleSource.textDecoration,
                  textAlign: styleSource.textAlign,
                  textColor: styleSource.textColor,
                  textEffect: styleSource.textEffect,
                  outlineWidth: styleSource.outlineWidth,
                  shadowDepth: styleSource.shadowDepth,
                  shadowBlur: styleSource.shadowBlur,
                  engravingStyle: styleSource.engravingStyle,
                  curveAmount: styleSource.curveAmount,
                  letterSpacing: styleSource.letterSpacing,
                  premadeFont: styleSource.premadeFont,
                }
              : {}),
          };

          const nextLayers = applyPlacementTextLineRoles(
            [...tab.layers, nextLayer],
            canvasPlacementSelection,
            tab.layers.length,
            null,
          );
          return {
            ...tab,
            layers: nextLayers,
            activeLayerIndex: nextLayers.length - 1,
          };
        }),
      );
    },
    [activeTabIndex, canvasPlacementSelection],
  );

  const handlePlacementSecondaryInputChange = useCallback(
    (value: string) => {
      if (canvasPlacementSelection === null) return;

      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;

          const textLayersAtPlacement = tab.layers
            .map((layer, index) => ({ layer, index }))
            .filter(
              ({ layer }) =>
                !layer.hasOwnDesign && layer.designPosition === canvasPlacementSelection,
            );

          const { primaryIndex, secondaryIndex } = getPlacementTextLayerIndexes(
            tab.layers,
            canvasPlacementSelection,
          );

          const primaryLayerIndex = primaryIndex ?? -1;

          if (primaryLayerIndex < 0) {
            const styleSource = tab.layers.find(
              (layer) => !layer.hasOwnDesign && !layer.isLocked,
            );
            const primaryLayer: DesignLayer = {
              ...createNewLayer(canvasPlacementSelection),
              textLineRole: "primary" as const,
              ...(styleSource
                ? {
                    font: styleSource.font,
                    fontSize: styleSource.fontSize,
                    fontStyle: styleSource.fontStyle,
                    fontWeight: styleSource.fontWeight,
                    textDecoration: styleSource.textDecoration,
                    textAlign: styleSource.textAlign,
                    textColor: styleSource.textColor,
                    textEffect: styleSource.textEffect,
                    outlineWidth: styleSource.outlineWidth,
                    shadowDepth: styleSource.shadowDepth,
                    shadowBlur: styleSource.shadowBlur,
                    engravingStyle: styleSource.engravingStyle,
                    curveAmount: styleSource.curveAmount,
                    letterSpacing: styleSource.letterSpacing,
                    premadeFont: styleSource.premadeFont,
                  }
                : {}),
            };

            const secondaryLayer: DesignLayer = {
              ...createNewLayer(canvasPlacementSelection),
              text: value,
              textLineRole: "secondary" as const,
              ...(styleSource
                ? {
                    font: styleSource.font,
                    fontSize: styleSource.fontSize,
                    fontStyle: styleSource.fontStyle,
                    fontWeight: styleSource.fontWeight,
                    textDecoration: styleSource.textDecoration,
                    textAlign: styleSource.textAlign,
                    textColor: styleSource.textColor,
                    textEffect: styleSource.textEffect,
                    outlineWidth: styleSource.outlineWidth,
                    shadowDepth: styleSource.shadowDepth,
                    shadowBlur: styleSource.shadowBlur,
                    engravingStyle: styleSource.engravingStyle,
                    curveAmount: styleSource.curveAmount,
                    letterSpacing: styleSource.letterSpacing,
                    premadeFont: styleSource.premadeFont,
                  }
                : {}),
              textPosition: null,
            };

            const nextLayers = applyPlacementTextLineRoles(
              [...tab.layers, primaryLayer, secondaryLayer],
              canvasPlacementSelection,
              tab.layers.length,
              tab.layers.length + 1,
            );
            return {
              ...tab,
              layers: nextLayers,
              activeLayerIndex: nextLayers.length - 1,
            };
          }

          const secondaryLayerIndex =
            secondaryIndex ??
            textLayersAtPlacement.find(({ index }) => index !== primaryLayerIndex)?.index;

          if (typeof secondaryLayerIndex === "number") {
            const secondaryLayer = tab.layers[secondaryLayerIndex];
            if (!secondaryLayer || secondaryLayer.isLocked) return tab;

            const updatedLayers = tab.layers.map((layer, idx) =>
              idx === secondaryLayerIndex
                ? {
                    ...layer,
                    text: value,
                    textPosition: null,
                    textLineRole: "secondary" as const,
                  }
                : layer,
            );

            const nextLayers = applyPlacementTextLineRoles(
              updatedLayers,
              canvasPlacementSelection,
              primaryLayerIndex,
              secondaryLayerIndex,
            );

            return {
              ...tab,
              layers: nextLayers,
              activeLayerIndex: secondaryLayerIndex,
            };
          }

          const primaryLayer = tab.layers[primaryLayerIndex];
          if (!primaryLayer) return tab;

          const nextLayer: DesignLayer = {
            ...createNewLayer(canvasPlacementSelection),
            text: value,
            textLineRole: "secondary" as const,
            font: primaryLayer.font,
            fontSize: primaryLayer.fontSize,
            fontStyle: primaryLayer.fontStyle,
            fontWeight: primaryLayer.fontWeight,
            textDecoration: primaryLayer.textDecoration,
            textAlign: primaryLayer.textAlign,
            textColor: primaryLayer.textColor,
            textEffect: primaryLayer.textEffect,
            outlineWidth: primaryLayer.outlineWidth,
            shadowDepth: primaryLayer.shadowDepth,
            shadowBlur: primaryLayer.shadowBlur,
            engravingStyle: primaryLayer.engravingStyle,
            curveAmount: primaryLayer.curveAmount,
            letterSpacing: primaryLayer.letterSpacing,
            premadeFont: primaryLayer.premadeFont,
            textPosition: null,
          };

          const nextLayers = applyPlacementTextLineRoles(
            [...tab.layers, nextLayer],
            canvasPlacementSelection,
            primaryLayerIndex,
            tab.layers.length,
          );

          return {
            ...tab,
            layers: nextLayers,
            activeLayerIndex: nextLayers.length - 1,
          };
        }),
      );
    },
    [activeTabIndex, canvasPlacementSelection],
  );

  const handlePlacementSecondaryInputRemove = useCallback(() => {
    if (placementSecondaryInputLayerIndex === null) return;

    setTabs((prev) =>
      prev.map((tab, i) => {
        if (i !== activeTabIndex) return tab;

        const secondaryLayer = tab.layers[placementSecondaryInputLayerIndex];
        if (!secondaryLayer || secondaryLayer.isLocked) return tab;
        if (tab.layers.length <= 1) return tab;

        const nextLayers = tab.layers.filter(
          (_, index) => index !== placementSecondaryInputLayerIndex,
        );

        const normalizedLayers =
          canvasPlacementSelection !== null
            ? (() => {
                const { primaryIndex } = getPlacementTextLayerIndexes(
                  nextLayers,
                  canvasPlacementSelection,
                );
                return applyPlacementTextLineRoles(
                  nextLayers,
                  canvasPlacementSelection,
                  primaryIndex,
                  null,
                );
              })()
            : nextLayers;

        let nextActiveLayerIndex = tab.activeLayerIndex;
        if (tab.activeLayerIndex === placementSecondaryInputLayerIndex) {
          const primaryAtSelectionIndex =
            canvasPlacementSelection !== null
              ? (getPlacementTextLayerIndexes(
                  normalizedLayers,
                  canvasPlacementSelection,
                ).primaryIndex ?? -1)
              : -1;
          nextActiveLayerIndex =
            primaryAtSelectionIndex >= 0
              ? primaryAtSelectionIndex
              : Math.max(0, Math.min(tab.activeLayerIndex, normalizedLayers.length - 1));
        } else if (placementSecondaryInputLayerIndex < tab.activeLayerIndex) {
          nextActiveLayerIndex -= 1;
        }

        return {
          ...tab,
          layers: normalizedLayers,
          activeLayerIndex: Math.max(
            0,
            Math.min(nextActiveLayerIndex, normalizedLayers.length - 1),
          ),
        };
      }),
    );
  }, [
    activeTabIndex,
    canvasPlacementSelection,
    placementSecondaryInputLayerIndex,
  ]);

  const focusOrCreateCompanionLine = useCallback(() => {
    if (companionTextLayerIndex !== null) {
      requestAnimationFrame(() => secondaryTextInputRef.current?.focus());
      return;
    }

    let created = false;
    setTabs((prev) =>
      prev.map((tab, i) => {
        if (i !== activeTabIndex) return tab;

        const currentLayer = tab.layers[tab.activeLayerIndex] ?? tab.layers[0];
        if (!currentLayer) return tab;

        const alreadyHasCompanion = tab.layers.some(
          (layer, li) =>
            li !== tab.activeLayerIndex &&
            !layer.hasOwnDesign &&
            layer.designPosition === currentLayer.designPosition,
        );
        if (alreadyHasCompanion) return tab;

        const companionRole: TextLineRole =
          currentLayer.textLineRole === "primary" ? "secondary" : "primary";

        const newLayer: DesignLayer = {
          ...createNewLayer(currentLayer.designPosition),
          text: "",
          textLineRole: companionRole,
          font: currentLayer.font,
          fontStyle: currentLayer.fontStyle,
          fontWeight: currentLayer.fontWeight,
          textAlign: currentLayer.textAlign,
          textColor: currentLayer.textColor,
          textEffect: currentLayer.textEffect,
          letterSpacing: currentLayer.letterSpacing,
          textPosition: null,
        };

        created = true;
        const nextLayers = applyPlacementTextLineRoles(
          [...tab.layers, newLayer],
          currentLayer.designPosition,
          currentLayer.textLineRole === "primary"
            ? tab.activeLayerIndex
            : tab.layers.length,
          currentLayer.textLineRole === "primary"
            ? tab.layers.length
            : tab.activeLayerIndex,
        );

        return {
          ...tab,
          layers: nextLayers,
        };
      }),
    );

    if (created) {
      requestAnimationFrame(() => secondaryTextInputRef.current?.focus());
    }
  }, [activeTabIndex, companionTextLayerIndex]);

  const handlePlacementInputSubmit = useCallback(() => {
    if (canvasPlacementSelection === null) return;

    const { primaryIndex } = getPlacementTextLayerIndexes(
      activeTab.layers,
      canvasPlacementSelection,
    );
    const targetLayerIndex = primaryIndex ?? -1;

    if (targetLayerIndex >= 0 && targetLayerIndex !== activeTab.activeLayerIndex) {
      updateActiveTab({ activeLayerIndex: targetLayerIndex });
      requestAnimationFrame(() => {
        focusOrCreateCompanionLine();
      });
      return;
    }

    focusOrCreateCompanionLine();
  }, [
    activeTab.activeLayerIndex,
    activeTab.layers,
    canvasPlacementSelection,
    focusOrCreateCompanionLine,
    updateActiveTab,
  ]);

  const applyFontChoice = useCallback(
    (fontValue: string) => {
      const font = FONT_LIBRARY.find((item) => item.value === fontValue);

      setRecentFontValues((prev) => {
        const next = [fontValue, ...prev.filter((value) => value !== fontValue)];
        return next.slice(0, 3);
      });

      if (!font) {
        updateActiveLayer({ font: fontValue });
        return;
      }

      const nextStyle = font.styles.includes(activeLayer.fontStyle)
        ? activeLayer.fontStyle
        : "normal";
      const nextWeight = font.weights.includes(activeLayer.fontWeight)
        ? activeLayer.fontWeight
        : font.weights[0];

      updateActiveLayer({
        font: fontValue,
        fontStyle: nextStyle,
        fontWeight: nextWeight,
      });
    },
    [activeLayer.fontStyle, activeLayer.fontWeight, updateActiveLayer],
  );

  const registerUploadedFont = useCallback(async (name: string, source: string) => {
    if (typeof FontFace === "undefined" || !source) {
      return false;
    }

    try {
      const fontFace = new FontFace(name, `url(${source})`);
      await fontFace.load();
      document.fonts.add(fontFace);
      return true;
    } catch (error) {
      console.warn(`Failed to register uploaded font ${name}`, error);
      return false;
    }
  }, []);

  // Fetch system fonts from backend and register them via FontFace API
  useEffect(() => {
    let mounted = true;

    const loadSystemFonts = async () => {
      try {
        const fonts = await apiService.systemFonts.list({ include_data: 1 });
        if (!mounted) return;

        for (const font of fonts) {
          if (font.font_data) {
            try {
              const fontFace = new FontFace(font.name, `url(${font.font_data})`);
              await fontFace.load();
              document.fonts.add(fontFace);
            } catch (err) {
              console.warn(`Failed to register system font "${font.name}"`, err);
            }
          }
        }

        if (mounted) {
          setSystemFonts(fonts);
        }
      } catch (error) {
        console.warn("Failed to load system fonts", error);
      }
    };

    void loadSystemFonts();

    return () => {
      mounted = false;
    };
  }, []);

  const normalizeUploadedFonts = useCallback((raw: unknown): UploadedFontItem[] => {
    if (!Array.isArray(raw)) return [];

    const normalized: UploadedFontItem[] = [];
    const seen = new Set<string>();

    for (const item of raw) {
      if (!item || typeof item !== "object") continue;

      const name =
        typeof (item as { name?: unknown }).name === "string"
          ? (item as { name: string }).name.trim()
          : "";
      const source =
        typeof (item as { source?: unknown }).source === "string"
          ? (item as { source: string }).source.trim()
          : "";

      if (!name || !source) continue;

      const key = `${name.toLowerCase()}::${source}`;
      if (seen.has(key)) continue;
      seen.add(key);
      normalized.push({ name: name.slice(0, 64), source });

      if (normalized.length >= 20) {
        break;
      }
    }

    return normalized;
  }, []);

  useEffect(() => {
    let mounted = true;

    const restoreFromAccountCache = async (): Promise<UploadedFontItem[]> => {
      if (!uploadedFontsStorageKey) {
        return [];
      }

      try {
        const raw = window.localStorage.getItem(uploadedFontsStorageKey);
        if (!raw) return [];

        const cached = normalizeUploadedFonts(JSON.parse(raw));
        for (const item of cached) {
          await registerUploadedFont(item.name, item.source);
        }
        return cached;
      } catch (error) {
        console.warn("Failed to restore uploaded fonts from local cache", error);
        return [];
      }
    };

    const restoreUploadedFonts = async () => {
      if (!user) {
        setUploadedFonts([]);
        setHasHydratedAccountFonts(true);
        return;
      }

      setHasHydratedAccountFonts(false);
      setUploadedFonts([]);

      const cached = await restoreFromAccountCache();
      if (mounted && cached.length > 0) {
        setUploadedFonts(cached);
      }

      try {
        const profile = (await apiService.getUserProfile()) as {
          uploaded_fonts?: unknown;
        };

        const restoredFromProfile = normalizeUploadedFonts(profile?.uploaded_fonts);
        const restored = restoredFromProfile.length > 0 ? restoredFromProfile : cached;
        for (const item of restored) {
          await registerUploadedFont(item.name, item.source);
        }

        if (mounted) {
          setUploadedFonts(restored);
          setHasHydratedAccountFonts(true);
        }
      } catch (error) {
        console.warn("Failed to restore account uploaded fonts", error);
        if (mounted) {
          setUploadedFonts(cached);
          setHasHydratedAccountFonts(true);
        }
      }
    };

    void restoreUploadedFonts();

    return () => {
      mounted = false;
    };
  }, [normalizeUploadedFonts, registerUploadedFont, uploadedFontsStorageKey, user]);

  useEffect(() => {
    if (!uploadedFontsStorageKey || !hasHydratedAccountFonts) {
      return;
    }

    try {
      window.localStorage.setItem(uploadedFontsStorageKey, JSON.stringify(uploadedFonts));
    } catch (error) {
      console.warn("Failed to persist uploaded fonts locally", error);
    }
  }, [hasHydratedAccountFonts, uploadedFonts, uploadedFontsStorageKey]);

  // Load uploaded images from localStorage and account profile
  useEffect(() => {
    if (!uploadedImagesStorageKey) return;
    let mounted = true;

    try {
      const raw = window.localStorage.getItem(uploadedImagesStorageKey);
      if (raw) {
        const cached = JSON.parse(raw);
        setUploadedImages(cached);
      }
    } catch (error) {
      console.warn("Failed to restore uploaded images from local cache", error);
    }

    if (user) {
      void apiService
        .getUserProfile()
        .then((profile) => {
          if (!mounted) return;
          const remote = (profile as { uploaded_images?: unknown })?.uploaded_images;
          if (Array.isArray(remote) && remote.length > 0) {
            const valid = remote.filter(
              (item): item is { id: string; name: string; source: string } =>
                Boolean(item) &&
                typeof item === "object" &&
                typeof (item as Record<string, unknown>).source === "string",
            );
            if (valid.length > 0) {
              setUploadedImages(valid);
            }
          }
        })
        .catch((error) => {
          console.warn("Failed to restore account uploaded images", error);
        });
    }

    return () => {
      mounted = false;
    };
  }, [uploadedImagesStorageKey, user]);

  // Save uploaded images to localStorage when they change
  useEffect(() => {
    if (!uploadedImagesStorageKey) return;

    try {
      window.localStorage.setItem(uploadedImagesStorageKey, JSON.stringify(uploadedImages));
    } catch (error) {
      console.warn("Failed to persist uploaded images locally", error);
    }
  }, [uploadedImages, uploadedImagesStorageKey]);

  // Sync uploaded images to user account
  useEffect(() => {
    if (!user) return;

    const timeout = window.setTimeout(() => {
      void apiService
        .updateUserProfile({ uploaded_images: uploadedImages })
        .catch((error) => {
          console.warn("Failed to sync uploaded images to account", error);
        });
    }, 500);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [uploadedImages, user]);

  useEffect(() => {
    if (!user || !hasHydratedAccountFonts) {
      return;
    }

    const timeout = window.setTimeout(() => {
      void apiService
        .updateUserProfile({ uploaded_fonts: uploadedFonts })
        .catch((error) => {
          console.warn("Failed to sync uploaded fonts to account", error);
        });
    }, 350);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [hasHydratedAccountFonts, uploadedFonts, user]);

  const handleUploadFont = useCallback(
    async (file: File | null) => {
      if (!file) return;

      if (!user) {
        addToast("Log in to save uploaded fonts to your account.", "info");
        return;
      }

      const lowerName = file.name.toLowerCase();
      const isAllowed =
        lowerName.endsWith(".ttf") ||
        lowerName.endsWith(".otf") ||
        lowerName.endsWith(".woff") ||
        lowerName.endsWith(".woff2");

      if (!isAllowed) {
        addToast("Upload a valid font file (.ttf, .otf, .woff, .woff2).", "error");
        return;
      }

      if (file.size > 2 * 1024 * 1024) {
        addToast("Font file must be 2MB or smaller.", "error");
        return;
      }

      try {
        const source = await fileToDataUrl(file);
        const rawName = file.name.replace(/\.[^.]+$/, "").trim() || "Custom Font";
        const sanitized = rawName.replace(/\s+/g, " ").slice(0, 42);

        const existingNames = new Set([
          ...FONT_LIBRARY.map((font) => font.value.toLowerCase()),
          ...uploadedFonts.map((font) => font.name.toLowerCase()),
        ]);

        let nextName = sanitized;
        let suffix = 2;
        while (existingNames.has(nextName.toLowerCase())) {
          nextName = `${sanitized} ${suffix}`;
          suffix += 1;
        }

        const loaded = await registerUploadedFont(nextName, source);
        if (!loaded) {
          addToast("Could not load this font file.", "error");
          return;
        }

        const nextFonts = [...uploadedFonts, { name: nextName, source }];
        setUploadedFonts(nextFonts);
        void apiService.updateUserProfile({ uploaded_fonts: nextFonts }).catch((error) => {
          console.warn("Failed to immediately save uploaded font", error);
        });
        applyFontChoice(nextName);
        addToast(`Uploaded font "${nextName}"`, "success");
      } catch (error) {
        console.error("Failed to upload custom font", error);
        addToast("Could not upload this font file.", "error");
      } finally {
        if (fontUploadInputRef.current) {
          fontUploadInputRef.current.value = "";
        }
      }
    },
    [addToast, applyFontChoice, registerUploadedFont, uploadedFonts, user],
  );

  const buildEditorDraftState = useCallback(async (): Promise<EditorDraftState> => {
    const serializedTabs: EditorDraftTab[] = await Promise.all(
      tabs.map(async (tab) => {
        const serializedLayers: EditorDraftLayer[] = await Promise.all(
          tab.layers.map(async (layer) => {
            let preview = layer.designImagePreview;
            if (
              layer.designImageFile &&
              layer.designImagePreview &&
              layer.designImagePreview.startsWith("blob:")
            ) {
              try {
                preview = await fileToDataUrl(layer.designImageFile);
              } catch {
                preview = layer.designImagePreview;
              }
            }

            return {
              name: layer.name,
              isLocked: layer.isLocked,
              isVisible: layer.isVisible,
              text: layer.text,
              font: layer.font,
              fontSize: layer.fontSize,
              fontStyle: layer.fontStyle,
              fontWeight: layer.fontWeight,
              textDecoration: layer.textDecoration,
              textAlign: layer.textAlign,
              textColor: layer.textColor,
              textEffect: layer.textEffect,
              outlineWidth: layer.outlineWidth,
              shadowDepth: layer.shadowDepth,
              shadowBlur: layer.shadowBlur,
              engravingStyle: layer.engravingStyle,
              curveAmount: layer.curveAmount,
              letterSpacing: layer.letterSpacing,
              designPosition: layer.designPosition,
              textPosition: layer.textPosition,
              hasOwnDesign: layer.hasOwnDesign,
              designImageSource: layer.designImageSource ?? null,
              elementPresetId: layer.elementPresetId ?? null,
              designImagePreview: preview,
              designImageTransform: layer.designImageTransform,
              premadeFont: layer.premadeFont,
              readyMadeTemplateId: layer.readyMadeTemplateId ?? null,
              readyMadePayload: layer.readyMadePayload ?? null,
              readyMadeValues: layer.readyMadeValues ?? null,
            };
          }),
        );

        return {
          label: tab.label,
          productType: tab.productType,
          knifeOrientation: tab.knifeOrientation,
          activeLayerIndex: tab.activeLayerIndex,
          layers: serializedLayers,
        };
      }),
    );

    return {
      version: 1,
      tabs: serializedTabs,
      activeTabIndex,
      selectedEditorProductId,
      selectedProductCategory,
      previewMode,
      activeTool,
      textSidebarView,
      sidebarWidthStep,
      quantity,
      fontSearch,
      recentFontValues,
    };
  }, [
    activeTabIndex,
    activeTool,
    fontSearch,
    previewMode,
    quantity,
    recentFontValues,
    selectedEditorProductId,
    selectedProductCategory,
    sidebarWidthStep,
    tabs,
    textSidebarView,
  ]);

  useEffect(() => {
    if (authLoading || designId || hasHydratedLocalDraftRef.current) {
      return;
    }

    if (!ENABLE_EDITOR_LOCAL_DRAFT_RESTORE) {
      hasHydratedLocalDraftRef.current = true;
      return;
    }

    try {
      const raw = window.localStorage.getItem(draftStorageKey);
      if (!raw) {
        hasHydratedLocalDraftRef.current = true;
        return;
      }

      const parsed = JSON.parse(raw) as EditorDraftState;
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tabs) || parsed.tabs.length === 0) {
        hasHydratedLocalDraftRef.current = true;
        return;
      }

      const hydratedTabs: DesignTab[] = parsed.tabs.map((tab, tabIndex) => ({
        id: crypto.randomUUID(),
        label: tab.label || `Design ${tabIndex + 1}`,
        productType: tab.productType,
        knifeOrientation:
          tab.productType === "knife-handle"
            ? (tab.knifeOrientation || "horizontal")
            : "vertical",
        activeLayerIndex:
          typeof tab.activeLayerIndex === "number" ? Math.max(tab.activeLayerIndex, 0) : 0,
        layers:
          tab.layers.length > 0
            ? tab.layers.map((layer, layerIndex) => {
                const fallbackName = `draft-layer-${tabIndex + 1}-${layerIndex + 1}.png`;
                const reconstructedFile =
                  layer.designImagePreview && layer.designImagePreview.startsWith("data:")
                    ? dataUrlToFile(layer.designImagePreview, fallbackName)
                    : null;

                return {
                  id: crypto.randomUUID(),
                  name: layer.name || `Layer ${layerIndex + 1}`,
                  isLocked: layer.isLocked === true,
                  isVisible: layer.isVisible !== false,
                  text: layer.text,
                  font: layer.font,
                  fontSize: layer.fontSize,
                  fontStyle: layer.fontStyle,
                  fontWeight: layer.fontWeight,
                  textDecoration: layer.textDecoration,
                  textAlign: layer.textAlign,
                  textColor: layer.textColor,
                  textEffect: layer.textEffect,
                  outlineWidth: layer.outlineWidth ?? 1,
                  shadowDepth: layer.shadowDepth ?? 2,
                  shadowBlur: layer.shadowBlur ?? 1.8,
                  engravingStyle: layer.engravingStyle ?? "soft",
                  curveAmount: layer.curveAmount ?? 0,
                  letterSpacing: layer.letterSpacing,
                  designPosition: layer.designPosition,
                  textPosition: layer.textPosition,
                  hasOwnDesign: layer.hasOwnDesign,
                  designImageSource: layer.designImageSource ?? null,
                  elementPresetId: layer.elementPresetId ?? null,
                  designImageFile: reconstructedFile,
                  designImagePreview: reconstructedFile
                    ? URL.createObjectURL(reconstructedFile)
                    : layer.designImagePreview,
                  designImageTransform: layer.designImageTransform,
                  premadeFont: layer.premadeFont,
                  readyMadeTemplateId: layer.readyMadeTemplateId ?? null,
                  readyMadePayload: layer.readyMadePayload ?? null,
                  readyMadeValues: layer.readyMadeValues ?? null,
                } satisfies DesignLayer;
              })
            : [createNewLayer()],
      }));

      setTabs(hydratedTabs);
      setActiveTabIndex(Math.min(Math.max(parsed.activeTabIndex ?? 0, 0), hydratedTabs.length - 1));
      setSelectedEditorProductId(parsed.selectedEditorProductId ?? null);
      setSelectedProductCategory(parsed.selectedProductCategory || selectedProductCategory);
      setPreviewMode(parsed.previewMode || "flat");
      setActiveTool(parsed.activeTool || "text");
      setTextSidebarView(parsed.textSidebarView || "default");
      setSidebarWidthStep(
        Math.max(0, Math.min(SIDEBAR_WIDTH_CLASSES.length - 1, parsed.sidebarWidthStep || 0)),
      );
      setQuantity(Math.max(1, parsed.quantity || 1));
      setFontSearch(parsed.fontSearch || "");
      setRecentFontValues(
        Array.isArray(parsed.recentFontValues)
          ? parsed.recentFontValues.slice(0, 3)
          : [],
      );
      hasHydratedLocalDraftRef.current = true;
    } catch (error) {
      console.warn("Failed to restore local editor draft", error);
      hasHydratedLocalDraftRef.current = true;
    }
  }, [authLoading, designId, draftStorageKey, selectedProductCategory]);

  useEffect(() => {
    if (authLoading || isLoadingDesign || !hasHydratedLocalDraftRef.current) {
      return;
    }

    const timeout = window.setTimeout(() => {
      void (async () => {
        try {
          const draft = await buildEditorDraftState();
          window.localStorage.setItem(draftStorageKey, JSON.stringify(draft));
        } catch (error) {
          console.warn("Failed to save local editor draft", error);
        }
      })();
    }, 1200);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [
    authLoading,
    buildEditorDraftState,
    draftStorageKey,
    isLoadingDesign,
    tabs,
    activeTabIndex,
    selectedEditorProductId,
    selectedProductCategory,
    previewMode,
    activeTool,
    textSidebarView,
    sidebarWidthStep,
    quantity,
    fontSearch,
    recentFontValues,
  ]);

  const applyFontCombination = useCallback(
    (combo: FontCombination) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;

          const nextLayers = [...tab.layers];
          const currentLayer = nextLayers[tab.activeLayerIndex];
          if (!currentLayer) return tab;

          // Use the selected placement position if available
          const targetPosition = canvasPlacementSelection ?? currentLayer.designPosition;

          // Find or create a text layer at the target position
          const textAtTargetPositionWithText = nextLayers.findIndex(
            (layer) =>
              !layer.hasOwnDesign &&
              layer.designPosition === targetPosition &&
              layer.text.trim().length > 0,
          );
          const textAtTargetPosition = nextLayers.findIndex(
            (layer) =>
              !layer.hasOwnDesign &&
              layer.designPosition === targetPosition,
          );

          let primaryLayerIndex: number;

          if (textAtTargetPositionWithText >= 0) {
            // Use existing text layer at target position
            primaryLayerIndex = textAtTargetPositionWithText;
          } else if (textAtTargetPosition >= 0) {
            // Use empty text layer at target position
            primaryLayerIndex = textAtTargetPosition;
          } else {
            // Create a new layer at the target position
            const newLayer = createNewLayer(targetPosition);
            const headlinePreview = getCombinationPreviewText(
              combo.headline,
              tab.productType,
            );
            nextLayers.push({
              ...newLayer,
              text: headlinePreview,
              font: combo.headline.font,
              fontWeight: combo.headline.fontWeight,
              fontStyle: combo.headline.fontStyle,
              fontSize: combo.headline.fontSize,
              letterSpacing: combo.headline.letterSpacing,
              textPosition: null,
            });
            primaryLayerIndex = nextLayers.length - 1;
          }

          const headlinePreview = getCombinationPreviewText(
            combo.headline,
            tab.productType,
          );
          const sublinePreview = getCombinationPreviewText(
            combo.subline,
            tab.productType,
          );

          const textLayerIndexesAtPosition = nextLayers
            .map((layer, index) => ({ layer, index }))
            .filter(
              ({ layer }) =>
                !layer.hasOwnDesign &&
                layer.designPosition === targetPosition,
            )
            .map(({ index }) => index);

          const secondaryLayerIndex =
            textLayerIndexesAtPosition.find(
              (index) => index !== primaryLayerIndex,
            ) ?? -1;

          const primaryLayer = nextLayers[primaryLayerIndex];

          nextLayers[primaryLayerIndex] = {
            ...primaryLayer,
            text:
              primaryLayer.text.trim().length > 0
                ? primaryLayer.text
                : headlinePreview,
            font: combo.headline.font,
            fontWeight: combo.headline.fontWeight,
            fontStyle: combo.headline.fontStyle,
            fontSize: combo.headline.fontSize,
            letterSpacing: combo.headline.letterSpacing,
            textPosition: null,
          };

          if (secondaryLayerIndex >= 0) {
            const existingSecondaryLayer = nextLayers[secondaryLayerIndex];
            nextLayers[secondaryLayerIndex] = {
              ...existingSecondaryLayer,
              text:
                existingSecondaryLayer.text.trim().length > 0
                  ? existingSecondaryLayer.text
                  : sublinePreview,
              font: combo.subline.font,
              fontWeight: combo.subline.fontWeight,
              fontStyle: combo.subline.fontStyle,
              fontSize: combo.subline.fontSize,
              letterSpacing: combo.subline.letterSpacing,
              textPosition: null,
            };
          } else {
            nextLayers.push({
              ...createNewLayer(primaryLayer.designPosition),
              text: sublinePreview,
              font: combo.subline.font,
              fontWeight: combo.subline.fontWeight,
              fontStyle: combo.subline.fontStyle,
              fontSize: combo.subline.fontSize,
              letterSpacing: combo.subline.letterSpacing,
              textAlign: primaryLayer.textAlign,
              textColor: primaryLayer.textColor,
              textEffect: primaryLayer.textEffect,
              textDecoration: primaryLayer.textDecoration,
              outlineWidth: primaryLayer.outlineWidth,
              shadowDepth: primaryLayer.shadowDepth,
              shadowBlur: primaryLayer.shadowBlur,
              engravingStyle: primaryLayer.engravingStyle,
              curveAmount: primaryLayer.curveAmount,
              premadeFont: primaryLayer.premadeFont,
              textPosition: null,
            });
          }

          return {
            ...tab,
            layers: nextLayers,
            activeLayerIndex: primaryLayerIndex,
          };
        }),
      );

      setRecentFontValues((prev) => {
        const next = [
          combo.headline.font,
          combo.subline.font,
          ...prev.filter(
            (value) => value !== combo.headline.font && value !== combo.subline.font,
          ),
        ];
        return next.slice(0, 3);
      });
    },
    [activeTabIndex, canvasPlacementSelection],
  );

  const reorderTabs = useCallback(
    (draggedId: string, targetId: string) => {
      if (draggedId === targetId) return;

      setTabs((prev) => {
        const fromIndex = prev.findIndex((tab) => tab.id === draggedId);
        const toIndex = prev.findIndex((tab) => tab.id === targetId);
        if (fromIndex < 0 || toIndex < 0) return prev;

        const next = [...prev];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);

        setActiveTabIndex((activeIndex) => {
          if (activeIndex === fromIndex) return toIndex;
          if (fromIndex < activeIndex && activeIndex <= toIndex) return activeIndex - 1;
          if (toIndex <= activeIndex && activeIndex < fromIndex) return activeIndex + 1;
          return activeIndex;
        });

        return next;
      });
    },
    [],
  );

  const startTabRename = useCallback((tab: DesignTab) => {
    setEditingTabId(tab.id);
    setEditingTabLabel(tab.label);
  }, []);

  const cancelTabRename = useCallback(() => {
    setEditingTabId(null);
    setEditingTabLabel("");
  }, []);

  const commitTabRename = useCallback(() => {
    if (!editingTabId) return;

    const nextLabel = editingTabLabel.trim();
    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== editingTabId) return tab;
        return {
          ...tab,
          label: nextLabel || tab.label,
        };
      }),
    );
    setEditingTabId(null);
    setEditingTabLabel("");
  }, [editingTabId, editingTabLabel]);

  const scrollTabBarToEnd = useCallback(() => {
    requestAnimationFrame(() => {
      const el = tabBarScrollRef.current;
      if (!el) return;
      el.scrollTo({ left: el.scrollWidth, behavior: "smooth" });
    });
  }, []);

  const handleTabBarWheel = useCallback((event: WheelEvent) => {
    const el = tabBarScrollRef.current;
    if (!el) return;
    if (el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

    event.preventDefault();
    el.scrollLeft += event.deltaY;
  }, []);

  useEffect(() => {
    const el = tabBarScrollRef.current;
    if (!el) return;

    const onWheel = (event: WheelEvent) => {
      handleTabBarWheel(event);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
    };
  }, [handleTabBarWheel]);

  const addTab = useCallback(() => {
    setTabs((prev) => {
      const nextNumber = getNextDesignNumber(prev);
      const nextTabs = [...prev, createNewTab(`Design ${nextNumber}`)];
      setEditingTabId(null);
      setEditingTabLabel("");
      setActiveTabIndex(nextTabs.length - 1);
      return nextTabs;
    });
    scrollTabBarToEnd();
  }, [scrollTabBarToEnd]);

  const duplicateTab = useCallback(() => {
    setTabs((prev) => {
      const current = prev[activeTabIndex];
      const duplicateLabel = buildDuplicateTabLabel(current.label, prev);
      const newLayers: DesignLayer[] = current.layers.map((layer) => {
        let newPreview = layer.designImagePreview;
        if (layer.designImageFile) {
          newPreview = URL.createObjectURL(layer.designImageFile);
        }
        return {
          ...layer,
          id: crypto.randomUUID(),
          designImagePreview: newPreview,
        };
      });
      const newTab: DesignTab = {
        ...current,
        id: crypto.randomUUID(),
        label: duplicateLabel,
        layers: newLayers,
        activeLayerIndex: 0,
      };
      const nextTabs = [...prev, newTab];
      setEditingTabId(null);
      setEditingTabLabel("");
      setActiveTabIndex(nextTabs.length - 1);
      return nextTabs;
    });
    scrollTabBarToEnd();
  }, [activeTabIndex, scrollTabBarToEnd]);

  const removeTab = useCallback(
    (index: number) => {
      setTabs((prev) => {
        if (prev.length <= 1) return prev;
        const removedTab = prev[index];
        removedTab.layers.forEach((layer) => {
          if (layer.designImagePreview)
            URL.revokeObjectURL(layer.designImagePreview);
        });
        const nextTabs = prev.filter((_, i) => i !== index);
        setEditingTabId((current) => (current === removedTab.id ? null : current));
        setEditingTabLabel((current) => (editingTabId === removedTab.id ? "" : current));
        setActiveTabIndex((current) => {
          if (current === index) return Math.max(0, index - 1);
          if (current > index) return current - 1;
          return current;
        });
        return nextTabs;
      });
    },
    [editingTabId],
  );

  // ---- Layer management ----

  const removeLayer = useCallback(
    (layerIndex: number) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          if (tab.layers.length <= 1) return tab; // keep at least 1
          const layer = tab.layers[layerIndex];
          if (layer.designImagePreview)
            URL.revokeObjectURL(layer.designImagePreview);
          const newLayers = tab.layers.filter((_, li) => li !== layerIndex);
          const newActiveLayer = Math.min(
            tab.activeLayerIndex,
            newLayers.length - 1,
          );
          return {
            ...tab,
            layers: newLayers,
            activeLayerIndex: newActiveLayer,
          };
        }),
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [activeTabIndex],
  );

  const moveLayer = useCallback(
    (fromIndex: number, toIndex: number) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          if (toIndex < 0 || toIndex >= tab.layers.length) return tab;

          const placementIds = Array.from(
            new Set(
              tab.layers
                .filter((layer) => !layer.hasOwnDesign)
                .map((layer) => layer.designPosition),
            ),
          );

          const normalizedLayers = placementIds.reduce((layersWithRoles, position) => {
            const { primaryIndex, secondaryIndex } = getPlacementTextLayerIndexes(
              layersWithRoles,
              position,
            );
            return applyPlacementTextLineRoles(
              layersWithRoles,
              position,
              primaryIndex,
              secondaryIndex,
            );
          }, tab.layers);

          const nextLayers = [...normalizedLayers];
          const [moved] = nextLayers.splice(fromIndex, 1);
          nextLayers.splice(toIndex, 0, moved);

          let nextActiveIndex = tab.activeLayerIndex;
          if (tab.activeLayerIndex === fromIndex) {
            nextActiveIndex = toIndex;
          } else if (fromIndex < tab.activeLayerIndex && tab.activeLayerIndex <= toIndex) {
            nextActiveIndex -= 1;
          } else if (toIndex <= tab.activeLayerIndex && tab.activeLayerIndex < fromIndex) {
            nextActiveIndex += 1;
          }

          return {
            ...tab,
            layers: nextLayers,
            activeLayerIndex: nextActiveIndex,
          };
        }),
      );
    },
    [activeTabIndex],
  );

  const reorderLayersByIds = useCallback(
    (draggedLayerId: string, targetLayerId: string) => {
      if (draggedLayerId === targetLayerId) return;

      const draggedLayerIndex = activeTab.layers.findIndex(
        (layer) => layer.id === draggedLayerId,
      );
      const targetDisplayIndex = layerDisplayItems.findIndex(
        (item) => item.layer.id === targetLayerId,
      );

      if (draggedLayerIndex < 0 || targetDisplayIndex < 0) return;

      const targetLayerIndex = activeTab.layers.length - 1 - targetDisplayIndex;
      moveLayer(draggedLayerIndex, targetLayerIndex);
    },
    [activeTab.layers, layerDisplayItems, moveLayer],
  );

  const handleLayerDragStart = useCallback(
    (event: React.DragEvent<HTMLDivElement>, layerId: string) => {
      setDraggingLayerId(layerId);
      setDragOverLayerId(null);
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", layerId);
    },
    [],
  );

  const handleLayerDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>, layerId: string) => {
      if (!draggingLayerId || draggingLayerId === layerId) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      if (dragOverLayerId !== layerId) {
        setDragOverLayerId(layerId);
      }
    },
    [dragOverLayerId, draggingLayerId],
  );

  const handleLayerDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>, targetLayerId: string) => {
      event.preventDefault();
      const draggedLayerId =
        draggingLayerId || event.dataTransfer.getData("text/plain");

      if (draggedLayerId && draggedLayerId !== targetLayerId) {
        reorderLayersByIds(draggedLayerId, targetLayerId);
      }

      setDraggingLayerId(null);
      setDragOverLayerId(null);
    },
    [draggingLayerId, reorderLayersByIds],
  );

  const handleLayerDragEnd = useCallback(() => {
    setDraggingLayerId(null);
    setDragOverLayerId(null);
  }, []);

  const bringLayerToFront = useCallback(
    (layerIndex: number) => {
      const topIndex = activeTab.layers.length - 1;
      if (layerIndex >= topIndex) return;
      moveLayer(layerIndex, topIndex);
    },
    [activeTab.layers.length, moveLayer],
  );

  const sendLayerToBack = useCallback(
    (layerIndex: number) => {
      if (layerIndex <= 0) return;
      moveLayer(layerIndex, 0);
    },
    [moveLayer],
  );

  const renameLayer = useCallback(
    (layerIndex: number, value: string) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const nextLayers = tab.layers.map((layer, li) =>
            li === layerIndex ? { ...layer, name: value } : layer,
          );
          return {
            ...tab,
            layers: nextLayers,
          };
        }),
      );
    },
    [activeTabIndex],
  );

  const toggleLayerVisibility = useCallback(
    (layerIndex: number) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const visibleCount = tab.layers.filter((layer) => layer.isVisible !== false).length;
          const nextLayers = tab.layers.map((layer, li) =>
            li === layerIndex
              ? {
                  ...layer,
                  isVisible:
                    layer.isVisible === false
                      ? true
                      : visibleCount <= 1
                        ? true
                        : false,
                }
              : layer,
          );

          const currentActive = nextLayers[tab.activeLayerIndex];
          const nextActiveIndex =
            currentActive && currentActive.isVisible !== false
              ? tab.activeLayerIndex
              : Math.max(0, nextLayers.findIndex((layer) => layer.isVisible !== false));

          return {
            ...tab,
            layers: nextLayers,
            activeLayerIndex: nextActiveIndex < 0 ? tab.activeLayerIndex : nextActiveIndex,
          };
        }),
      );
    },
    [activeTabIndex],
  );

  const toggleLayerLock = useCallback(
    (layerIndex: number) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const nextLayers = tab.layers.map((layer, li) =>
            li === layerIndex
              ? { ...layer, isLocked: layer.isLocked === true ? false : true }
              : layer,
          );
          return {
            ...tab,
            layers: nextLayers,
          };
        }),
      );
    },
    [activeTabIndex],
  );

  const handleLayerContextMenuAction = useCallback(
    (action: "front" | "back") => {
      if (!layerContextMenu) return;

      if (action === "front") {
        bringLayerToFront(layerContextMenu.layerIndex);
      } else {
        sendLayerToBack(layerContextMenu.layerIndex);
      }

      setLayerContextMenu(null);
    },
    [bringLayerToFront, layerContextMenu, sendLayerToBack],
  );

  // ---- /Layer management ----

  const isValid = useMemo(() => {
    // At least one layer in the active tab must have text or an image
    return activeTab.layers.some(
      (l) =>
        l.text.trim().length > 0 ||
        (l.hasOwnDesign &&
          (l.designImageFile !== null || Boolean(l.designImagePreview))),
    );
  }, [activeTab.layers]);

  const handleImageUpload = useCallback(
    (file: File | null) => {
      if (!file) return;
      const url = URL.createObjectURL(file);
      
      // Save image to localStorage as base64
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        const newImage = {
          id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          name: file.name,
          source: base64,
        };
        setUploadedImages((prev) => [...prev, newImage]);
      };
      reader.readAsDataURL(file);
      
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const newLayers = [...tab.layers];
          let layerIdx = tab.activeLayerIndex;
          const currentLayer = newLayers[layerIdx];

          if (!currentLayer) {
            const fallbackPosition =
              (getProductPositions(tab.productType, tab.knifeOrientation)[0]?.id as
                | DesignPosition
                | undefined) ?? "center";
            newLayers.push(createNewLayer(fallbackPosition));
            layerIdx = newLayers.length - 1;
          } else {
            const shouldCreateLayer =
              currentLayer.isLocked === true ||
              currentLayer.hasOwnDesign ||
              Boolean(currentLayer.designImagePreview) ||
              currentLayer.text.trim().length > 0;

            if (shouldCreateLayer) {
              newLayers.push(createNewLayer(currentLayer.designPosition));
              layerIdx = newLayers.length - 1;
            }
          }

          const targetLayer = newLayers[layerIdx];
          if (!targetLayer || targetLayer.isLocked) return tab;

          newLayers[layerIdx] = {
            ...targetLayer,
            hasOwnDesign: true,
            designImageSource: "upload" as const,
            elementPresetId: null,
            designImageFile: file,
            designImagePreview: url,
            designImageTransform: getDefaultTransform(
              tab.productType,
              targetLayer.designPosition,
              tab.knifeOrientation,
            ),
          };

          return {
            ...tab,
            layers: newLayers,
            activeLayerIndex: layerIdx,
          };
        }),
      );
      setShowCanvasDesignOverlay(true);
    },
    [activeTabIndex],
  );

  const handleImageUploadFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      Array.from(files).forEach((file) => {
        handleImageUpload(file);
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    [handleImageUpload],
  );

  const removeActiveLayerDesign = useCallback(() => {
    setTabs((prev) =>
      prev.map((tab, i) => {
        if (i !== activeTabIndex) return tab;
        const layerIdx = tab.activeLayerIndex;
        const newLayers = tab.layers.map((layer, li) => {
          if (li !== layerIdx) return layer;
          if (layer.isLocked) return layer;
          if (layer.designImagePreview) {
            URL.revokeObjectURL(layer.designImagePreview);
          }
          return {
            ...layer,
            hasOwnDesign: false,
            designImageFile: null,
            designImagePreview: null,
            designImageTransform: null,
            designImageSource: null,
            elementPresetId: null,
          };
        });
        return { ...tab, layers: newLayers };
      }),
    );
  }, [activeTabIndex]);

  const handleSelectUploadedImageLayer = useCallback(
    (layerIndex: number) => {
      updateActiveTab({ activeLayerIndex: layerIndex });
      setShowCanvasDesignOverlay(true);
    },
    [updateActiveTab],
  );

  const handleRemoveUploadedImageLayer = useCallback(
    (layerIndex: number) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const targetLayer = tab.layers[layerIndex];
          if (!targetLayer || targetLayer.isLocked) return tab;

          if (targetLayer.designImagePreview) {
            URL.revokeObjectURL(targetLayer.designImagePreview);
          }

          const nextLayers = tab.layers.map((layer, li) =>
            li === layerIndex
              ? {
                  ...layer,
                  hasOwnDesign: false,
                  designImageSource: null,
                  elementPresetId: null,
                  designImageFile: null,
                  designImagePreview: null,
                  designImageTransform: null,
                }
              : layer,
          );

          const nextActiveIndex =
            tab.activeLayerIndex === layerIndex
              ? Math.max(
                  0,
                  nextLayers.findIndex((layer) => layer.isVisible !== false),
                )
              : tab.activeLayerIndex;

          return {
            ...tab,
            layers: nextLayers,
            activeLayerIndex: nextActiveIndex,
          };
        }),
      );

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    [activeTabIndex],
  );

  useEffect(() => {
    const onDeleteShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      const isTypingContext =
        tagName === "input" ||
        tagName === "textarea" ||
        Boolean(target?.closest("[contenteditable='true']"));

      if (isTypingContext) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== "Backspace" && event.key !== "Delete") return;

      const currentLayer = activeTab.layers[activeTab.activeLayerIndex];
      if (!currentLayer || currentLayer.isLocked) return;

      const canRemoveGraphic =
        currentLayer.hasOwnDesign || Boolean(currentLayer.designImagePreview);
      if (!canRemoveGraphic) return;

      event.preventDefault();
      removeActiveLayerDesign();
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    };

    window.addEventListener("keydown", onDeleteShortcut);
    return () => window.removeEventListener("keydown", onDeleteShortcut);
  }, [activeTab.activeLayerIndex, activeTab.layers, removeActiveLayerDesign]);

  useEffect(() => {
    if (!layerContextMenu) return;

    const handlePointerDown = () => {
      setLayerContextMenu(null);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLayerContextMenu(null);
      }
    };

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handlePointerDown);

    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handlePointerDown);
    };
  }, [layerContextMenu]);

  useEffect(() => {
    setLayerContextMenu(null);
    setDraggingLayerId(null);
    setDragOverLayerId(null);
  }, [activeTabIndex]);

  const handleImageTransformChange = useCallback(
    (transform: ImageTransform) => {
      updateActiveLayer({ designImageTransform: transform });
    },
    [updateActiveLayer],
  );

  // Design saving state
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [designName, setDesignName] = useState("");
  const [isSavingDesign, setIsSavingDesign] = useState(false);

  const refreshTemplateLibrary = useCallback(async () => {
    setIsLoadingTemplates(true);
    try {
      const templates = await apiService.designTemplates.list({
        page_size: 100,
        include_inactive: user?.isAdmin ? 1 : undefined,
      });
      setDesignTemplates(templates);
    } catch (error) {
      console.error("Failed to load design templates:", error);
      addToast("Could not load template library.", "warning");
    } finally {
      setIsLoadingTemplates(false);
    }
  }, [addToast, user?.isAdmin]);

  const refreshElementLibrary = useCallback(async () => {
    setIsLoadingElements(true);
    try {
      const elements = await apiService.designElements.list({
        page_size: 200,
        include_inactive: user?.isAdmin ? 1 : undefined,
      });
      setDesignElements(elements);
    } catch (error) {
      console.error("Failed to load design elements:", error);
      addToast("Could not load element library.", "warning");
    } finally {
      setIsLoadingElements(false);
    }
  }, [addToast, user?.isAdmin]);

  useEffect(() => {
    void refreshTemplateLibrary();
  }, [refreshTemplateLibrary]);

  useEffect(() => {
    void refreshElementLibrary();
  }, [refreshElementLibrary]);

  const visibleTemplates = useMemo(() => {
    return designTemplates.filter((template) => {
      if (template.template_kind === "kst-ready-made") return false;
      const matchesProduct = template.product_type === activeTab.productType;
      const matchesKind =
        templateKindFilter === "all" || template.template_kind === templateKindFilter;
      return matchesProduct && matchesKind;
    });
  }, [activeTab.productType, designTemplates, templateKindFilter]);

  const applyTemplate = useCallback(
    async (template: DesignTemplateResponse) => {
      let templateToApply: DesignTemplateResponse = template;
      try {
        templateToApply = await apiService.designTemplates.get(template.id);
      } catch (error) {
        console.warn("Failed to fetch full template payload, using list data:", error);
      }

      let hydratedTabs: DesignTab[] | null = null;

      if (templateToApply.template_kind === "kst-design") {
        if (!templateToApply.is_editable) {
          addToast("This template is not editable.", "info");
          return;
        }
        hydratedTabs = hydrateTabsFromPayload(templateToApply.design_payload);
      } else {
        hydratedTabs = hydrateTabsFromPayload(templateToApply.design_payload);

        if (!hydratedTabs) {
          const templateImage =
            templateToApply.preview_url || templateToApply.thumbnail_url;
          if (!templateImage.trim()) {
            addToast("Template image is missing.", "error");
            return;
          }

          const baseTab = createNewTab("Design 1", templateToApply.product_type);
          hydratedTabs = [
            {
              ...baseTab,
              layers: [
                {
                  ...createNewLayer("center"),
                  hasOwnDesign: true,
                  designImageSource: "upload",
                  elementPresetId: null,
                  designImagePreview: templateImage,
                },
              ],
              activeLayerIndex: 0,
            },
          ];
        }
      }

      if (!hydratedTabs) {
        addToast("Template payload is missing or invalid.", "error");
        return;
      }

      const targetProductType =
        hydratedTabs[0]?.productType ?? templateToApply.product_type;
      const preferredCategorySlug = PRODUCT_TYPE_TO_CATEGORY[targetProductType] || "";
      const mappedTemplateProduct =
        availableEditorProducts.find(
          (item) =>
            item.productType === targetProductType &&
            item.categorySlug === preferredCategorySlug,
        ) ??
        availableEditorProducts.find(
          (item) => item.productType === targetProductType,
        );

      if (mappedTemplateProduct?.productId) {
        setSelectedEditorProductId(mappedTemplateProduct.productId);
        setSelectedProductCategory(mappedTemplateProduct.categorySlug);
      } else {
        setSelectedEditorProductId(null);
        setSelectedProductCategory(preferredCategorySlug);
      }

      setTabs(hydratedTabs);
      setActiveTabIndex(0);
      setDesignName(template.name || "");
      setEditorStage("canvas");
      setCanvasPlacementSelection(null);
      setShowCanvasDesignOverlay(true);
      setSavedDesignSignature(null);
      addToast(`Template "${templateToApply.name}" loaded.`, "success");
    },
    [addToast, availableEditorProducts],
  );

  // @ts-expect-error - reserved for future use
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const renderTemplatesPanel = useCallback(
    (compact: boolean) => (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "all", label: "All" },
            { id: "kst-design", label: "KST Design" },
            { id: "kst-pre-design", label: "KST Pre-Design" },
          ].map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() =>
                setTemplateKindFilter(filter.id as "all" | DesignTemplateKind)
              }
              className={[
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                templateKindFilter === filter.id
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                  : "border-border text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {isLoadingTemplates ? (
          <div className="rounded-xl border border-dashed border-border bg-background/70 px-4 py-5 text-xs text-muted-foreground">
            Loading templates...
          </div>
        ) : visibleTemplates.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-background/70 px-4 py-5 text-xs text-muted-foreground">
            No templates found for this product and filter.
          </div>
        ) : (
          <div className={compact ? "space-y-2" : "space-y-2.5"}>
            {visibleTemplates.map((template) => {
              const hasPayloadTabs =
                template.design_payload &&
                typeof template.design_payload === "object" &&
                Array.isArray(
                  (template.design_payload as { tabs?: unknown[] }).tabs,
                ) &&
                ((template.design_payload as { tabs?: unknown[] }).tabs?.length ?? 0) > 0;
              const canUseTemplate =
                template.template_kind === "kst-design"
                  ? template.is_editable
                  : template.is_active &&
                    (hasPayloadTabs ||
                      Boolean((template.preview_url || template.thumbnail_url).trim()));
              const previewSrc = template.thumbnail_url || template.preview_url;

              return (
                <div
                  key={template.id}
                  className="rounded-xl border border-border bg-background/80 p-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-muted/30">
                      {previewSrc ? (
                        <img
                          src={previewSrc}
                          alt={template.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[10px] text-muted-foreground">
                          No image
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {template.name}
                        </p>
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                          {template.template_kind === "kst-design"
                            ? "KST Design"
                            : "KST Pre-Design"}
                        </span>
                        {!template.is_active && user?.isAdmin && (
                          <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-700/60 dark:bg-amber-900/20 dark:text-amber-300">
                            Admin Only
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                        {template.description ||
                          (canUseTemplate
                            ? "Editable template from KST Design."
                            : "Preview-only pre-designed artwork.")}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => void applyTemplate(template)}
                      disabled={!canUseTemplate}
                      className={[
                        "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                        canUseTemplate
                          ? "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
                          : "cursor-not-allowed bg-muted text-muted-foreground",
                      ].join(" ")}
                    >
                      {canUseTemplate ? "Use Template" : "Preview Only"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    ),
    [
      applyTemplate,
      isLoadingTemplates,
      templateKindFilter,
      user?.isAdmin,
      visibleTemplates,
    ],
  );

  useEffect(() => {
    const loadDesign = async () => {
      if (!designId) return;

      setSavedDesignSignature(null);
      setIsLoadingDesign(true);
      try {
        const savedDesign = await apiService.designs.get(designId);
        if (savedDesign?.id !== undefined && savedDesign?.id !== null) {
          setSavedDesignId(savedDesign.id as number | string);
        }
        setDesignName(savedDesign.name || "");

        const hydratedTabs = hydrateTabsFromPayload(savedDesign.design_payload);

        if (hydratedTabs && hydratedTabs.length > 0) {
          setTabs(hydratedTabs);
          setActiveTabIndex(0);
          setSavedDesignSignature(
            JSON.stringify({
              tabs: hydratedTabs,
              activeTabIndex: 0,
            }),
          );
        }
      } catch (error) {
        console.error("Failed to load saved design:", error);
        addToast("Could not load the selected design.", "error");
      } finally {
        setIsLoadingDesign(false);
      }
    };

    loadDesign();
  }, [designId, addToast]);


  // Function to save design to user's design library
  const handleSaveDesign = useCallback(async (nameOverride?: string) => {
    if (authLoading) {
      addToast("Checking your account. Please try again in a moment.", "info");
      return;
    }

    if (!user) {
      addToast("Log in first to use Save to My Designs.", "info");
      return;
    }

    if (!isValid) {
      addToast("Add text or upload a design before saving.", "warning");
      return;
    }

    const resolvedDesignName = (nameOverride ?? designName).trim();
    if (!resolvedDesignName) {
      addToast("Please enter a design name", "error");
      return;
    }

    if (
      savedDesignSignature !== null &&
      currentDesignSignature === savedDesignSignature
    ) {
      addToast("This design is already saved. Make a change before saving again.", "info");
      setShowSaveDialog(false);
      return;
    }

    setIsSavingDesign(true);
    try {
      // Convert first layer with image to preview
      const allDesigns = await Promise.all(
        tabs.map(async (tab) => ({
          productType: tab.productType,
          knifeOrientation: tab.knifeOrientation,
          layers: await Promise.all(
            tab.layers.map(async (layer) => {
              const designImage = await resolveLayerImageForSave(layer);
              return {
                text: layer.text,
                font: layer.font,
                fontSize: layer.fontSize,
                fontStyle: layer.fontStyle,
                fontWeight: layer.fontWeight,
                textDecoration: layer.textDecoration,
                textAlign: layer.textAlign,
                textColor: layer.textColor,
                textEffect: layer.textEffect,
                letterSpacing: layer.letterSpacing,
                designPosition: layer.designPosition,
                textPosition: layer.textPosition,
                designImage,
                hasOwnDesign: layer.hasOwnDesign,
                designImageSource: layer.designImageSource ?? null,
                elementPresetId: layer.elementPresetId ?? null,
                premadeFont: layer.premadeFont,
                imageTransform: layer.designImageTransform,
                readyMadeTemplateId: layer.readyMadeTemplateId ?? null,
                readyMadePayload: layer.readyMadePayload ?? null,
                readyMadeValues: layer.readyMadeValues ?? null,
              };
            }),
          ),
        })),
      );

      const firstLayerWithImage = allDesigns
        .flatMap((tab) => tab.layers)
        .find((layer) => typeof layer.designImage === "string");

      const activeTabSnapshot = tabs[activeTabIndex] ?? activeTab;
      const generatedPreviewUrl = await generateDesignPreviewDataUrl(
        activeTabSnapshot,
        activeEditorProduct?.previewImageUrl,
      );
      const savedPreviewUrl =
        generatedPreviewUrl ||
        (firstLayerWithImage?.designImage as string | undefined) ||
        "";

      // Resolve the specific product this design was created for
      let designProductId: number | null = null;
      if (selectedEditorProductId && Number.isFinite(selectedEditorProductId)) {
        designProductId = selectedEditorProductId;
      } else if (productId) {
        const parsedProductId = Number(productId);
        if (Number.isFinite(parsedProductId)) {
          designProductId = parsedProductId;
        }
      }

      const savePayload = {
        name: resolvedDesignName,
        description: "",
        product_type: activeTab.productType,
        product: designProductId ?? undefined,
        design_payload: {
          source: "editor",
          tabs: allDesigns,
          createdAt: new Date().toISOString(),
        },
        preview_url: savedPreviewUrl,
        thumbnail_url: savedPreviewUrl,
        is_draft: true,
        is_public: false,
      };

      const targetDesignId = savedDesignId ?? designId;
      let nextSavedDesignId: number | string | null = targetDesignId;

      // If user opened an existing design or already saved once in-session, overwrite that record.
      if (targetDesignId) {
        await apiService.designs.update(targetDesignId, savePayload);
      } else {
        const createdDesign = await apiService.designs.create(savePayload);
        const createdId =
          createdDesign && typeof createdDesign === "object"
            ? (
                (createdDesign as {
                  id?: number | string;
                  design_id?: number | string;
                  pk?: number | string;
                }).id ??
                (createdDesign as {
                  id?: number | string;
                  design_id?: number | string;
                  pk?: number | string;
                }).design_id ??
                (createdDesign as {
                  id?: number | string;
                  design_id?: number | string;
                  pk?: number | string;
                }).pk
              )
            : undefined;
        if (createdId !== undefined && createdId !== null) {
          nextSavedDesignId = createdId;
        }
      }

      setSavedDesignId(nextSavedDesignId);

      addToast(
        targetDesignId
          ? `Design "${resolvedDesignName}" updated successfully!`
          : `Design "${resolvedDesignName}" saved successfully!`,
        "success",
      );

      if (user?.uid) {
        const unreadFlagKey = `dashboard:designsUnread:${user.uid}`;
        window.localStorage.setItem(unreadFlagKey, "1");
        window.dispatchEvent(new Event(DESIGNS_NOTIFICATION_EVENT));
      }

      setSavedDesignSignature(currentDesignSignature);
      setShowSaveDialog(false);
      setDesignName(resolvedDesignName);
      window.localStorage.removeItem(draftStorageKey);
    } catch (error: unknown) {
      console.error("Failed to save design:", error);

      const statusCode =
        typeof error === "object" && error !== null
          ? (error as { response?: { status?: number } }).response?.status
          : undefined;

      if (statusCode === 401) {
        addToast("Your session expired. Log in again to save designs.", "info");
      } else {
        const backendErrorMessage = (() => {
          if (!error || typeof error !== "object") return null;
          const response = (error as { response?: { data?: unknown } }).response;
          const data = response?.data;
          if (!data || typeof data !== "object") return null;

          if (
            "detail" in (data as Record<string, unknown>) &&
            typeof (data as { detail?: unknown }).detail === "string"
          ) {
            return (data as { detail: string }).detail;
          }

          const entries = Object.entries(data as Record<string, unknown>);
          for (const [, value] of entries) {
            if (typeof value === "string") return value;
            if (Array.isArray(value) && value.length > 0 && typeof value[0] === "string") {
              return value[0];
            }
          }

          return null;
        })();

        addToast(
          backendErrorMessage || "Failed to save design. Please try again.",
          "error",
        );
      }
    } finally {
      setIsSavingDesign(false);
    }
  }, [
    authLoading,
    user,
    isValid,
    designName,
    tabs,
    activeTabIndex,
    activeTab,
    activeEditorProduct?.previewImageUrl,
    designId,
    savedDesignId,
    savedDesignSignature,
    currentDesignSignature,
    addToast,
    draftStorageKey,
  ]);

  // @ts-expect-error reserved for future admin Save Template action
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _handleSaveTemplate = useCallback(async () => {
    if (authLoading) {
      addToast("Checking your account. Please try again in a moment.", "info");
      return;
    }

    if (!user?.isAdmin) {
      addToast("Only admin accounts can save templates for all users.", "error");
      return;
    }

    if (!isValid) {
      addToast("Add text or upload a design before saving template.", "warning");
      return;
    }

    const resolvedTemplateName = (
      designName.trim() || `${activeEditorProduct?.label || shapeConfig.label} Template`
    ).slice(0, 255);

    setIsSavingTemplate(true);
    try {
      const allDesigns = await Promise.all(
        tabs.map(async (tab) => ({
          productType: tab.productType,
          knifeOrientation: tab.knifeOrientation,
          layers: await Promise.all(
            tab.layers.map(async (layer) => {
              const designImage = await resolveLayerImageForSave(layer);
              return {
                text: layer.text,
                font: layer.font,
                fontSize: layer.fontSize,
                fontStyle: layer.fontStyle,
                fontWeight: layer.fontWeight,
                textDecoration: layer.textDecoration,
                textAlign: layer.textAlign,
                textColor: layer.textColor,
                textEffect: layer.textEffect,
                letterSpacing: layer.letterSpacing,
                designPosition: layer.designPosition,
                textPosition: layer.textPosition,
                designImage,
                hasOwnDesign: layer.hasOwnDesign,
                designImageSource: layer.designImageSource ?? null,
                elementPresetId: layer.elementPresetId ?? null,
                premadeFont: layer.premadeFont,
                imageTransform: layer.designImageTransform,
                readyMadeTemplateId: layer.readyMadeTemplateId ?? null,
                readyMadePayload: layer.readyMadePayload ?? null,
                readyMadeValues: layer.readyMadeValues ?? null,
              };
            }),
          ),
        })),
      );

      const firstLayerWithImage = allDesigns
        .flatMap((tab) => tab.layers)
        .find((layer) => typeof layer.designImage === "string");

      const activeTabSnapshot = tabs[activeTabIndex] ?? activeTab;
      let generatedPreviewUrl = "";
      try {
        generatedPreviewUrl = await generateDesignPreviewDataUrl(
          activeTabSnapshot,
          activeEditorProduct?.previewImageUrl,
        );
      } catch (previewError) {
        console.warn("Failed to generate template preview from canvas", previewError);
      }
      const templatePreviewUrl =
        generatedPreviewUrl ||
        (firstLayerWithImage?.designImage as string | undefined) ||
        activeEditorProduct?.previewImageUrl ||
        "";

      if (!templatePreviewUrl.trim()) {
        addToast(
          "Template preview image is missing. Upload at least one image layer before saving.",
          "warning",
        );
        return;
      }

      const templateKindToSave: DesignTemplateKind =
        templateMode && requestedTemplateKind === "kst-design"
          ? "kst-design"
          : "kst-pre-design";

      await apiService.designTemplates.create({
        name: resolvedTemplateName,
        description:
          templateKindToSave === "kst-design"
            ? "Admin template from Design Your Own."
            : "Admin private pre-design template.",
        product_type: activeTab.productType,
        template_kind: templateKindToSave,
        design_payload: { tabs: allDesigns },
        preview_url: templatePreviewUrl,
        thumbnail_url: templatePreviewUrl,
        is_active: templateKindToSave === "kst-design",
      });

      setDesignName(resolvedTemplateName);
      addToast(
        templateKindToSave === "kst-design"
          ? `Template "${resolvedTemplateName}" saved in KST Design.`
          : `Template "${resolvedTemplateName}" saved in KST Pre-Design (admin-only).`,
        "success",
      );
      void refreshTemplateLibrary();
    } catch (error) {
      console.error("Failed to save template:", error);
      const backendErrorMessage = (() => {
        if (!error || typeof error !== "object") return null;
        const response = (error as { response?: { data?: unknown } }).response;
        const data = response?.data;
        if (!data || typeof data !== "object") return null;

        if (
          "detail" in (data as Record<string, unknown>) &&
          typeof (data as { detail?: unknown }).detail === "string"
        ) {
          return (data as { detail: string }).detail;
        }

        const entries = Object.entries(data as Record<string, unknown>);
        for (const [, value] of entries) {
          if (typeof value === "string") return value;
          if (Array.isArray(value) && value.length > 0 && typeof value[0] === "string") {
            return value[0];
          }
        }

        return null;
      })();

      addToast(
        backendErrorMessage || "Failed to save template. Please try again.",
        "error",
      );
    } finally {
      setIsSavingTemplate(false);
    }
  }, [
    authLoading,
    user,
    isValid,
    designName,
    activeEditorProduct?.label,
    activeEditorProduct?.previewImageUrl,
    shapeConfig.label,
    tabs,
    activeTabIndex,
    activeTab,
    addToast,
    refreshTemplateLibrary,
    requestedTemplateKind,
    templateMode,
  ]);

  useEffect(() => {
    if (!templateMode) {
      return;
    }

    if (templateNameSeed && !designName.trim()) {
      setDesignName(templateNameSeed.slice(0, 255));
    }

    if (editorStage === "selection") {
      setEditorStage("canvas");
    }
  }, [templateMode, templateNameSeed, designName, editorStage]);

  const handleSave = useCallback(async () => {
    if (!isValid) return;
    let resolvedProductId: number | null = null;
    if (selectedEditorProductId && Number.isFinite(selectedEditorProductId)) {
      resolvedProductId = selectedEditorProductId;
    } else if (productId) {
      const parsed = Number(productId);
      if (Number.isFinite(parsed)) {
        resolvedProductId = parsed;
      }
    }

    const designCategories = Array.from(
      new Set(tabs.map((tab) => PRODUCT_TYPE_TO_CATEGORY[tab.productType])),
    );

    if (!resolvedProductId) {
      try {
        const candidateProducts = await apiService.getCustomizableProducts();
        const preferredCategory =
          selectedProductCategory ||
          (designCategories.length === 1 ? designCategories[0] : "");

        if (!preferredCategory) {
          addToast(
            "Please start customization from a specific product page so we can map your design to the correct item.",
            "error",
          );
          return;
        }

        const preferredCategoryKey = normalizeCategoryKey(preferredCategory);
        const matchingProducts = candidateProducts.filter((p) => {
          const productCategoryKey = normalizeCategoryKey(p.categorySlug);
          return (
            productCategoryKey === preferredCategoryKey ||
            (preferredCategoryKey &&
              productCategoryKey.includes(preferredCategoryKey)) ||
            (preferredCategoryKey &&
              preferredCategoryKey.includes(productCategoryKey))
          );
        });
        const activeTypeMatch = matchingProducts.find(
          (p) => p.productType === activeTab.productType,
        );
        const fallbackProduct = activeTypeMatch || matchingProducts[0];

        if (!fallbackProduct) {
          addToast(
            `No ${preferredCategory} product exists in the database yet. Please create one first.`,
            "error",
          );
          return;
        }

        resolvedProductId = Number(fallbackProduct.id);
        setSelectedEditorProductId(resolvedProductId);
        setSelectedProductCategory(fallbackProduct.categorySlug);
      } catch (error) {
        console.error("Failed to resolve fallback product:", error);
        addToast("Unable to determine product for this design.", "error");
        return;
      }
    }

    const allDesigns = await Promise.all(
      tabs.map(async (tab) => ({
        productType: tab.productType,
        knifeOrientation: tab.knifeOrientation,
        layers: await Promise.all(
          tab.layers.map(async (layer) => ({
            text: layer.text,
            font: layer.font,
            fontSize: layer.fontSize,
            fontStyle: layer.fontStyle,
            fontWeight: layer.fontWeight,
            textDecoration: layer.textDecoration,
            textAlign: layer.textAlign,
            textColor: layer.textColor,
            textEffect: layer.textEffect,
            letterSpacing: layer.letterSpacing,
            designPosition: layer.designPosition,
            textPosition: layer.textPosition,
            designImage:
              layer.designImageFile && layer.hasOwnDesign
                ? await fileToDataUrl(layer.designImageFile)
                : null,
            hasOwnDesign: layer.hasOwnDesign,
            designImageSource: layer.designImageSource ?? null,
            elementPresetId: layer.elementPresetId ?? null,
            premadeFont: layer.premadeFont,
            imageTransform: layer.designImageTransform,
            readyMadeTemplateId: layer.readyMadeTemplateId ?? null,
            readyMadePayload: layer.readyMadePayload ?? null,
            readyMadeValues: layer.readyMadeValues ?? null,
          })),
        ),
        productId,
        productCategory: selectedProductCategory,
      })),
    );

    try {
      const product = await apiService.getProductById(resolvedProductId);
      const firstLayerWithImage = allDesigns
        .flatMap((tab) => tab.layers)
        .find((layer) => typeof layer.designImage === "string");

      const activeTabSnapshot = tabs[activeTabIndex] ?? activeTab;
      const generatedCartPreviewUrl = await generateDesignPreviewDataUrl(
        activeTabSnapshot,
        activeEditorProduct?.previewImageUrl || product.image,
      );
      const cartDesignPreviewUrl =
        generatedCartPreviewUrl ||
        (firstLayerWithImage?.designImage as string | undefined) ||
        product.image;

      const productMinQuantity = Math.max(product.minimumQuantity ?? 1, 1);
      const productMaxBusinessQuantity = Math.max(product.maximumQuantity ?? 100, 1);
      const productStockLimit =
        typeof product.totalStock === "number"
          ? Math.max(product.totalStock, 0)
          : undefined;
      const productMaxQuantity =
        typeof productStockLimit === "number"
          ? Math.min(productStockLimit, productMaxBusinessQuantity)
          : productMaxBusinessQuantity;

      const currentCartQuantityForProduct = cartItems
        .filter(
          (item) => item.productId === resolvedProductId && item.variantId == null,
        )
        .reduce((sum, item) => sum + item.quantity, 0);

      const remainingAddableQuantity = Math.max(
        productMaxQuantity - currentCartQuantityForProduct,
        0,
      );

      if (product.inStock === false || productMaxQuantity < 1) {
        addToast("This product is currently out of stock.", "error");
        return;
      }

      if (remainingAddableQuantity < productMinQuantity) {
        addToast(
          `Per-order limit reached for ${product.name}. You already have ${currentCartQuantityForProduct} in cart (max ${productMaxQuantity}).`,
          "info",
        );
        return;
      }

      const maxAddableNow = Math.max(
        productMinQuantity,
        Math.min(productMaxQuantity, remainingAddableQuantity),
      );

      const quantityToSubmit = Math.min(
        Math.max(quantity, productMinQuantity),
        maxAddableNow,
      );

      if (quantityToSubmit !== quantity) {
        setQuantity(quantityToSubmit);
        addToast(
          `Quantity adjusted to ${quantityToSubmit}. Only ${remainingAddableQuantity} item(s) can be added right now.`,
          "info",
        );
      }

      await addToCart({
        id: `custom-${Date.now()}`,
        productId: resolvedProductId,
        name: `${product.name} (Custom Design)`,
        price: product.price,
        quantity: quantityToSubmit,
        image: cartDesignPreviewUrl,
        isPersonalized: true,
        designName: `${product.name} Custom`,
        designPreviewUrl: cartDesignPreviewUrl,
        designPayload: {
          source: "editor",
          productId: resolvedProductId,
          productSlug: searchParams.get("productSlug") || product.slug || "",
          productCategory: selectedProductCategory,
          designs: allDesigns,
        },
      });

      addToast("Custom design added to cart", "success");
      navigate("/cart?customized=true");
    } catch (error: unknown) {
      console.error("Failed to save custom design to cart:", error);

      const backendMessage = (() => {
        if (!error || typeof error !== "object") return null;

        const maybeResponse = (
          error as { response?: { data?: { error?: unknown } } }
        ).response;
        const maybeError = maybeResponse?.data?.error;

        return typeof maybeError === "string" ? maybeError : null;
      })();

      addToast(backendMessage || "Failed to add custom design to cart", "error");
    }
  }, [
    isValid,
    productId,
    selectedEditorProductId,
    selectedProductCategory,
    tabs,
    activeTabIndex,
    activeTab,
    activeEditorProduct?.previewImageUrl,
    quantity,
    cartItems,
    addToCart,
    addToast,
    navigate,
    searchParams,
  ]);

  const openSaveDialog = useCallback(() => {
    const fallbackName =
      designName.trim() || `${activeEditorProduct?.label || shapeConfig.label} Design`;

    if (!designName.trim()) {
      setDesignName(fallbackName);
    }

    void handleSaveDesign(fallbackName);
  }, [
    designName,
    activeEditorProduct?.label,
    shapeConfig.label,
    handleSaveDesign,
  ]);

  useEffect(() => {
    if (editorStage !== "canvas") return;

    const onSaveShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() !== "s") return;

      event.preventDefault();
      openSaveDialog();
    };

    window.addEventListener("keydown", onSaveShortcut);
    return () => window.removeEventListener("keydown", onSaveShortcut);
  }, [editorStage, openSaveDialog]);

  const closeMobileTools = () => setIsMobileToolsOpen(false);

  const hasUnsavedDesign =
    hasEditedContent &&
    savedDesignSignature !== null &&
    currentDesignSignature !== savedDesignSignature;

  const handleDesignTabSwitch = useCallback(
    (nextIndex: number) => {
      if (nextIndex === activeTabIndex) return;
      setActiveTabIndex(nextIndex);
    },
    [activeTabIndex],
  );

  const handleEditorToolSwitch = useCallback(
    (toolId: EditorTool) => {
      if (toolId === activeTool) return;
      setActiveTool(toolId);
      if (toolId === "text") {
        setTextSidebarView("default");
      }
    },
    [activeTool],
  );

  const requestLeaveAction = useCallback(
    (action: () => void) => {
      if (!hasUnsavedDesign) {
        action();
        return;
      }
      pendingLeaveActionRef.current = action;
      setShowUnsavedLeaveDialog(true);
    },
    [hasUnsavedDesign],
  );

  const resetEditorToSelection = useCallback(() => {
    setTabs([createNewTab("Design 1", initialProductType)]);
    setActiveTabIndex(0);
    setEditorStage("selection");
    setCanvasPlacementSelection(null);
    setIsCanvasPreviewOpen(false);
    setCanvasBottomTool("placement");
    setShowCanvasDesignOverlay(true);
    setPreviewMode("flat");
    setActiveTool("text");
    setTextSidebarView("default");
    setFontSizeInput("16");
    setShowSaveDialog(false);
    setDesignName("");
    setSavedDesignId(designId);
    setSavedDesignSignature(null);
    window.localStorage.removeItem(draftStorageKey);
  }, [designId, draftStorageKey, initialProductType]);

  const handleLeaveDesignEditor = useCallback(() => {
    requestLeaveAction(resetEditorToSelection);
  }, [requestLeaveAction, resetEditorToSelection]);

  const handleBackToHome = useCallback(() => {
    requestLeaveAction(() => {
      navigate("/");
    });
  }, [navigate, requestLeaveAction]);

  const handleHeaderNavigateAttempt = useCallback(
    (_targetPath: string, proceed: () => void) => {
      requestLeaveAction(proceed);
    },
    [requestLeaveAction],
  );

  const cancelUnsavedLeaveDialog = useCallback(() => {
    setShowUnsavedLeaveDialog(false);
    pendingLeaveActionRef.current = null;
  }, []);

  const confirmUnsavedLeaveDialog = useCallback(() => {
    const action = pendingLeaveActionRef.current;
    setShowUnsavedLeaveDialog(false);
    pendingLeaveActionRef.current = null;
    if (!action) return;
    action();
  }, []);

  useEffect(() => {
    if (!hasUnsavedDesign) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedDesign]);

  const unsavedLeaveDialog = showUnsavedLeaveDialog ? (
    <div className="fixed inset-0 !m-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-background p-6 space-y-4">
        <h3 className="text-xl font-semibold text-foreground">Leave without saving?</h3>
        <p className="text-sm text-muted-foreground">
          Unsaved design will be deleted if you don't save it.
        </p>
        <div className="flex gap-2 justify-end">
          <Button variant="outline" onClick={cancelUnsavedLeaveDialog}>
            Cancel
          </Button>
          <Button
            onClick={confirmUnsavedLeaveDialog}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            Leave
          </Button>
        </div>
      </div>
    </div>
  ) : null;

  if (editorStage === "selection") {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Header onNavigateAttempt={handleHeaderNavigateAttempt} />
        <main className="max-w-7xl mx-auto px-4 md:px-10 py-8 md:py-12 animate-fadeIn">
          <section className="px-1 py-2 animate-slideInUp">
            <p className="text-sm text-muted-foreground">
              <button
                type="button"
                onClick={() => navigate("/")}
                className="font-medium text-foreground transition-colors hover:text-primary"
              >
                Home
              </button>
              <span className="mx-1">/</span>
              <span className="font-semibold text-foreground">Design Your Own</span>
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-foreground">Customizable Items</h1>
            <p className="mt-2 text-lg text-muted-foreground">Select product that you want to edit</p>
          </section>

          <section className="mt-6 border-t border-border pt-5">
            <div className="mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <p className="text-sm text-muted-foreground">
                Showing 1-{availableEditorProducts.length} of {availableEditorProducts.length} products
              </p>
              <select
                className="h-11 rounded-xl border border-border bg-background px-4 text-sm font-semibold text-foreground shadow-[0_8px_20px_rgba(15,23,42,0.06)] outline-none dark:shadow-[0_8px_20px_rgba(0,0,0,0.24)]"
                title="Sort products"
                defaultValue="popular"
              >
                <option value="popular">Most Popular</option>
              </select>
            </div>

            {availableEditorProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-12 text-center">
                <p className="text-lg font-semibold text-foreground">No personalized products available</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Enable customizable products in admin to show them here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:gap-4 md:gap-6 md:grid-cols-2 xl:grid-cols-3">
                {availableEditorProducts.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      handleEditorProductSelect(item);
                      setEditorStage("canvas");
                    }}
                    className="group h-full rounded-2xl bg-transparent p-0 text-left animate-slideInUp transition-transform duration-300 hover:-translate-y-1"
                    style={{ animationDelay: `${Math.min(idx * 90, 450)}ms`, animationFillMode: "both" }}
                    title={`Customize ${item.label}`}
                  >
                    <div className="group bg-card rounded-2xl overflow-hidden border border-border hover:border-primary/50 hover:shadow-xl hover:-translate-y-1 transform transition-all duration-300">
                      <div className="relative aspect-square bg-gradient-to-br from-primary/5 via-primary/10 to-transparent dark:from-primary/10 dark:via-primary/5 dark:to-transparent overflow-hidden flex items-center justify-center">
                        <span className="absolute left-3 top-3 z-30 inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground shadow-[0_8px_20px_rgba(15,23,42,0.08)] transition-all duration-200 group-hover:border-zinc-900 group-hover:bg-white group-hover:text-zinc-900">
                          <PenLine className="size-4 shrink-0" aria-hidden="true" />
                          <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 group-hover:max-w-[120px] group-hover:opacity-100">
                            Customize
                          </span>
                        </span>
                        {item.previewImageUrl ? (
                          <img
                            src={item.previewImageUrl}
                            alt={item.label}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                          />
                        ) : (
                          <span className="text-sm text-zinc-400">No image</span>
                        )}
                      </div>

                      <div className="p-3 sm:p-5">
                        <h3 className="min-h-[24px] line-clamp-1 text-base font-bold text-foreground transition-colors group-hover:text-primary sm:min-h-[28px] sm:text-lg">
                          {item.label}
                        </h3>
                        <p className="mt-2 min-h-[36px] line-clamp-2 text-xs text-muted-foreground sm:min-h-[40px] sm:text-sm">
                          {item.description || "Personalized product ready for custom engraving."}
                        </p>

                        <div className="mt-3 min-h-[52px] sm:mt-4 sm:min-h-[58px]">
                          <p className="text-lg font-bold text-foreground sm:text-2xl">
                            ₱{Number(item.price || 0).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </p>
                          <p className="line-clamp-1 text-xs text-muted-foreground">
                            Personalization available
                          </p>
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </main>
        {unsavedLeaveDialog}
        {layerContextMenu && (
          <div
            className="fixed z-[90] w-44 rounded-lg border border-border bg-background p-1 shadow-xl"
            style={{
              left: Math.max(
                8,
                Math.min(layerContextMenu.x - 4, window.innerWidth - 188),
              ),
              top: Math.max(
                8,
                Math.min(layerContextMenu.y - 4, window.innerHeight - 108),
              ),
            }}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => handleLayerContextMenuAction("front")}
              disabled={layerContextMenu.layerIndex === activeTab.layers.length - 1}
              className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
            >
              Bring to Front
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleLayerContextMenuAction("back")}
              disabled={layerContextMenu.layerIndex === 0}
              className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
            >
              Send to Back
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  }

  if (editorStage === "canvas") {
    return (
      <div className="flex h-screen flex-col bg-background text-foreground overflow-hidden">
        <div
          className={[
            "shrink-0 transition-all duration-500 ease-in-out",
            isCanvasPreviewOpen
              ? "max-h-0 -translate-y-10 opacity-0 pointer-events-none overflow-hidden"
              : "max-h-24 translate-y-0 opacity-100 overflow-visible z-50",
          ].join(" ")}
        >
          <Header onNavigateAttempt={handleHeaderNavigateAttempt} />
        </div>
        <main className="relative flex flex-1 min-h-0 flex-col overflow-hidden bg-zinc-200 dark:bg-zinc-900/35">
          {isCanvasPreviewOpen && (
            <button
              type="button"
              onClick={() => setIsCanvasPreviewOpen(false)}
              className="animate-slideInRight absolute right-4 top-4 z-40 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-md backdrop-blur-sm transition-colors hover:bg-zinc-100 sm:right-8 sm:top-6"
              aria-label="Close preview"
              title="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          <section className={[
            "relative flex-1 min-h-0 overflow-hidden pb-[340px] pt-5 sm:pb-[286px] sm:pt-6 transition-all duration-500 ease-in-out",
            isCanvasPreviewOpen ? "pb-0 pt-0 sm:pb-0 sm:pt-0 items-center justify-center" : "",
          ].join(" ")}>
            <div className="relative mx-auto h-full w-full max-w-7xl px-4 md:px-10">
            <button
              type="button"
              onClick={handleLeaveDesignEditor}
              className={[
                "animate-slideInLeft absolute left-2 top-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-900 bg-transparent text-sm text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] transition-all duration-500 ease-in-out hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10 sm:left-0 sm:top-6 sm:h-11 sm:w-auto sm:min-w-[124px] sm:gap-1.5 sm:px-4 sm:text-base",
                isCanvasPreviewOpen ? "-translate-x-20 opacity-0 pointer-events-none" : "translate-x-0 opacity-100",
              ].join(" ")}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div
              className={[
                "animate-slideInLeft absolute left-1/2 top-[0.9rem] z-10 w-[min(82vw,21rem)] -translate-x-1/2 text-center transition-all duration-500 ease-in-out sm:left-0 sm:w-auto sm:translate-x-0 sm:text-left sm:top-20 sm:max-w-none",
                isCanvasPreviewOpen ? "opacity-0 pointer-events-none" : "opacity-100",
              ].join(" ")}
              style={{ animationDelay: "90ms", animationFillMode: "backwards" }}
            >
              <p className="line-clamp-1 text-base font-bold text-foreground sm:text-2xl">
                {activeEditorProduct?.label || "Product name"}
              </p>
              <p className="mt-0.5 text-sm text-foreground sm:mt-1 sm:text-2xl sm:font-light">
                ₱{Number(activeEditorProduct?.price || 0).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </p>
            </div>

            <div
              className={[
                "animate-slideInRight absolute right-2 top-4 z-30 flex items-start justify-end transition-all duration-500 ease-in-out sm:right-0 sm:top-6",
                isCanvasPreviewOpen ? "translate-x-20 opacity-0 pointer-events-none" : "translate-x-0 opacity-100",
              ].join(" ")}
              style={{ animationDelay: "120ms", animationFillMode: "backwards" }}
            >
              <div className="flex flex-col items-end gap-2 sm:hidden">
                <div className="relative">
                  <Button
                    ref={canvasActionMenuTriggerRef}
                    type="button"
                    onClick={() => {
                      setIsCanvasStyleMenuOpen(false);
                      setIsCanvasActionMenuOpen((prev) => !prev);
                    }}
                    className="h-10 w-10 rounded-full border border-zinc-900 bg-background/90 p-0 text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] backdrop-blur-sm hover:bg-zinc-100 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-zinc-900"
                    aria-label="Open actions"
                    title="Actions"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>

                  {isCanvasActionMenuOpen && (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsCanvasActionMenuOpen(false)}
                        className="fixed inset-0 z-10"
                        aria-label="Close actions"
                      />
                      <div
                        ref={canvasActionMenuRef}
                        className="absolute right-0 top-12 z-20 w-56 rounded-2xl border border-border bg-background p-2 shadow-xl"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setIsCanvasActionMenuOpen(false);
                            void handleSave();
                          }}
                          disabled={
                            !isValid ||
                            isLoadingDesign ||
                            editorOutOfStock ||
                            editorReachedCartLimit
                          }
                          className="flex h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-foreground transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-zinc-900"
                        >
                          <ShoppingCart className="h-4 w-4" />
                          Checkout
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCanvasActionMenuOpen(false);
                            openSaveDialog();
                          }}
                          disabled={!hasAvailableEditorProducts || isLoadingDesign || isSavingDesign}
                          className="flex h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-foreground transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-zinc-900"
                        >
                          <Save className="h-4 w-4" />
                          {isSavingDesign ? "Saving..." : "Save My Design"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCanvasActionMenuOpen(false);
                            setIsCanvasPreviewOpen(true);
                          }}
                          disabled={!hasAvailableEditorProducts}
                          className="flex h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-foreground transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-zinc-900"
                        >
                          <Eye className="h-4 w-4" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCanvasActionMenuOpen(false);
                            if (!activeEditorProduct?.supports3d) return;
                            setPreviewMode((prev) => (prev === "3d" ? "flat" : "3d"));
                          }}
                          disabled={!activeEditorProduct?.supports3d}
                          className="flex h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-foreground transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-zinc-900"
                          title={
                            !activeEditorProduct?.supports3d
                              ? "3D preview is disabled for this product"
                              : previewMode === "3d"
                                ? "Switch to flat preview"
                                : "Switch to 3D preview"
                          }
                        >
                          <Eye className="h-4 w-4" />
                          {previewMode === "3d" ? "Flat Preview" : "3D Preview"}
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {hasEditedContent && (
                  <div className="relative">
                    <Button
                      ref={canvasStyleMenuTriggerRef}
                      type="button"
                      onClick={() => {
                        setIsCanvasActionMenuOpen(false);
                        setIsCanvasStyleMenuOpen((prev) => !prev);
                      }}
                      className="h-10 w-10 rounded-full border border-zinc-900 bg-background/90 p-0 text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] backdrop-blur-sm hover:bg-zinc-100 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-zinc-900"
                      aria-label="Open style controls"
                      title="Style controls"
                    >
                      <Type className="h-4 w-4" />
                    </Button>

                    {isCanvasStyleMenuOpen && (
                      <>
                        <button
                          type="button"
                          onClick={() => setIsCanvasStyleMenuOpen(false)}
                          className="fixed inset-0 z-10"
                          aria-label="Close style controls"
                        />
                        <div
                          ref={canvasStyleMenuRef}
                          className="absolute right-0 top-12 z-20 w-56 rounded-2xl border border-border bg-background p-3 shadow-xl"
                        >
                          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-zinc-500">
                            Text Style
                          </p>

                          {canShowMobileStyleControls ? (
                            <div className="space-y-2">
                              {canAdjustPlacementTextStyle && (
                                <div className="flex items-center gap-1 rounded-xl border border-zinc-300 bg-zinc-50 px-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = Math.max(10, placementControlLayer.fontSize - 1);
                                      updatePlacementControlLayer({ fontSize: next });
                                      setFontSizeInput(String(next));
                                    }}
                                    className="h-8 w-7 rounded-lg text-sm text-zinc-700 hover:bg-zinc-200"
                                    title="Decrease size"
                                  >
                                    -
                                  </button>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={fontSizeInput}
                                    onChange={(e) => setFontSizeInput(e.target.value)}
                                    onBlur={commitPlacementFontSizeInput}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        commitPlacementFontSizeInput();
                                      }
                                    }}
                                    className="h-8 w-full min-w-0 border-x border-zinc-300 bg-transparent px-1 text-center text-xs text-black caret-black selection:text-black [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                    title="Font size"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = Math.min(64, placementControlLayer.fontSize + 1);
                                      updatePlacementControlLayer({ fontSize: next });
                                      setFontSizeInput(String(next));
                                    }}
                                    className="h-8 w-7 rounded-lg text-sm text-zinc-700 hover:bg-zinc-200"
                                    title="Increase size"
                                  >
                                    +
                                  </button>
                                </div>
                              )}

                              {activeTab.productType === "mug-lid" && (
                                <label
                                  className="relative flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-zinc-50 text-zinc-700 transition-colors hover:bg-zinc-100"
                                  style={{
                                    color: placementControlLayer.textColor,
                                    borderColor:
                                      placementControlLayer.textColor.toLowerCase() === "#ffffff"
                                        ? "rgb(212 212 216)"
                                        : `${placementControlLayer.textColor}88`,
                                    backgroundColor: `${placementControlLayer.textColor}1f`,
                                  }}
                                  title={
                                    canAdjustPlacementElementColor
                                      ? "Element color"
                                      : "Text color"
                                  }
                                >
                                  <Palette className="h-4 w-4" />
                                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                                    {canAdjustPlacementElementColor ? "Element color" : "Text color"}
                                  </span>
                                  <input
                                    type="color"
                                    value={placementControlLayer.textColor}
                                    onChange={(e) => handlePlacementControlColorChange(e.target.value)}
                                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                    title={
                                      canAdjustPlacementElementColor
                                        ? "Choose element color"
                                        : "Choose text color"
                                    }
                                  />
                                </label>
                              )}
                            </div>
                          ) : (
                            <p className="text-xs text-zinc-500">
                              Add text or select an element layer to adjust style color.
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="hidden sm:flex sm:flex-col sm:gap-3">
                <Button
                  onClick={handleSave}
                  disabled={
                    !isValid ||
                    isLoadingDesign ||
                    editorOutOfStock ||
                    editorReachedCartLimit
                  }
                  className="h-9 min-w-[96px] rounded-full bg-zinc-900 px-3 text-xs text-white shadow-[0_2px_6px_rgba(0,0,0,0.25)] hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed sm:h-11 sm:min-w-[124px] sm:text-sm"
                >
                  <ShoppingCart className="mr-1.5 h-3.5 w-3.5" />
                  Checkout
                </Button>

                <Button
                  onClick={openSaveDialog}
                  disabled={!hasAvailableEditorProducts || isLoadingDesign || isSavingDesign}
                  className="h-9 min-w-[96px] rounded-full border border-zinc-900 bg-transparent px-3 text-xs text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed sm:h-11 sm:min-w-[124px] sm:text-sm"
                >
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                  {isSavingDesign ? "Saving..." : "Save My Design"}
                </Button>

                <Button
                  onClick={() => setIsCanvasPreviewOpen(true)}
                  disabled={!hasAvailableEditorProducts}
                  className="h-9 min-w-[96px] rounded-full border border-zinc-900 bg-transparent px-3 text-xs text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed sm:h-11 sm:min-w-[124px] sm:text-sm"
                >
                  <Eye className="mr-1.5 h-3.5 w-3.5" />
                  Preview
                </Button>
              </div>

            </div>

            <div className="relative z-0 flex h-full items-center justify-center pb-14 pt-32 sm:pb-10 sm:pt-10">
              {!hasAvailableEditorProducts ? (
                <div className="rounded-2xl border border-dashed border-border bg-background/70 p-10 text-center">
                  <h3 className="text-base font-semibold text-foreground">
                    No customizable products available
                  </h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Enable at least one customizable product in admin to use Design Your Own.
                  </p>
                </div>
              ) : previewMode === "3d" && activeTab.productType === "chopping-board" ? (
                <div
                  className="animate-slideInDown w-full sm:max-w-[41rem] xl:max-w-[43rem]"
                  style={{ animationDelay: "160ms", animationFillMode: "backwards" }}
                >
                  <ChoppingBoard3DPreview layers={visibleLayers} />
                </div>
              ) : (
                <div
                  className="animate-slideInDown w-full sm:max-w-[41rem] xl:max-w-[43rem]"
                  style={{ animationDelay: "160ms", animationFillMode: "backwards" }}
                >
                  <WoodProductPreview
                    productType={activeTab.productType}
                    productImageUrl={activeEditorProduct?.previewImageUrl}
                    placementsOverride={activeEditorProduct?.placements}
                    imageRotationDeg={activeEditorProduct?.imageRotation ?? 0}
                    imageScale={activeEditorProduct?.imageScale ?? 1}
                    knifeOrientation={activeTab.knifeOrientation}
                    layers={visibleLayers}
                    activeLayerIndex={activeVisibleLayerIndex}
                    showFrame={false}
                    showFloatingShadow
                    presentationMode={isCanvasPreviewOpen}
                    emphasizePlacementGuides
                    showActiveDesignOverlay={showCanvasDesignOverlay}
                    showPlacementInputOverlay={
                      canvasPlacementSelection !== null &&
                      canvasBottomTool !== "elements" &&
                      canvasBottomTool !== "uploads"
                    }
                    placementInputValue={placementInputTextValue}
                    placementInputPlaceholder={
                      placementInputLocked ? "Layer is locked" : "Enter Primary Text"
                    }
                    placementInputDisabled={placementInputLocked}
                    onPlacementInputFocus={focusPlacementPrimaryLine}
                    showPlacementSecondaryInput={showPlacementSecondaryInput}
                    placementSecondaryInputValue={placementSecondaryInputValue}
                    placementSecondaryInputPlaceholder={
                      placementSecondaryInputLocked
                        ? "Second line is locked"
                        : "Enter Second line"
                    }
                    placementSecondaryInputDisabled={placementSecondaryInputLocked}
                    onPlacementSecondaryInputFocus={focusPlacementSecondaryLine}
                    onPlacementInputChange={handlePlacementInputChange}
                    onPlacementSecondaryInputChange={handlePlacementSecondaryInputChange}
                    onPlacementSecondaryInputRemove={handlePlacementSecondaryInputRemove}
                    onPlacementInputSubmit={handlePlacementInputSubmit}
                    showPlacementTextControls={hasPlacementInputText}
                    placementStyleFontSizeInput={fontSizeInput}
                    placementStyleColor={placementControlLayer.textColor}
                    placementStyleFontWeight={placementControlLayer.fontWeight}
                    placementStyleFontStyle={placementControlLayer.fontStyle}
                    placementStyleTextDecoration={placementControlLayer.textDecoration}
                    onPlacementStyleFontSizeInputChange={setFontSizeInput}
                    onPlacementStyleFontSizeCommit={commitPlacementFontSizeInput}
                    onPlacementStyleFontSizeDecrement={() => {
                      const next = Math.max(10, placementControlLayer.fontSize - 1);
                      updatePlacementControlLayer({ fontSize: next });
                      setFontSizeInput(String(next));
                    }}
                    onPlacementStyleFontSizeIncrement={() => {
                      const next = Math.min(64, placementControlLayer.fontSize + 1);
                      updatePlacementControlLayer({ fontSize: next });
                      setFontSizeInput(String(next));
                    }}
                    onPlacementStyleColorChange={(value) =>
                      handlePlacementControlColorChange(value)
                    }
                    onPlacementStyleToggleBold={() =>
                      updatePlacementControlLayer({
                        fontWeight: placementControlLayer.fontWeight === "700" ? "500" : "700",
                      })
                    }
                    onPlacementStyleToggleItalic={() =>
                      updatePlacementControlLayer({
                        fontStyle:
                          placementControlLayer.fontStyle === "italic" ? "normal" : "italic",
                      })
                    }
                    onPlacementStyleToggleUnderline={() =>
                      updatePlacementControlLayer({
                        textDecoration:
                          placementControlLayer.textDecoration === "underline"
                            ? "none"
                            : "underline",
                      })
                    }
                    onDeleteActiveDesign={removeActiveLayerDesign}
                    showPlacementHintText={canvasPlacementSelection !== null}
                    visualSelectedPosition={canvasPlacementSelection}
                    selectedPlacement={canvasPlacementSelection}
                    initialScale={initialScale}
                    zoomScale={zoomScale}
                    zoomTranslate={zoomTranslate}
                    hideZoneBorders={isCanvasPreviewOpen}
                    onImageTransformChange={handleImageTransformChange}
                    onCanvasPointerDown={() => setShowCanvasDesignOverlay(false)}
                    onPlacementZoneSelect={handleCanvasPlacementZoneSelect}
                    onLayerSelect={(idx) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      setShowCanvasDesignOverlay(true);
                      const originalIndex = activeTab.layers.findIndex(
                        (layer) => layer.id === selected.id,
                      );
                      if (originalIndex >= 0) {
                        updateActiveTab({ activeLayerIndex: originalIndex });
                      }
                    }}
                    onLayerContextMenu={(idx, clientX, clientY) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex(
                        (layer) => layer.id === selected.id,
                      );
                      if (originalIndex < 0) return;
                      setShowCanvasDesignOverlay(true);
                      updateActiveTab({ activeLayerIndex: originalIndex });
                      setLayerContextMenu({
                        x: clientX,
                        y: clientY,
                        layerIndex: originalIndex,
                      });
                    }}
                    onElementPresetDrop={handleElementPresetDrop}
                  />
                </div>
              )}
            </div>

            <div
              className={[
                "hidden animate-slideInRight absolute bottom-[300px] right-3 z-20 transition-all duration-500 ease-in-out sm:block sm:bottom-5 sm:right-0",
                isCanvasPreviewOpen || isCanvasActionMenuOpen
                  ? "opacity-0 pointer-events-none sm:translate-x-20"
                  : "opacity-100 sm:translate-x-0",
              ].join(" ")}
              style={{ animationDelay: "220ms", animationFillMode: "backwards" }}
            >
              <div className="inline-flex rounded-lg border border-border bg-background/90 p-1 shadow-sm backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setPreviewMode("flat")}
                  className={[
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    previewMode === "flat"
                      ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                      : "text-muted-foreground hover:text-foreground",
                  ].join(" ")}
                >
                  Flat
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPreviewMode(activeEditorProduct?.supports3d ? "3d" : "flat")
                  }
                  disabled={!activeEditorProduct?.supports3d}
                  className={[
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    previewMode === "3d"
                      ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                      : "text-muted-foreground hover:text-foreground",
                    !activeEditorProduct?.supports3d ? "opacity-40 cursor-not-allowed" : "",
                  ].join(" ")}
                  title={
                    !activeEditorProduct?.supports3d
                      ? "3D preview is disabled for this product"
                      : "Switch to 3D preview"
                  }
                >
                  3D
                </button>
              </div>
            </div>
            </div>
          </section>

          {hasAvailableEditorProducts && (
            <section
              className={[
                "animate-slideInUp absolute inset-x-0 bottom-0 z-30 h-[320px] border-t border-border bg-background/98 px-3 py-3 shadow-[0_-16px_38px_rgba(0,0,0,0.14)] backdrop-blur-md transition-all duration-500 ease-in-out sm:h-[260px] sm:px-6 sm:py-4",
                isCanvasPreviewOpen ? "translate-y-16 opacity-0 pointer-events-none" : "translate-y-0 opacity-100",
              ].join(" ")}
              style={{ animationDelay: "120ms", animationFillMode: "backwards" }}
            >
              <div className="mx-auto flex h-full w-full max-w-[68rem] flex-col gap-3 sm:gap-4">
                <input
                  ref={fontUploadInputRef}
                  type="file"
                  accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                  className="hidden"
                  onClick={(e) => {
                    (e.currentTarget as HTMLInputElement).value = "";
                  }}
                  onChange={(e) => {
                    void handleUploadFont(e.target.files?.[0] ?? null);
                  }}
                />

                <div className="grid grid-cols-1 items-center gap-2 sm:gap-3 md:grid-cols-[220px_1fr_220px]">
                  <div className="relative mx-auto order-1 w-full max-w-[340px] md:order-2 sm:max-w-[420px]">
                    <button
                      type="button"
                      onClick={() => stepCanvasTool(-1)}
                      className="absolute left-0 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 sm:h-9 sm:w-9"
                      aria-label="Previous tool"
                      title="Previous tool"
                    >
                      <ChevronRight className="h-4 w-4 rotate-180" />
                    </button>
                    <div className="flex h-10 items-center justify-center px-10 text-center sm:px-12">
                      <p className="truncate text-xl font-semibold leading-none tracking-tight text-foreground sm:text-2xl">
                        {activeCanvasToolMeta.label}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => stepCanvasTool(1)}
                      className="absolute right-0 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 sm:h-9 sm:w-9"
                      aria-label="Next tool"
                      title="Next tool"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="order-2 w-full md:order-1">
                    {(canvasBottomTool === "text" ||
                      canvasBottomTool === "font-combinations") && (
                      <Input
                        value={fontSearch}
                        onChange={(e) => setFontSearch(e.target.value)}
                        placeholder="Search Fonts"
                        className="h-10"
                      />
                    )}
                    {canvasBottomTool === "elements" && (
                      <Input
                        value={canvasElementSearch}
                        onChange={(e) => setCanvasElementSearch(e.target.value)}
                        placeholder="Search Elements"
                        className="h-10"
                      />
                    )}
                    {canvasBottomTool === "layers" && (
                      <Input
                        value={canvasLayerSearch}
                        onChange={(e) => setCanvasLayerSearch(e.target.value)}
                        placeholder="Search Layers"
                        className="h-10"
                      />
                    )}
                  </div>

                  <div className="order-3 flex justify-start md:justify-end">
                    {canvasBottomTool === "text" && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => fontUploadInputRef.current?.click()}
                        className="hidden h-10 rounded-full px-5 md:inline-flex"
                      >
                        <Upload className="mr-2 h-4 w-4" />
                        Upload Fonts
                      </Button>
                    )}
                    {canvasBottomTool === "uploads" && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-10 rounded-full px-5"
                      >
                        <Upload className="mr-2 h-4 w-4" />
                        Upload Image
                      </Button>
                    )}
                  </div>
                </div>

                <div
                  className={[
                    "min-h-0 flex-1 pr-1",
                    "overflow-y-auto sm:overflow-hidden",
                  ].join(" ")}
                >

                {canvasBottomTool === "placement" && (
                  <div className="flex h-full min-h-[150px] flex-col justify-center gap-4">
                    <div className="mx-auto flex w-full max-w-3xl items-center justify-center gap-2 sm:gap-5">
                      {canvasPlacementPositions.map((pos) => {
                        const isSelected = canvasPlacementSelection === pos.id;
                        return (
                          <button
                            key={`canvas-text-placement-${pos.id}`}
                            type="button"
                            onClick={() => setPlacementForActiveLayerGroup(pos)}
                            className={[
                              "min-w-[80px] flex-1 rounded-full border px-3 py-2 text-sm font-normal transition-all sm:min-w-[120px] sm:px-5 sm:text-lg",
                              isSelected
                                ? "font-semibold border-zinc-900 bg-white text-zinc-900 shadow-[inset_0_0_0_1px_rgb(24,24,27)] dark:border-white dark:bg-zinc-900 dark:text-white"
                                : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-400",
                            ].join(" ")}
                          >
                            {pos.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mx-auto w-full max-w-[440px] px-2 sm:hidden">
                      {canvasPlacementSelection !== null && (
                      <div className="relative space-y-3 rounded-2xl border border-zinc-300 bg-white px-4 py-3 shadow-sm">
                        <div className="space-y-1">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
                            Primary line
                          </p>
                          <input
                            ref={mobilePlacementPrimaryInputRef}
                            type="text"
                            value={placementInputTextValue}
                            disabled={placementInputLocked}
                            placeholder={placementInputLocked ? "Layer is locked" : "Enter Primary Text"}
                            onFocus={focusPlacementPrimaryLine}
                            onClick={focusPlacementPrimaryLine}
                            onChange={(e) => handlePlacementInputChange(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handlePlacementInputSubmit();
                              }
                            }}
                            className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-base text-zinc-700 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
                            title="Primary text line"
                          />
                        </div>

                        {showPlacementSecondaryInput && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
                                Second line
                              </p>
                              <button
                                type="button"
                                onClick={handlePlacementSecondaryInputRemove}
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-red-600 transition-colors hover:bg-red-50 hover:text-red-700"
                                title="Remove second line"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={placementSecondaryInputValue}
                              disabled={placementSecondaryInputLocked}
                              placeholder={
                                placementSecondaryInputLocked
                                  ? "Second line is locked"
                                  : "Enter Second line"
                              }
                              onFocus={focusPlacementSecondaryLine}
                              onClick={focusPlacementSecondaryLine}
                              onChange={(e) =>
                                handlePlacementSecondaryInputChange(e.target.value)
                              }
                              className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-base text-zinc-700 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
                              title="Second text line"
                            />
                          </div>
                        )}

                        {!showPlacementSecondaryInput && (
                          <button
                            type="button"
                            onClick={() =>
                              handlePlacementSecondaryInputChange(
                                placementSecondaryInputValue,
                              )
                            }
                            className="inline-flex items-center gap-2 pl-0.5 text-zinc-500 transition-colors hover:text-zinc-700"
                            title="Add second line"
                          >
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-100 text-zinc-500">
                              <Plus className="h-3.5 w-3.5" />
                            </span>
                            <span className="text-[10px] font-semibold uppercase tracking-[0.08em]">
                              Second line
                            </span>
                          </button>
                        )}
                      </div>
                      )}
                    </div>
                  </div>
                )}

                {canvasBottomTool === "text" && (
                  <div className="flex h-full min-h-0 flex-col gap-3 rounded-2xl border border-border bg-background/70 p-4">
                    <div className="flex min-h-0 flex-1 flex-col gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => fontUploadInputRef.current?.click()}
                          className="h-8 rounded-full px-3 text-xs md:hidden"
                        >
                          <Upload className="mr-1.5 h-3.5 w-3.5" />
                          Upload Fonts
                        </Button>
                        <button
                          type="button"
                          onClick={() => setCanvasTextFontFilter("all")}
                          className={[
                            "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                            canvasTextFontFilter === "all"
                              ? "border-zinc-900 bg-zinc-900 text-white"
                              : "border-border text-muted-foreground hover:border-zinc-400 hover:text-foreground",
                          ].join(" ")}
                        >
                          All Fonts
                        </button>
                        <button
                          type="button"
                          onClick={() => setCanvasTextFontFilter("downloaded")}
                          className={[
                            "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                            canvasTextFontFilter === "downloaded"
                              ? "border-zinc-900 bg-zinc-900 text-white"
                              : "border-border text-muted-foreground hover:border-zinc-400 hover:text-foreground",
                          ].join(" ")}
                        >
                          Downloaded Fonts
                        </button>
                      </div>

                      <div className="flex min-h-0 flex-1 flex-col">
                      <div
                        className="flex cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide pb-2 pr-1"
                        onWheel={handleHorizontalWheelScroll}
                        onMouseDown={handleHorizontalDragStart}
                        onClickCapture={handleHorizontalDragClickCapture}
                      >
                        {canvasTextStyleFonts.map((font) => {
                          const isUsedFont = usedFontValues.has(font.label);
                          return (
                            <button
                              key={`canvas-normal-font-${font.label}`}
                              type="button"
                              onClick={() => applyFontChoice(font.label)}
                              className={[
                                "flex min-w-[260px] flex-col items-start justify-start rounded-xl border bg-background p-3 text-left transition-colors",
                                isUsedFont
                                  ? "border-zinc-900 ring-2 ring-zinc-900/15 dark:border-white dark:ring-white/20"
                                  : "border-border hover:border-zinc-400",
                              ].join(" ")}
                              title={`Use ${font.label}`}
                            >
                              <p
                                className="leading-tight text-2xl font-semibold text-foreground"
                                style={{ fontFamily: font.stack }}
                              >
                                {font.label}
                              </p>
                              <p
                                className="mt-1 text-sm text-muted-foreground"
                                style={{ fontFamily: font.stack }}
                              >
                                {activeLayer.text.trim().slice(0, 24) || "Custom Engraving"}
                              </p>
                            </button>
                          );
                        })}
                        {canvasTextStyleFonts.length === 0 && (
                          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                            {canvasTextFontFilter === "downloaded"
                              ? "No downloaded fonts yet. Upload a font to see it here."
                              : "No fonts matched your search."}
                          </p>
                        )}
                      </div>
                    </div>
                    </div>
                  </div>
                )}

                {canvasBottomTool === "font-combinations" && (
                  <div
                    className="flex cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide pb-1"
                    onWheel={handleHorizontalWheelScroll}
                    onMouseDown={handleHorizontalDragStart}
                    onClickCapture={handleHorizontalDragClickCapture}
                  >
                    {filteredFontCombinations.map((combo) => {
                      const headlineText = getCombinationPreviewText(combo.headline, activeTab.productType);
                      const sublineText = getCombinationPreviewText(combo.subline, activeTab.productType);
                      const isUsedCombo = isFontCombinationUsed(combo);
                      return (
                        <button
                          key={`canvas-combo-${combo.id}`}
                          type="button"
                          onClick={() => applyFontCombination(combo)}
                          className={[
                            "min-w-[190px] rounded-xl border bg-background p-3 text-left transition-colors",
                            isUsedCombo
                              ? "border-zinc-900 ring-2 ring-zinc-900/15 dark:border-white dark:ring-white/20"
                              : "border-border hover:border-zinc-400",
                          ].join(" ")}
                          title={`Apply ${combo.label}`}
                        >
                          <p
                            className="leading-tight text-2xl font-semibold text-foreground"
                            style={{
                              fontFamily: getFontStack(combo.headline.font),
                              fontWeight: combo.headline.fontWeight,
                              fontStyle: combo.headline.fontStyle,
                            }}
                          >
                            {headlineText}
                          </p>
                          <p
                            className="mt-1 text-sm text-muted-foreground"
                            style={{
                              fontFamily: getFontStack(combo.subline.font),
                              fontWeight: combo.subline.fontWeight,
                              fontStyle: combo.subline.fontStyle,
                            }}
                          >
                            {sublineText}
                          </p>
                          <p className="mt-3 text-xs font-semibold text-foreground">{combo.label}</p>
                          <p className="text-[11px] text-muted-foreground">{combo.vibe}</p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {canvasBottomTool === "elements" && (
                  <div className="space-y-3 rounded-2xl border border-border bg-background/70 p-4">
                    <div className="flex flex-wrap gap-2">
                      {(Object.keys(ELEMENT_CATEGORY_LABELS) as ElementCategory[]).map((category) => (
                        <button
                          key={`canvas-element-category-${category}`}
                          type="button"
                          onClick={() => setSelectedElementCategory(category)}
                          className={[
                            "rounded-full border px-3 py-1.5 text-xs font-medium",
                            selectedElementCategory === category
                              ? "border-zinc-900 bg-zinc-900 text-white"
                              : "border-border text-muted-foreground",
                          ].join(" ")}
                        >
                          {ELEMENT_CATEGORY_LABELS[category]}
                        </button>
                      ))}
                    </div>

                    {selectedElementCategory === "ready-made" ? (
                      <>
                        {readyMadeTemplates.length > 0 ? (
                          <div
                            className="flex cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide pb-1"
                            onWheel={handleHorizontalWheelScroll}
                            onMouseDown={handleHorizontalDragStart}
                            onClickCapture={handleHorizontalDragClickCapture}
                          >
                            {readyMadeTemplates.map((tpl) => (
                              <button
                                key={`canvas-rm-${tpl.id}`}
                                type="button"
                                onClick={() => applyReadyMadeTemplate(tpl)}
                                className="min-w-[140px] rounded-xl border border-border bg-background px-3 py-3 transition-colors hover:border-zinc-400"
                                title={`Click to add "${tpl.name}"`}
                              >
                                {tpl.thumbnail_url || tpl.preview_url ? (
                                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded border border-border bg-zinc-50 dark:bg-zinc-900/50 overflow-hidden">
                                    <img
                                      src={tpl.thumbnail_url || tpl.preview_url}
                                      alt={tpl.name}
                                      className="h-full w-full object-cover"
                                    />
                                  </div>
                                ) : (
                                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded border border-dashed border-border bg-zinc-50 dark:bg-zinc-900/50">
                                    <Layers className="h-5 w-5 text-muted-foreground" />
                                  </div>
                                )}
                                <p className="mt-2 truncate text-[11px] text-muted-foreground">{tpl.name}</p>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="py-4 text-center text-xs text-muted-foreground">No ready-made designs available for this product.</p>
                        )}

                        {activeLayer.readyMadePayload && activeLayer.readyMadeValues && (
                          <div className="mt-3 space-y-2 border-t border-border pt-3">
                            <p className="text-xs font-semibold text-foreground">Edit Text Fields</p>
                            {activeLayer.readyMadePayload.editable_fields.map((field) => {
                              const fieldValue = activeLayer.readyMadeValues?.find((v) => v.id === field.id);
                              return (
                                <div key={field.id}>
                                  <label className="block text-[11px] text-muted-foreground mb-1">{field.label}</label>
                                  <input
                                    type="text"
                                    value={fieldValue?.value ?? ""}
                                    onChange={(e) => updateReadyMadeFieldValue(field.id, e.target.value)}
                                    placeholder={field.placeholder}
                                    maxLength={field.max_chars ?? 100}
                                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-primary"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    ) : (
                      <div
                        className="flex cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide pb-1"
                        onWheel={handleHorizontalWheelScroll}
                        onMouseDown={handleHorizontalDragStart}
                        onClickCapture={handleHorizontalDragClickCapture}
                      >
                        {filteredCanvasElementPresets.map((preset) => (
                          <button
                            key={`canvas-element-${preset.id}`}
                            type="button"
                            draggable={!activeLayerLocked}
                            onDragStart={(event) => handleElementPresetDragStart(event, preset)}
                            onClick={() => {
                              void applyElementPreset(preset);
                            }}
                            disabled={activeLayerLocked}
                            className="min-w-[140px] rounded-xl border border-border bg-background px-3 py-3 transition-colors hover:border-zinc-400 disabled:cursor-not-allowed disabled:opacity-50"
                            title={`Drag ${preset.label} to canvas or click to insert`}
                          >
                            {preset.iconifyIcon ? (
                              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded border border-border bg-zinc-50 dark:bg-zinc-900/50">
                                <img
                                  src={buildIconifySvgUrl(preset.iconifyIcon, "#d4d4d8")}
                                  alt={preset.label}
                                  className="h-7 w-7 object-contain"
                                />
                              </div>
                            ) : (
                              <p className="text-sm font-semibold text-foreground">{(preset as { value?: string }).value}</p>
                            )}
                            <p className="mt-2 truncate text-[11px] text-muted-foreground">{preset.label}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {canvasBottomTool === "uploads" && (
                  <div className="space-y-3 rounded-2xl border border-border bg-background/70 p-4">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/svg+xml"
                      className="hidden"
                      onClick={(e) => {
                        (e.currentTarget as HTMLInputElement).value = "";
                      }}
                      onChange={(e) => handleImageUploadFiles(e.target.files)}
                    />

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setCanvasImageFilter("current")}
                        className={[
                          "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                          canvasImageFilter === "current"
                            ? "border-zinc-900 bg-zinc-900 text-white"
                            : "border-border text-muted-foreground hover:border-zinc-400 hover:text-foreground",
                        ].join(" ")}
                      >
                        Current Session
                      </button>
                      <button
                        type="button"
                        onClick={() => setCanvasImageFilter("uploaded")}
                        className={[
                          "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                          canvasImageFilter === "uploaded"
                            ? "border-zinc-900 bg-zinc-900 text-white"
                            : "border-border text-muted-foreground hover:border-zinc-400 hover:text-foreground",
                        ].join(" ")}
                      >
                        Uploaded Images
                      </button>
                    </div>

                    {canvasImageFilter === "current" ? (
                      <>
                        {uploadedImageLayers.length > 0 ? (
                          <div
                            className={
                              uploadedImageLayers.length > 2
                                ? "max-h-28 overflow-y-auto pr-1"
                                : ""
                            }
                          >
                            <div className="grid grid-cols-2 gap-2">
                              {uploadedImageLayers.map((item) => (
                                <div
                                  key={`upload-card-${item.id}`}
                                  className={[
                                    "relative overflow-hidden rounded-xl border bg-zinc-50/80 dark:bg-zinc-900/40",
                                    item.isActive ? "border-primary" : "border-border",
                                  ].join(" ")}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleSelectUploadedImageLayer(item.layerIndex)}
                                    className="w-full"
                                    title={`Use ${item.label}`}
                                  >
                                    <img
                                      src={item.preview ?? ""}
                                      alt={item.label}
                                      className="h-24 w-full object-contain"
                                    />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRemoveUploadedImageLayer(item.layerIndex);
                                    }}
                                    disabled={item.isLocked}
                                    className="absolute right-1.5 top-1.5 inline-flex h-10 w-10 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-white/90 text-red-500 shadow-sm transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-900/90 dark:hover:bg-zinc-900"
                                    title={item.isLocked ? "Layer is locked" : "Delete image"}
                                    aria-label={`Delete ${item.label}`}
                                  >
                                    <Trash2 className="h-5 w-5 sm:h-3.5 sm:w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="flex h-28 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
                            <ImageIcon className="h-4 w-4" />
                            <p>No images yet</p>
                          </div>
                        )}
                      </>
                    ) : (
                      <div
                        className={
                          uploadedImages.length > 2
                            ? "max-h-28 overflow-y-auto pr-1"
                            : ""
                        }
                      >
                        <div className="grid grid-cols-2 gap-2">
                          {uploadedImages.map((image) => (
                            <div
                              key={`uploaded-image-${image.id}`}
                              className="relative overflow-hidden rounded-xl border bg-zinc-50/80 dark:bg-zinc-900/40"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  const url = image.source;
                                  setTabs((prev) =>
                                    prev.map((tab, i) => {
                                      if (i !== activeTabIndex) return tab;
                                      const newLayers = [...tab.layers];
                                      let layerIdx = tab.activeLayerIndex;
                                      const currentLayer = newLayers[layerIdx];

                                      if (!currentLayer) {
                                        const fallbackPosition =
                                          (getProductPositions(tab.productType, tab.knifeOrientation)[0]?.id as
                                            | DesignPosition
                                            | undefined) ?? "center";
                                        newLayers.push(createNewLayer(fallbackPosition));
                                        layerIdx = newLayers.length - 1;
                                      }

                                      const targetLayer = newLayers[layerIdx];
                                      if (!targetLayer || targetLayer.isLocked) return tab;

                                      newLayers[layerIdx] = {
                                        ...targetLayer,
                                        hasOwnDesign: true,
                                        designImageSource: "upload" as const,
                                        elementPresetId: null,
                                        designImageFile: null,
                                        designImagePreview: url,
                                        designImageTransform: getDefaultTransform(
                                          tab.productType,
                                          targetLayer.designPosition,
                                          tab.knifeOrientation,
                                        ),
                                      };

                                      return {
                                        ...tab,
                                        layers: newLayers,
                                      };
                                    })
                                  );
                                }}
                                className="w-full"
                                title={`Use ${image.name}`}
                              >
                                <img
                                  src={image.source}
                                  alt={image.name}
                                  className="h-24 w-full object-contain"
                                />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setUploadedImages((prev) => prev.filter((img) => img.id !== image.id));
                                }}
                                className="absolute right-1.5 top-1.5 inline-flex h-10 w-10 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-white/90 text-red-500 shadow-sm transition-colors hover:bg-white dark:bg-zinc-900/90 dark:hover:bg-zinc-900"
                                title="Delete image"
                                aria-label={`Delete ${image.name}`}
                              >
                                <Trash2 className="h-5 w-5 sm:h-3.5 sm:w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                        {uploadedImages.length === 0 && (
                          <div className="flex h-28 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
                            <ImageIcon className="h-4 w-4" />
                            <p>No uploaded images yet</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {canvasBottomTool === "layers" && (
                  <div className="flex h-full min-h-0 flex-col space-y-3 rounded-2xl border border-border bg-background/70 p-4">
                    <div className="min-h-0 flex-1 overflow-y-auto pr-1 scrollbar-modern overscroll-contain">
                      <div className="space-y-2 pb-3">
                      {filteredCanvasLayers.map(({ layer, layerIndex: li, displayIndex }) => {
                        const isActiveLayer = li === activeTab.activeLayerIndex;
                        const isLayerLocked = layer.isLocked === true;
                        const isLayerVisible = layer.isVisible !== false;
                        const layerName = layer.name?.trim() || `Layer ${displayIndex + 1}`;
                        const isDragOverLayer =
                          dragOverLayerId === layer.id && draggingLayerId !== layer.id;

                        return (
                          <div
                            key={`canvas-layer-${layer.id}`}
                            className={[
                              "flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2",
                              isActiveLayer
                                ? "border-zinc-900 bg-zinc-900 text-white"
                                : "border-border",
                              isDragOverLayer ? "ring-2 ring-zinc-400 ring-inset" : "",
                            ].join(" ")}
                            draggable
                            onDragStart={(event) => handleLayerDragStart(event, layer.id)}
                            onDragOver={(event) => handleLayerDragOver(event, layer.id)}
                            onDrop={(event) => handleLayerDrop(event, layer.id)}
                            onDragEnd={handleLayerDragEnd}
                            onClick={() => {
                              updateActiveTab({ activeLayerIndex: li });
                              setShowCanvasDesignOverlay(true);
                            }}
                            onContextMenu={(event) => openLayerContextMenu(event, li)}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md border border-current/30 bg-black/5">
                                {layer.designImagePreview ? (
                                  <img
                                    src={layer.designImagePreview}
                                    alt={layerName}
                                    className="h-full w-full object-cover"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div
                                    className="flex h-full w-full items-center justify-center px-1 text-center text-[9px] font-semibold uppercase leading-tight"
                                    style={{ color: layer.textColor || "currentColor" }}
                                  >
                                    {(layer.text.trim() || "T").slice(0, 2)}
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => updateActiveTab({ activeLayerIndex: li })}
                                  className="block w-full truncate text-left text-xs font-medium"
                                  title={`Select ${layerName}`}
                                >
                                  {layerName}
                                </button>
                                <p className="truncate text-[10px] opacity-75">
                                  {getLayerPreviewSummary(layer)}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleLayerVisibility(li);
                                }}
                                className="inline-flex h-6 w-6 items-center justify-center rounded border border-current/30"
                                title={isLayerVisible ? "Hide layer" : "Show layer"}
                              >
                                {isLayerVisible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleLayerLock(li);
                                }}
                                className="inline-flex h-6 w-6 items-center justify-center rounded border border-current/30"
                                title={isLayerLocked ? "Unlock layer" : "Lock layer"}
                              >
                                {isLayerLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveLayer(li, li + 1);
                                }}
                                disabled={li === activeTab.layers.length - 1}
                                className="inline-flex h-6 w-6 items-center justify-center rounded border border-current/30 disabled:opacity-40"
                                title="Bring layer forward"
                              >
                                <ChevronUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveLayer(li, li - 1);
                                }}
                                disabled={li === 0}
                                className="inline-flex h-6 w-6 items-center justify-center rounded border border-current/30 disabled:opacity-40"
                                title="Send layer backward"
                              >
                                <ChevronDown className="h-3 w-3" />
                              </button>
                              {activeTab.layers.length > 1 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeLayer(li);
                                  }}
                                  className="inline-flex h-10 w-10 sm:h-6 sm:w-6 items-center justify-center rounded border border-current/30"
                                  title="Delete layer"
                                >
                                  <Trash2 className="h-5 w-5 sm:h-3 sm:w-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      </div>
                    </div>
                  </div>
                )}

                </div>
              </div>
            </section>
          )}
        </main>
        {unsavedLeaveDialog}
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-background text-foreground overflow-hidden">
      <Header onNavigateAttempt={handleHeaderNavigateAttempt} />
      <div className="relative flex flex-1 min-h-0">
        {isMobileToolsOpen && (
          <button
            type="button"
            aria-label="Close tools panel"
            onClick={closeMobileTools}
            className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[1px] lg:hidden"
          />
        )}

        {/* LEFT SIDEBAR */}
        <aside
          className={[
            "fixed inset-y-0 left-0 z-40 w-[88vw] max-w-[420px] flex-shrink-0 border-r border-border bg-white dark:bg-card/90 flex flex-col transition-transform duration-200 lg:static lg:z-auto lg:max-w-none",
            sidebarWidthClass,
            isMobileToolsOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          ].join(" ")}
        >
          {/* Header */}
          <div className="h-[64px] px-4 py-3 border-b border-border">
            <div className="flex h-full items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleBackToHome}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors group"
              >
                <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                Back to Home
              </button>
              <button
                type="button"
                aria-label="Close tools"
                onClick={closeMobileTools}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 lg:hidden"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-1 flex-col min-h-0">

          <div className="relative px-4 py-2 border-b border-border bg-zinc-50/50 dark:bg-zinc-900/25">
            <div className="flex items-center justify-between gap-2">
              <button
                ref={historyToggleRef}
                type="button"
                onClick={() => setIsHistoryExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-foreground hover:text-violet-500"
                title={isHistoryExpanded ? "Collapse history" : "Expand history"}
              >
                History
                <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {historyPast.length}
                </span>
                <ChevronDown className={["h-3 w-3 transition-transform", isHistoryExpanded ? "rotate-180" : ""].join(" ")} />
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleUndoHistory}
                  disabled={historyPast.length === 0}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-[11px] text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Undo (Ctrl/Cmd + Z)"
                >
                  <Undo2 className="h-3 w-3" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={handleRedoHistory}
                  disabled={historyFuture.length === 0}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-[11px] text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Redo (Ctrl/Cmd + Y or Shift + Z)"
                >
                  <Redo2 className="h-3 w-3" />
                  Redo
                </button>
              </div>
            </div>

            {isHistoryExpanded && (
              <div
                ref={historyPopoverRef}
                className="absolute left-4 right-4 top-[calc(100%+0.3rem)] z-50 rounded-lg border border-border bg-background/95 shadow-xl backdrop-blur"
              >
                {recentHistoryEntries.length > 0 ? (
                  <div className="p-2">
                    <p className="mb-1 text-[10px] text-muted-foreground">
                      Click an item to restore that point.
                    </p>
                    <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                      {recentHistoryEntries.map(({ entry, index }) => (
                        <button
                          key={`${entry.label}-${index}`}
                          type="button"
                          onClick={() => jumpToHistoryEntry(index)}
                          className="w-full rounded px-2 py-1 text-left text-[10px] text-muted-foreground hover:bg-zinc-100 hover:text-foreground dark:hover:bg-zinc-800"
                          title={`Restore: ${entry.label}`}
                        >
                          {entry.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="px-2 py-2 text-[10px] text-muted-foreground">No edits yet.</p>
                )}
              </div>
            )}
          </div>

          {/* Tab Bar */}
          <div className="px-4 pt-2.5 pb-0 border-b border-border">
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                ref={tabBarScrollRef}
                className="flex-1 min-w-0 cursor-grab overflow-x-auto overflow-y-hidden scrollbar-hide"
                onMouseDown={handleHorizontalDragStart}
                onClickCapture={handleHorizontalDragClickCapture}
              >
                <div className="flex items-center gap-1 w-max pr-1">
                  {tabs.map((tab, index) => (
                    <div
                      key={tab.id}
                      className={[
                        "group relative flex items-center gap-1.5 px-3 py-1.5 rounded-t-lg text-xs font-medium cursor-pointer transition-all shrink-0 border border-b-0",
                        index === activeTabIndex
                          ? "bg-white dark:bg-card/70 border-border text-foreground -mb-px z-10"
                          : "border-transparent text-muted-foreground hover:text-foreground hover:bg-zinc-50 dark:hover:bg-zinc-800/50",
                        dragOverTabId === tab.id && draggingTabId !== tab.id
                          ? "ring-1 ring-zinc-400 ring-inset"
                          : "",
                      ].join(" ")}
                      draggable={editingTabId !== tab.id}
                      onDragStart={(e) => {
                        setDraggingTabId(tab.id);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", tab.id);
                      }}
                      onDragOver={(e) => {
                        if (!draggingTabId || draggingTabId === tab.id) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (dragOverTabId !== tab.id) {
                          setDragOverTabId(tab.id);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggingTabId && draggingTabId !== tab.id) {
                          reorderTabs(draggingTabId, tab.id);
                        }
                        setDraggingTabId(null);
                        setDragOverTabId(null);
                      }}
                      onDragEnd={() => {
                        setDraggingTabId(null);
                        setDragOverTabId(null);
                      }}
                      onClick={() => handleDesignTabSwitch(index)}
                      onDoubleClick={() => startTabRename(tab)}
                      title="Double-click to rename. Drag to reorder."
                    >
                      {editingTabId === tab.id ? (
                        <input
                          type="text"
                          value={editingTabLabel}
                          onChange={(e) => setEditingTabLabel(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={commitTabRename}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              commitTabRename();
                            }
                            if (e.key === "Escape") {
                              e.preventDefault();
                              cancelTabRename();
                            }
                          }}
                          autoFocus
                          className="h-6 min-w-[96px] rounded border border-border bg-background px-2 text-xs font-medium text-foreground outline-none"
                          title="Design tab name"
                        />
                      ) : (
                        <span>{tab.label}</span>
                      )}
                      {tabs.length > 1 && editingTabId !== tab.id && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeTab(index);
                          }}
                          className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-red-500"
                          title="Remove design tab"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-0.5 ml-1 shrink-0">
                <button
                  type="button"
                  onClick={duplicateTab}
                  className="flex items-center justify-center h-6 w-6 rounded text-muted-foreground hover:text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all"
                  title="Duplicate current design"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={addTab}
                  className="flex items-center justify-center h-6 w-6 rounded text-muted-foreground hover:text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all"
                  title="Add new design tab"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

            <div className="flex flex-1 min-h-0">
              <div className="border-r border-border bg-zinc-50/80 dark:bg-zinc-900/35 py-3 px-2 flex flex-col items-center gap-1.5">
                {EDITOR_TOOL_ITEMS.map((tool) => {
                  const Icon = tool.icon;
                  const active = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => handleEditorToolSwitch(tool.id)}
                      title={tool.label}
                      className={[
                        "w-full flex flex-col items-center justify-center py-2 rounded-lg transition-all border group",
                        active
                          ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-zinc-900 dark:border-white"
                          : "border-transparent text-muted-foreground hover:text-foreground hover:bg-white dark:hover:bg-zinc-800",
                      ].join(" ")}
                    >
                      <Icon className="h-4 w-4 mb-0.5" />
                      <span className="text-[10px] font-medium text-center leading-tight">{tool.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 flex flex-col min-h-0">

          {/* Scrollable content */}
          <ScrollArea className="flex-1" viewportClassName="scrollbar-modern">
            <div className="p-5 space-y-5.5">
              {/* ---- Layer sub-bar ---- */}
              {activeTool === "layers" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Copy className="h-3.5 w-3.5" />
                    Design Layers
                  </h4>
                </div>

                <div className="max-h-[60vh] overflow-y-auto pr-1 scrollbar-modern overscroll-contain">
                  <div className="space-y-1.5 pb-3">
                  {layerDisplayItems.map(({ layer, layerIndex: li, displayIndex }) => {
                    const isActiveLayer = li === activeTab.activeLayerIndex;
                    const layerName = layer.name?.trim() || `Layer ${displayIndex + 1}`;
                    const isLayerLocked = layer.isLocked === true;
                    const isLayerVisible = layer.isVisible !== false;
                    const isDragOverLayer =
                      dragOverLayerId === layer.id && draggingLayerId !== layer.id;
                    return (
                      <div
                        key={layer.id}
                        className={[
                          "group flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-[11px] font-medium transition-all",
                          isActiveLayer
                            ? "bg-violet-600 border-violet-600 text-white"
                            : "border-border text-foreground hover:border-violet-400 hover:text-foreground",
                          !isLayerVisible ? "opacity-60" : "",
                          isDragOverLayer ? "ring-2 ring-violet-300 ring-inset" : "",
                        ].join(" ")}
                        draggable
                        onDragStart={(event) => handleLayerDragStart(event, layer.id)}
                        onDragOver={(event) => handleLayerDragOver(event, layer.id)}
                        onDrop={(event) => handleLayerDrop(event, layer.id)}
                        onDragEnd={handleLayerDragEnd}
                        onClick={() => {
                          updateActiveTab({ activeLayerIndex: li });
                          setShowCanvasDesignOverlay(true);
                        }}
                        onContextMenu={(event) => openLayerContextMenu(event, li)}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md border border-current/30 bg-black/5">
                            {layer.designImagePreview ? (
                              <img
                                src={layer.designImagePreview}
                                alt={layerName}
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <div
                                className="flex h-full w-full items-center justify-center px-1 text-center text-[9px] font-semibold uppercase leading-tight"
                                style={{ color: layer.textColor || "currentColor" }}
                              >
                                {(layer.text.trim() || "T").slice(0, 2)}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              className="block w-full truncate text-left"
                              onClick={() => updateActiveTab({ activeLayerIndex: li })}
                              title={`Select ${layerName}`}
                              aria-label={`Select ${layerName}`}
                            >
                              {layerName}
                            </button>
                            <p className="truncate text-[10px] opacity-75">
                              {getLayerPreviewSummary(layer)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLayerVisibility(li);
                            }}
                            className="inline-flex h-5 w-5 items-center justify-center rounded border border-current/20"
                            title={isLayerVisible ? "Hide layer" : "Show layer"}
                          >
                            {isLayerVisible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLayerLock(li);
                            }}
                            className="inline-flex h-5 w-5 items-center justify-center rounded border border-current/20"
                            title={isLayerLocked ? "Unlock layer" : "Lock layer"}
                          >
                            {isLayerLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              moveLayer(li, li + 1);
                            }}
                            disabled={li === activeTab.layers.length - 1}
                            className="inline-flex h-5 w-5 items-center justify-center rounded border border-current/20 disabled:opacity-40 disabled:cursor-not-allowed"
                            title="Bring layer forward"
                          >
                            <ChevronUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              moveLayer(li, li - 1);
                            }}
                            disabled={li === 0}
                            className="inline-flex h-5 w-5 items-center justify-center rounded border border-current/20 disabled:opacity-40 disabled:cursor-not-allowed"
                            title="Send layer backward"
                          >
                            <ChevronDown className="h-3 w-3" />
                          </button>
                          {activeTab.layers.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeLayer(li);
                              }}
                              className="inline-flex h-10 w-10 sm:h-5 sm:w-5 items-center justify-center rounded border border-current/20 hover:text-red-300"
                              title="Delete layer"
                            >
                              <Trash2 className="h-5 w-5 sm:h-3 sm:w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  </div>
                </div>

                <div className="space-y-1 pt-1">
                  <p className="text-[10px] font-medium text-muted-foreground">Active layer name</p>
                  <Input
                    type="text"
                    value={activeLayerDisplayName}
                    onChange={(e) =>
                      renameLayer(activeTab.activeLayerIndex, e.target.value)
                    }
                    disabled={activeLayerLocked}
                    className="h-9 text-sm"
                    title="Active layer name"
                    aria-label="Active layer name"
                  />
                  {activeLayerLocked && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400">
                      Active layer is locked. Unlock it to edit content.
                    </p>
                  )}
                </div>

                {activeTab.layers.length > 1 && (
                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    <strong>{activeTab.layers.length} layers</strong> overlay on
                    the product simultaneously. Use a new tab for a completely
                    different design.
                  </p>
                )}
              </div>
              )}
              {/* ---- /Layer sub-bar ---- */}

              {/* Custom Text */}
              {activeTool === "text" && (
              <Section
                icon={<Type className="h-3.5 w-3.5" />}
                title={textSidebarView === "fonts" ? "Fonts" : "Engraving Text"}
              >
                <div className="space-y-2.5">
                  <input
                    ref={fontUploadInputRef}
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                    className="hidden"
                    onClick={(e) => {
                      (e.currentTarget as HTMLInputElement).value = "";
                    }}
                    onChange={(e) => {
                      void handleUploadFont(e.target.files?.[0] ?? null);
                    }}
                  />

                  {textSidebarView !== "fonts" && activeLayer.font !== "Playfair Display" && (
                    <>
                      <div className="space-y-1">
                        <p className="text-[10px] font-medium text-muted-foreground">Primary line</p>
                        <Input
                          type="text"
                          placeholder="Enter primary text..."
                          value={activeLayer.text}
                          onChange={(e) =>
                            updateActiveLayer({ text: e.target.value })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              focusOrCreateCompanionLine();
                            }
                          }}
                          className="w-full text-sm"
                          title="Primary text line"
                        />
                      </div>

                      {companionTextLayer ? (
                        <div className="space-y-1">
                          <p className="text-[10px] font-medium text-muted-foreground">Second line</p>
                          <Input
                            ref={secondaryTextInputRef}
                            type="text"
                            placeholder="Enter second line..."
                            value={companionTextLayer.text}
                            onChange={(e) =>
                              updateLayerText(companionTextLayerIndex as number, e.target.value)
                            }
                            className="w-full text-sm"
                            title="Second text line"
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={focusOrCreateCompanionLine}
                          className="w-full rounded-md border border-dashed border-border py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:border-zinc-400 transition-colors"
                          title="Add second line"
                        >
                          Add second line (press Enter)
                        </button>
                      )}

                      {hasTextInputValue && (
                        <div className="pt-1">
                          <div className="rounded-xl border border-zinc-300/90 bg-white px-2 py-1.5 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
                            <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide">
                              <div className="flex items-center gap-1 rounded-xl border border-zinc-300 bg-zinc-50 px-1 dark:border-zinc-700 dark:bg-zinc-800">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = Math.max(10, activeLayer.fontSize - 1);
                                    updateActiveLayer({ fontSize: next });
                                    setFontSizeInput(String(next));
                                  }}
                                  className="h-8 w-7 rounded-lg text-sm text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-700"
                                  title="Decrease size"
                                >
                                  -
                                </button>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={fontSizeInput}
                                  onChange={(e) => setFontSizeInput(e.target.value)}
                                  onBlur={commitFontSizeInput}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      commitFontSizeInput();
                                    }
                                    if (e.key === "Escape") {
                                      e.preventDefault();
                                      setFontSizeInput(String(activeLayer.fontSize));
                                    }
                                  }}
                                  className="h-8 w-12 border-x border-zinc-300 bg-transparent px-1 text-center text-sm text-black dark:text-black caret-black selection:text-black [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:border-zinc-700"
                                  title="Font size"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = Math.min(64, activeLayer.fontSize + 1);
                                    updateActiveLayer({ fontSize: next });
                                    setFontSizeInput(String(next));
                                  }}
                                  className="h-8 w-7 rounded-lg text-sm text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-700"
                                  title="Increase size"
                                >
                                  +
                                </button>
                              </div>

                              {activeTab.productType === "mug-lid" && (
                                <label
                                  className="relative h-9 w-10 rounded-xl border hover:bg-zinc-100 dark:hover:bg-zinc-700 flex items-center justify-center cursor-pointer"
                                  style={{
                                    color: activeLayer.textColor,
                                    borderColor:
                                      activeLayer.textColor.toLowerCase() === "#ffffff"
                                        ? "rgb(212 212 216)"
                                        : `${activeLayer.textColor}88`,
                                    backgroundColor: `${activeLayer.textColor}1f`,
                                  }}
                                  title="Text color"
                                >
                                  <Palette
                                    className="h-4 w-4"
                                    style={{
                                      filter:
                                        "drop-shadow(0 0 1px rgba(0,0,0,0.5)) drop-shadow(0 0 1px rgba(255,255,255,0.35))",
                                    }}
                                  />
                                  <input
                                    type="color"
                                    value={activeLayer.textColor}
                                    onChange={(e) => handleActiveLayerColorChange(e.target.value)}
                                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                    title="Choose text color"
                                  />
                                </label>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveLayer({
                                    fontWeight: activeLayer.fontWeight === "700" ? "500" : "700",
                                  })
                                }
                                className={[
                                  "h-9 w-9 rounded-xl border transition-colors flex items-center justify-center",
                                  activeLayer.fontWeight === "700"
                                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                    : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800",
                                ].join(" ")}
                                title="Bold"
                              >
                                <Bold className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveLayer({
                                    fontStyle: activeLayer.fontStyle === "italic" ? "normal" : "italic",
                                  })
                                }
                                className={[
                                  "h-9 w-9 rounded-xl border transition-colors flex items-center justify-center",
                                  activeLayer.fontStyle === "italic"
                                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                    : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800",
                                ].join(" ")}
                                title="Italic"
                              >
                                <Italic className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveLayer({
                                    textDecoration:
                                      activeLayer.textDecoration === "underline" ? "none" : "underline",
                                  })
                                }
                                className={[
                                  "h-9 w-9 rounded-xl border transition-colors flex items-center justify-center",
                                  activeLayer.textDecoration === "underline"
                                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                    : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800",
                                ].join(" ")}
                                title="Underline"
                              >
                                <Underline className="h-4 w-4" />
                              </button>

                              <span className="mx-1 h-6 w-px bg-zinc-300 dark:bg-zinc-700" />

                              <button
                                type="button"
                                onClick={() => updateActiveLayer({ textAlign: "left" })}
                                className={[
                                  "h-9 w-9 rounded-xl border transition-colors flex items-center justify-center",
                                  activeLayer.textAlign === "left"
                                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                    : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800",
                                ].join(" ")}
                                title="Align left"
                              >
                                <AlignLeft className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => updateActiveLayer({ textAlign: "center" })}
                                className={[
                                  "h-9 w-9 rounded-xl border transition-colors flex items-center justify-center",
                                  activeLayer.textAlign === "center"
                                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                    : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800",
                                ].join(" ")}
                                title="Align center"
                              >
                                <AlignCenter className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => updateActiveLayer({ textAlign: "right" })}
                                className={[
                                  "h-9 w-9 rounded-xl border transition-colors flex items-center justify-center",
                                  activeLayer.textAlign === "right"
                                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                    : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800",
                                ].join(" ")}
                                title="Align right"
                              >
                                <AlignRight className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {textSidebarView === "default" && (
                    <div className="space-y-3">
                      <div className="space-y-2">
                        <p className="text-[10px] font-semibold text-foreground">Text placement</p>
                        <p className="text-[10px] text-muted-foreground">
                          Choose where your text or uploaded design appears on the product.
                        </p>
                        <div className="flex gap-1.5">
                          {shapePositions.map((pos) => {
                            const isSelected = activeLayer.designPosition === pos.id;
                            return (
                              <button
                                key={`text-panel-${pos.id}`}
                                type="button"
                                onClick={() => setPlacementForActiveLayerGroup(pos)}
                                className={[
                                  "flex-1 rounded-lg border py-2 px-2 text-center text-xs font-medium transition-all",
                                  isSelected
                                    ? "border-zinc-900 dark:border-white bg-zinc-900 dark:bg-white text-white dark:text-zinc-900"
                                    : "border-border text-muted-foreground hover:border-zinc-400 hover:text-foreground",
                                ].join(" ")}
                              >
                                {pos.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          type="text"
                          value={fontSearch}
                          onChange={(e) => setFontSearch(e.target.value)}
                          placeholder="Search fonts"
                          className="h-9 text-xs"
                          aria-label="Search fonts"
                        />
                        <button
                          type="button"
                          onClick={() => fontUploadInputRef.current?.click()}
                          disabled={!user}
                          className="h-9 rounded-lg border border-dashed border-border text-[11px] font-medium text-muted-foreground hover:text-foreground hover:border-zinc-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          title={user ? "Upload font" : "Log in to upload fonts"}
                        >
                          Upload Font
                        </button>
                      </div>

                      {filteredUploadedFonts.length > 0 && (
                        <div className="rounded-lg border border-border p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold text-foreground">Uploaded font previews</p>
                          </div>
                          <div className={["mt-2 grid gap-2", comboCardsGridClass].join(" ")}>
                            {filteredUploadedFonts.map((font) => (
                              <button
                                key={`uploaded-preview-${font.name}`}
                                type="button"
                                onClick={() => applyFontChoice(font.name)}
                                className={[
                                  "rounded-lg border px-3 py-2.5 text-left transition-colors",
                                  usedFontValues.has(font.name)
                                    ? "border-zinc-900 ring-2 ring-zinc-900/15 dark:border-white dark:ring-white/20"
                                    : "border-border hover:border-zinc-400 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/35",
                                ].join(" ")}
                                title={`Apply ${font.name}`}
                              >
                                <div className="rounded-md border border-border/70 bg-white dark:bg-zinc-900/50 px-2.5 py-2">
                                  <p
                                    className="leading-tight text-foreground text-base font-semibold"
                                    style={{ fontFamily: getFontStack(font.name) }}
                                  >
                                    {uploadedFontPreviewPrimaryText}
                                  </p>
                                  <p
                                    className="mt-1 leading-tight text-muted-foreground text-xs"
                                    style={{ fontFamily: getFontStack(font.name) }}
                                  >
                                    {uploadedFontPreviewSecondaryText}
                                  </p>
                                </div>
                                <div className="mt-2 flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-foreground truncate">{font.name}</p>
                                  <span className="text-[10px] text-muted-foreground">Custom</span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="rounded-lg border border-border p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold text-foreground">Font combinations</p>
                        </div>
                        <div className={["mt-2 grid gap-2", comboCardsGridClass].join(" ")}>
                          {filteredFontCombinations.map((combo) => {
                            const headlineText = getCombinationPreviewText(combo.headline, activeTab.productType);
                            const sublineText = getCombinationPreviewText(combo.subline, activeTab.productType);
                            const isUsedCombo = isFontCombinationUsed(combo);
                            return (
                            <button
                              key={combo.id}
                              type="button"
                              onClick={() => applyFontCombination(combo)}
                              className={[
                                "rounded-lg border px-3 py-2.5 text-left transition-colors",
                                isUsedCombo
                                  ? "border-zinc-900 ring-2 ring-zinc-900/15 dark:border-white dark:ring-white/20"
                                  : "border-border hover:border-zinc-400 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/35",
                              ].join(" ")}
                              title={`Apply ${combo.label} pairing`}
                            >
                              <div className="rounded-md border border-border/70 bg-white dark:bg-zinc-900/50 px-2.5 py-2">
                                <p
                                  className="leading-tight text-foreground"
                                  style={{
                                    fontFamily: getFontStack(combo.headline.font),
                                    fontWeight: combo.headline.fontWeight,
                                    fontStyle: combo.headline.fontStyle,
                                    fontSize: `${Math.max(18, Math.round(combo.headline.fontSize * 0.78))}px`,
                                    letterSpacing: `${Math.max(0, combo.headline.letterSpacing * 0.9)}px`,
                                  }}
                                >
                                  {headlineText}
                                </p>
                                <p
                                  className="mt-1 leading-tight text-muted-foreground"
                                  style={{
                                    fontFamily: getFontStack(combo.subline.font),
                                    fontWeight: combo.subline.fontWeight,
                                    fontStyle: combo.subline.fontStyle,
                                    fontSize: `${Math.max(11, Math.round(combo.subline.fontSize * 0.9))}px`,
                                    letterSpacing: `${Math.max(0, combo.subline.letterSpacing * 0.9)}px`,
                                  }}
                                >
                                  {sublineText}
                                </p>
                              </div>
                              <div className="mt-2 flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold text-foreground">{combo.label}</p>
                                <span className="text-[10px] text-muted-foreground">{combo.vibe}</span>
                              </div>
                              <p className="text-[10px] text-muted-foreground mt-0.5">
                                {combo.headline.font} + {combo.subline.font}
                              </p>
                            </button>
                            );
                          })}
                          {filteredFontCombinations.length === 0 && (
                            <p className="rounded-md border border-dashed border-border px-2.5 py-3 text-[11px] text-muted-foreground">
                              No combinations found. Try another keyword.
                            </p>
                          )}
                        </div>
                      </div>

                    </div>
                  )}

                  {textSidebarView === "fonts" && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-semibold text-foreground">Fonts</p>
                        <button
                          type="button"
                          onClick={() => setTextSidebarView("default")}
                          className="text-[11px] text-muted-foreground hover:text-foreground"
                        >
                          Back
                        </button>
                      </div>
                      <Input
                        type="text"
                        value={fontSearch}
                        onChange={(e) => setFontSearch(e.target.value)}
                        placeholder="Search fonts"
                        className="h-9 text-xs"
                        aria-label="Search fonts"
                      />
                      <button
                        type="button"
                        onClick={() => fontUploadInputRef.current?.click()}
                        disabled={!user}
                        className="w-full rounded-lg border border-dashed border-border py-2 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:border-zinc-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title={user ? "Upload custom font" : "Log in to upload fonts"}
                      >
                        Upload custom font (.ttf/.otf/.woff/.woff2)
                      </button>

                      <div className="max-h-72 overflow-y-auto scrollbar-modern rounded-lg border border-border bg-zinc-50/60 dark:bg-zinc-900/20">
                        {filteredUploadedFonts.length > 0 && (
                          <div className="border-b border-border">
                            <p className="px-3 pt-3 pb-2 text-xs font-semibold text-foreground">Uploaded fonts</p>
                            <div className="divide-y divide-border">
                              {filteredUploadedFonts.map((font) => {
                                const isUsedFont = usedFontValues.has(font.name);
                                return (
                                  <button
                                    key={`uploaded-${font.name}`}
                                    type="button"
                                    onClick={() => applyFontChoice(font.name)}
                                    className={[
                                      "w-full text-left px-3 py-2.5",
                                      isUsedFont
                                        ? "bg-zinc-100 ring-1 ring-zinc-900/20 dark:bg-zinc-800/40 dark:ring-white/25"
                                        : "hover:bg-zinc-100 dark:hover:bg-zinc-800/50",
                                    ].join(" ")}
                                    title={`Select ${font.name}`}
                                  >
                                    <p
                                      className="text-base font-medium text-foreground"
                                      style={{ fontFamily: getFontStack(font.name) }}
                                    >
                                      {font.name}
                                    </p>
                                    <p className="text-xs text-muted-foreground">Custom upload</p>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {recentlyUsedFonts.length > 0 && (
                          <div className="border-b border-border">
                            <p className="px-3 pt-3 pb-2 text-xs font-semibold text-foreground">Recently used</p>
                            <div className="divide-y divide-border">
                              {recentlyUsedFonts.map((font) => {
                                const isUsedFont = usedFontValues.has(font.value);
                                return (
                                  <button
                                    key={`recent-${font.value}`}
                                    type="button"
                                    onClick={() => applyFontChoice(font.value)}
                                    className={[
                                      "w-full text-left px-3 py-2.5",
                                      isUsedFont
                                        ? "bg-zinc-100 ring-1 ring-zinc-900/20 dark:bg-zinc-800/40 dark:ring-white/25"
                                        : "hover:bg-zinc-100 dark:hover:bg-zinc-800/50",
                                    ].join(" ")}
                                    title={`Select ${font.label}`}
                                  >
                                    <p
                                      className="text-lg font-semibold text-foreground"
                                      style={{ fontFamily: getFontStack(font.value) }}
                                    >
                                      {font.label}
                                    </p>
                                    <p
                                      className="text-sm text-muted-foreground"
                                      style={{ fontFamily: getFontStack(font.value) }}
                                    >
                                      {fontPanelPreviewText}
                                    </p>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {popularFonts.length > 0 && (
                          <div>
                            <p className="px-3 pt-3 pb-2 text-xs font-semibold text-foreground">Popular fonts</p>
                            <div className="divide-y divide-border">
                              {popularFonts.map((font) => {
                                const isUsedFont = usedFontValues.has(font.value);
                                return (
                                  <button
                                    key={`popular-${font.value}`}
                                    type="button"
                                    onClick={() => applyFontChoice(font.value)}
                                    className={[
                                      "w-full text-left px-3 py-2.5",
                                      isUsedFont
                                        ? "bg-zinc-100 ring-1 ring-zinc-900/20 dark:bg-zinc-800/40 dark:ring-white/25"
                                        : "hover:bg-zinc-100 dark:hover:bg-zinc-800/50",
                                    ].join(" ")}
                                    title={`Select ${font.label}`}
                                  >
                                    <p
                                      className="text-lg font-semibold text-foreground"
                                      style={{ fontFamily: getFontStack(font.value) }}
                                    >
                                      {font.label}
                                    </p>
                                    <p
                                      className="text-sm text-muted-foreground"
                                      style={{ fontFamily: getFontStack(font.value) }}
                                    >
                                      {fontPanelPreviewText}
                                    </p>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {recentlyUsedFonts.length === 0 && popularFonts.length === 0 && (
                          <p className="px-3 py-4 text-xs text-muted-foreground">No fonts found for this filter.</p>
                        )}
                      </div>
                    </div>
                  )}

                  {textSidebarView === "effects" && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-semibold text-foreground">Effects & Shape</p>
                        <button
                          type="button"
                          onClick={() => setTextSidebarView("default")}
                          className="text-[11px] text-muted-foreground hover:text-foreground"
                        >
                          Back
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(["none", "shadow", "outline", "engraving"] as const).map((effect) => (
                          <button
                            key={effect}
                            type="button"
                            onClick={() => updateActiveLayer({ textEffect: effect })}
                            className={[
                              "rounded-md border py-1.5 text-[11px] font-medium",
                              activeLayer.textEffect === effect
                                ? "border-zinc-900 dark:border-white bg-zinc-900 dark:bg-white text-white dark:text-zinc-900"
                                : "border-border text-muted-foreground hover:text-foreground",
                            ].join(" ")}
                          >
                            {effect}
                          </button>
                        ))}
                      </div>

                      <div className="rounded-md border border-border px-2 py-2 space-y-1.5">
                        <p className="text-[10px] font-semibold text-foreground">Curved text tool</p>
                        <div className="grid grid-cols-3 gap-1">
                          <button
                            type="button"
                            onClick={() => updateActiveLayer({ curveAmount: 0 })}
                            className={[
                              "rounded border py-1 text-[10px] font-medium",
                              Math.abs(activeLayer.curveAmount) < 5
                                ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                : "border-border text-muted-foreground hover:text-foreground",
                            ].join(" ")}
                          >
                            Off
                          </button>
                          <button
                            type="button"
                            onClick={() => updateActiveLayer({ curveAmount: 70 })}
                            className={[
                              "rounded border py-1 text-[10px] font-medium",
                              activeLayer.curveAmount >= 5
                                ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                : "border-border text-muted-foreground hover:text-foreground",
                            ].join(" ")}
                          >
                            Arc Up
                          </button>
                          <button
                            type="button"
                            onClick={() => updateActiveLayer({ curveAmount: -70 })}
                            className={[
                              "rounded border py-1 text-[10px] font-medium",
                              activeLayer.curveAmount <= -5
                                ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                : "border-border text-muted-foreground hover:text-foreground",
                            ].join(" ")}
                          >
                            Arc Down
                          </button>
                        </div>
                        <label htmlFor="curve-amount" className="block text-[9px] text-muted-foreground">
                          Curve amount: {Math.round(activeLayer.curveAmount)}
                        </label>
                        <input
                          id="curve-amount"
                          type="range"
                          min={-120}
                          max={120}
                          step={2}
                          value={activeLayer.curveAmount}
                          onChange={(e) => updateActiveLayer({ curveAmount: Number(e.target.value) })}
                          className="w-full h-3"
                          title="Curve amount"
                        />
                      </div>

                      {activeLayer.textEffect === "outline" && (
                        <div className="rounded-md border border-border px-2 py-1">
                          <label htmlFor="outline-width" className="block text-[9px] text-muted-foreground">
                            Outline thickness: {activeLayer.outlineWidth.toFixed(1)}
                          </label>
                          <input
                            id="outline-width"
                            type="range"
                            min={0.4}
                            max={4}
                            step={0.1}
                            value={activeLayer.outlineWidth}
                            onChange={(e) => updateActiveLayer({ outlineWidth: Number(e.target.value) })}
                            className="w-full h-3"
                            title="Outline thickness"
                          />
                        </div>
                      )}

                      {activeLayer.textEffect === "shadow" && (
                        <div className="rounded-md border border-border px-2 py-1 space-y-1.5">
                          <div
                            className="flex cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide pb-1"
                            onWheel={handleHorizontalWheelScroll}
                            onMouseDown={handleHorizontalDragStart}
                            onClickCapture={handleHorizontalDragClickCapture}
                          >
                            <input
                              id="shadow-depth"
                              type="range"
                              min={0}
                              max={8}
                              step={0.2}
                              value={activeLayer.shadowDepth}
                              onChange={(e) => updateActiveLayer({ shadowDepth: Number(e.target.value) })}
                              className="w-full h-3"
                              title="Shadow depth"
                            />
                          </div>
                          <div
                            className="flex cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide pb-1"
                            onWheel={handleHorizontalWheelScroll}
                            onMouseDown={handleHorizontalDragStart}
                            onClickCapture={handleHorizontalDragClickCapture}
                          >
                            <input
                              id="shadow-blur"
                              type="range"
                              min={0}
                              max={8}
                              step={0.2}
                              value={activeLayer.shadowBlur}
                              onChange={(e) => updateActiveLayer({ shadowBlur: Number(e.target.value) })}
                              className="w-full h-3"
                              title="Shadow blur"
                            />
                          </div>
                        </div>
                      )}

                      {activeLayer.textEffect === "engraving" && (
                        <div className="rounded-md border border-border px-2 py-2 space-y-1.5">
                          <p className="text-[10px] font-medium text-muted-foreground">Engrave depth style</p>
                          <div className="grid grid-cols-3 gap-1">
                            {(["soft", "deep", "stamped"] as const).map((style) => (
                              <button
                                key={style}
                                type="button"
                                onClick={() => updateActiveLayer({ engravingStyle: style })}
                                className={[
                                  "rounded border py-1 text-[10px] font-medium",
                                  activeLayer.engravingStyle === style
                                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                    : "border-border text-muted-foreground hover:text-foreground",
                                ].join(" ")}
                              >
                                {style}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="rounded-md border border-border px-2 py-1">
                        <label htmlFor="letter-spacing" className="block text-[9px] text-muted-foreground">
                          Letter spacing
                        </label>
                        <input
                          id="letter-spacing"
                          type="range"
                          min={-1}
                          max={6}
                          step={0.5}
                          value={activeLayer.letterSpacing}
                          onChange={(e) => updateActiveLayer({ letterSpacing: Number(e.target.value) })}
                          className="w-full h-3"
                          title="Letter spacing"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </Section>
              )}

              {/* Design Position */}
              {activeTool === "elements" && (
              <Section
                icon={<MapPin className="h-3.5 w-3.5" />}
                title="Element Library"
              >
                                    <div className="space-y-1.5">
                      <p className="text-[10px] font-medium text-muted-foreground">Element placement</p>
                      <div className="flex gap-1.5">
                        {shapePositions.map((pos) => {
                          const isSelected = activeLayer.designPosition === pos.id;
                          return (
                            <button
                              key={`element-pos-${pos.id}`}
                              type="button"
                              onClick={() => setElementPlacementForActiveLayer(pos)}
                              className={[
                                "flex-1 rounded-lg border py-2 px-2 text-center text-xs font-medium transition-all",
                                isSelected
                                  ? "border-zinc-900 dark:border-white bg-zinc-900 dark:bg-white text-white dark:text-zinc-900"
                                  : "border-border text-muted-foreground hover:border-zinc-400 hover:text-foreground",
                              ].join(" ")}
                            >
                              {pos.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                <div className="space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold text-foreground">Library</p>
                      {(activeLayer.text.trim().length > 0 || activeLayer.designImagePreview) && (
                        <button
                          type="button"
                          onClick={clearActiveLayerContent}
                          disabled={activeLayerLocked}
                          className="inline-flex h-6 items-center gap-1 rounded border border-border px-2 text-[10px] text-muted-foreground hover:text-foreground disabled:opacity-50 disabled:cursor-not-allowed"
                          title="Clear active layer content"
                        >
                          <X className="h-3 w-3" />
                          Remove
                        </button>
                      )}
                    </div>



                    <div className="flex gap-1.5">
                      {(Object.keys(ELEMENT_CATEGORY_LABELS) as ElementCategory[]).map((category) => (
                        <button
                          key={category}
                          type="button"
                          onClick={() => setSelectedElementCategory(category)}
                          className={[
                            "flex-1 rounded-lg border py-2 px-2 text-center text-xs font-medium transition-all",
                            selectedElementCategory === category
                              ? "border-zinc-900 dark:border-white bg-zinc-900 dark:bg-white text-white dark:text-zinc-900"
                              : "border-border text-muted-foreground hover:border-zinc-400 hover:text-foreground",
                          ].join(" ")}
                        >
                          {ELEMENT_CATEGORY_LABELS[category]}
                        </button>
                      ))}
                    </div>

                    {selectedElementCategory === "ready-made" ? (
                      <div className="space-y-3">
                        {readyMadeTemplates.length > 0 ? (
                          <div className="grid grid-cols-2 gap-1.5">
                            {readyMadeTemplates.map((tpl) => (
                              <button
                                key={`sidebar-rm-${tpl.id}`}
                                type="button"
                                onClick={() => applyReadyMadeTemplate(tpl)}
                                className="rounded-lg border border-border px-2 py-2 transition-all hover:border-zinc-400"
                                title={`Click to add "${tpl.name}"`}
                              >
                                {tpl.thumbnail_url || tpl.preview_url ? (
                                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded border border-border/80 bg-zinc-50 dark:bg-zinc-900/50 overflow-hidden">
                                    <img
                                      src={tpl.thumbnail_url || tpl.preview_url}
                                      alt={tpl.name}
                                      className="h-full w-full object-cover"
                                    />
                                  </div>
                                ) : (
                                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded border border-dashed border-border/80 bg-zinc-50/50 dark:bg-zinc-900/40">
                                    <Layers className="h-5 w-5 text-muted-foreground" />
                                  </div>
                                )}
                                <p className="mt-1 truncate text-[10px] text-muted-foreground text-center">{tpl.name}</p>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="py-4 text-center text-xs text-muted-foreground">No ready-made designs for this product.</p>
                        )}

                        {activeLayer.readyMadePayload && activeLayer.readyMadeValues && (
                          <div className="space-y-2 border-t border-border pt-3">
                            <p className="text-[10px] font-semibold text-foreground">Edit Text Fields</p>
                            {activeLayer.readyMadePayload.editable_fields.map((field) => {
                              const fieldValue = activeLayer.readyMadeValues?.find((v) => v.id === field.id);
                              return (
                                <div key={field.id}>
                                  <label className="block text-[10px] text-muted-foreground mb-0.5">{field.label}</label>
                                  <input
                                    type="text"
                                    value={fieldValue?.value ?? ""}
                                    onChange={(e) => updateReadyMadeFieldValue(field.id, e.target.value)}
                                    placeholder={field.placeholder}
                                    maxLength={field.max_chars ?? 100}
                                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={clearActiveLayerContent}
                          disabled={activeLayerLocked || (activeLayer.text.trim().length === 0 && !activeLayer.designImagePreview)}
                          className="rounded-lg border border-border px-2 py-2 transition-all hover:border-zinc-400 disabled:opacity-50 disabled:cursor-not-allowed"
                          title="None / clear content"
                        >
                          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded border border-dashed border-border/80 bg-zinc-50/50 dark:bg-zinc-900/40">
                            <X className="h-5 w-5 text-muted-foreground" />
                          </div>
                        </button>
                        {filteredElementPresets.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            draggable={!activeLayerLocked}
                            onDragStart={(event) => handleElementPresetDragStart(event, preset)}
                            onClick={() => {
                              void applyElementPreset(preset);
                            }}
                            disabled={activeLayerLocked}
                            className="rounded-lg border border-border px-2 py-2 transition-all hover:border-zinc-400 disabled:opacity-50 disabled:cursor-not-allowed"
                            title={`Drag ${preset.label} to canvas or click to insert`}
                          >
                            {preset.iconifyIcon ? (
                              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded border border-border/80 bg-zinc-50 dark:bg-zinc-900/50">
                                <img
                                  src={buildIconifySvgUrl(preset.iconifyIcon, "#d4d4d8")}
                                  alt={`${preset.label} graphic`}
                                  title={preset.label}
                                  className="h-7 w-7 object-contain"
                                />
                              </div>
                            ) : (
                              <p
                                className="text-sm font-semibold text-foreground leading-tight text-center"
                                style={{ fontFamily: getFontStack(activeLayer.font) }}
                              >
                                {(preset as { value?: string }).value}
                              </p>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </Section>
              )}

              {/* Design Source */}
              {activeTool === "uploads" && (
              <Section
                icon={<ImageIcon className="h-3.5 w-3.5" />}
                title="Design Source"
              >
                <div className="space-y-3">
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/svg+xml"
                      className="hidden"
                      onClick={(e) => {
                        // Allow re-selecting the same file and still trigger onChange.
                        (e.currentTarget as HTMLInputElement).value = "";
                      }}
                      onChange={(e) => handleImageUploadFiles(e.target.files)}
                    />

                    <div className="space-y-2">
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="h-9 rounded-lg border border-dashed border-border px-3 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:border-zinc-400 transition-colors"
                          title="Upload image"
                        >
                          Upload Image
                        </button>
                      </div>

                      {uploadedImageLayers.length > 0 ? (
                        <div
                          className={
                            uploadedImageLayers.length > 2
                              ? "max-h-28 overflow-y-auto pr-1"
                              : ""
                          }
                        >
                          <div className="grid grid-cols-2 gap-2">
                            {uploadedImageLayers.map((item) => (
                              <div
                                key={`sidebar-upload-${item.id}`}
                                className={[
                                  "relative overflow-hidden rounded-lg border",
                                  item.isActive ? "border-primary" : "border-border",
                                ].join(" ")}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleSelectUploadedImageLayer(item.layerIndex)}
                                  className="w-full"
                                  title={`Use ${item.label}`}
                                >
                                  <img
                                    src={item.preview ?? ""}
                                    alt={item.label}
                                    className="h-20 w-full object-contain bg-zinc-50 dark:bg-muted/30"
                                  />
                                </button>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveUploadedImageLayer(item.layerIndex);
                                  }}
                                  disabled={item.isLocked}
                                  className="absolute right-1.5 top-1.5 inline-flex h-10 w-10 sm:h-5 sm:w-5 items-center justify-center rounded-full bg-white/90 text-red-500 shadow-sm transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-900/90 dark:hover:bg-zinc-900"
                                  title={item.isLocked ? "Layer is locked" : "Delete image"}
                                  aria-label={`Delete ${item.label}`}
                                >
                                  <Trash2 className="h-5 w-5 sm:h-3 sm:w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-600 bg-zinc-50/50 dark:bg-zinc-800/20 py-4 text-xs text-muted-foreground">
                          <ImageIcon className="h-4 w-4 text-zinc-400" />
                          <span>No images yet</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Section>
              )}
            </div>
          </ScrollArea>

          {/* Sticky Footer - CTA */}
          <div className="border-t border-border bg-white dark:bg-card/70 p-4 space-y-2">
            {/* Quantity selector */}
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-muted-foreground">
                Quantity
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.max(editorMinQuantity, q - 1))
                  }
                  disabled={
                    editorOutOfStock ||
                    editorReachedCartLimit ||
                    quantity <= editorMinQuantity
                  }
                  className="h-7 w-7 rounded-md border border-border flex items-center justify-center text-sm font-semibold transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  -
                </button>
                <input
                  type="number"
                  min={editorMinQuantity}
                  max={editorEffectiveMaxQuantity}
                  value={quantity}
                  disabled={editorOutOfStock || editorReachedCartLimit}
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value, 10);
                    if (Number.isNaN(parsed)) {
                      setQuantity(editorMinQuantity);
                      return;
                    }

                    setQuantity(
                      Math.min(
                        Math.max(parsed, editorMinQuantity),
                        editorEffectiveMaxQuantity,
                      ),
                    );
                  }}
                  className="h-7 w-14 rounded-md border border-border bg-transparent px-1 text-center text-sm font-semibold text-foreground tabular-nums outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:border-primary focus:ring-1 focus:ring-primary/60 disabled:opacity-60"
                  aria-label="Quantity"
                  title="Quantity"
                />
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.min(editorEffectiveMaxQuantity, q + 1))
                  }
                  disabled={
                    editorOutOfStock ||
                    editorReachedCartLimit ||
                    quantity >= editorEffectiveMaxQuantity
                  }
                  className="h-7 w-7 rounded-md border border-border flex items-center justify-center text-sm font-semibold transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  +
                </button>
              </div>
            </div>
            <p
              className={`flex items-center gap-1.5 text-[11px] pb-1 ${
                editorOutOfStock
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-muted-foreground"
              }`}
            >
              <AlertCircle className="h-3 w-3 flex-shrink-0" />
              {editorOutOfStock
                ? "Selected product is currently out of stock."
                : editorReachedCartLimit
                  ? `Per-order limit reached. You already have ${editorCurrentCartQuantity} in cart (max ${editorMaxQuantity}).`
                  : `Order range: ${editorMinQuantity}-${editorEffectiveMaxQuantity}`}
            </p>
            <Button
              onClick={openSaveDialog}
              disabled={isLoadingDesign || isSavingDesign}
              variant="outline"
              className="w-full h-10 rounded-lg text-sm font-semibold"
            >
              {isSavingDesign
                ? "Saving..."
                : authLoading
                ? "Checking account..."
                : user
                  ? "Save to My Designs"
                  : "Log in to Save Designs"}
            </Button>
            <Button
              onClick={handleSave}
              disabled={
                !isValid ||
                isLoadingDesign ||
                editorOutOfStock ||
                editorReachedCartLimit
              }
              className="w-full h-10 rounded-lg bg-zinc-900 dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed gap-2"
            >
              <ShoppingCart className="h-4 w-4" />
              Checkout
              <ChevronRight className="h-4 w-4" />
            </Button>
            {!isValid && (
              <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                <AlertCircle className="h-3 w-3 flex-shrink-0" />
                Add text or upload a design to proceed
              </p>
            )}
          </div>
            </div>
          </div>
          </div>
        </aside>

        <button
          type="button"
          aria-label="Resize tools panel"
          title="Drag to resize tools panel"
          onMouseDown={handleSidebarResizeStart}
          className="group relative hidden w-2 flex-shrink-0 cursor-col-resize bg-transparent lg:block"
        >
          <span className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-px bg-border/70 group-hover:bg-zinc-500 transition-colors" />
        </button>

        {/* MAIN CONTENT - Product Preview */}
        <section className="flex flex-1 flex-col min-w-0 bg-zinc-50 dark:bg-zinc-900/30">
          <main className="flex flex-1 flex-col overflow-hidden">
            <div className="flex flex-1 items-center justify-center p-4 sm:p-6 lg:p-8 pt-4">
              <div className="relative w-full max-w-2xl pt-11 sm:pt-12">
                <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2">
                  <div className="pointer-events-auto flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsMobileToolsOpen(true)}
                      className="inline-flex h-8 items-center rounded-lg border border-border bg-background/90 px-2.5 text-xs font-medium text-foreground shadow-sm backdrop-blur hover:bg-zinc-100 dark:hover:bg-zinc-800 lg:hidden"
                    >
                      Tools
                    </button>

                    <div className="relative min-w-0 w-[180px] sm:w-[240px] md:w-[300px]" ref={productPickerRef}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!hasAvailableEditorProducts) return;
                          setIsProductPickerOpen((prev) => !prev);
                        }}
                        disabled={!hasAvailableEditorProducts}
                        className="flex h-8 w-full items-center justify-between rounded-lg border border-border bg-background/90 px-2.5 text-left shadow-sm backdrop-blur disabled:cursor-not-allowed disabled:opacity-60"
                        title="Select customizable product"
                      >
                        <div className="min-w-0 pr-2 text-xs">
                          <span className="hidden font-semibold uppercase tracking-wide text-muted-foreground sm:inline">
                            Products:
                          </span>{" "}
                          <span className="font-medium text-foreground truncate align-middle inline-block max-w-[110px] sm:max-w-[150px] md:max-w-[200px]">
                            {activeEditorProduct?.label || "No customizable products are active"}
                          </span>
                        </div>
                        <div className="ml-2 flex items-center gap-1.5">
                          <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            {availableEditorProducts.length}
                          </span>
                          <ChevronDown
                            className={[
                              "h-3.5 w-3.5 text-muted-foreground transition-transform",
                              isProductPickerOpen ? "rotate-180" : "",
                            ].join(" ")}
                          />
                        </div>
                      </button>

                      {isProductPickerOpen && hasAvailableEditorProducts && (
                        <div className="absolute left-0 right-0 top-[calc(100%+0.35rem)] z-40 rounded-xl border border-border bg-background shadow-xl">
                          <div className="border-b border-border p-2">
                            <Input
                              value={productSearch}
                              onChange={(e) => setProductSearch(e.target.value)}
                              placeholder="Search product"
                              className="h-8 text-xs"
                              aria-label="Search available products"
                              title="Search available products"
                            />
                          </div>
                          <div className="max-h-60 overflow-y-auto p-1.5">
                            {filteredEditorProducts.length === 0 ? (
                              <p className="rounded-md border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
                                No products match your search.
                              </p>
                            ) : (
                              filteredEditorProducts.map((item) => {
                                const isSelected =
                                  item.productId !== null &&
                                  item.productId === selectedEditorProductId;

                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleEditorProductSelect(item)}
                                    className={[
                                      "mb-1 w-full rounded-lg border px-3 py-2 text-left transition-colors",
                                      isSelected
                                        ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                                        : "border-border hover:border-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900/40",
                                    ].join(" ")}
                                    title={`Select ${item.label}`}
                                  >
                                    <div className="flex items-center justify-between gap-3">
                                      <div className="min-w-0">
                                        <p className="truncate text-xs font-semibold">{item.label}</p>
                                        <p
                                          className={[
                                            "truncate text-[10px]",
                                            isSelected ? "text-zinc-200 dark:text-zinc-600" : "text-muted-foreground",
                                          ].join(" ")}
                                        >
                                          {item.categorySlug}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <span
                                          className={[
                                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                            isSelected
                                              ? "bg-zinc-700 text-zinc-100 dark:bg-zinc-300 dark:text-zinc-900"
                                              : "bg-black text-white dark:bg-white dark:text-zinc-900",
                                          ].join(" ")}
                                        >
                                          Customize
                                        </span>
                                        {isSelected && <Check className="h-3.5 w-3.5" />}
                                      </div>
                                    </div>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pointer-events-auto ml-auto flex items-center gap-2">
                    {activeTab.productType === "knife-handle" && (
                      <div className="inline-flex rounded-lg border border-border bg-background/90 p-1 shadow-sm backdrop-blur">
                        <button
                          type="button"
                          onClick={() => setKnifeOrientation("horizontal")}
                          className={[
                            "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                            activeTab.knifeOrientation === "horizontal"
                              ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                              : "text-muted-foreground hover:text-foreground",
                          ].join(" ")}
                        >
                          Horizontal Knife
                        </button>
                        <button
                          type="button"
                          onClick={() => setKnifeOrientation("vertical")}
                          className={[
                            "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                            activeTab.knifeOrientation === "vertical"
                              ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                              : "text-muted-foreground hover:text-foreground",
                          ].join(" ")}
                        >
                          Vertical Knife
                        </button>
                      </div>
                    )}

                    <div className="inline-flex rounded-lg border border-border bg-background/90 p-1 shadow-sm backdrop-blur">
                      <button
                        type="button"
                        onClick={() => setPreviewMode("flat")}
                        className={[
                          "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                          previewMode === "flat"
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                            : "text-muted-foreground hover:text-foreground",
                        ].join(" ")}
                      >
                        Flat
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewMode(
                            activeEditorProduct?.supports3d ? "3d" : "flat",
                          )
                        }
                        disabled={!activeEditorProduct?.supports3d}
                        className={[
                          "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                          previewMode === "3d"
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                            : "text-muted-foreground hover:text-foreground",
                          !activeEditorProduct?.supports3d
                            ? "opacity-40 cursor-not-allowed"
                            : "",
                        ].join(" ")}
                        title={
                          !activeEditorProduct?.supports3d
                            ? "3D preview is disabled for this product"
                            : "Switch to 3D preview"
                        }
                      >
                        3D
                      </button>
                    </div>
                  </div>
                </div>

                {!hasAvailableEditorProducts ? (
                  <div className="rounded-2xl border border-dashed border-border bg-background/70 p-10 text-center">
                    <h3 className="text-base font-semibold text-foreground">
                      No customizable products available
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Enable at least one customizable product in admin to use Design Your Own.
                    </p>
                  </div>
                ) : previewMode === "3d" && activeTab.productType === "chopping-board" ? (
                  <ChoppingBoard3DPreview layers={visibleLayers} />
                ) : (
                  <WoodProductPreview
                    productType={activeTab.productType}
                    productImageUrl={activeEditorProduct?.previewImageUrl}
                    placementsOverride={activeEditorProduct?.placements}
                    imageRotationDeg={activeEditorProduct?.imageRotation ?? 0}
                    imageScale={activeEditorProduct?.imageScale ?? 1}
                    knifeOrientation={activeTab.knifeOrientation}
                    layers={visibleLayers}
                    activeLayerIndex={activeVisibleLayerIndex}
                    hideZoneBorders={false}
                    onImageTransformChange={handleImageTransformChange}
                    onLayerSelect={(idx) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex(
                        (layer) => layer.id === selected.id,
                      );
                      if (originalIndex >= 0) {
                        updateActiveTab({ activeLayerIndex: originalIndex });
                      }
                    }}
                    onLayerContextMenu={(idx, clientX, clientY) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex(
                        (layer) => layer.id === selected.id,
                      );
                      if (originalIndex < 0) return;
                      updateActiveTab({ activeLayerIndex: originalIndex });
                      setLayerContextMenu({
                        x: clientX,
                        y: clientY,
                        layerIndex: originalIndex,
                      });
                    }}
                    onElementPresetDrop={handleElementPresetDrop}
                  />
                )}
              </div>
            </div>

          </main>
        </section>
      </div>

      {unsavedLeaveDialog}

      {layerContextMenu && (
        <div
          className="fixed z-[90] w-44 rounded-lg border border-border bg-background p-1 shadow-xl"
          style={{
            left: Math.max(
              8,
              Math.min(layerContextMenu.x - 4, window.innerWidth - 188),
            ),
            top: Math.max(
              8,
              Math.min(layerContextMenu.y - 4, window.innerHeight - 108),
            ),
          }}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => handleLayerContextMenuAction("front")}
            disabled={layerContextMenu.layerIndex === activeTab.layers.length - 1}
            className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            Bring to Front
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleLayerContextMenuAction("back")}
            disabled={layerContextMenu.layerIndex === 0}
            className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            Send to Back
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {showSaveDialog && (
        <div className="fixed inset-0 !m-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-background p-6 space-y-4">
            <h3 className="text-lg font-semibold text-foreground">Save Design</h3>
            <p className="text-sm text-muted-foreground">
              Give this design a name so it appears in your dashboard.
            </p>
            <Input
              value={designName}
              onChange={(e) => setDesignName(e.target.value)}
              placeholder="My custom wood design"
              disabled={isSavingDesign}
              maxLength={255}
            />
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                onClick={() => setShowSaveDialog(false)}
                disabled={isSavingDesign}
              >
                Cancel
              </Button>
              <Button onClick={() => void handleSaveDesign()} disabled={isSavingDesign}>
                {isSavingDesign ? "Saving..." : "Save Design"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Editor;
