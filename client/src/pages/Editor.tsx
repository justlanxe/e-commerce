import React, {
  useState,
  useMemo,
  useRef,
  useCallback,
  useEffect,
} from "react";
import { createPortal } from "react-dom";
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
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Plus,
  X,
  Copy,
  Shapes,
  Layers,
  Bold,
  Italic,
  Underline,
  Palette,
  ChevronDown,
  Check,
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
import type { ReadyMadeFieldValue, FontDataEntry } from "../utils/readyMadeSvg";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type DesignPosition = string;


interface EditorProductOption {
  id: string;
  productId: number | null;
  productType: string;
  label: string;
  description: string;
  price: number;
  categorySlug: string;
  previewImageUrl: string;
  supports3d: boolean;
  placements: PositionConfig[];
  imageRotation: number;
  imageScale: number;
  customizableImages: string[];
  inStock?: boolean;
  totalStock?: number;
}

interface PositionConfig {
  id: string;
  label: string;
  description: string;
  svgX: number;
  svgY: number;
  rotation?: number;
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
  fontWeight: "400" | "700";
  textDecoration: "none" | "underline";
  textColor: string;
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

interface UploadedFontItem {
  name: string;
  source: string;
}

interface DesignTab {
  id: string;
  label: string;
  productType: string;
  layers: DesignLayer[];
  activeLayerIndex: number;
}

type EditorTool =
  | "templates"
  | "layers"
  | "text"
  | "elements"
  | "uploads";

type TextSidebarView = "default" | "fonts";
type CanvasBottomTool = EditorTool;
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
  fontWeight: "400",
  textDecoration: "none",
  textColor: "#ffffff",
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
  productType: string = "",
): DesignTab => ({
  id: crypto.randomUUID(),
  label,
  productType,
  layers: [createNewLayer()],
  activeLayerIndex: 0,
});

const hydrateTabsFromPayload = (rawPayload: unknown): DesignTab[] | null => {
  if (!rawPayload || typeof rawPayload !== "object") {
    return null;
  }

  const payload = rawPayload as {
    tabs?: Array<{
      productType?: string;
      layers?: Array<{
        text?: string;
        font?: string;
        fontSize?: number;
        fontStyle?: "normal" | "italic";
        fontWeight?: "400" | "700";
        textDecoration?: "none" | "underline";
        textColor?: string;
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
    productType: tab.productType ?? "",
    activeLayerIndex: 0,
    layers:
      tab.layers?.map((layer) => ({
        id: crypto.randomUUID(),
        text: layer.text ?? "",
        font: layer.font ?? "Inter",
        fontSize: layer.fontSize ?? 16,
        fontStyle: layer.fontStyle ?? "normal",
        fontWeight: (layer.fontWeight === "700" ? "700" : "400") as "400" | "700",
        textDecoration: layer.textDecoration ?? "none",
        textColor: layer.textColor ?? "#ffffff",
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

const DEFAULT_POSITION: PositionConfig = {
  id: "center",
  label: "Center",
  description: "Center of the product",
  svgX: 400,
  svgY: 350,
  rotation: 0,
};

const getProductPositions = (): PositionConfig[] => {
  return [DEFAULT_POSITION];
};

const getPlacementAnchor = (
  position: DesignPosition,
): PositionConfig => {
  return { ...DEFAULT_POSITION, id: position };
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
  position: DesignPosition,
): ImageTransform => {
  const pos = getPlacementAnchor(position);
  return { x: pos.svgX, y: pos.svgY, width: 130, height: 130, rotation: 0 };
};

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const getDefaultTextYOffset = (
  hasImage: boolean,
): number => {
  if (!hasImage) return 0;
  return 30;
};

const FONT_COMBINATION_LINE_GAP = 6;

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
  { id: "templates", label: "Templates" },
  { id: "text", label: "Fonts" },
  { id: "elements", label: "Elements" },
  { id: "uploads", label: "Upload Image" },
  { id: "layers", label: "Layers" },
];

function buildToolNavItems(centerIndex: number) {
  const n = CANVAS_BOTTOM_TOOLS.length;
  return [
    { ...CANVAS_BOTTOM_TOOLS[(centerIndex - 2 + n) % n], position: -2 },
    { ...CANVAS_BOTTOM_TOOLS[(centerIndex - 1 + n) % n], position: -1 },
    { ...CANVAS_BOTTOM_TOOLS[centerIndex], position: 0 },
    { ...CANVAS_BOTTOM_TOOLS[(centerIndex + 1) % n], position: 1 },
    { ...CANVAS_BOTTOM_TOOLS[(centerIndex + 2) % n], position: 2 },
  ];
}

const SIDEBAR_WIDTH_CLASSES = [
  "lg:w-[380px]",
  "lg:w-[420px]",
  "lg:w-[460px]",
  "lg:w-[500px]",
  "lg:w-[540px]",
  "lg:w-[580px]",
] as const;

const EDITOR_UPLOADED_FONTS_STORAGE_PREFIX = "editor-uploaded-fonts-v1";
const EDITOR_UPLOADED_IMAGES_STORAGE_PREFIX = "editor-uploaded-images-v1";
const DESIGNS_NOTIFICATION_EVENT = "designs-notification-updated";

type ElementCategory = "graphics";

interface ElementPreset {
  id: string;
  label: string;
  category: ElementCategory;
  value?: string;
  iconifyIcon?: string;
}


const ELEMENT_PRESETS: ElementPreset[] = [
  { id: "icon-knife", label: "Chef Knife", category: "graphics", iconifyIcon: "mdi:knife" },
  { id: "icon-coffee", label: "Coffee", category: "graphics", iconifyIcon: "mdi:coffee" },
  { id: "icon-leaf", label: "Leaf", category: "graphics", iconifyIcon: "mdi:leaf" },
  { id: "icon-cupcake", label: "Cupcake", category: "graphics", iconifyIcon: "mdi:cupcake" },
  { id: "icon-chef-hat", label: "Chef Hat", category: "graphics", iconifyIcon: "mdi:chef-hat" },
  { id: "icon-fire", label: "Flame", category: "graphics", iconifyIcon: "mdi:fire" },
  { id: "icon-cutlery", label: "Cutlery", category: "graphics", iconifyIcon: "mdi:silverware-fork-knife" },
  { id: "badge-hex", label: "Hex Badge", category: "graphics", iconifyIcon: "mdi:hexagon-outline" },
  { id: "badge-seal", label: "Seal Badge", category: "graphics", iconifyIcon: "mdi:seal-variant" },
  { id: "badge-star-circle", label: "Star Circle", category: "graphics", iconifyIcon: "mdi:star-circle-outline" },
  { id: "badge-octagon", label: "Octagon Badge", category: "graphics", iconifyIcon: "mdi:octagon-outline" },
  { id: "badge-bookmark", label: "Bookmark Badge", category: "graphics", iconifyIcon: "mdi:bookmark-box-outline" },
  { id: "graphic-flower", label: "Floral", category: "graphics", iconifyIcon: "mdi:flower" },
  { id: "graphic-star", label: "Star", category: "graphics", iconifyIcon: "mdi:star-four-points-outline" },
  { id: "graphic-sparkles", label: "Sparkles", category: "graphics", iconifyIcon: "mdi:sparkles" },
  { id: "graphic-mandala", label: "Mandala", category: "graphics", iconifyIcon: "mdi:flower-outline" },
  { id: "graphic-wave", label: "Wave", category: "graphics", iconifyIcon: "mdi:waves" },
  { id: "graphic-crown", label: "Crown", category: "graphics", iconifyIcon: "mdi:crown-outline" },
  { id: "graphic-heart", label: "Heart", category: "graphics", iconifyIcon: "mdi:heart-outline" },
];

const ELEMENT_PRESET_DRAG_MIME = "application/x-kst-element-preset";
const UPLOAD_IMAGE_DRAG_MIME = "application/x-kst-upload-image";

const buildIconifySvgUrl = (iconifyIcon: string, colorHex: string): string => {
  const normalized = iconifyIcon.replace(":", "/");
  return `https://api.iconify.design/${normalized}.svg?width=512&height=512&color=${encodeURIComponent(colorHex)}`;
};

const getFontStack = (fontValue: string): string => {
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

const getPreviewImageLayout = () => {
  return { x: 10, y: 0, width: 780, height: 640, rotate: 0 };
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

  const previewLayout = getPreviewImageLayout();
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

  const basePositions = getProductPositions();
  const positionedAnchors = productImageUrl
    ? basePositions.map((position) => ({
        ...position,
        svgX: containedBounds.x + containedBounds.width * 0.5,
        svgY: containedBounds.y + containedBounds.height * 0.48,
      }))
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
      getDefaultTransform(layer.designPosition);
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
    const roleRank = (l: DesignLayer) =>
      l.textLineRole === "primary" ? 0 : l.textLineRole === "secondary" ? 1 : 2;
    const orderedLayers = [...groupedLayers].sort((a, b) => {
      const rankDiff = roleRank(a.layer) - roleRank(b.layer);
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
    const baseY = anchor.svgY + getDefaultTextYOffset(hasImage);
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
    ctx.textAlign = "center";

    ctx.fillStyle = layer.textColor || "#ffffff";
    ctx.fillText(textValue, x, y);
    ctx.restore();
  }

  return canvas.toDataURL("image/jpeg", 0.9);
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
// ProductPreview
// ---------------------------------------------------------------------------

interface ProductPreviewProps {
  productImageUrl?: string;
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
  placementStyleFontWeight?: "400" | "700";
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
  onResizeLive?: (w: number, h: number) => void;
  onResizeEnd?: () => void;
  resizeCapPx?: number;
  onResizePastCap?: (attemptedWidthPx: number) => void;
  onLayerSelect?: (index: number) => void;
  onLayerDoubleClick?: (index: number) => void;
  onLayerContextMenu?: (
    index: number,
    clientX: number,
    clientY: number,
  ) => void;
  onElementPresetDrop?: (
    presetId: string,
    position: DesignPosition | null,
  ) => void;
  onUploadedImageDrop?: (
    imageId: string,
    position: DesignPosition | null,
  ) => void;
  placementsOverride?: PositionConfig[];
  imageRotationDeg?: number;
  imageScale?: number;
}

const ProductPreview: React.FC<ProductPreviewProps> = ({
  productImageUrl,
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
  onResizeLive,
  onResizeEnd,
  resizeCapPx,
  onResizePastCap,
  onLayerSelect,
  onLayerDoubleClick,
  onLayerContextMenu,
  onElementPresetDrop,
  onUploadedImageDrop,
  placementsOverride,
  imageRotationDeg = 0,
  imageScale = 1,
}) => {
  const basePositions = useMemo(
    () => {
      const defaults = getProductPositions();
      // If admin has defined placements, use only those (don't merge with defaults)
      if (placementsOverride && placementsOverride.length > 0) {
        return placementsOverride;
      }
      // Otherwise, use defaults
      return defaults;
    },
    [placementsOverride],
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

  // Clear intrinsic size when URL is removed â€” derived from props, no effect needed.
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
  const capHitFiredRef = useRef(false);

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
    !presentationMode && (Boolean(onElementPresetDrop) || Boolean(onUploadedImageDrop));

  const handleElementDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      if (!previewCanAcceptElementDrop) return;
      const types = Array.from(event.dataTransfer.types);
      if (!types.includes(ELEMENT_PRESET_DRAG_MIME) && !types.includes(UPLOAD_IMAGE_DRAG_MIME)) return;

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
      const hasElement = types.includes(ELEMENT_PRESET_DRAG_MIME);
      const hasUpload = types.includes(UPLOAD_IMAGE_DRAG_MIME);
      if (!hasElement && !hasUpload) {
        setIsElementDragOver(false);
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const nearestPosition = getClosestPositionForDrop(event.clientX, event.clientY);

      if (hasElement) {
        const presetId = event.dataTransfer.getData(ELEMENT_PRESET_DRAG_MIME);
        if (presetId) {
          onElementPresetDrop?.(presetId, nearestPosition);
          if (nearestPosition) onPlacementZoneSelect?.(nearestPosition);
        }
      } else {
        const imageId = event.dataTransfer.getData(UPLOAD_IMAGE_DRAG_MIME);
        if (imageId) {
          onUploadedImageDrop?.(imageId, nearestPosition);
          if (nearestPosition) onPlacementZoneSelect?.(nearestPosition);
        }
      }

      setIsElementDragOver(false);
    },
    [getClosestPositionForDrop, onElementPresetDrop, onUploadedImageDrop, onPlacementZoneSelect, previewCanAcceptElementDrop],
  );

  // Reset drag-over state when preview can no longer accept drops â€” derived state.
  if (!previewCanAcceptElementDrop && isElementDragOver) {
    setIsElementDragOver(false);
  }

  const handleDragStart = useCallback(
    (type: DragType, e: React.PointerEvent<SVGElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (!currentTransform) return;
      (e.currentTarget as SVGElement).setPointerCapture(e.pointerId);
      capHitFiredRef.current = false;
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

    const handleMouseMove = (e: PointerEvent) => {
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

      if (
        type.startsWith("resize") &&
        resizeCapPx &&
        startTransform.width < resizeCapPx &&
        next.width > resizeCapPx
      ) {
        const attempted = next.width;
        const capScale = resizeCapPx / next.width;
        next = { ...next, width: resizeCapPx, height: next.height * capScale };
        if (!capHitFiredRef.current) {
          capHitFiredRef.current = true;
          onResizePastCap?.(Math.round(attempted));
          return; // modal dispatched pointerup — stop updating live state
        }
      }
      latestTransformRef.current = next;
      setLiveTransform(next);
      if (type.startsWith("resize")) {
        onResizeLive?.(Math.round(next.width), Math.round(next.height));
      }
    };

    const handleMouseUp = () => {
      if (latestTransformRef.current && onImageTransformChange) {
        onImageTransformChange(latestTransformRef.current);
      }
      onResizeEnd?.();
      setDragState(null);
      setLiveTransform(null);
      latestTransformRef.current = null;
    };

    document.addEventListener("pointermove", handleMouseMove);
    document.addEventListener("pointerup", handleMouseUp);
    return () => {
      document.removeEventListener("pointermove", handleMouseMove);
      document.removeEventListener("pointerup", handleMouseUp);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragState, toSVGCoords, onImageTransformChange, resizeCapPx, onResizePastCap]);

  // Image dimensions — generic fallback; admin product image determines actual sizing
  const getImageLayout = () => {
    return { x: 80, y: 30, width: 640, height: 580, rotate: 0 };
  };

  const imgLayout = getImageLayout();


  const positions = basePositions;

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
    return (
      <rect
        x={imgLayout.x}
        y={imgLayout.y}
        width={imgLayout.width}
        height={imgLayout.height}
        rx={14}
      />
    );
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
          style={{ cursor: "move", touchAction: "none" }}
          onPointerDown={(e) => handleDragStart("move", e)}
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
            style={{ cursor: "nwse-resize", touchAction: "none" }}
            onPointerDown={(e) => handleDragStart(c.id, e)}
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
          style={{ cursor: "grab", touchAction: "none" }}
          onPointerDown={(e) => handleDragStart("rotate", e)}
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
          touchAction: "none",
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

              const baseZoneW = 220;
              const baseZoneH = 96;
              const dynamicLineAllowance =
                lineCountAtPos > 1 ? Math.min(42, (lineCountAtPos - 1) * 18) : 0;
              const dynamicFontAllowance = Math.max(0, maxFontSizeAtPos - 18);
              const zoneW = baseZoneW;
              const zoneH = Math.min(
                baseZoneH + dynamicLineAllowance + dynamicFontAllowance,
                160,
              );
              const x0 = pos.svgX - zoneW / 2;
              const y0 = pos.svgY - zoneH / 2;
              const x1 = pos.svgX + zoneW / 2;
              const y1 = pos.svgY + zoneH / 2;
              const arm = 14; // corner bracket arm length
              const canSelectPlacement = Boolean(onPlacementZoneSelect) && !presentationMode;
              const isOtherZoneFaded = selectedPlacement !== null && !isActive;
              return (
                <g
                  key={pos.id}
                  data-placement-zone="true"
                  style={{
                    ...(canSelectPlacement ? { cursor: "pointer" } : {}),
                    opacity: isOtherZoneFaded ? 0.2 : 1,
                    transition: "opacity 0.35s ease",
                  }}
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

          const textAnchorValue = "middle";
          const effectFilter = undefined;
          const strokeColor = "rgba(0,0,0,0.25)";
          const strokeW = 0.45;
          const hasImage = hasOwnImage;
          const baseTextY =
            layerPos.svgY + getDefaultTextYOffset(Boolean(hasImage && t));
          const samePositionTextEntries = layers
            .map((entry, entryIdx) => ({ entry, entryIdx }))
            .filter(
              ({ entry }) =>
                Boolean(entry.text) &&
                entry.designPosition === layer.designPosition &&
                entry.textPosition === null,
            );
          const roleRank = (l: DesignLayer) =>
            l.textLineRole === "primary" ? 0 : l.textLineRole === "secondary" ? 1 : 2;
          const orderedSamePositionTextEntries = [...samePositionTextEntries].sort((a, b) => {
            const roleDiff = roleRank(a.entry) - roleRank(b.entry);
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
                    onDoubleClick={
                      !presentationMode
                        ? (e) => {
                            e.stopPropagation();
                            onLayerDoubleClick?.(idx);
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
                    textDecoration={layer.textDecoration}
                    stroke={strokeColor}
                    strokeWidth={strokeW}
                    filter={effectFilter}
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

        {/* Transform handles ï¿½ above all layers, not clipped */}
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
// Pure surcharge helpers (module-level — no state/props dependency)
// ---------------------------------------------------------------------------

const MAX_SIZE_CM = 4;
const OVERSIZE_TRIGGER_CM = 4.1;

const getSurchargeForCm = (cmW: number): { amount: number; label: string } => {
  const extra = cmW - MAX_SIZE_CM;
  if (extra <= 1) return { amount: 50, label: "+1 cm over limit" };
  if (extra <= 2) return { amount: 70, label: "+2 cm over limit" };
  return { amount: 100, label: "+3 cm or more over limit" };
};

const getMultiElementSurcharge = (count: number): { amount: number; label: string } | null => {
  if (count < 2) return null;
  if (count === 2) return { amount: 50, label: "+1 element" };
  if (count === 3) return { amount: 70, label: "+2 elements" };
  return { amount: 100, label: "+3 or more elements" };
};

const getMultiTextPlacementSurcharge = (zoneCount: number): { amount: number; label: string } | null => {
  if (zoneCount < 2) return null;
  if (zoneCount === 2) return { amount: 50, label: "+1 text placement" };
  if (zoneCount === 3) return { amount: 70, label: "+2 text placements" };
  return { amount: 100, label: "+3 text placements" };
};

const getLargeFontSurcharge = (maxSize: number): { amount: number; label: string } | null => {
  if (maxSize <= 20) return null;
  if (maxSize <= 30) return { amount: 50, label: "large font size" };
  return { amount: 70, label: "extra large font size" };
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
  const initialProductType = requestedTemplateProductType || productCategory || "";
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
  const shapeConfig = {
    id: activeTab.productType,
    label: activeTab.label || activeTab.productType,
    positions: getProductPositions(),
    premadeText: [] as { id: string; content: string; x: number; y: number; fontSize: number; anchor: string }[],
    lockBadge: { x: 370, y: 240 },
  };
  const [previewMode, setPreviewMode] = useState<"flat" | "3d">("flat");
  const [canvasPlacementSelection, setCanvasPlacementSelection] = useState<DesignPosition | null>(null);
  const [isCanvasPreviewOpen, setIsCanvasPreviewOpen] = useState(false);
  const [resizeDims, setResizeDims] = useState<{ w: number; h: number } | null>(null);
  const overSizeRevertRef = useRef<ImageTransform | null>(null);
  const lastValidTransformRef = useRef<ImageTransform | null>(null);
  const oversizeWarnedRef = useRef(false);
  const [oversizeAccepted, setOversizeAccepted] = useState(false);
  const [oversizeSurcharges, setOversizeSurcharges] = useState<Record<string, { amount: number; label: string }>>({});
  const [multiElementSurcharge, setMultiElementSurcharge] = useState<{ amount: number; label: string } | null>(null);
  const [multiTextPlacementSurcharge, setMultiTextPlacementSurcharge] = useState<{ amount: number; label: string } | null>(null);
  const [elementTextComboSurcharge, setElementTextComboSurcharge] = useState<{ amount: number; label: string } | null>(null);
  const [largeFontSurcharge, setLargeFontSurcharge] = useState<{ amount: number; label: string } | null>(null);
  const largeFontWarnedRef = useRef(false);
  const [isSurchargeDetailOpen, setIsSurchargeDetailOpen] = useState(false);
  const activeLayerIdRef = useRef<string>("");
  const [initialScale, setInitialScale] = useState(1);
  const [zoomScale, setZoomScale] = useState(1);
  const [zoomTranslate, setZoomTranslate] = useState({ x: 0, y: 0 });
  const [isCanvasActionMenuOpen, setIsCanvasActionMenuOpen] = useState(false);
  const [isCanvasStyleMenuOpen, setIsCanvasStyleMenuOpen] = useState(false);
  const [isMobilePlacementInputOpen, setIsMobilePlacementInputOpen] = useState(false);
  const [canvasBottomTool, setCanvasBottomTool] = useState<CanvasBottomTool>("templates");
  const [toolNavItems, setToolNavItems] = useState(() => buildToolNavItems(0));
  const toolNavCenterIndexRef = useRef(0);
  const isToolNavSlidingRef = useRef(false);
  const toolNavSlideTimeoutRef = useRef<number | null>(null);
  const [showCanvasDesignOverlay, setShowCanvasDesignOverlay] = useState(true);
  const [canvasElementSearch, setCanvasElementSearch] = useState("");
  const [canvasTemplateSearch, setCanvasTemplateSearch] = useState("");
  const [canvasLayerSearch, setCanvasLayerSearch] = useState("");
  const [activeTool, setActiveTool] = useState<EditorTool>("text");
  const [textSidebarView, setTextSidebarView] = useState<TextSidebarView>("default");
  const [sidebarWidthStep, setSidebarWidthStep] = useState(0);
  const [isSidebarResizing, setIsSidebarResizing] = useState(false);
  const [isMobileToolsOpen, setIsMobileToolsOpen] = useState(false);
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
  const canvasActionMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const canvasActionMenuRef = useRef<HTMLDivElement | null>(null);
  const canvasStyleMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const canvasStyleMenuRef = useRef<HTMLDivElement | null>(null);
  const mobilePlacementPrimaryInputRef = useRef<HTMLInputElement | null>(null);
  const secondaryTextInputRef = useRef<HTMLInputElement | null>(null);
  const sidebarDragStartXRef = useRef(0);
  const sidebarDragStartStepRef = useRef(0);
  const toolNavTouchStartXRef = useRef<number | null>(null);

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
  const [uploadedImages, setUploadedImages] = useState<{ id: string; name: string; source: string; width?: number; height?: number }[]>([]);
  const [fontSizeInput, setFontSizeInput] = useState("16");
  const [isLoadingDesign, setIsLoadingDesign] = useState(false);
  const [selectedElementCategory] =
    useState<ElementCategory>("graphics");
  const [readyMadeSubPage, setReadyMadeSubPage] = useState<"pick" | "edit">("pick");
  const [focusedReadyMadeFieldId, setFocusedReadyMadeFieldId] = useState<string | null>(null);
  const readyMadeFieldRefs = useRef<Record<string, HTMLInputElement | null>>({});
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

  useEffect(() => {
    if (editorStage !== "canvas" || isCanvasPreviewOpen) return;
    const handleDeselect = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (target.closest("[data-placement-zone]")) return;
      if (target.closest("input, textarea, button, [role='button'], select")) return;
      setCanvasPlacementSelection(null);
    };
    document.addEventListener("mousedown", handleDeselect);
    return () => document.removeEventListener("mousedown", handleDeselect);
  }, [editorStage, isCanvasPreviewOpen]);

  const uploadedFontsStorageKey = useMemo(
    () => (user?.uid ? `${EDITOR_UPLOADED_FONTS_STORAGE_PREFIX}:${user.uid}` : null),
    [user?.uid],
  );

  const uploadedImagesStorageKey = useMemo(
    () => (user?.uid ? `${EDITOR_UPLOADED_IMAGES_STORAGE_PREFIX}:${user.uid}` : null),
    [user?.uid],
  );

  const hasAvailableEditorProducts = editorProducts.length > 0;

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
    if (!query) return editorProducts;

    return editorProducts.filter((item) => {
      const haystack = [item.label, item.categorySlug, item.productType]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [editorProducts, productSearch]);

  const activeEditorProduct = useMemo(() => {
    if (selectedEditorProductId !== null) {
      const selected = editorProducts.find(
        (item) => item.productId === selectedEditorProductId,
      );
      if (selected) return selected;
    }

    return (
      editorProducts.find(
        (item) => item.productType === activeTab.productType,
      ) ?? editorProducts[0] ?? null
    );
  }, [activeTab.productType, editorProducts, selectedEditorProductId]);

  const editorMinQuantity = 1;
  const editorStockLimit =
    typeof activeEditorProduct?.totalStock === "number"
      ? Math.max(activeEditorProduct.totalStock, 0)
      : undefined;
  const editorMaxQuantity =
    typeof editorStockLimit === "number"
      ? editorStockLimit
      : 100;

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
        Pick<DesignTab, "productType" | "label" | "activeLayerIndex">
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
    (productType: string) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;

          const positions = getProductPositions();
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
              textPosition: null,
              designImageTransform: hasImage
                ? getDefaultTransform(nextPosition)
                : null,
            };
          });

          return {
            ...tab,
            productType,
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
      customizableImages: item.customizableImages || [],
      inStock: item.inStock,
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

        const categoryKey = (productCategory ?? "").toLowerCase().trim();
        const byCategory = mapped.find(
          (p) => (p.categorySlug ?? "").toLowerCase().trim() === categoryKey,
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
    if (next > 20 && !largeFontWarnedRef.current) {
      const surcharge = getLargeFontSurcharge(next);
      showLargeFontModal(
        surcharge?.amount ?? 50,
        () => { largeFontWarnedRef.current = true; },
        () => { updatePlacementControlLayer({ fontSize: 20 }); setFontSizeInput("20"); },
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fontSizeInput, placementControlLayer.fontSize, updatePlacementControlLayer]);

  useEffect(() => {
    setFontSizeInput(String(placementControlLayer.fontSize));
  }, [placementControlLayer.fontSize, placementControlLayer.id]);

  const shapePositions = useMemo(
    () => {
      const defaults = getProductPositions();
      const overrides = activeEditorProduct?.placements;
      // If admin has defined placements, use only those (don't merge with defaults)
      if (overrides && overrides.length > 0) {
        return overrides;
      }
      // Otherwise, use defaults
      return defaults;
    },
    [activeEditorProduct?.placements],
  );

  useEffect(() => {
    if (editorStage !== "canvas") return;
    setCanvasPlacementSelection(null);
    setIsCanvasPreviewOpen(false);
    setCanvasBottomTool("templates");
    setShowCanvasDesignOverlay(true);
    setCanvasElementSearch("");
    setCanvasTemplateSearch("");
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
      const shapePositions = shapeConfig.positions;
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorStage, activeTab.productType]);

  // Reset zoom on desktop when placement is deselected (click outside)
  useEffect(() => {
    const isMobile = window.innerWidth < 640;
    if (isMobile || canvasPlacementSelection !== null) return;
    setZoomScale(1);
    setZoomTranslate({ x: 0, y: 0 });
  }, [canvasPlacementSelection]);

  // Update zoom when placement changes on mobile
  useEffect(() => {
    const isMobile = window.innerWidth < 640;
    if (!isMobile || !canvasPlacementSelection) return;

    const shapePositions = shapeConfig.positions;
    const selectedPosition = shapePositions.find((p) => p.id === canvasPlacementSelection);
    const svgX = selectedPosition?.svgX ?? 400;
    const svgY = selectedPosition?.svgY ?? 350;

    const centerX = 400;
    const centerY = 330;
    const translateX = -(svgX - centerX) * 0.3;
    const translateY = -(svgY - centerY) * 0.3;

    setZoomScale(1.4);
    setZoomTranslate({ x: translateX, y: translateY });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasPlacementSelection, activeTab.productType]);

  // Reactively recompute text-placement surcharge whenever layers change
  useEffect(() => {
    const currentLayers = tabs[activeTabIndex]?.layers ?? [];
    const occupiedZones = new Set(
      currentLayers
        .filter((l) => !l.hasOwnDesign && l.text?.trim())
        .map((l) => l.designPosition),
    ).size;
    setMultiTextPlacementSurcharge(getMultiTextPlacementSurcharge(occupiedZones));
  }, [activeTabIndex, tabs]);

  // Reactively recompute large-font surcharge whenever layers change
  useEffect(() => {
    const currentLayers = tabs[activeTabIndex]?.layers ?? [];
    const maxFontSize = currentLayers
      .filter((l) => !l.hasOwnDesign)
      .reduce((max, l) => Math.max(max, l.fontSize), 0);
    const surcharge = getLargeFontSurcharge(maxFontSize);
    setLargeFontSurcharge(surcharge);
    if (!surcharge) {
      largeFontWarnedRef.current = false;
    }
  }, [activeTabIndex, tabs]);

  // Clear elementTextComboSurcharge when the element+text combo no longer exists
  useEffect(() => {
    const currentLayers = tabs[activeTabIndex]?.layers ?? [];
    const hasElement = currentLayers.some(
      (l) => l.hasOwnDesign && (l.designImageFile !== null || Boolean(l.designImagePreview) || Boolean(l.elementPresetId)),
    );
    const hasText = currentLayers.some((l) => !l.hasOwnDesign && l.text?.trim());
    if (!hasElement || !hasText) setElementTextComboSurcharge(null);
  }, [activeTabIndex, tabs]);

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
    const uploadedFontItems = uploadedFonts.map((font) => ({
      label: font.name,
      value: font.name,
      stack: getFontStack(font.name),
    }));

    const lookup = new Map(
      uploadedFontItems.map((font) => [font.value, font]),
    );

    return recentFontValues
      .map((value) => lookup.get(value))
      .filter((font): font is { label: string; value: string; stack: string } => Boolean(font));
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
        : [...uploadedFontCards, ...systemFontCards];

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

    return "Your Text Here";
  }, [activeLayer?.text]);

  const usedFontValues = useMemo(() => {
    const used = new Set<string>();
    activeTab.layers.forEach((layer) => {
      if (!layer.hasOwnDesign && layer.text.trim().length > 0) {
        used.add(layer.font);
      }
    });
    return used;
  }, [activeTab.layers]);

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

  const filteredReadyMadeTemplates = useMemo(() => {
    const query = canvasTemplateSearch.trim().toLowerCase();
    if (!query) return readyMadeTemplates;
    return readyMadeTemplates.filter((tpl) =>
      tpl.name.toLowerCase().includes(query),
    );
  }, [canvasTemplateSearch, readyMadeTemplates]);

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


  const stepCanvasTool = useCallback((direction: -1 | 1) => {
    if (isToolNavSlidingRef.current) return;
    isToolNavSlidingRef.current = true;
    const currentIndex = toolNavCenterIndexRef.current;
    const n = CANVAS_BOTTOM_TOOLS.length;
    const nextIndex = (currentIndex + direction + n) % n;
    toolNavCenterIndexRef.current = nextIndex;
    const nextTool = CANVAS_BOTTOM_TOOLS[nextIndex].id;
    setCanvasBottomTool(nextTool);
    if (nextTool === "templates") {
      setActiveTool("elements");
    } else {
      setActiveTool(nextTool);
    }
    // Shift all items toward center (items move opposite to navigation direction)
    setToolNavItems((prev) =>
      prev.map((item) => ({ ...item, position: item.position - direction }))
    );
    if (toolNavSlideTimeoutRef.current) clearTimeout(toolNavSlideTimeoutRef.current);
    toolNavSlideTimeoutRef.current = window.setTimeout(() => {
      setToolNavItems(buildToolNavItems(nextIndex));
      isToolNavSlidingRef.current = false;
    }, 360);
  }, []);

  const handleHorizontalWheelScroll = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      const el = event.currentTarget;
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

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

  const showMultiPlacementModal = useCallback((onConfirm: () => void, onCancel: () => void) => {
    if (document.getElementById("kst-multi-placement-modal")) return;

    const overlay = document.createElement("div");
    overlay.id = "kst-multi-placement-modal";
    overlay.style.cssText = "position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.45);padding:16px;";
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:16px;padding:28px;width:100%;max-width:460px;box-shadow:0 25px 60px rgba(0,0,0,0.3);">
        <div style="margin-bottom:16px;">
          <h3 style="margin:0;font-size:17px;font-weight:700;color:#111;">Additional cost applies</h3>
          <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">You already have text in another placement zone. Adding text to <b>multiple placement zones</b> will incur an additional engraving charge of <b>+₱50.00</b>.</p>
        </div>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:20px;">
          <button id="kst-multi-placement-cancel" style="border:1px solid #d1d5db;border-radius:10px;padding:9px 22px;font-size:13px;font-weight:500;color:#374151;background:#fff;cursor:pointer;">Don't use it</button>
          <button id="kst-multi-placement-confirm" style="border-radius:10px;padding:9px 22px;font-size:13px;font-weight:600;color:#fff;background:#ef4444;border:none;cursor:pointer;">Yes, continue</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const closeModal = () => overlay.remove();

    overlay.querySelector("#kst-multi-placement-confirm")?.addEventListener("click", () => {
      closeModal();
      onConfirm();
    });

    overlay.querySelector("#kst-multi-placement-cancel")?.addEventListener("click", () => {
      closeModal();
      onCancel();
    });
  }, []);

  const showLargeFontModal = useCallback((amount: number, onConfirm: () => void, onCancel: () => void) => {
    if (document.getElementById("kst-large-font-modal")) return;
    const overlay = document.createElement("div");
    overlay.id = "kst-large-font-modal";
    overlay.style.cssText = "position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.45);padding:16px;";
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:16px;padding:28px;width:100%;max-width:460px;box-shadow:0 25px 60px rgba(0,0,0,0.3);">
        <div style="margin-bottom:16px;">
          <h3 style="margin:0;font-size:17px;font-weight:700;color:#111;">Additional cost applies</h3>
          <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">Font sizes above <b>20</b> require deeper engraving and will incur an additional charge of <b>+₱${amount}.00</b>.</p>
        </div>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:20px;">
          <button id="kst-large-font-cancel" style="border:1px solid #d1d5db;border-radius:10px;padding:9px 22px;font-size:13px;font-weight:500;color:#374151;background:#fff;cursor:pointer;">Don't use it</button>
          <button id="kst-large-font-confirm" style="border-radius:10px;padding:9px 22px;font-size:13px;font-weight:600;color:#fff;background:#ef4444;border:none;cursor:pointer;">Yes, continue</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    const closeModal = () => overlay.remove();
    overlay.querySelector("#kst-large-font-confirm")?.addEventListener("click", () => { closeModal(); onConfirm(); });
    overlay.querySelector("#kst-large-font-cancel")?.addEventListener("click", () => { closeModal(); onCancel(); });
  }, []);

  const handleCanvasPlacementZoneSelect = useCallback(
    (positionId: DesignPosition) => {
      const position = shapePositions.find((item) => item.id === positionId);
      if (!position) return;

      const applySelection = () => {
        setPlacementForActiveLayerGroup(position);
        handleEditorToolSwitch("text");
        selectCanvasTool("text");
        if (typeof window !== "undefined" && window.innerWidth < 640) {
          setIsMobilePlacementInputOpen(true);
          focusMobilePlacementPrimaryInput();
        } else {
          const centerX = 400;
          const centerY = 330;
          const translateX = -(position.svgX - centerX) * 0.3;
          const translateY = -(position.svgY - centerY) * 0.3;
          setZoomScale(1.5);
          setZoomTranslate({ x: translateX, y: translateY });
        }
      };

      // Check if clicking a new empty placement while another zone already has text.
      // Skip when the user is in elements/uploads mode or the active layer is an image — modal is text-only.
      const currentLayers = tabs[activeTabIndex]?.layers ?? [];
      const activeLayer = currentLayers[tabs[activeTabIndex]?.activeLayerIndex ?? 0];
      const isElementLayer = Boolean(activeLayer?.hasOwnDesign);
      const isElementTool = activeTool === "elements" || activeTool === "uploads";

      if (!isElementLayer && !isElementTool) {
        const hasTextAtDestination = currentLayers.some(
          (l) => !l.hasOwnDesign && l.designPosition === positionId && l.text?.trim(),
        );
        const otherZonesWithText = currentLayers.filter(
          (l) => !l.hasOwnDesign && l.designPosition !== positionId && l.text?.trim(),
        ).length;

        if (!hasTextAtDestination && otherZonesWithText > 0) {
          showMultiPlacementModal(
            () => { applySelection(); },
            () => {},
          );
          return;
        }
      }

      applySelection();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeTool, activeTabIndex, focusMobilePlacementPrimaryInput, setPlacementForActiveLayerGroup, shapePositions, showMultiPlacementModal, tabs],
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
                    position.id,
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
            readyMadeTemplateId: null,
            readyMadePayload: null,
            readyMadeValues: null,
          };
        });
        return { ...tab, layers: nextLayers };
      }),
    );
    setReadyMadeSubPage("pick");
    oversizeWarnedRef.current = false;
    setOversizeAccepted(false);
    {
      const layerId = tabs[activeTabIndex]?.layers[tabs[activeTabIndex]?.activeLayerIndex ?? 0]?.id;
      if (layerId) setOversizeSurcharges(prev => { const next = { ...prev }; delete next[layerId]; return next; });
    }
    const remainingCount = (tabs[activeTabIndex]?.layers.filter(
      (l) => l.hasOwnDesign && (l.designImageFile !== null || Boolean(l.designImagePreview) || Boolean(l.elementPresetId)),
    ).length ?? 1) - 1;
    setMultiElementSurcharge(getMultiElementSurcharge(remainingCount));
  }, [activeTabIndex, tabs]);

  const showMultiElementModal = useCallback((onConfirm: () => void, onCancel: () => void) => {
    if (document.getElementById("kst-multi-element-modal")) return;

    const overlay = document.createElement("div");
    overlay.id = "kst-multi-element-modal";
    overlay.style.cssText = "position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.45);padding:16px;";
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:16px;padding:28px;width:100%;max-width:460px;box-shadow:0 25px 60px rgba(0,0,0,0.3);">
        <div style="margin-bottom:16px;">
          <h3 style="margin:0;font-size:17px;font-weight:700;color:#111;">Additional cost applies</h3>
          <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">You already have an element on the canvas. Adding <b>2 or more elements</b> will incur an additional engraving charge.</p>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
          <thead>
            <tr style="background:#f9fafb;">
              <th style="text-align:left;padding:8px 12px;font-weight:600;color:#374151;border:1px solid #e5e7eb;">Number of elements</th>
              <th style="text-align:right;padding:8px 12px;font-weight:600;color:#374151;border:1px solid #e5e7eb;">Additional Cost</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">2 elements</td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#16a34a;">+ ₱50.00</td>
            </tr>
            <tr style="background:#f9fafb;">
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">3 elements</td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#16a34a;">+ ₱70.00</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">4 or more elements</td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#dc2626;">+ ₱100.00</td>
            </tr>
          </tbody>
        </table>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:10px;">
          <button id="kst-multi-element-cancel" style="border:1px solid #d1d5db;border-radius:10px;padding:9px 22px;font-size:13px;font-weight:500;color:#374151;background:#fff;cursor:pointer;">Don't use it</button>
          <button id="kst-multi-element-confirm" style="border-radius:10px;padding:9px 22px;font-size:13px;font-weight:600;color:#fff;background:#ef4444;border:none;cursor:pointer;">Yes, continue</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const closeModal = () => overlay.remove();

    overlay.querySelector("#kst-multi-element-confirm")?.addEventListener("click", () => {
      closeModal();
      onConfirm();
    });

    overlay.querySelector("#kst-multi-element-cancel")?.addEventListener("click", () => {
      closeModal();
      onCancel();
    });
  }, []);

  const showElementTextComboModal = useCallback((onConfirm: () => void, onCancel: () => void) => {
    if (document.getElementById("kst-element-text-combo-modal")) return;

    const overlay = document.createElement("div");
    overlay.id = "kst-element-text-combo-modal";
    overlay.style.cssText = "position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.45);padding:16px;";
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:16px;padding:28px;width:100%;max-width:460px;box-shadow:0 25px 60px rgba(0,0,0,0.3);">
        <div style="margin-bottom:16px;">
          <h3 style="margin:0;font-size:17px;font-weight:700;color:#111;">Additional cost applies</h3>
          <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">You already have text in your design. Adding a <b>graphic element</b> alongside existing text requires additional engraving work and will incur an additional charge of <b>+₱50.00</b>.</p>
        </div>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:20px;">
          <button id="kst-element-text-combo-cancel" style="border:1px solid #d1d5db;border-radius:10px;padding:9px 22px;font-size:13px;font-weight:500;color:#374151;background:#fff;cursor:pointer;">Don't use it</button>
          <button id="kst-element-text-combo-confirm" style="border-radius:10px;padding:9px 22px;font-size:13px;font-weight:600;color:#fff;background:#ef4444;border:none;cursor:pointer;">Yes, continue</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const closeModal = () => overlay.remove();

    overlay.querySelector("#kst-element-text-combo-confirm")?.addEventListener("click", () => {
      closeModal();
      onConfirm();
    });

    overlay.querySelector("#kst-element-text-combo-cancel")?.addEventListener("click", () => {
      closeModal();
      onCancel();
    });
  }, []);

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

          const applyPreset = () => {
            setTabs((prev) =>
              prev.map((tab, i) => {
                if (i !== activeTabIndex) return tab;
                const newLayers = [...tab.layers];
                let layerIdx = tab.activeLayerIndex;
                const currentLayer = newLayers[layerIdx];

                if (!currentLayer) {
                  const fallbackPosition =
                    (dropPosition ??
                      getProductPositions()[0]?.id as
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
                    targetPosition,
                  ),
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
          };

          const existingElements = tabs[activeTabIndex]?.layers.filter(
            (l) => l.hasOwnDesign && (l.designImageFile !== null || Boolean(l.designImagePreview) || Boolean(l.elementPresetId)),
          ) ?? [];

          const hasTextInPlacements = tabs[activeTabIndex]?.layers.some(
            (l) => !l.hasOwnDesign && l.text?.trim(),
          ) ?? false;

          if (existingElements.length > 0) {
            showMultiElementModal(
              () => {
                applyPreset();
                setMultiElementSurcharge(getMultiElementSurcharge(existingElements.length + 1));
              },
              () => { URL.revokeObjectURL(previewUrl); },
            );
          } else if (hasTextInPlacements) {
            showElementTextComboModal(
              () => {
                applyPreset();
                setElementTextComboSurcharge({ amount: 50, label: "element + text" });
              },
              () => { URL.revokeObjectURL(previewUrl); },
            );
          } else {
            applyPreset();
          }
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
        });
        setActiveTool("text");
        setTextSidebarView("default");
      }
    },
    [
      activeLayer.textColor,
      activeTabIndex,
      addToast,
      updateActiveLayer,
      tabs,
      showMultiElementModal,
      showElementTextComboModal,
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

      const fontEntries: FontDataEntry[] = systemFonts
        .filter((f) => f.font_data)
        .map((f) => ({ name: f.name, font_data: f.font_data! }));

      const blobUrl = renderReadyMadeBlobUrl(payload, initialValues, undefined, fontEntries);

      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const newLayers = [...tab.layers];
          let layerIdx = tab.activeLayerIndex;
          const currentLayer = newLayers[layerIdx];

          if (!currentLayer) {
            const fallbackPosition =
              (getProductPositions()[0]?.id as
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
              targetLayer.designPosition,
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

      addToast(`"${template.name}" added — tap fields to edit text`, "success");
      setShowCanvasDesignOverlay(true);
      setCanvasBottomTool("templates");
      setReadyMadeSubPage("edit");
    },
    [activeTabIndex, addToast, systemFonts],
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

          const fontEntries: FontDataEntry[] = systemFonts
            .filter((f) => f.font_data)
            .map((f) => ({ name: f.name, font_data: f.font_data! }));

          const newBlobUrl = renderReadyMadeBlobUrl(
            layer.readyMadePayload,
            nextValues,
            layer.designImagePreview,
            fontEntries,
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
    [activeTabIndex, systemFonts],
  );

  // Auto-focus a ready-made field input when set via double-click
  useEffect(() => {
    if (!focusedReadyMadeFieldId || readyMadeSubPage !== "edit") return;
    // Small delay to let React render the inputs first
    const timer = setTimeout(() => {
      const el = readyMadeFieldRefs.current[focusedReadyMadeFieldId];
      if (el) {
        el.focus();
        el.select();
      }
      setFocusedReadyMadeFieldId(null);
    }, 100);
    return () => clearTimeout(timer);
  }, [focusedReadyMadeFieldId, readyMadeSubPage]);

  // Reset ready-made sub-page when active layer has no ready-made data
  useEffect(() => {
    if (!activeLayer.readyMadePayload || !activeLayer.readyMadeValues) {
      setReadyMadeSubPage("pick");
    }
  }, [activeLayer.readyMadePayload, activeLayer.readyMadeValues]);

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

  const applyUploadedImage = useCallback(
    (imageUrl: string, dropPosition?: DesignPosition) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const newLayers = [...tab.layers];
          let layerIdx = tab.activeLayerIndex;
          const currentLayer = newLayers[layerIdx];

          if (!currentLayer) {
            const fallbackPosition = dropPosition ?? (getProductPositions()[0]?.id as DesignPosition | undefined) ?? "center";
            newLayers.push(createNewLayer(fallbackPosition));
            layerIdx = newLayers.length - 1;
          } else {
            const shouldCreateLayer =
              currentLayer.isLocked === true ||
              currentLayer.hasOwnDesign ||
              Boolean(currentLayer.designImagePreview) ||
              currentLayer.text.trim().length > 0;

            if (shouldCreateLayer) {
              const targetPosition = dropPosition ?? currentLayer.designPosition;
              newLayers.push(createNewLayer(targetPosition));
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
            designImageFile: null,
            designImagePreview: imageUrl,
            designImageTransform: getDefaultTransform(targetLayer.designPosition),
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

  const handleUploadedImageDragStart = useCallback(
    (event: React.DragEvent<HTMLButtonElement>, imageId: string) => {
      if (activeLayerLocked) {
        event.preventDefault();
        return;
      }
      event.dataTransfer.effectAllowed = "copy";
      event.dataTransfer.setData(UPLOAD_IMAGE_DRAG_MIME, imageId);
      event.dataTransfer.setData("text/plain", "Uploaded Image");
      setShowCanvasDesignOverlay(true);
    },
    [activeLayerLocked],
  );

  const handleUploadedImageDrop = useCallback(
    (imageId: string, dropPosition: DesignPosition | null) => {
      const image = uploadedImages.find((img) => img.id === imageId);
      if (!image) return;

      if (dropPosition) {
        setCanvasPlacementSelection(dropPosition);
      }

      applyUploadedImage(image.source, dropPosition ?? undefined);
    },
    [uploadedImages, applyUploadedImage],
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
                  textColor: styleSource.textColor,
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
                    textColor: styleSource.textColor,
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
                    textColor: styleSource.textColor,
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
            textColor: primaryLayer.textColor,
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
          textColor: currentLayer.textColor,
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
      setRecentFontValues((prev) => {
        const next = [fontValue, ...prev.filter((value) => value !== fontValue)];
        return next.slice(0, 3);
      });

      updateActiveLayer({ font: fontValue });
    },
    [updateActiveLayer],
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

      // Load image dimensions
      const img = new Image();
      img.onload = () => {
        // Save image to localStorage as base64
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          const newImage = {
            id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: file.name,
            source: base64,
            width: img.naturalWidth,
            height: img.naturalHeight,
          };
          setUploadedImages((prev) => [...prev, newImage]);
        };
        reader.readAsDataURL(file);
      };
      img.src = url;

      const applyUpload = () => {
        setTabs((prev) =>
          prev.map((tab, i) => {
            if (i !== activeTabIndex) return tab;
            const newLayers = [...tab.layers];
            let layerIdx = tab.activeLayerIndex;
            const currentLayer = newLayers[layerIdx];

            if (!currentLayer) {
              const fallbackPosition =
                (getProductPositions()[0]?.id as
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
                targetLayer.designPosition,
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
      };

      const existingElements = tabs[activeTabIndex]?.layers.filter(
        (l) => l.hasOwnDesign && (l.designImageFile !== null || Boolean(l.designImagePreview) || Boolean(l.elementPresetId)),
      ) ?? [];

      const hasTextInPlacements = tabs[activeTabIndex]?.layers.some(
        (l) => !l.hasOwnDesign && l.text?.trim(),
      ) ?? false;

      if (existingElements.length > 0) {
        showMultiElementModal(
          () => {
            applyUpload();
            setMultiElementSurcharge(getMultiElementSurcharge(existingElements.length + 1));
          },
          () => { URL.revokeObjectURL(url); },
        );
      } else if (hasTextInPlacements) {
        showElementTextComboModal(
          () => {
            applyUpload();
            setElementTextComboSurcharge({ amount: 50, label: "element + text" });
          },
          () => { URL.revokeObjectURL(url); },
        );
      } else {
        applyUpload();
      }
    },
    [activeTabIndex, tabs, showMultiElementModal, showElementTextComboModal],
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
            readyMadeTemplateId: null,
            readyMadePayload: null,
            readyMadeValues: null,
          };
        });
        return { ...tab, layers: newLayers };
      }),
    );
    setReadyMadeSubPage("pick");
    oversizeWarnedRef.current = false;
    setOversizeAccepted(false);
    {
      const layerId = tabs[activeTabIndex]?.layers[tabs[activeTabIndex]?.activeLayerIndex ?? 0]?.id;
      if (layerId) setOversizeSurcharges(prev => { const next = { ...prev }; delete next[layerId]; return next; });
    }
    const remainingCount = (tabs[activeTabIndex]?.layers.filter(
      (l) => l.hasOwnDesign && (l.designImageFile !== null || Boolean(l.designImagePreview) || Boolean(l.elementPresetId)),
    ).length ?? 1) - 1;
    setMultiElementSurcharge(getMultiElementSurcharge(remainingCount));
  }, [activeTabIndex, tabs]);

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
                  readyMadeTemplateId: null,
                  readyMadePayload: null,
                  readyMadeValues: null,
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

      oversizeWarnedRef.current = false;
      setOversizeAccepted(false);
      {
        const layerId = tabs[activeTabIndex]?.layers[layerIndex]?.id;
        if (layerId) setOversizeSurcharges(prev => { const next = { ...prev }; delete next[layerId]; return next; });
      }
      const remainingCount = (tabs[activeTabIndex]?.layers.filter(
        (l) => l.hasOwnDesign && (l.designImageFile !== null || Boolean(l.designImagePreview) || Boolean(l.elementPresetId)),
      ).length ?? 1) - 1;
      setMultiElementSurcharge(getMultiElementSurcharge(remainingCount));

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    [activeTabIndex, tabs],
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

  const latestIncomingTransformRef = useRef<ImageTransform | null>(null);

  const handleImageTransformChange = useCallback(
    (transform: ImageTransform) => {
      latestIncomingTransformRef.current = transform;
      updateActiveLayer({ designImageTransform: transform });
      const cmW = transform.width * 2.54 / 96;
      if (cmW < OVERSIZE_TRIGGER_CM) {
        lastValidTransformRef.current = transform;
        // Only clear the oversize surcharge for THIS specific layer
        const layerId = activeLayerIdRef.current;
        if (layerId) {
          setOversizeSurcharges(prev => {
            if (!prev[layerId]) return prev;
            const next = { ...prev };
            delete next[layerId];
            return next;
          });
        }
      }
    },
    [updateActiveLayer],
  );

  // Keep a ref in sync so effects/callbacks can read the current active layer ID without stale closures
  activeLayerIdRef.current = tabs[activeTabIndex]?.layers[tabs[activeTabIndex]?.activeLayerIndex ?? 0]?.id ?? "";

  const showOversizeModal = useCallback(() => {
    if (document.getElementById("kst-oversize-modal")) return; // already visible

    const overlay = document.createElement("div");
    overlay.id = "kst-oversize-modal";
    overlay.style.cssText = "position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.45);padding:16px;";
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:16px;padding:28px;width:100%;max-width:460px;box-shadow:0 25px 60px rgba(0,0,0,0.3);">
        <div style="margin-bottom:16px;">
            <h3 style="margin:0;font-size:17px;font-weight:700;color:#111;">Additional cost applies</h3>
            <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">Your element exceeds the <b>4 cm</b> free size limit. An extra engraving charge will be added based on the size range below.</p>
        </div>
        <p style="font-size:12px;color:#9ca3af;margin:0 0 10px 0;">Charges are based on how many cm your element goes <b>over the free 4 cm limit</b>.</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
          <thead>
            <tr style="background:#f9fafb;">
              <th style="text-align:left;padding:8px 12px;font-weight:600;color:#374151;border:1px solid #e5e7eb;">Extra cm over 4 cm</th>
              <th style="text-align:right;padding:8px 12px;font-weight:600;color:#374151;border:1px solid #e5e7eb;">Additional Cost</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">+1 cm &nbsp;<span style="color:#9ca3af;font-size:12px;">(4–5 cm total)</span></td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#16a34a;">+ ₱50.00</td>
            </tr>
            <tr style="background:#f9fafb;">
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">+2 cm &nbsp;<span style="color:#9ca3af;font-size:12px;">(5–6 cm total)</span></td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#16a34a;">+ ₱70.00</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">+3 cm or more &nbsp;<span style="color:#9ca3af;font-size:12px;">(6 cm+ total)</span></td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#dc2626;">+ ₱100.00</td>
            </tr>
          </tbody>
        </table>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:10px;">
          <button id="kst-oversize-revert" style="border:1px solid #d1d5db;border-radius:10px;padding:9px 22px;font-size:13px;font-weight:500;color:#374151;background:#fff;cursor:pointer;">Don't use it</button>
          <button id="kst-oversize-continue" style="border-radius:10px;padding:9px 22px;font-size:13px;font-weight:600;color:#fff;background:#ef4444;border:none;cursor:pointer;">Yes, continue</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    // Stop the active resize drag so the element can't be resized while modal is open
    document.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));

    const closeModal = () => overlay.remove();

    overlay.querySelector("#kst-oversize-continue")?.addEventListener("click", () => {
      oversizeWarnedRef.current = true;
      setOversizeAccepted(true);
      // Set minimum surcharge immediately — resizeDims is never updated when the cap fires
      // because the canvas returns early before calling onResizeLive.
      const layerId = activeLayerIdRef.current;
      if (layerId) setOversizeSurcharges(prev => ({ ...prev, [layerId]: getSurchargeForCm(OVERSIZE_TRIGGER_CM) }));
      closeModal();
    });

    overlay.querySelector("#kst-oversize-revert")?.addEventListener("click", () => {
      // Read the CURRENT layer transform directly from state and cap to 4.0 cm.
      // Refs can be null when a fast drag skips past the threshold without an
      // intermediate handleImageTransformChange call, so reading state is safest.
      const maxSvg = MAX_SIZE_CM * 96 / 2.54;
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const layerIdx = tab.activeLayerIndex;
          return {
            ...tab,
            layers: tab.layers.map((layer, li) => {
              if (li !== layerIdx || !layer.designImageTransform) return layer;
              const t = layer.designImageTransform;
              const scale = t.width > 0 ? maxSvg / t.width : 1;
              const capped: ImageTransform = { ...t, width: maxSvg, height: t.height * scale };
              latestIncomingTransformRef.current = capped;
              lastValidTransformRef.current = capped;
              return { ...layer, designImageTransform: capped };
            }),
          };
        }),
      );
      oversizeWarnedRef.current = false; // allow modal to re-fire on next crossing
      setOversizeAccepted(false);
      const revertLayerId = activeLayerIdRef.current;
      if (revertLayerId) setOversizeSurcharges(prev => { const next = { ...prev }; delete next[revertLayerId]; return next; });
      closeModal();
    });
  }, [activeTabIndex]);

  // Watch resizeDims — update surcharge live per layer (modal is triggered by canvas cap)
  // NOTE: do NOT reset oversizeAccepted here; only reset it when the drag ends (handleResizeEnd).
  useEffect(() => {
    if (!resizeDims) return;
    const cmW = resizeDims.w * 2.54 / 96;
    const layerId = activeLayerIdRef.current;
    if (!layerId) return;
    if (cmW >= OVERSIZE_TRIGGER_CM) {
      setOversizeSurcharges(prev => ({ ...prev, [layerId]: getSurchargeForCm(cmW) }));
    } else {
      setOversizeSurcharges(prev => {
        if (!prev[layerId]) return prev;
        const next = { ...prev };
        delete next[layerId];
        return next;
      });
    }
  }, [resizeDims]);

  // Clean up modal on component unmount
  useEffect(() => {
    return () => { document.getElementById("kst-oversize-modal")?.remove(); };
  }, []);

  const handleResizeLive = useCallback((w: number, h: number) => {
    setResizeDims({ w, h });
  }, []);

  const handleResizeEnd = useCallback(() => {
    const lastTransform = latestIncomingTransformRef.current;
    if (lastTransform) {
      const cmW = lastTransform.width * 2.54 / 96;
      if (cmW < OVERSIZE_TRIGGER_CM) {
        oversizeWarnedRef.current = false;
        setOversizeAccepted(false);
        const layerId = activeLayerIdRef.current;
        if (layerId) {
          setOversizeSurcharges(prev => {
            if (!prev[layerId]) return prev;
            const next = { ...prev };
            delete next[layerId];
            return next;
          });
        }
      }
    }
    setResizeDims(null);
  }, []);

  const handleResizePastCap = useCallback(() => {
    if (oversizeWarnedRef.current) return;
    overSizeRevertRef.current = lastValidTransformRef.current;
    showOversizeModal();
  }, [showOversizeModal]);

  // Design saving state
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [designName, setDesignName] = useState("");
  const [isSavingDesign, setIsSavingDesign] = useState(false);

  const refreshTemplateLibrary = useCallback(async () => {
    setIsLoadingTemplates(true);
    try {
      const templates = await apiService.designTemplates.list({
        page_size: 100,
      });
      setDesignTemplates(templates);
    } catch (error) {
      console.error("Failed to load design templates:", error);
      addToast("Could not load template library.", "warning");
    } finally {
      setIsLoadingTemplates(false);
    }
  }, [addToast]);

  const refreshElementLibrary = useCallback(async () => {
    setIsLoadingElements(true);
    try {
      const elements = await apiService.designElements.list({
        page_size: 200,
      });
      setDesignElements(elements);
    } catch (error) {
      console.error("Failed to load design elements:", error);
      addToast("Could not load element library.", "warning");
    } finally {
      setIsLoadingElements(false);
    }
  }, [addToast]);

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
      const mappedTemplateProduct =
        editorProducts.find(
          (item) => item.productType === targetProductType,
        );

      if (mappedTemplateProduct?.productId) {
        setSelectedEditorProductId(mappedTemplateProduct.productId);
        setSelectedProductCategory(mappedTemplateProduct.categorySlug);
      } else {
        setSelectedEditorProductId(null);
        setSelectedProductCategory("");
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
    [addToast, editorProducts],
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

          // Restore surcharges from loaded design state
          const firstTab = hydratedTabs[0];
          if (firstTab) {
            // Oversize surcharges: check each layer's saved transform
            const initialOversizes: Record<string, { amount: number; label: string }> = {};
            firstTab.layers.forEach((layer) => {
              if (layer.designImageTransform) {
                const cmW = layer.designImageTransform.width * 2.54 / 96;
                if (cmW >= 4.1) {
                  initialOversizes[layer.id] = getSurchargeForCm(cmW);
                }
              }
            });
            if (Object.keys(initialOversizes).length > 0) setOversizeSurcharges(initialOversizes);

            // Multi-element surcharge: count layers with elements
            const elementCount = firstTab.layers.filter(
              (l) => l.hasOwnDesign && (l.designImageFile !== null || Boolean(l.designImagePreview) || Boolean(l.elementPresetId)),
            ).length;
            const initialMulti = getMultiElementSurcharge(elementCount);
            if (initialMulti) setMultiElementSurcharge(initialMulti);
          }
        }

        // Restore the saved product so the correct product image shows in the canvas
        const savedProductId = savedDesign.product ? Number(savedDesign.product) : null;
        if (savedProductId && Number.isFinite(savedProductId) && !initialProductId) {
          setSelectedEditorProductId(savedProductId);
        }
      } catch (error) {
        console.error("Failed to load saved design:", error);
        addToast("Could not load the selected design.", "error");
      } finally {
        setIsLoadingDesign(false);
      }
    };

    loadDesign();
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
                textColor: layer.textColor,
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
        const countKey = `designs:unseenCount:${user.uid}`;
        window.localStorage.setItem(unreadFlagKey, "1");
        const prev = parseInt(window.localStorage.getItem(countKey) || "0", 10);
        window.localStorage.setItem(countKey, String(prev + 1));
        window.dispatchEvent(new Event(DESIGNS_NOTIFICATION_EVENT));
      }

      setSavedDesignSignature(currentDesignSignature);
      setShowSaveDialog(false);
      setDesignName(resolvedDesignName);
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
    productId,
    selectedEditorProductId,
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
                textColor: layer.textColor,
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
      new Set(
        tabs
          .map((tab) => editorProducts.find((p) => p.productType === tab.productType)?.categorySlug)
          .filter(Boolean),
      ),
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

        const preferredCategoryKey = (preferredCategory ?? "").toLowerCase().trim();
        const matchingProducts = candidateProducts.filter((p) => {
          const productCategoryKey = (p.categorySlug ?? "").toLowerCase().trim();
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
        layers: await Promise.all(
          tab.layers.map(async (layer) => ({
            text: layer.text,
            font: layer.font,
            fontSize: layer.fontSize,
            fontStyle: layer.fontStyle,
            fontWeight: layer.fontWeight,
            textDecoration: layer.textDecoration,
            textColor: layer.textColor,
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

      const productMinQuantity = 1;
      const productStockLimit =
        typeof product.totalStock === "number"
          ? Math.max(product.totalStock, 0)
          : undefined;
      const productMaxQuantity =
        typeof productStockLimit === "number"
          ? productStockLimit
          : 100;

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
        price: product.price + Object.values(oversizeSurcharges).reduce((s, v) => s + v.amount, 0) + (multiElementSurcharge?.amount ?? 0) + (multiTextPlacementSurcharge?.amount ?? 0) + (elementTextComboSurcharge?.amount ?? 0) + (largeFontSurcharge?.amount ?? 0),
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
          ...(Object.keys(oversizeSurcharges).length > 0 ? { oversizeSurcharges } : {}),
          ...(multiElementSurcharge ? { multiElementSurcharge } : {}),
          ...(multiTextPlacementSurcharge ? { multiTextPlacementSurcharge } : {}),
          ...(elementTextComboSurcharge ? { elementTextComboSurcharge } : {}),
          ...(largeFontSurcharge ? { largeFontSurcharge } : {}),
        },
      });

      addToast("Custom design added to cart", "success");
      navigate("/checkout");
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
    editorProducts,
    oversizeSurcharges,
    multiElementSurcharge,
    multiTextPlacementSurcharge,
    elementTextComboSurcharge,
    largeFontSurcharge,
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

  const selectCanvasTool = useCallback((toolId: CanvasBottomTool) => {
    const idx = CANVAS_BOTTOM_TOOLS.findIndex((t) => t.id === toolId);
    if (idx < 0) return;
    toolNavCenterIndexRef.current = idx;
    isToolNavSlidingRef.current = false;
    if (toolNavSlideTimeoutRef.current) clearTimeout(toolNavSlideTimeoutRef.current);
    setCanvasBottomTool(toolId);
    setToolNavItems(buildToolNavItems(idx));
  }, []);

  const switchToolForLayer = useCallback(
    (layer: DesignLayer) => {
      if (layer.readyMadePayload && layer.readyMadeValues) return;
      let tool: EditorTool;
      let canvasTool: CanvasBottomTool;
      if (layer.hasOwnDesign && layer.elementPresetId) {
        tool = "elements";
        canvasTool = "elements";
      } else if (layer.hasOwnDesign && layer.designImagePreview) {
        tool = "uploads";
        canvasTool = "uploads";
      } else {
        tool = "text";
        canvasTool = "text";
      }
      handleEditorToolSwitch(tool);
      selectCanvasTool(canvasTool);
    },
    [handleEditorToolSwitch, selectCanvasTool],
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
    setCanvasBottomTool("templates");
    setShowCanvasDesignOverlay(true);
    setPreviewMode("flat");
    setActiveTool("text");
    setTextSidebarView("default");
    setFontSizeInput("16");
    setShowSaveDialog(false);
    setDesignName("");
    setSavedDesignId(designId);
    setSavedDesignSignature(null);
  }, [designId, initialProductType]);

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
                Showing 1-{editorProducts.length} of {editorProducts.length} products
              </p>
              <select
                className="h-11 rounded-xl border border-border bg-background px-4 text-sm font-semibold text-foreground shadow-[0_8px_20px_rgba(15,23,42,0.06)] outline-none dark:shadow-[0_8px_20px_rgba(0,0,0,0.24)]"
                title="Sort products"
                defaultValue="popular"
              >
                <option value="popular">Most Popular</option>
              </select>
            </div>

            {editorProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-12 text-center">
                <p className="text-lg font-semibold text-foreground">No personalized products available</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Enable customizable products in admin to show them here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:gap-4 md:gap-6 md:grid-cols-2 xl:grid-cols-3">
                {editorProducts.map((item, idx) => (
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
    const _surchargeLines: { amount: number; label: string }[] = [
      ...Object.values(oversizeSurcharges),
      ...(multiElementSurcharge ? [multiElementSurcharge] : []),
      ...(multiTextPlacementSurcharge ? [multiTextPlacementSurcharge] : []),
      ...(elementTextComboSurcharge ? [elementTextComboSurcharge] : []),
      ...(largeFontSurcharge ? [largeFontSurcharge] : []),
    ];
    const _totalSurcharge = _surchargeLines.reduce((s, v) => s + v.amount, 0);
    const _basePrice = activeEditorProduct?.price || 0;
    const _fmtTotal = Number(_basePrice + _totalSurcharge).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (
      <div className="flex h-screen flex-col bg-background text-foreground overflow-hidden">
        <div
          className={[
            "shrink-0 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
            isCanvasPreviewOpen
              ? "max-h-0 -translate-y-full opacity-0 pointer-events-none overflow-hidden"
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
            "relative flex-1 min-h-0 transition-[padding] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
            isCanvasPreviewOpen ? "pb-0 pt-0" : "pb-[340px] pt-5 sm:pb-[286px] sm:pt-6",
          ].join(" ")}>
            <div className="relative mx-auto h-full w-full max-w-7xl px-10 sm:px-4 md:px-10">
            <button
              type="button"
              onClick={handleLeaveDesignEditor}
              className={[
                "animate-slideInLeft absolute left-2 top-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-900 bg-transparent text-sm text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10 sm:left-0 sm:top-6 sm:h-11 sm:w-auto sm:min-w-[124px] sm:gap-1.5 sm:px-4 sm:text-base",
                isCanvasPreviewOpen ? "-translate-x-32 opacity-0 pointer-events-none" : "translate-x-0 opacity-100",
              ].join(" ")}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div
              className={[
                "animate-slideInLeft absolute left-0 right-0 top-[0.9rem] z-30 mx-auto w-[min(82vw,21rem)] text-center sm:right-auto sm:mx-0 sm:w-auto sm:text-left sm:top-20 sm:max-w-none",
                isCanvasPreviewOpen
                  ? "opacity-0 pointer-events-none"
                  : canvasPlacementSelection
                    ? "opacity-0 pointer-events-none sm:opacity-100 sm:pointer-events-auto"
                    : "opacity-100",
              ].join(" ")}
              style={{
                animationDelay: "90ms",
                animationFillMode: "backwards",
                transform: isCanvasPreviewOpen ? "translateX(-220px)" : "translateX(0)",
                transition: "transform 0.7s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.5s cubic-bezier(0.16, 1, 0.3, 1)",
              }}
            >
              <>
                <p className="hidden sm:block line-clamp-1 text-base font-bold text-foreground sm:text-2xl">
                  {activeEditorProduct?.label || "Product name"}
                </p>
                {/* Desktop full price + surcharge lines */}
                <p
                  className={["hidden sm:block mt-1 text-2xl font-light text-foreground", _totalSurcharge > 0 ? "cursor-pointer" : ""].join(" ")}
                  onClick={() => { if (_totalSurcharge > 0) setIsSurchargeDetailOpen(true); }}
                >₱{_fmtTotal}</p>
                <div className="hidden sm:block">
                  {_surchargeLines.map((s, i) => (
                    <p key={i} className="mt-0.5 text-xs text-orange-500 font-medium">
                      +₱{s.amount}.00 · {s.label}
                    </p>
                  ))}
                </div>
              </>
            </div>

            <div
              className={[
                "animate-slideInRight absolute right-2 top-4 z-30 flex items-start justify-end transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] sm:right-0 sm:top-6",
                isCanvasPreviewOpen ? "translate-x-32 opacity-0 pointer-events-none" : "translate-x-0 opacity-100",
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

                  {isCanvasActionMenuOpen && createPortal(
                    <>
                      <button
                        type="button"
                        onClick={() => setIsCanvasActionMenuOpen(false)}
                        className="fixed inset-0 z-[29]"
                        aria-label="Close actions"
                      />
                      <div
                        ref={canvasActionMenuRef}
                        className="fixed z-[200] w-64 rounded-2xl border border-border bg-background p-2 shadow-xl"
                        style={{
                          right: 8,
                          top: (canvasActionMenuTriggerRef.current?.getBoundingClientRect().bottom ?? 0) + 4,
                        }}
                      >
                        {/* Product name + price header (mobile only) */}
                        <div className="sm:hidden px-3 py-2.5 mb-1">
                          <p className="text-sm font-bold text-foreground line-clamp-1">{activeEditorProduct?.label || "Product name"}</p>
                          <div className="mt-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-foreground">₱{_fmtTotal}</span>
                              {_totalSurcharge > 0 && (
                                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-600">
                                  +₱{_totalSurcharge} extra
                                </span>
                              )}
                            </div>
                            {_totalSurcharge > 0 && (
                              <button
                                type="button"
                                className="mt-1.5 flex items-center gap-1 rounded-lg bg-orange-50 border border-orange-200 px-2.5 py-1 text-xs font-medium text-orange-600 hover:bg-orange-100 active:bg-orange-200 transition-colors"
                                onClick={() => { setIsCanvasActionMenuOpen(false); setIsSurchargeDetailOpen(true); }}
                              >
                                View cost breakdown →
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="sm:hidden border-t border-border mb-1" />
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
                    </>,
                    document.body,
                  )}
                </div>

                {(hasEditedContent || canvasPlacementSelection !== null) && (
                  <Button
                    ref={canvasStyleMenuTriggerRef}
                    type="button"
                    onClick={() => {
                      setIsCanvasActionMenuOpen(false);
                      setIsMobilePlacementInputOpen(true);
                    }}
                    className="h-10 w-10 rounded-full border border-zinc-900 bg-background/90 p-0 text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] backdrop-blur-sm hover:bg-zinc-100 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-zinc-900"
                    aria-label="Edit text"
                    title="Edit text"
                  >
                    <Type className="h-4 w-4" />
                  </Button>
                )}
                {isMobilePlacementInputOpen && createPortal(
                  <div
                    className="fixed inset-0 z-[9999] flex items-center justify-center px-5"
                    style={{ background: "rgba(0,0,0,0.35)" }}
                    onClick={() => setIsMobilePlacementInputOpen(false)}
                  >
                    <div
                      className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="mb-4 flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-zinc-500">
                          {canvasPlacementSelection ?? "Text"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsMobilePlacementInputOpen(false)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200"
                          aria-label="Close"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <p className="pl-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
                            Primary line
                          </p>
                          <input
                            ref={mobilePlacementPrimaryInputRef}
                            type="text"
                            value={placementInputTextValue}
                            disabled={placementInputLocked}
                            placeholder={placementInputLocked ? "Layer is locked" : "Enter Primary Text"}
                            onFocus={focusPlacementPrimaryLine}
                            onChange={(e) => handlePlacementInputChange(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                setIsMobilePlacementInputOpen(false);
                              }
                            }}
                            autoFocus
                            className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-4 text-sm text-zinc-700 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
                          />
                        </div>
                        {showPlacementSecondaryInput ? (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between pl-1">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
                                Second line
                              </p>
                              <button
                                type="button"
                                onClick={handlePlacementSecondaryInputRemove}
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-red-500 hover:bg-red-50"
                                title="Remove second line"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={placementSecondaryInputValue}
                              disabled={placementSecondaryInputLocked}
                              placeholder={placementSecondaryInputLocked ? "Second line is locked" : "Enter Second line"}
                              onFocus={focusPlacementSecondaryLine}
                              onChange={(e) => handlePlacementSecondaryInputChange(e.target.value)}
                              className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-4 text-sm text-zinc-700 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePlacementSecondaryInputChange("")}
                            className="inline-flex items-center gap-2 pl-0.5 text-zinc-500 transition-colors hover:text-zinc-700"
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
                    </div>
                  </div>,
                  document.body,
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

            <div className={["relative z-0 flex h-full items-center justify-center transition-[padding] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]", isCanvasPreviewOpen ? "pb-16 pt-0" : "pb-14 pt-32 sm:pb-10 sm:pt-10"].join(" ")}>
              {!hasAvailableEditorProducts ? (
                <div className="rounded-2xl border border-dashed border-border bg-background/70 p-10 text-center">
                  <h3 className="text-base font-semibold text-foreground">
                    No customizable products available
                  </h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Enable at least one customizable product in admin to use Design Your Own.
                  </p>
                </div>
              ) : previewMode === "3d" && activeEditorProduct?.supports3d ? (
                <div
                  className="preview-product-wrap w-full sm:max-w-[41rem] xl:max-w-[43rem]"
                  style={{ transform: (() => {
                    if (isCanvasPreviewOpen) return "scale(1.11) translate(0%, 0%)";
                    const isMobile = window.innerWidth < 640;
                    if (!isMobile) return "scale(1) translate(0%, 0%)";
                    const pl = canvasPlacementSelection ? activeEditorProduct?.placements.find(p => p.id === canvasPlacementSelection) : null;
                    if (pl) {
                      const tx = -((pl.svgX / 800) - 0.5) * 100;
                      const ty = -((pl.svgY / 660) - 0.5) * 100;
                      return `scale(1.22) translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%)`;
                    }
                    return "scale(0.85) translate(0%, 0%)";
                  })() }}
                >
                  <ChoppingBoard3DPreview layers={visibleLayers} />
                </div>
              ) : (
                <div
                  className="preview-product-wrap w-full sm:max-w-[41rem] xl:max-w-[43rem]"
                  style={{ transform: (() => {
                    if (isCanvasPreviewOpen) return "scale(1.11) translate(0%, 0%)";
                    const isMobile = window.innerWidth < 640;
                    if (!isMobile) return "scale(1) translate(0%, 0%)";
                    const pl = canvasPlacementSelection ? activeEditorProduct?.placements.find(p => p.id === canvasPlacementSelection) : null;
                    if (pl) {
                      const tx = -((pl.svgX / 800) - 0.5) * 100;
                      const ty = -((pl.svgY / 660) - 0.5) * 100;
                      return `scale(1.22) translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%)`;
                    }
                    return "scale(0.85) translate(0%, 0%)";
                  })() }}
                >
                  <ProductPreview
                    productImageUrl={activeEditorProduct?.previewImageUrl}
                    placementsOverride={activeEditorProduct?.placements}
                    imageRotationDeg={activeEditorProduct?.imageRotation ?? 0}
                    imageScale={activeEditorProduct?.imageScale ?? 1}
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
                      if (next > 20 && !largeFontWarnedRef.current) {
                        const surcharge = getLargeFontSurcharge(next);
                        showLargeFontModal(
                          surcharge?.amount ?? 50,
                          () => { largeFontWarnedRef.current = true; },
                          () => { updatePlacementControlLayer({ fontSize: 20 }); setFontSizeInput("20"); },
                        );
                      }
                    }}
                    onPlacementStyleColorChange={(value) =>
                      handlePlacementControlColorChange(value)
                    }
                    onPlacementStyleToggleBold={() =>
                      updatePlacementControlLayer({
                        fontWeight: placementControlLayer.fontWeight === "700" ? "400" : "700",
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
                    onResizeLive={handleResizeLive}
                    onResizeEnd={handleResizeEnd}
                    resizeCapPx={oversizeAccepted ? undefined : OVERSIZE_TRIGGER_CM * 96 / 2.54}
                    onResizePastCap={handleResizePastCap}
                    onCanvasPointerDown={() => { setShowCanvasDesignOverlay(false); setReadyMadeSubPage("pick"); }}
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
                      switchToolForLayer(selected);
                      if (selected.readyMadePayload && selected.readyMadeValues) {
                        selectCanvasTool("templates");
                        setReadyMadeSubPage("edit");
                      }
                    }}
                    onLayerDoubleClick={(idx) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex(
                        (layer) => layer.id === selected.id,
                      );
                      if (originalIndex >= 0) {
                        updateActiveTab({ activeLayerIndex: originalIndex });
                      }
                      switchToolForLayer(selected);
                      if (selected.readyMadePayload && selected.readyMadeValues) {
                        selectCanvasTool("templates");
                        setReadyMadeSubPage("edit");
                        const firstField = selected.readyMadePayload.editable_fields[0];
                        if (firstField) {
                          setFocusedReadyMadeFieldId(firstField.id);
                        }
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
                      switchToolForLayer(selected);
                      setLayerContextMenu({
                        x: clientX,
                        y: clientY,
                        layerIndex: originalIndex,
                      });
                    }}
                    onElementPresetDrop={handleElementPresetDrop}
                    onUploadedImageDrop={handleUploadedImageDrop}
                  />
                </div>
              )}
            </div>

            <div
              className={[
                "hidden animate-slideInRight absolute bottom-[300px] right-3 z-20 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] sm:block sm:bottom-5 sm:right-0",
                isCanvasPreviewOpen || isCanvasActionMenuOpen
                  ? "opacity-0 pointer-events-none sm:translate-x-32"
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
                "animate-slideInUp absolute inset-x-0 bottom-0 z-30 h-[320px] border-t border-border bg-background/98 px-3 py-3 shadow-[0_-16px_38px_rgba(0,0,0,0.14)] backdrop-blur-md transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] sm:h-[260px] sm:px-6 sm:py-4",
                isCanvasPreviewOpen ? "translate-y-full opacity-0 pointer-events-none" : "translate-y-0 opacity-100",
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
                  {/* Tool switcher carousel */}
                  <div
                    className="relative mx-auto order-1 w-full max-w-[340px] h-10 overflow-hidden md:order-2 sm:max-w-[420px] select-none"
                    onTouchStart={(e) => { toolNavTouchStartXRef.current = e.touches[0].clientX; }}
                    onTouchEnd={(e) => {
                      if (toolNavTouchStartXRef.current === null) return;
                      const dx = e.changedTouches[0].clientX - toolNavTouchStartXRef.current;
                      toolNavTouchStartXRef.current = null;
                      if (Math.abs(dx) < 30) return;
                      stepCanvasTool(dx < 0 ? 1 : -1);
                    }}
                  >
                    {toolNavItems.map((item) => {
                      const pos = item.position;
                      const transformClass = (
                        pos <= -2 ? "translate-x-[calc(-50%_-_260px)] sm:translate-x-[calc(-50%_-_320px)]" :
                        pos === -1 ? "translate-x-[calc(-50%_-_115px)] sm:translate-x-[calc(-50%_-_160px)]" :
                        pos === 0  ? "-translate-x-1/2" :
                        pos === 1  ? "translate-x-[calc(-50%_+_115px)] sm:translate-x-[calc(-50%_+_160px)]" :
                                     "translate-x-[calc(-50%_+_260px)] sm:translate-x-[calc(-50%_+_320px)]"
                      );
                      const opacity = pos === 0 ? 1 : Math.abs(pos) === 1 ? 0.42 : 0;
                      const isActive = pos === 0;
                      const isClickable = pos === -1 || pos === 1;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!isClickable}
                          onClick={() => isClickable && stepCanvasTool(pos < 0 ? -1 : 1)}
                          style={{
                            position: "absolute",
                            left: "50%",
                            top: 0,
                            bottom: 0,
                            opacity,
                            transition: "transform 340ms cubic-bezier(0.16,1,0.3,1), opacity 340ms ease-out",
                            pointerEvents: isClickable ? "auto" : "none",
                            whiteSpace: "nowrap",
                          }}
                          className={["flex items-center justify-center", transformClass, isActive ? "text-xl font-bold text-foreground sm:text-2xl" : "text-sm text-muted-foreground"].join(" ")}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className={["order-2 w-full md:order-1", canvasBottomTool !== "text" && canvasBottomTool !== "templates" && canvasBottomTool !== "elements" && canvasBottomTool !== "layers" ? "hidden md:block" : ""].join(" ")}>
                    {canvasBottomTool === "text" && (
                      <Input
                        value={fontSearch}
                        onChange={(e) => setFontSearch(e.target.value)}
                        placeholder="Search Fonts"
                        className="h-10"
                      />
                    )}
                    {canvasBottomTool === "templates" && (
                      <Input
                        value={canvasTemplateSearch}
                        onChange={(e) => setCanvasTemplateSearch(e.target.value)}
                        placeholder="Search Templates"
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

                  <div className="order-3 flex items-center justify-start gap-2 md:justify-end">
                    {canvasBottomTool === "elements" && (() => {
                      const dims = resizeDims ?? (activeLayer?.hasOwnDesign && activeLayer?.designImageTransform
                        ? { w: Math.round(activeLayer.designImageTransform.width), h: Math.round(activeLayer.designImageTransform.height) }
                        : null);
                      if (!dims) return null;
                      const toCm = (v: number) => (v * 2.54 / 96).toFixed(1);
                      const cmVal = parseFloat(toCm(dims.w));
                      const isOverMax = cmVal > 4;
                      return (
                        <div className="flex shrink-0 items-center gap-2">
                          <div className={["rounded-lg border px-3 py-1.5 text-xs font-medium", isOverMax ? "border-orange-300 bg-orange-50 text-orange-700" : "border-zinc-200 bg-white text-zinc-800"].join(" ")}>
                            {toCm(dims.w)} cm
                          </div>
                        </div>
                      );
                    })()}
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

                {canvasBottomTool === "templates" && (
                  <div className="flex h-full min-h-0 flex-col gap-3 rounded-2xl border border-border bg-background/70 p-4">
                    {readyMadeSubPage === "edit" && activeLayer.readyMadePayload && activeLayer.readyMadeValues ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setReadyMadeSubPage("pick")}
                            className="rounded-full border border-border p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                            title="Back to templates"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <div className="flex items-center gap-1.5">
                            <Type className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="text-xs font-semibold text-foreground">Edit your text</span>
                          </div>
                          <span className="ml-auto text-[10px] text-muted-foreground">
                            {activeLayer.readyMadePayload.editable_fields.length} field{activeLayer.readyMadePayload.editable_fields.length !== 1 ? "s" : ""}
                          </span>
                        </div>
                        <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-1">
                          {activeLayer.readyMadePayload.editable_fields.map((field) => {
                            const fieldValue = activeLayer.readyMadeValues?.find((v) => v.id === field.id);
                            return (
                              <div key={field.id} className="min-w-[160px] flex-1">
                                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                                  {field.label}
                                  {field.required && <span className="ml-0.5 text-red-500">*</span>}
                                </label>
                                <input
                                  ref={(el) => { readyMadeFieldRefs.current[field.id] = el; }}
                                  type="text"
                                  value={fieldValue?.value ?? ""}
                                  onChange={(e) => updateReadyMadeFieldValue(field.id, e.target.value)}
                                  placeholder={field.placeholder}
                                  maxLength={field.max_chars ?? 100}
                                  autoFocus={focusedReadyMadeFieldId === field.id}
                                  onFocus={() => setFocusedReadyMadeFieldId(field.id)}
                                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                                />
                              </div>
                            );
                          })}
                        </div>
                        <p className="text-center text-[10px] text-muted-foreground">
                          Type to update &middot; changes appear live
                        </p>
                      </div>
                    ) : (
                      filteredReadyMadeTemplates.length > 0 ? (
                        <div
                          className="flex h-full min-h-0 cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide pb-1 items-stretch"
                          onWheel={handleHorizontalWheelScroll}
                          onMouseDown={handleHorizontalDragStart}
                          onClickCapture={handleHorizontalDragClickCapture}
                        >
                          {filteredReadyMadeTemplates.map((tpl) => (
                            <button
                              key={`canvas-rm-${tpl.id}`}
                              type="button"
                              onClick={() => applyReadyMadeTemplate(tpl)}
                              className="min-w-[120px] flex flex-col items-center justify-center rounded-xl border border-border bg-background px-3 py-3 transition-colors hover:border-zinc-400"
                              title={`Click to add "${tpl.name}"`}
                            >
                              {tpl.thumbnail_url || tpl.preview_url ? (
                                <div className="flex flex-1 w-full items-center justify-center rounded border border-border bg-zinc-50 dark:bg-zinc-900/50 overflow-hidden">
                                  <img
                                    src={tpl.thumbnail_url || tpl.preview_url}
                                    alt={tpl.name}
                                    className="h-full w-full object-contain"
                                  />
                                </div>
                              ) : (
                                <div className="flex flex-1 w-full items-center justify-center rounded border border-dashed border-border bg-zinc-50 dark:bg-zinc-900/50">
                                  <Layers className="h-5 w-5 text-muted-foreground" />
                                </div>
                              )}
                              <p className="mt-2 truncate text-[11px] text-muted-foreground w-full text-center">{tpl.name}</p>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          {canvasTemplateSearch.trim()
                            ? "No templates matched your search."
                            : "No ready-made designs available for this product."}
                        </p>
                      )
                    )}
                  </div>
                )}

                {canvasBottomTool === "elements" && (
                  <div className="flex h-full min-h-0 flex-col gap-3 rounded-2xl border border-border bg-background/70 p-4">
                    {filteredCanvasElementPresets.length > 0 ? (
                    <div
                      className="flex h-full min-h-0 cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide pb-1 items-stretch"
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
                          className="min-w-[120px] flex flex-col items-center justify-center rounded-xl border border-border bg-background px-3 py-3 transition-colors hover:border-zinc-400 disabled:cursor-not-allowed disabled:opacity-50"
                          title={`Drag ${preset.label} to canvas or click to insert`}
                        >
                          {preset.iconifyIcon ? (
                            <div className="flex flex-1 w-full items-center justify-center rounded border border-border bg-zinc-50 dark:bg-zinc-900/50">
                              <img
                                src={buildIconifySvgUrl(preset.iconifyIcon, "#d4d4d8")}
                                alt={preset.label}
                                className="h-7 w-7 object-contain"
                              />
                            </div>
                          ) : (
                            <p className="text-sm font-semibold text-foreground">{(preset as { value?: string }).value}</p>
                          )}
                          <p className="mt-2 truncate text-[11px] text-muted-foreground w-full text-center">{preset.label}</p>
                        </button>
                      ))}
                    </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {canvasElementSearch.trim()
                          ? "No elements matched your search."
                          : "No elements available."}
                      </p>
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
                      className="!hidden"
                      onClick={(e) => {
                        (e.currentTarget as HTMLInputElement).value = "";
                      }}
                      onChange={(e) => handleImageUploadFiles(e.target.files)}
                      hidden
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
                          {uploadedImages.map((image) => {
                            const toCm = (v: number) => (v * 2.54 / 96).toFixed(1);
                            const cmVal = image.width ? parseFloat(toCm(image.width)) : 0;
                            const isOverMax = cmVal > 4;
                            return (
                              <div
                                key={`uploaded-image-${image.id}`}
                                className="relative overflow-hidden rounded-xl border bg-zinc-50/80 dark:bg-zinc-900/40"
                              >
                                <button
                                  type="button"
                                  draggable={!activeLayerLocked}
                                  onDragStart={(event) => handleUploadedImageDragStart(event, image.id)}
                                  onClick={() => void applyUploadedImage(image.source)}
                                  disabled={activeLayerLocked}
                                  className="w-full"
                                  title={`Drag ${image.name} to canvas or click to insert`}
                                >
                                  <img
                                    src={image.source}
                                    alt={image.name}
                                    className="h-24 w-full object-contain"
                                  />
                                </button>

                                {image.width && (
                                  <div className="absolute bottom-1 right-1">
                                    <div className={["rounded-lg border px-2 py-0.5 text-[10px] font-medium", isOverMax ? "border-orange-300 bg-orange-50 text-orange-700" : "border-zinc-200 bg-white text-zinc-800"].join(" ")}>
                                      {toCm(image.width)} cm
                                    </div>
                                  </div>
                                )}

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
                            );
                          })}
                        </div>
                        {uploadedImages.length === 0 && (
                          <div className="flex h-28 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
                            <ImageIcon className="h-4 w-4" />
                            <p>No uploaded images yet</p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Product Images (admin-provided) */}
                    {activeEditorProduct?.customizableImages &&
                      activeEditorProduct.customizableImages.length > 0 && (
                        <>
                          <div className="flex items-center gap-2 pt-3 mt-3 border-t border-border">
                            <span className="text-xs font-semibold text-foreground">Product Images</span>
                            <span className="text-[10px] text-muted-foreground">
                              {activeEditorProduct.customizableImages.length} available
                            </span>
                          </div>
                          <div
                            className={
                              activeEditorProduct.customizableImages.length > 2
                                ? "max-h-28 overflow-y-auto pr-1"
                                : ""
                            }
                          >
                            <div className="grid grid-cols-2 gap-2">
                              {activeEditorProduct.customizableImages.map((url, index) => (
                                <div
                                  key={`product-image-${index}`}
                                  className="relative overflow-hidden rounded-xl border bg-zinc-50/80 dark:bg-zinc-900/40"
                                >
                                  <button
                                    type="button"
                                    draggable={!activeLayerLocked}
                                    onDragStart={(event) => {
                                      event.dataTransfer.setData("application/json", JSON.stringify({
                                        type: "product-image",
                                        url,
                                        index,
                                      }));
                                      event.dataTransfer.effectAllowed = "copy";
                                    }}
                                    onClick={() => {
                                      void applyUploadedImage(url, undefined);
                                    }}
                                    disabled={activeLayerLocked}
                                    className="w-full"
                                    title={`Drag to canvas or click to insert`}
                                  >
                                    <img
                                      src={url}
                                      alt={`Product image ${index + 1}`}
                                      className="h-24 w-full object-contain"
                                    />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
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
        {isSurchargeDetailOpen && createPortal(
          (() => {
            const basePrice = _basePrice;
            const surchargeLines = _surchargeLines;
            const totalSurcharge = _totalSurcharge;
            const fmtBase = Number(basePrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            const fmtTotal = Number(basePrice + totalSurcharge).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            return (
              <div
                className="fixed inset-0 z-[999999] flex items-center justify-center p-5"
                style={{ background: "rgba(0,0,0,0.55)" }}
                onClick={() => setIsSurchargeDetailOpen(false)}
              >
                <div
                  className="w-full rounded-2xl bg-white shadow-2xl overflow-hidden"
                  style={{ maxWidth: 380 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-zinc-100">
                    <h3 className="text-base font-bold text-zinc-900">Cost breakdown</h3>
                    <button
                      type="button"
                      onClick={() => setIsSurchargeDetailOpen(false)}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 active:bg-zinc-300 transition-colors"
                    >
                      <span className="text-lg leading-none">×</span>
                    </button>
                  </div>
                  <div className="px-5 divide-y divide-zinc-100">
                    <div className="flex justify-between py-3 text-sm text-zinc-500">
                      <span>Base price</span>
                      <span className="font-medium text-zinc-800">₱{fmtBase}</span>
                    </div>
                    {surchargeLines.map((s, i) => (
                      <div key={i} className="flex justify-between py-3 text-sm">
                        <span className="text-zinc-700">{s.label}</span>
                        <span className="font-semibold text-orange-500">+₱{s.amount}.00</span>
                      </div>
                    ))}
                    <div className="flex justify-between py-3 text-sm font-bold text-zinc-900">
                      <span>Total</span>
                      <span>₱{fmtTotal}</span>
                    </div>
                  </div>
                  <div className="px-5 pb-5 pt-3">
                    <button
                      type="button"
                      onClick={() => setIsSurchargeDetailOpen(false)}
                      className="w-full rounded-xl bg-zinc-900 py-3 text-sm font-semibold text-white active:opacity-80 transition-opacity"
                    >
                      Got it
                    </button>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body,
        )}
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

                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveLayer({
                                    fontWeight: activeLayer.fontWeight === "700" ? "400" : "700",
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
                          <div className="mt-2 grid gap-2 grid-cols-2">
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

                        {recentlyUsedFonts.length === 0 && (
                          <p className="px-3 py-4 text-xs text-muted-foreground">No fonts found for this filter.</p>
                        )}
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
                            {uploadedImageLayers.map((item) => {
                              const layer = activeTab.layers[item.layerIndex];
                              const dims = layer?.designImageTransform ? { w: layer.designImageTransform.width } : null;
                              const toCm = (v: number) => (v * 2.54 / 96).toFixed(1);
                              const cmVal = dims ? parseFloat(toCm(dims.w)) : 0;
                              const isOverMax = cmVal > 4;
                              return (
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

                                  {dims && (
                                    <div className="absolute bottom-1 right-1">
                                      <div className={["rounded-lg border px-2 py-0.5 text-[10px] font-medium", isOverMax ? "border-orange-300 bg-orange-50 text-orange-700" : "border-zinc-200 bg-white text-zinc-800"].join(" ")}>
                                        {toCm(dims.w)} cm
                                      </div>
                                    </div>
                                  )}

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
                              );
                            })}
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
                            {editorProducts.length}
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
                ) : previewMode === "3d" && activeEditorProduct?.supports3d ? (
                  <ChoppingBoard3DPreview layers={visibleLayers} />
                ) : (
                  <ProductPreview
                    productImageUrl={activeEditorProduct?.previewImageUrl}
                    placementsOverride={activeEditorProduct?.placements}
                    imageRotationDeg={activeEditorProduct?.imageRotation ?? 0}
                    imageScale={activeEditorProduct?.imageScale ?? 1}
                    layers={visibleLayers}
                    activeLayerIndex={activeVisibleLayerIndex}
                    hideZoneBorders={false}
                    onImageTransformChange={handleImageTransformChange}
                    onResizeLive={handleResizeLive}
                    onResizeEnd={handleResizeEnd}
                    resizeCapPx={oversizeAccepted ? undefined : OVERSIZE_TRIGGER_CM * 96 / 2.54}
                    onResizePastCap={handleResizePastCap}
                    onLayerSelect={(idx) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex(
                        (layer) => layer.id === selected.id,
                      );
                      if (originalIndex >= 0) {
                        updateActiveTab({ activeLayerIndex: originalIndex });
                      }
                      switchToolForLayer(selected);
                      if (selected.readyMadePayload && selected.readyMadeValues) {
                        selectCanvasTool("templates");
                        setReadyMadeSubPage("edit");
                      }
                    }}
                    onLayerDoubleClick={(idx) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex(
                        (layer) => layer.id === selected.id,
                      );
                      if (originalIndex >= 0) {
                        updateActiveTab({ activeLayerIndex: originalIndex });
                      }
                      switchToolForLayer(selected);
                      if (selected.readyMadePayload && selected.readyMadeValues) {
                        selectCanvasTool("templates");
                        setReadyMadeSubPage("edit");
                        const firstField = selected.readyMadePayload.editable_fields[0];
                        if (firstField) {
                          setFocusedReadyMadeFieldId(firstField.id);
                        }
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
                      switchToolForLayer(selected);
                      setLayerContextMenu({
                        x: clientX,
                        y: clientY,
                        layerIndex: originalIndex,
                      });
                    }}
                    onElementPresetDrop={handleElementPresetDrop}
                    onUploadedImageDrop={handleUploadedImageDrop}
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
      {isSurchargeDetailOpen && createPortal(
        (() => {
          const basePrice = activeEditorProduct?.price || 0;
          const surchargeLines: { amount: number; label: string }[] = [
            ...Object.values(oversizeSurcharges),
            ...(multiElementSurcharge ? [multiElementSurcharge] : []),
            ...(multiTextPlacementSurcharge ? [multiTextPlacementSurcharge] : []),
            ...(elementTextComboSurcharge ? [elementTextComboSurcharge] : []),
          ];
          const totalSurcharge = surchargeLines.reduce((s, v) => s + v.amount, 0);
          const fmtBase = Number(basePrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          const fmtTotal = Number(basePrice + totalSurcharge).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          return (
            <div
              className="fixed inset-0 z-[999999] flex items-center justify-center p-5"
              style={{ background: "rgba(0,0,0,0.55)" }}
              onClick={() => setIsSurchargeDetailOpen(false)}
            >
              <div
                className="w-full rounded-2xl bg-white shadow-2xl overflow-hidden"
                style={{ maxWidth: 380 }}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-zinc-100">
                  <h3 className="text-base font-bold text-zinc-900">Cost breakdown</h3>
                  <button
                    type="button"
                    onClick={() => setIsSurchargeDetailOpen(false)}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 active:bg-zinc-300 transition-colors"
                  >
                    <span className="text-lg leading-none">×</span>
                  </button>
                </div>
                {/* Rows */}
                <div className="px-5 divide-y divide-zinc-100">
                  <div className="flex justify-between py-3 text-sm text-zinc-500">
                    <span>Base price</span>
                    <span className="font-medium text-zinc-800">₱{fmtBase}</span>
                  </div>
                  {surchargeLines.map((s, i) => (
                    <div key={i} className="flex justify-between py-3 text-sm">
                      <span className="text-zinc-700">{s.label}</span>
                      <span className="font-semibold text-orange-500">+₱{s.amount}.00</span>
                    </div>
                  ))}
                  <div className="flex justify-between py-3 text-sm font-bold text-zinc-900">
                    <span>Total</span>
                    <span>₱{fmtTotal}</span>
                  </div>
                </div>
                {/* Footer */}
                <div className="px-5 pb-5 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsSurchargeDetailOpen(false)}
                    className="w-full rounded-xl bg-zinc-900 py-3 text-sm font-semibold text-white active:opacity-80 transition-opacity"
                  >
                    Got it
                  </button>
                </div>
              </div>
            </div>
          );
        })(),
        document.body,
      )}
    </div>
  );
};

export default Editor;
