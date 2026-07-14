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
import { useSystemFonts } from "../hooks/useSystemFonts";
import { useDesignTemplates, useDesignElements } from "../hooks/useDesigns";
import { ELEMENT_PRESETS, ELEMENT_PRESET_DRAG_MIME, buildIconifySvgUrl, resolveElementImageUrl } from "../constants/elementPresets";
import type { ElementPreset } from "../constants/elementPresets";
import {
  Upload,
  Trash2,
  Type,
  ShoppingCart,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  X,
  ChevronDown,
  MoreHorizontal,
  Save,
  ChevronUp,
  Eye,
  EyeOff,
  PenLine,
  Layers,
  Hand,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  Maximize2,
  Search,
  Menu,
  HelpCircle,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { useToast } from "../context/ToastContext";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { apiService } from "../services/api";
import { queryClient } from "../services/queryClient";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "../components/ui/pagination";
import type {
  CustomizableProductOption,
  DesignTemplateKind,
  DesignTemplateResponse,
  ReadyMadeDesignPayload,
} from "../services/api";
import Header from "../components/Header";
import ChoppingBoard3DPreview from "../components/ChoppingBoard3DPreview";
import FloatingToolbar from "../components/FloatingToolbar";
import { renderReadyMadeBlobUrl } from "../utils/readyMadeSvg";
import type { ReadyMadeFieldValue, FontDataEntry } from "../utils/readyMadeSvg";
import { getDefaultLayerColor, getEngraveFilterId } from "../utils/materialColors";
import SpotlightTour from "../components/tutorial/SpotlightTour";
import { buildEditorTourSteps } from "../components/tutorial/editorTourSteps";
import type {
  DesignPosition,
  PositionConfig,
  ImageTransform,
  DragType,
  DragState,
  DesignLayer,
  DesignTab,
  DesignType,
} from "../types/editor";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface EditorProductOption {
  id: string;
  productId: number | null;
  material?: string;
  label: string;
  description: string;
  price: number;
  categorySlug: string;
  previewImageUrl: string;
  supports3d: boolean;
  placements: PositionConfig[];
  imageRotations: Record<number, number>;
  imageScale: number;
  customizableImages: string[];
  inStock?: boolean;
  totalStock?: number;
}

interface UploadedFontItem {
  name: string;
  source: string;
}

interface GuestDesign {
  id: string;
  name: string;
  productId: number | null;
  payload: {
    source: string;
    tabs: Array<{
      layers: Array<{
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
        designImage: string | null;
        hasOwnDesign: boolean;
        designImageSource: "upload" | "element" | null;
        elementPresetId: string | null;
        premadeFont: string;
        imageTransform: ImageTransform | null;
        readyMadeTemplateId: number | null;
        readyMadePayload: ReadyMadeDesignPayload | null;
        readyMadeValues: ReadyMadeFieldValue[] | null;
      }>;
    }>;
    createdAt: string;
  };
  previewUrl: string;
  thumbnailUrl: string;
  createdAt: string;
}

const GUEST_DESIGNS_STORAGE_PREFIX = "guest_designs";

const EDITOR_TUTORIAL_SEEN_KEY = "editor_tutorial_seen";

const getGuestDesignsStorageKey = (productId: number | null): string | null => {
  if (!productId || !Number.isFinite(productId)) return null;
  return `${GUEST_DESIGNS_STORAGE_PREFIX}:${productId}`;
};

const GUEST_DESIGNS_MAX_PER_PRODUCT = 20;

const saveGuestDesignToStorage = (productId: number | null, design: GuestDesign): { success: boolean; message?: string } => {
  const key = getGuestDesignsStorageKey(productId);
  if (!key) return { success: false, message: "Invalid product." };

  try {
    const existing = localStorage.getItem(key);
    const designs: GuestDesign[] = existing ? JSON.parse(existing) : [];
    const existingIndex = designs.findIndex((d) => d.id === design.id);

    if (existingIndex >= 0) {
      designs[existingIndex] = design;
    } else {
      if (designs.length >= GUEST_DESIGNS_MAX_PER_PRODUCT) {
        return { success: false, message: `You can only save up to ${GUEST_DESIGNS_MAX_PER_PRODUCT} designs. Delete some to save new ones.` };
      }
      designs.push(design);
    }

    localStorage.setItem(key, JSON.stringify(designs));
    return { success: true };
  } catch (error) {
    if (error instanceof DOMException && error.name === "QuotaExceededError") {
      return { success: false, message: "Storage is full. Delete some designs to free up space." };
    }
    console.error("Failed to save guest design to localStorage:", error);
    return { success: false, message: "Failed to save design." };
  }
};

type CanvasBottomTool = "templates" | "text" | "elements" | "uploads";
type EditorStage = "selection" | "canvas" | "editor";

const generateUUID = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
};

const createNewLayer = (
  position: DesignPosition = "center",
  rotationOffset: number = 0,
  material?: string,
): DesignLayer => ({
  id: generateUUID(),
  name: "Layer",
  isLocked: false,
  isVisible: true,
  text: "",
  textRotation: rotationOffset,
  textBoxWidth: 220,
  font: "Inter",
  fontSize: 16,
  fontStyle: "normal",
  fontWeight: "400",
  textDecoration: "none",
  textColor: getDefaultLayerColor(material),
  designPosition: position,
  textPosition: { x: DEFAULT_POSITION.svgX, y: DEFAULT_POSITION.svgY },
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
  material?: string,
): DesignTab => ({
  id: generateUUID(),
  label,
  layers: [createNewLayer("center", 0, material)],
  activeLayerIndex: 0,
});

const hydrateTabsFromPayload = (
  rawPayload: unknown,
  getMaterialForPosition?: (positionId?: string | null) => string | undefined,
): DesignTab[] | null => {
  if (!rawPayload || typeof rawPayload !== "object") {
    return null;
  }

  const payload = rawPayload as {
    tabs?: Array<{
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
        textRotation?: number;
        textBoxWidth?: number;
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

  return payload.tabs.map((tab, index) => {
    return {
      id: generateUUID(),
      label: `Design ${index + 1}`,
      activeLayerIndex: 0,
      layers:
        tab.layers?.map((layer) => {
          const layerPosition = layer.designPosition ?? "center";
          const layerMaterial = getMaterialForPosition?.(layerPosition);
          return {
            id: generateUUID(),
            text: layer.text ?? "",
            font: layer.font ?? "Inter",
            fontSize: layer.fontSize ?? 16,
            fontStyle: layer.fontStyle ?? "normal",
            fontWeight: (layer.fontWeight === "700" ? "700" : "400") as "400" | "700",
            textDecoration: layer.textDecoration ?? "none",
            textColor: layer.textColor ?? getDefaultLayerColor(layerMaterial),
            designPosition: layerPosition,
            textPosition: layer.textPosition ?? null,
            textRotation: layer.textRotation ?? 0,
            textBoxWidth: layer.textBoxWidth ?? 220,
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
          };
        }) ?? [createNewLayer("center", 0, getMaterialForPosition?.("center"))],
    };
  });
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

// Matches the full image layout box (see `imgLayout` in ProductPreview / the
// admin's PRODUCT_IMAGE_LAYOUT) so a product with no configured zone still
// lets customers place designs anywhere on the product image, not just a
// small centered box.
const DEFAULT_POSITION: PositionConfig = {
  id: "center",
  label: "Full Image",
  description: "Entire product image",
  svgX: 400,
  svgY: 320,
  width: 640,
  height: 580,
  rotation: 0,
};

const getProductPositions = (): PositionConfig[] => {
  return [DEFAULT_POSITION];
};

// Cap how large a newly-inserted element/image starts out — zones can be as
// large as the full product image, but new items shouldn't insert at that
// full size; they should scale like before for small zones and just cap out
// for large ones.
const MAX_DEFAULT_INSERT_SIZE = 220;

const getDefaultTransform = (
  pos: { svgX: number; svgY: number; width: number; height: number },
  rotationOffset: number = 0,
): ImageTransform => {
  const size = Math.min(Math.min(pos.width, pos.height) * 0.65, MAX_DEFAULT_INSERT_SIZE);
  return { x: pos.svgX, y: pos.svgY, width: Math.round(size), height: Math.round(size), rotation: rotationOffset };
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

const CANVAS_BOTTOM_TOOLS: Array<{ id: CanvasBottomTool; label: string }> = [
  { id: "templates", label: "Templates" },
  { id: "text", label: "Text" },
  { id: "elements", label: "Elements" },
  { id: "uploads", label: "Upload Image" },
];

const EDITOR_UPLOADED_FONTS_STORAGE_PREFIX = "editor-uploaded-fonts-v1";
const EDITOR_UPLOADED_IMAGES_STORAGE_PREFIX = "editor-uploaded-images-v1";
const DESIGNS_NOTIFICATION_EVENT = "designs-notification-updated";

const UPLOAD_IMAGE_DRAG_MIME = "application/x-kst-upload-image";

const getFontStack = (fontValue: string): string => {
  if (!fontValue.trim()) return "Inter, system-ui, sans-serif";
  const escapedFont = fontValue.replace(/"/g, '\\"');
  return `"${escapedFont}", Inter, system-ui, sans-serif`;
};

const PREVIEW_CANVAS_WIDTH = 800;
const PREVIEW_CANVAS_HEIGHT = 660;

const imageCache = new Map<string, HTMLImageElement>();

const loadCanvasImage = (src: string): Promise<HTMLImageElement> => {
  // Check cache first
  if (imageCache.has(src)) {
    return Promise.resolve(imageCache.get(src)!);
  }

  return new Promise((resolve, reject) => {
    const img = new Image();

    if (!src.startsWith("data:") && !src.startsWith("blob:")) {
      img.crossOrigin = "anonymous";
    }

    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => reject(new Error("Failed to load preview image"));
    img.src = src;
  });
};

const getPreviewImageLayout = () => {
  return { x: 80, y: 30, width: 640, height: 580, rotate: 0 };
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
  material?: string,
  placements?: PositionConfig[],
): Promise<string> => {
  const getLayerMaterial = (positionId: string): string | undefined =>
    placements?.find((p) => p.id === positionId)?.material ?? material;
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
      getDefaultTransform(DEFAULT_POSITION);
    const centerX = transform.x || anchor.svgX;
    const centerY = transform.y || anchor.svgY;

    try {
      const designImage = await loadCanvasImage(previewSource);
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate((transform.rotation * Math.PI) / 180);
      if (layer.designImageSource === "element") {
        ctx.filter = `url(#${getEngraveFilterId(getLayerMaterial(layer.designPosition))})`;
      }
      ctx.drawImage(
        designImage,
        -transform.width / 2,
        -transform.height / 2,
        transform.width,
        transform.height,
      );
      ctx.filter = "none";
      ctx.restore();
    } catch {
      // Skip invalid layer image and keep rendering other layers.
    }
  }

  for (const layer of tab.layers) {
    const textValue = layer.text.trim();
    if (!textValue) continue;

    const anchor =
      positionedAnchors.find((position) => position.id === layer.designPosition) ??
      positionedAnchors[0];
    const hasImage = Boolean(layer.hasOwnDesign && layer.designImagePreview);
    const baseY = anchor.svgY + getDefaultTextYOffset(hasImage);
    const x = layer.textPosition?.x ?? anchor.svgX;
    const y = layer.textPosition?.y ?? baseY;
    const rotation = (anchor.rotation ?? 0) + (layer.textRotation ?? 0);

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

    const layerMaterial = getLayerMaterial(layer.designPosition);
    ctx.fillStyle = layer.textColor || getDefaultLayerColor(layerMaterial);
    ctx.filter = `url(#${getEngraveFilterId(layerMaterial)})`;
    ctx.fillText(textValue, x, y);
    ctx.filter = "none";
    ctx.restore();
  }

  return canvas.toDataURL("image/jpeg", 0.9);
};


// ---------------------------------------------------------------------------
// Helper Components
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// ProductPreview
// ---------------------------------------------------------------------------

interface ProductPreviewProps {
  productImageUrl?: string;
  material?: string;
  layers: DesignLayer[];
  activeLayerIndex: number;
  showFrame?: boolean;
  showFloatingShadow?: boolean;
  presentationMode?: boolean;
  showActiveDesignOverlay?: boolean;
  canvasZoom?: number;
  canvasRotation?: number;
  onCanvasPointerDown?: () => void;
  onPlacementZoneSelect?: (position: DesignPosition) => void;
  selectedPlacementZone?: DesignPosition | null;
  zonesVisible?: boolean;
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
  onTextDrag?: (layerIndex: number, x: number, y: number) => void;
  onTextStyleChange?: (layerIndex: number, updates: Partial<DesignLayer>) => void;
  onTextDelete?: (layerIndex: number) => void;
  onTextDuplicate?: (layerIndex: number) => void;
  onTextAlignToPage?: (layerIndex: number, align: "left" | "center" | "right" | "top" | "middle" | "bottom") => void;
  onLayerMove?: (layerIndex: number, direction: "front" | "forward" | "backward" | "back") => void;
  placementsOverride?: PositionConfig[];
  selectedImageIndex?: number;
  imageRotationDeg?: number;
  imageScale?: number;
}



const ProductPreview: React.FC<ProductPreviewProps> = ({
  productImageUrl,
  material,
  layers,
  activeLayerIndex,
  showFrame = true,
  showFloatingShadow = false,
  presentationMode = false,
  showActiveDesignOverlay = true,
  canvasZoom = 1,
  canvasRotation = 0,
  onCanvasPointerDown,
  onPlacementZoneSelect,
  selectedPlacementZone,
  zonesVisible = true,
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
  onTextDrag,
  onTextStyleChange,
  onTextDelete,
  onTextDuplicate,
  onTextAlignToPage,
  onLayerMove,
  placementsOverride,
  selectedImageIndex = 0,
  imageRotationDeg = 0,
  imageScale = 1,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [isElementDragOver, setIsElementDragOver] = useState(false);
  const [isDraggingText, setIsDraggingText] = useState(false);
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);
  const [inlineEditIndex, setInlineEditIndex] = useState<number | null>(null);

  // Coarse (touch) pointers get a big, easy-to-grab handle; fine (mouse/trackpad)
  // pointers get a small, precise one so it doesn't sit obtrusively on the design.
  const [isCoarsePointer, setIsCoarsePointer] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia("(pointer: coarse)");
    const update = () => setIsCoarsePointer(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);
  const [imageIntrinsicSize, setImageIntrinsicSize] = useState<
    { width: number; height: number } | null
  >(null);

  // --- Design bounds: actual fitted image rectangle (for constraining design elements) ---
  const imgLayout = useMemo(() => {
    return { x: 80, y: 30, width: 640, height: 580, rotate: 0 };
  }, []);

  const designBounds = useMemo(() => {
    const fallback = {
      x: imgLayout.x,
      y: imgLayout.y,
      width: imgLayout.width,
      height: imgLayout.height,
    };

    if (!imageIntrinsicSize || imageIntrinsicSize.width <= 0 || imageIntrinsicSize.height <= 0) {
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
  }, [imageIntrinsicSize, imgLayout]);

  const basePositions = useMemo(
    () => {
      const defaults = getProductPositions();
      const raw = (placementsOverride && placementsOverride.length > 0) ? placementsOverride : defaults;
      return raw.filter((z) => (z.imageIndex ?? 0) === selectedImageIndex);
    },
    [placementsOverride, selectedImageIndex],
  );

  // Derive active-layer values for drag / zone display
  const activeLayer = layers[activeLayerIndex] ?? layers[0];
  const hasOwnDesign = activeLayer?.hasOwnDesign ?? false;
  const designImageUrl = activeLayer?.designImagePreview ?? null;
  const imageTransform = activeLayer?.designImageTransform ?? null;

  // Clear intrinsic size when URL is removed � derived from props, no effect needed.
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

  const getZoneBoundsFromPosition = useCallback(
    (pos: { svgX: number; svgY: number; width: number; height: number }) => ({
      x: pos.svgX - pos.width / 2,
      y: pos.svgY - pos.height / 2,
      width: pos.width,
      height: pos.height,
    }),
    [],
  );

  const activeZoneBounds = useMemo(() => {
    if (!activeLayer) return null;
    const pos = basePositions.find((p) => p.id === activeLayer.designPosition);
    if (!pos) return null;
    return getZoneBoundsFromPosition(pos);
  }, [activeLayer, basePositions, getZoneBoundsFromPosition]);

  const constrainTransformToDesignBounds = useCallback(
    (transform: ImageTransform, zoneBounds?: { x: number; y: number; width: number; height: number }): ImageTransform => {
      const bounds = zoneBounds || designBounds;
      let next = { ...transform };

      if (next.width > bounds.width || next.height > bounds.height) {
        const scale = Math.min(
          bounds.width / Math.max(next.width, 1),
          bounds.height / Math.max(next.height, 1),
        );
        next = {
          ...next,
          width: next.width * scale,
          height: next.height * scale,
        };
      }

      const halfWidth = next.width / 2;
      const halfHeight = next.height / 2;
      const minX = bounds.x + halfWidth;
      const maxX = bounds.x + bounds.width - halfWidth;
      const minY = bounds.y + halfHeight;
      const maxY = bounds.y + bounds.height - halfHeight;

      return {
        ...next,
        x: minX <= maxX ? Math.min(Math.max(next.x, minX), maxX) : bounds.x + bounds.width / 2,
        y: minY <= maxY ? Math.min(Math.max(next.y, minY), maxY) : bounds.y + bounds.height / 2,
      };
    },
    [designBounds],
  );

  const constrainTextPosition = useCallback(
    (x: number, y: number, boxWidth: number, boxHeight: number, zoneBounds?: { x: number; y: number; width: number; height: number }): { x: number; y: number } => {
      const bounds = zoneBounds || designBounds;
      const halfWidth = boxWidth / 2;
      const halfHeight = boxHeight / 2;
      const minX = bounds.x + halfWidth;
      const maxX = bounds.x + bounds.width - halfWidth;
      const minY = bounds.y + halfHeight;
      const maxY = bounds.y + bounds.height - halfHeight;

      return {
        x: minX <= maxX ? Math.min(Math.max(x, minX), maxX) : bounds.x + bounds.width / 2,
        y: minY <= maxY ? Math.min(Math.max(y, minY), maxY) : bounds.y + bounds.height / 2,
      };
    },
    [designBounds],
  );

  // --- Interactive drag / resize / rotate state ---
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [liveTransform, setLiveTransform] = useState<ImageTransform | null>(
    null,
  );
  const latestTransformRef = useRef<ImageTransform | null>(null);
  const capHitFiredRef = useRef(false);

  const currentTransform = liveTransform ?? imageTransform ?? null;

  const handleTextLayerClick = useCallback(
    (event: React.MouseEvent<SVGTextElement>, layerIndex: number) => {
      if (presentationMode) {
        return;
      }

      event.stopPropagation();
      onLayerSelect?.(layerIndex);
    },
    [onLayerSelect, presentationMode],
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

  // -- Text drag --
  const textDragRef = useRef<{ layerIndex: number; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const handleTextDragStart = useCallback(
    (e: React.MouseEvent, layerIndex: number, origX: number, origY: number) => {
      if (presentationMode || !onTextDrag) return;
      e.stopPropagation();
      e.preventDefault();
      onLayerSelect?.(layerIndex);
      textDragRef.current = { layerIndex, startX: e.clientX, startY: e.clientY, origX, origY };
      setIsDraggingText(true);

      const handleMouseMove = (me: MouseEvent) => {
        if (!textDragRef.current || !svgRef.current) return;
        const layer = layers[textDragRef.current.layerIndex];
        if (!layer) return;
        
        const startSvg = toSVGCoords(textDragRef.current.startX, textDragRef.current.startY);
        const nowSvg = toSVGCoords(me.clientX, me.clientY);
        const dx = nowSvg.x - startSvg.x;
        const dy = nowSvg.y - startSvg.y;
        const newX = textDragRef.current.origX + dx;
        const newY = textDragRef.current.origY + dy;
        
        // Look up zone bounds for this layer's design position
        const layerPos = basePositions.find((p) => p.id === layer.designPosition);
        const zoneBounds = layerPos ? getZoneBoundsFromPosition(layerPos) : undefined;

        // Calculate text box dimensions for constraint
        const boxW = layer.textBoxWidth ?? 220;
        const charsPerLine = Math.max(1, Math.floor(boxW / (layer.fontSize * 0.62)));
        const numLines = Math.max(1, Math.ceil(layer.text.length / charsPerLine));
        const boxH = Math.max(28, Math.round(numLines * layer.fontSize * 1.35 + 10));
        
        const constrained = constrainTextPosition(newX, newY, boxW, boxH, zoneBounds);
        onTextDrag(textDragRef.current.layerIndex, constrained.x, constrained.y);
      };

      const handleMouseUp = () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
        document.body.classList.remove("cursor-move-active");
        textDragRef.current = null;
        setIsDraggingText(false);
      };

      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [presentationMode, onTextDrag, onLayerSelect, toSVGCoords, layers, constrainTextPosition],
  );

  // Routes FloatingToolbar Move handle to the right drag system per layer type
  const handleFloatingToolbarMoveStart = useCallback(
    (e: React.MouseEvent, layerIndex: number, origX: number, origY: number) => {
      const layer = layers[layerIndex];
      if (!layer || layer.isLocked || presentationMode) return;
      if (layer.hasOwnDesign && layer.designImageTransform) {
        // Element / readymade � use the existing SVG pointer drag system
        e.stopPropagation();
        document.body.classList.add("cursor-move-active");
        const mouse = toSVGCoords(e.clientX, e.clientY);
        capHitFiredRef.current = false;
        setDragState({
          type: "move",
          startMouse: mouse,
          startTransform: { ...layer.designImageTransform },
        });
        const onUp = () => {
          document.body.classList.remove("cursor-move-active");
          document.removeEventListener("mouseup", onUp);
        };
        document.addEventListener("mouseup", onUp);
      } else {
        handleTextDragStart(e, layerIndex, origX, origY);
      }
    },
    [layers, presentationMode, toSVGCoords, handleTextDragStart],
  );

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

  // Reset drag-over state when preview can no longer accept drops � derived state.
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
          return; // modal dispatched pointerup ? stop updating live state
        }
      }
      next = constrainTransformToDesignBounds(next, activeZoneBounds ?? undefined);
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

  const positions = useMemo(
    () =>
      basePositions.map((position) => ({
        ...position,
        width: position.width || 200,
        height: position.height || 120,
      })),
    [basePositions],
  );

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
        aria-label="Product photo"
      />
    );

    const baseRotatedNode = imageNode;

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
    // Clip to the full fixed layout box (matches the coordinate space admins use
    // to place zones in Product Layouts), not the aspect-ratio-fitted `designBounds`,
    // which can shrink relative to a given image's own aspect ratio and clip out
    // validly-positioned content near the edges.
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
    if (presentationMode || !showActiveDesignOverlay || !currentTransform || !hasOwnDesign || !designImageUrl) return null;
    const t = currentTransform;
    const hw = t.width / 2;
    const hh = t.height / 2;
    const pad = 5;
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
        {/* Corner resize handles */}
        {corners.map((c) => {
          // NE/SW drag along the opposite diagonal from NW/SE, so they need
          // the other resize cursor or the pointer looks wrong for that corner.
          const cornerCursor = c.id === "resize-ne" || c.id === "resize-sw" ? "nesw-resize" : "nwse-resize";
          return (
          <g key={c.id}>
            {/* Invisible larger touch target — also the sole pointer-event
                target for mouse/trackpad, since the visible handle below has
                pointerEvents:none and can't receive them itself. Sized down
                for fine pointers so it doesn't crowd out nearby handles. */}
            <circle
              cx={c.lx}
              cy={c.ly}
              r={isCoarsePointer ? 25 : 14}
              fill="transparent"
              style={{ cursor: cornerCursor, touchAction: "none" }}
              onPointerDown={(e) => handleDragStart(c.id, e)}
              onTouchStart={(e) => {
                e.stopPropagation();
                if (!currentTransform) return;

                const touch = e.touches[0];
                const mouse = toSVGCoords(touch.clientX, touch.clientY);
                capHitFiredRef.current = false;

                const startState = {
                  type: c.id,
                  startMouse: mouse,
                  startTransform: { ...currentTransform },
                };

                setDragState(startState);

                // Touch-specific resize handling without pointer capture
                const handleTouchMove = (te: TouchEvent) => {
                  te.preventDefault();
                  if (te.touches.length === 0) return;
                  const t = te.touches[0];
                  const currentMouse = toSVGCoords(t.clientX, t.clientY);
                  const { type, startMouse, startTransform } = startState;

                  if (!type || !startMouse || !startTransform) return;

                  const startDist = Math.hypot(
                    startMouse.x - startTransform.x,
                    startMouse.y - startTransform.y,
                  );
                  const currentDist = Math.hypot(
                    currentMouse.x - startTransform.x,
                    currentMouse.y - startTransform.y,
                  );
                  const scale = Math.max(0.15, currentDist / Math.max(startDist, 1));
                  let next = {
                    ...startTransform,
                    width: startTransform.width * scale,
                    height: startTransform.height * scale,
                  };

                  next = constrainTransformToDesignBounds(next);
                  latestTransformRef.current = next;
                  setLiveTransform(next);
                  onResizeLive?.(Math.round(next.width), Math.round(next.height));
                };

                const handleTouchEnd = () => {
                  if (latestTransformRef.current && onImageTransformChange) {
                    onImageTransformChange(latestTransformRef.current);
                  }
                  onResizeEnd?.();
                  setDragState(null);
                  setLiveTransform(null);
                  latestTransformRef.current = null;
                  document.removeEventListener('touchmove', handleTouchMove);
                  document.removeEventListener('touchend', handleTouchEnd);
                };

                document.addEventListener('touchmove', handleTouchMove, { passive: false });
                document.addEventListener('touchend', handleTouchEnd);
              }}
            />
            {/* Visible handle — purely decorative; pointerEvents:none so
                clicks pass through to the larger invisible target above.
                Small and precise on desktop, bigger on touch. */}
            <circle
              cx={c.lx}
              cy={c.ly}
              r={isCoarsePointer ? 15 : 6}
              fill="white"
              stroke="#8B5CF6"
              strokeWidth={isCoarsePointer ? 2 : 1.5}
              style={{ cursor: cornerCursor, touchAction: "none", pointerEvents: "none" }}
            />
          </g>
          );
        })}
      </g>
    );
  };

  // --- Compute active layer screen position for floating toolbar (all design types) ---
  const activeTextPos = useMemo(() => {
    if (presentationMode || !showActiveDesignOverlay) return null;
    const layer = layers[activeLayerIndex];
    if (!layer) return null;

    // Element or ready-made: use the image transform bounding box
    if (layer.hasOwnDesign && layer.designImageTransform) {
      const t = layer.designImageTransform;
      return {
        x: t.x,
        y: t.y,
        boxW: t.width,
        boxH: t.height,
        rotation: t.rotation,
        layer,
        layerIndex: activeLayerIndex,
      };
    }

    // Text layer
    if (!layer.text.trim()) return null;
    const layerPos = basePositions.find((p) => p.id === layer.designPosition);
    if (!layerPos) return null;
    const hasImg = layer.hasOwnDesign && Boolean(layer.designImageTransform);
    const baseTextY = layerPos.svgY + getDefaultTextYOffset(hasImg);
    const tX = layer.textPosition?.x ?? layerPos.svgX;
    const tY = layer.textPosition?.y ?? baseTextY;
    const boxW = layer.textBoxWidth ?? 220;
    const charsPerLine = Math.max(1, Math.floor(boxW / (layer.fontSize * 0.62)));
    const numLines = Math.max(1, Math.ceil(layer.text.length / charsPerLine));
    const boxH = Math.max(28, Math.round(numLines * layer.fontSize * 1.35 + 10));
    return { x: tX, y: tY, boxH, boxW, rotation: (layerPos.rotation ?? 0) + (layer.textRotation ?? 0), layer, layerIndex: activeLayerIndex };
  }, [presentationMode, showActiveDesignOverlay, layers, activeLayerIndex, basePositions]);


  return (
    <div
      className={[
        showFrame
          ? "relative h-full max-h-full rounded-2xl border border-border bg-white dark:bg-card/60 shadow-lg overflow-hidden"
          : "relative flex h-full max-h-full w-full items-center justify-center overflow-visible",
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
        className="h-full max-h-full w-full max-w-full"
        preserveAspectRatio="xMidYMid meet"
        onMouseDown={() => { setInlineEditIndex(null); onCanvasPointerDown?.(); }}
        style={{ display: "block", touchAction: "none" }}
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

        {/* Placement zone boundary shapes (visual guide for customers) */}
        {!presentationMode && zonesVisible && positions.map((zone) => {
          const zoneRotation = zone.rotation ?? 0;
          const hw = zone.width / 2;
          const hh = zone.height / 2;
          const shape = zone.shape ?? 'rectangle';
          const cr = zone.cornerRadius ?? 0;
          const isSelected = selectedPlacementZone === zone.id;
          const isHovered = hoveredZoneId === zone.id;
          const fill = isSelected
            ? "rgba(255,255,255,0.15)"
            : isHovered
            ? "rgba(255,255,255,0.10)"
            : "rgba(255,255,255,0.04)";
          const stroke = isSelected
            ? "#ffffff"
            : isHovered
            ? "rgba(255,255,255,0.7)"
            : "rgba(255,255,255,0.25)";
          const strokeWidth = isSelected ? 2 : isHovered ? 1.5 : 1;
          const strokeDash = isSelected ? "none" : "5 4";
          const labelFill = isSelected ? "#ffffff" : "rgba(255,255,255,0.8)";
          return (
            <g key={`zone-${zone.id}`} data-tour="design-zone" transform={`translate(${zone.svgX} ${zone.svgY}) rotate(${zoneRotation})`}
              onMouseEnter={() => setHoveredZoneId(zone.id)}
              onMouseLeave={() => setHoveredZoneId(null)}
              style={{ cursor: "pointer" }}
              onClick={(e) => { e.stopPropagation(); onPlacementZoneSelect?.(zone.id); }}
            >
              {shape === 'circle' ? (
                <ellipse cx={0} cy={0} rx={hw} ry={hh} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={strokeDash} />
              ) : (
                <rect x={-hw} y={-hh} width={zone.width} height={zone.height} rx={cr} ry={cr} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={strokeDash} />
              )}
              <text x={0} y={-hh + 16} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={600} fill={labelFill} style={{ pointerEvents: "none" }}>
                {zone.label}
              </text>
            </g>
          );
        })}

        {/* Layer content rendered in true stack order (bottom to top). */}
        {layers.map((layer, idx) => {
          const layerPos = positions.find(
            (p) => p.id === layer.designPosition,
          );
          if (!layerPos) return null;
          const layerEngraveFilterId = getEngraveFilterId(layerPos.material ?? material);
          const isActiveText = idx === activeLayerIndex;
          const hasOwnImage = layer.hasOwnDesign && Boolean(layer.designImagePreview);
          const t =
            idx === activeLayerIndex
              ? (liveTransform ?? layer.designImageTransform)
              : layer.designImageTransform;
          const showLayerImage = hasOwnImage && Boolean(t);
          const hw = t ? t.width / 2 : 0;
          const hh = t ? t.height / 2 : 0;

          const strokeColor = "rgba(0,0,0,0.25)";
          const strokeW = 0.45;
          const hasImage = hasOwnImage;
          const baseTextY =
            layerPos.svgY + getDefaultTextYOffset(Boolean(hasImage && t));
          const textX = layer.textPosition?.x ?? layerPos.svgX;
          const textY = layer.textPosition?.y ?? baseTextY;
          const boxW = layer.textBoxWidth ?? 220;
          const charsPerLine = Math.max(1, Math.floor(boxW / (layer.fontSize * 0.62)));
          const numLines = Math.max(1, Math.ceil(layer.text.length / charsPerLine));
          const activeBoxHeight = Math.max(28, Math.round(numLines * layer.fontSize * 1.35 + 10));
          return (
            <React.Fragment key={layer.id}>
              {showLayerImage && layer.designImagePreview && t && (
                <g clipPath="url(#board-clip)">
                  <g
                    transform={`translate(${t.x},${t.y}) rotate(${t.rotation})`}
                    style={!presentationMode ? { cursor: "pointer", touchAction: "none" } : undefined}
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
                    onTouchStart={
                      !presentationMode
                        ? (e) => {
                            e.stopPropagation();
                            onLayerSelect?.(idx);
                            // Check if touch is near resize handles to prevent drag
                            const touch = e.touches[0];
                            const svgElement = svgRef.current;
                            if (!svgElement) return;

                            const svgPoint = svgElement.createSVGPoint();
                            svgPoint.x = touch.clientX;
                            svgPoint.y = touch.clientY;
                            const svgCoords = svgPoint.matrixTransform(svgElement.getScreenCTM()!.inverse());

                            // Calculate distance to resize handles
                            const hw = t.width / 2;
                            const hh = t.height / 2;
                            const corners = [
                              { x: -hw, y: -hh },
                              { x: hw, y: -hh },
                              { x: hw, y: hh },
                              { x: -hw, y: hh }
                            ];

                            const isNearResizeHandle = corners.some(corner => {
                              const cornerX = t.x + corner.x;
                              const cornerY = t.y + corner.y;
                              const distance = Math.sqrt(
                                Math.pow(svgCoords.x - cornerX, 2) +
                                Math.pow(svgCoords.y - cornerY, 2)
                              );
                              return distance < 20; // 20px touch tolerance
                            });

                            // Only enable drag if not near resize handles
                            if (!isNearResizeHandle) {
                              const pointerEvent = new PointerEvent('pointerdown', {
                                pointerId: 1,
                                clientX: touch.clientX,
                                clientY: touch.clientY,
                                bubbles: true,
                                cancelable: true
                              });
                              handleFloatingToolbarMoveStart(pointerEvent as unknown as React.MouseEvent, idx, t.x, t.y);
                            }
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
                      aria-label="Design element"
                      filter={layer.designImageSource === "element" ? `url(#${layerEngraveFilterId})` : undefined}
                      style={{ opacity: isActiveText ? 1 : 0.85 }}
                    />

                  </g>
                </g>
              )}

              {layer.text && (() => {
                const boxW = layer.textBoxWidth ?? 220;
                return (
                <g
                  transform={`rotate(${(layerPos.rotation ?? 0) + (layer.textRotation ?? 0)}, ${textX}, ${textY})`}
                  filter={`url(#${layerEngraveFilterId})`}
                >
                  <foreignObject
                    x={textX - boxW / 2}
                    y={textY - activeBoxHeight / 2}
                    width={boxW}
                    height={activeBoxHeight}
                    style={{ overflow: "visible", pointerEvents: "none" }}
                  >
                    <div
                      contentEditable={!layer.isLocked && inlineEditIndex === idx}
                      suppressContentEditableWarning
                      style={{
                        width: `${boxW}px`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        height: `${activeBoxHeight}px`,
                        textAlign: "center",
                        fontSize: `${layer.fontSize}px`,
                        fontFamily: getFontStack(layer.font),
                        fontStyle: layer.fontStyle,
                        fontWeight: layer.fontWeight,
                        textDecoration: layer.textDecoration,
                        color: layer.textColor,
                        WebkitTextStroke: `${strokeW}px ${strokeColor}`,
                        paintOrder: "stroke",
                        wordWrap: "break-word",
                        overflowWrap: "break-word",
                        wordBreak: "break-all",
                        lineHeight: 1.3,
                        userSelect: !layer.isLocked && inlineEditIndex === idx ? "text" : "none",
                        cursor: inlineEditIndex === idx ? "text" : presentationMode ? "default" : "pointer",
                        pointerEvents: "auto",
                        outline: !layer.isLocked && inlineEditIndex === idx ? "2px solid rgba(99,102,241,0.6)" : "none",
                        outlineOffset: "2px",
                        borderRadius: "3px",
                        minHeight: `${layer.fontSize * 1.3}px`,
                      }}
                      onClick={
                        presentationMode
                          ? undefined
                          : inlineEditIndex === idx
                            ? undefined
                            : isActiveText && showActiveDesignOverlay
                              ? layer.isLocked
                                ? (e) => {
                                    e.stopPropagation();
                                    handleTextLayerClick(e as unknown as React.MouseEvent<SVGTextElement>, idx);
                                  }
                                : (e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  setInlineEditIndex(idx);
                                  const el = e.currentTarget;
                                  requestAnimationFrame(() => {
                                    el.focus();
                                    const sel = window.getSelection();
                                    if (sel) {
                                      sel.selectAllChildren(el);
                                      sel.collapseToEnd();
                                    }
                                  });
                                }
                              : (e) => {
                                  e.stopPropagation();
                                  handleTextLayerClick(e as unknown as React.MouseEvent<SVGTextElement>, idx);
                                }
                      }
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={
                        !presentationMode && !layer.isLocked
                          ? (e) => {
                              e.stopPropagation();
                              onLayerSelect?.(idx);
                              const textX = layer.textPosition?.x ?? layerPos.svgX;
                              const textY = layer.textPosition?.y ?? (layerPos.svgY + getDefaultTextYOffset(Boolean(hasImage && t)));

                              // Check if touch is near resize handles to prevent drag
                              const touch = e.touches[0];
                              const svgElement = svgRef.current;
                              if (!svgElement) return;

                              const svgPoint = svgElement.createSVGPoint();
                              svgPoint.x = touch.clientX;
                              svgPoint.y = touch.clientY;
                              const svgCoords = svgPoint.matrixTransform(svgElement.getScreenCTM()!.inverse());

                              // Calculate text box dimensions
                              const boxW = layer.textBoxWidth ?? 220;
                              const charsPerLine = Math.max(1, Math.floor(boxW / (layer.fontSize * 0.62)));
                              const numLines = Math.max(1, Math.ceil(layer.text.length / charsPerLine));
                              const boxH = Math.max(28, Math.round(numLines * layer.fontSize * 1.35 + 10));

                              // Calculate corners of text box
                              const corners = [
                                { x: textX - boxW / 2, y: textY - boxH / 2 },
                                { x: textX + boxW / 2, y: textY - boxH / 2 },
                                { x: textX + boxW / 2, y: textY + boxH / 2 },
                                { x: textX - boxW / 2, y: textY + boxH / 2 }
                              ];

                              const isNearResizeHandle = corners.some(corner => {
                                const distance = Math.sqrt(
                                  Math.pow(svgCoords.x - corner.x, 2) +
                                  Math.pow(svgCoords.y - corner.y, 2)
                                );
                                return distance < 20; // 20px touch tolerance
                              });

                              // Only enable drag if not near resize handles
                              if (!isNearResizeHandle) {
                                const pointerEvent = new PointerEvent('pointerdown', {
                                  pointerId: 1,
                                  clientX: touch.clientX,
                                  clientY: touch.clientY,
                                  bubbles: true,
                                  cancelable: true
                                }) as any;
                                handleTextDragStart(pointerEvent as unknown as React.MouseEvent, idx, textX, textY);
                              }
                            }
                          : undefined
                      }
                      onDoubleClick={
                        presentationMode || isActiveText || layer.isLocked
                          ? undefined
                          : (e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setInlineEditIndex(idx);
                              onLayerSelect?.(idx);
                              const el = e.currentTarget;
                              requestAnimationFrame(() => {
                                el.focus();
                                const sel = window.getSelection();
                                if (sel) {
                                  sel.selectAllChildren(el);
                                  sel.collapseToEnd();
                                }
                              });
                            }
                      }
                      onBlur={
                        inlineEditIndex === idx
                          ? (e) => {
                              const newText = e.currentTarget.textContent ?? "";
                              onTextStyleChange?.(idx, { text: newText } as Partial<DesignLayer>);
                              setInlineEditIndex(null);
                            }
                          : undefined
                      }
                      onKeyDown={
                        inlineEditIndex === idx
                          ? (e) => {
                              if (e.key === "Escape") {
                                e.currentTarget.blur();
                              } else if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                const newText = e.currentTarget.textContent ?? "";
                                onTextStyleChange?.(idx, { text: newText } as Partial<DesignLayer>);
                                setInlineEditIndex(null);
                              }
                            }
                          : undefined
                      }
                    >
                      {layer.text}
                    </div>
                  </foreignObject>
                  {isActiveText && !layer.isLocked && !presentationMode && showActiveDesignOverlay && layer.text.trim().length > 0 && (() => {
                    const boxW = layer.textBoxWidth ?? 220;
                    const boxH = activeBoxHeight;
                    return (
                      <>
                        <rect
                          x={textX - boxW / 2}
                          y={textY - boxH / 2}
                          width={boxW}
                          height={boxH}
                          fill="transparent"
                          stroke="rgba(99,102,241,0.55)"
                          strokeWidth={1.5}
                          strokeDasharray="4 3"
                          rx={4}
                          pointerEvents="none"
                        />
                        {/* Left resize handle */}
                        <rect
                          x={textX - boxW / 2 - 4}
                          y={textY - 8}
                          width={8}
                          height={16}
                          rx={3}
                          fill="white"
                          stroke="rgba(99,102,241,0.7)"
                          strokeWidth={1.2}
                          style={{ cursor: "ew-resize" }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            const startSvg = toSVGCoords(e.clientX, e.clientY);
                            const origW = boxW;
                            const onMove = (me: MouseEvent) => {
                              const currentSvg = toSVGCoords(me.clientX, me.clientY);
                              const dx = startSvg.x - currentSvg.x;
                              const newW = Math.max(60, Math.round(origW + dx * 2));
                              onTextStyleChange?.(idx, { textBoxWidth: newW } as Partial<DesignLayer>);
                            };
                            const onUp = () => {
                              document.removeEventListener("mousemove", onMove);
                              document.removeEventListener("mouseup", onUp);
                            };
                            document.addEventListener("mousemove", onMove);
                            document.addEventListener("mouseup", onUp);
                          }}
                        />
                        {/* Right resize handle */}
                        <rect
                          x={textX + boxW / 2 - 4}
                          y={textY - 8}
                          width={8}
                          height={16}
                          rx={3}
                          fill="white"
                          stroke="rgba(99,102,241,0.7)"
                          strokeWidth={1.2}
                          style={{ cursor: "ew-resize" }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            const startSvg = toSVGCoords(e.clientX, e.clientY);
                            const origW = boxW;
                            const onMove = (me: MouseEvent) => {
                              const currentSvg = toSVGCoords(me.clientX, me.clientY);
                              const dx = currentSvg.x - startSvg.x;
                              const newW = Math.max(60, Math.round(origW + dx * 2));
                              onTextStyleChange?.(idx, { textBoxWidth: newW } as Partial<DesignLayer>);
                            };
                            const onUp = () => {
                              document.removeEventListener("mousemove", onMove);
                              document.removeEventListener("mouseup", onUp);
                            };
                            document.addEventListener("mousemove", onMove);
                            document.addEventListener("mouseup", onUp);
                          }}
                        />
                      </>
                    );
                  })()}
                </g>
                );
              })()}
            </React.Fragment>
          );
        })}

        {/* Transform handles ? above all layers, not clipped */}
        {renderTransformOverlay()}

      </svg>

      {/* ---- Floating toolbar (Canva-style) ---- */}
      {activeTextPos && !isDraggingText && !dragState && !presentationMode && (() => {
        const layer = activeTextPos.layer;
        const designType: DesignType = layer.readyMadePayload
          ? "readymade"
          : layer.hasOwnDesign
            ? "element"
            : "text";
        return (
          <FloatingToolbar
            key={activeTextPos.layerIndex}
            designType={designType}
            position={activeTextPos}
            svgRef={svgRef}
            canvasZoom={canvasZoom}
            canvasRotation={canvasRotation}
            onStyleChange={onTextStyleChange}
            onDelete={onTextDelete}
            onDuplicate={onTextDuplicate}
            onAlignToPage={onTextAlignToPage}
            onLayerMove={onLayerMove}
            onDragStart={(e, idx, x, y) =>
              handleFloatingToolbarMoveStart(e as unknown as React.MouseEvent, idx, x, y)
            }
          />
        );
      })()}

    </div>
  );
};

// ---------------------------------------------------------------------------
// Pure surcharge helpers (module-level ? no state/props dependency)
// ---------------------------------------------------------------------------

const MAX_SIZE_CM = 4.0;
const OVERSIZE_TRIGGER_CM = 2.5;

const getSurchargeForCm = (cmW: number): { amount: number; label: string } => {
  if (cmW < 3.5) return { amount: 50, label: "2.5–3.5 cm size" };
  if (cmW < 4.0) return { amount: 70, label: "3.5–4.0 cm size" };
  return { amount: 100, label: "4.0 cm size (max)" };
};

const getMultiElementSurcharge = (count: number): { amount: number; label: string } | null => {
  if (count < 2) return null;
  if (count === 2) return { amount: 50, label: "+1 element" };
  if (count === 3) return { amount: 70, label: "+2 elements" };
  return { amount: 100, label: "+3 or more elements" };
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
  const productSlug = searchParams.get("productSlug") ?? "";
  const designId = searchParams.get("design") ?? null;
  const templateMode = searchParams.get("templateMode") === "1";
  const requestedTemplateKind = searchParams.get("templateKind");
  const templateNameSeed = (searchParams.get("templateName") ?? "").trim();
  const initialProductId = productId ? Number(productId) : null;
  const shouldStartInCanvas = initialProductId !== null || Boolean(designId);

  // ---- Tab-based state ----
  const [tabs, dispatchTabs] = useState<DesignTab[]>(() => [
    createNewTab("Design 1"),
  ]);
  const tabsHistoryRef = useRef<DesignTab[][]>([]);
  const tabsFutureRef = useRef<DesignTab[][]>([]);

  const setTabs = useCallback(
    (action: React.SetStateAction<DesignTab[]>) => {
      dispatchTabs((prev) => {
        tabsHistoryRef.current.push(JSON.parse(JSON.stringify(prev, (k, v) =>
          k === "designImageFile" ? null : v,
        )));
        if (tabsHistoryRef.current.length > 50) tabsHistoryRef.current.shift();
        tabsFutureRef.current = [];
        return typeof action === "function" ? (action as (prev: DesignTab[]) => DesignTab[])(prev) : action;
      });
    },
    [],
  );

  const undo = useCallback(() => {
    if (tabsHistoryRef.current.length === 0) return;
    dispatchTabs((prev) => {
      tabsFutureRef.current.push(JSON.parse(JSON.stringify(prev, (k, v) =>
        k === "designImageFile" ? null : v,
      )));
      return tabsHistoryRef.current.pop()!;
    });
  }, []);

  const redo = useCallback(() => {
    if (tabsFutureRef.current.length === 0) return;
    dispatchTabs((prev) => {
      tabsHistoryRef.current.push(JSON.parse(JSON.stringify(prev, (k, v) =>
        k === "designImageFile" ? null : v,
      )));
      return tabsFutureRef.current.pop()!;
    });
  }, []);
  const [editorProducts, setEditorProducts] = useState<EditorProductOption[]>([]);
  const [editorProductsCurrentPage, setEditorProductsCurrentPage] = useState(1);
  const [editorProductsTotalCount, setEditorProductsTotalCount] = useState(0);
  const [editorProductsLoading, setEditorProductsLoading] = useState(true);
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
    id: activeTab.id,
    label: activeTab.label || "Design",
    positions: getProductPositions(),
    premadeText: [] as { id: string; content: string; x: number; y: number; fontSize: number; anchor: string }[],
    lockBadge: { x: 370, y: 240 },
  };
  const [previewMode, setPreviewMode] = useState<"flat" | "3d">("flat");
  const [isCanvasPreviewOpen, setIsCanvasPreviewOpen] = useState(false);
  const [previewTransitioning, setPreviewTransitioning] = useState(false);
  const previewNavTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [resizeDims, setResizeDims] = useState<{ w: number; h: number } | null>(null);
  const overSizeRevertRef = useRef<ImageTransform | null>(null);
  const lastValidTransformRef = useRef<ImageTransform | null>(null);
  const oversizeWarnedRef = useRef(false);
  const [oversizeAccepted, setOversizeAccepted] = useState(false);
  const [oversizeSurcharges, setOversizeSurcharges] = useState<Record<string, { amount: number; label: string }>>({});
  const [multiElementSurcharge, setMultiElementSurcharge] = useState<{ amount: number; label: string } | null>(null);
  const [elementTextComboSurcharge, setElementTextComboSurcharge] = useState<{ amount: number; label: string } | null>(null);
  const [largeFontSurcharge, setLargeFontSurcharge] = useState<{ amount: number; label: string } | null>(null);
  const largeFontWarnedRef = useRef(false);
  const [isSurchargeDetailOpen, setIsSurchargeDetailOpen] = useState(false);
  const activeLayerIdRef = useRef<string>("");
  const [isCanvasActionMenuOpen, setIsCanvasActionMenuOpen] = useState(false);
  const [isCanvasStyleMenuOpen, setIsCanvasStyleMenuOpen] = useState(false);
  const [isMobilePlacementInputOpen, setIsMobilePlacementInputOpen] = useState(false);
  const [zonesVisible, setZonesVisible] = useState(true);
  const [isEditorBottomSheetOpen, setIsEditorBottomSheetOpen] = useState(false);
  const [editorSubView, seteditorSubView] = useState<"none" | "shortcuts" | "checkout">("none");
  const [canvasBottomTool, setCanvasBottomTool] = useState<CanvasBottomTool>("templates");
  const [canvasToolMode, setCanvasToolMode] = useState<"collapsed" | "normal" | "expanded">("normal");
  const [isTourOpen, setIsTourOpen] = useState(false);
  const tourAutoStartedRef = useRef(false);
  const toolNavCenterIndexRef = useRef(0);
  const [showCanvasDesignOverlay, setShowCanvasDesignOverlay] = useState(true);
  const [selectedPlacementZone, setSelectedPlacementZone] = useState<DesignPosition | null>(null);
  const [canvasElementSearch, setCanvasElementSearch] = useState("");
  const [canvasTemplateSearch, setCanvasTemplateSearch] = useState("");
  const canvasTemplatesScrollRef = useRef<HTMLDivElement | null>(null);
  const canvasElementsScrollRef = useRef<HTMLDivElement | null>(null);
  const canvasFontsScrollRef = useRef<HTMLDivElement | null>(null);
  const canvasActionMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const canvasActionMenuRef = useRef<HTMLDivElement | null>(null);
  const canvasStyleMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const canvasStyleMenuRef = useRef<HTMLDivElement | null>(null);
  const toolNavTouchStartXRef = useRef<number | null>(null);

  // ---- Canvas zoom/pan state ----
  const [canvasZoom, setCanvasZoom] = useState(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      return 1.45;
    }
    return 1;
  });
  const [canvasPan, setCanvasPan] = useState({ x: 0, y: 0 });
  const [canvasRotation, setCanvasRotation] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  const [panMode, setPanMode] = useState(false);
  const canvasAreaRef = useRef<HTMLDivElement | null>(null);
  const canvasProductRef = useRef<HTMLDivElement | null>(null);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fontUploadInputRef = useRef<HTMLInputElement | null>(null);

  // ---- Quantity rules ----
  const { addToast } = useToast();
  const { addToCart, cartItems } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [fontSearch, setFontSearch] = useState("");

  // Search results are sorted to the front of these panels rather than filtered
  // out, so a stale scroll position (from browsing before searching) can leave
  // the matched items scrolled out of view. Snap back to the start on search.
  useEffect(() => {
    const el = canvasTemplatesScrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
  }, [canvasTemplateSearch]);

  useEffect(() => {
    const el = canvasElementsScrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
  }, [canvasElementSearch]);

  useEffect(() => {
    const el = canvasFontsScrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
  }, [fontSearch]);
  const [canvasTextFontFilter, setCanvasTextFontFilter] = useState<"all" | "downloaded">("all");
  const [canvasImageFilter, setCanvasImageFilter] = useState<"current" | "uploaded">("current");
  const [uploadedFonts, setUploadedFonts] = useState<UploadedFontItem[]>([]);
  const [hasHydratedAccountFonts, setHasHydratedAccountFonts] = useState(false);
  const { data: systemFonts = [] } = useSystemFonts({ include_data: 1 });
  const [uploadedImages, setUploadedImages] = useState<{ id: string; name: string; source: string; width?: number; height?: number }[]>([]);
  const [isLoadingDesign, setIsLoadingDesign] = useState(false);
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
  const templatesQuery = useDesignTemplates({ page_size: 100 }, { enabled: editorStage === "canvas" });
  const elementsQuery = useDesignElements({ page_size: 200 }, { enabled: editorStage === "canvas" });
  const designTemplates = useMemo(() => templatesQuery.data ?? [], [templatesQuery.data]);
  const designElements = useMemo(() => elementsQuery.data ?? [], [elementsQuery.data]);
  const isLoadingTemplates = editorStage === "canvas" && (templatesQuery.isLoading || templatesQuery.isFetching);
  const [templateKindFilter, setTemplateKindFilter] = useState<
    "all" | DesignTemplateKind
  >("all");
  const [readyMadePreviewUrls, setReadyMadePreviewUrls] = useState<Record<number, string>>({});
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
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      if (tagName === "input" || tagName === "textarea" || target?.closest("[contenteditable='true']")) {
        return;
      }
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

  const activeEditorProduct = useMemo(() => {
    if (selectedEditorProductId !== null) {
      const selected = editorProducts.find(
        (item) => item.productId === selectedEditorProductId,
      );
      if (selected) return selected;
    }

    return editorProducts[0] ?? null;
  }, [editorProducts, selectedEditorProductId]);

  const getMaterialForPosition = useCallback(
    (positionId?: string | null): string | undefined => {
      const zone = positionId ? activeEditorProduct?.placements?.find((p) => p.id === positionId) : undefined;
      return zone?.material ?? activeEditorProduct?.material;
    },
    [activeEditorProduct],
  );

  const [selectedCustomizableImageIndex, setSelectedCustomizableImageIndex] = useState(0);
  const [isImageLoading, setIsImageLoading] = useState(false);

  // Auto-start the editor tutorial on a customer's first visit to the canvas.
  useEffect(() => {
    if (editorStage !== "canvas" || !activeEditorProduct || isImageLoading) return;
    if (tourAutoStartedRef.current) return;
    try {
      if (localStorage.getItem(EDITOR_TUTORIAL_SEEN_KEY)) return;
    } catch {
      return;
    }
    tourAutoStartedRef.current = true;
    const timer = setTimeout(() => setIsTourOpen(true), 800); // let entry animations settle
    return () => clearTimeout(timer);
  }, [editorStage, activeEditorProduct, isImageLoading]);

  const handleTourClose = useCallback(() => {
    try {
      localStorage.setItem(EDITOR_TUTORIAL_SEEN_KEY, "1");
    } catch {
      // localStorage unavailable — tour will simply re-offer next visit
    }
    setIsTourOpen(false);
  }, []);

  // Preload product images for instant loading
  useEffect(() => {
    if (!activeEditorProduct) return;

    const imagesToPreload = [
      activeEditorProduct.previewImageUrl,
      ...(activeEditorProduct.customizableImages || []),
    ].filter(Boolean);

    // Check if on mobile for optimized loading
    const isMobile = window.innerWidth < 768;

    // Preload all images with higher priority using multiple connections
    imagesToPreload.forEach((imageUrl) => {
      const img = new Image();
      img.src = imageUrl;
      img.loading = "eager"; // Load immediately, not lazily
      img.crossOrigin = "anonymous"; // Handle CORS if needed

      // On mobile, use decode() for better performance
      if (isMobile && img.decode) {
        img.decode().catch(() => {}); // Silently handle decode errors
      }
    });
  }, [activeEditorProduct]);

  // When switching products, create one tab per customizable image (or keep single tab).
  // Skip entirely when loading/hydrating a saved design � the hydration handles tabs.
  const prevProductIdRef = useRef<string | null>(null);
  const tabsHydratedRef = useRef(false);
  useEffect(() => {
    const pid = activeEditorProduct?.id ?? null;
    if (pid === prevProductIdRef.current) return;
    prevProductIdRef.current = pid;

    // If we're loading a saved design or tabs were already hydrated, don't wipe them
    if (designId || tabsHydratedRef.current) {
      tabsHydratedRef.current = false;
      return;
    }

    // Use requestAnimationFrame for smoother updates
    requestAnimationFrame(() => {
      setSelectedCustomizableImageIndex(0);
      setActiveTabIndex(0);

      const images = activeEditorProduct?.customizableImages ?? [];
      const allPlacements = activeEditorProduct?.placements ?? [];
      const firstPlacementIdForImage = (imageIndex: number): DesignPosition =>
        (allPlacements.filter((z) => (z.imageIndex ?? 0) === imageIndex)[0]?.id ?? "center") as DesignPosition;
      if (images.length > 1) {
        setTabs(images.map((_, i) => {
          const placementId = firstPlacementIdForImage(i);
          const material = getMaterialForPosition(placementId);
          const tab = createNewTab(`Item ${i + 1}`, material);
          tab.layers = [createNewLayer(placementId, 0, material)];
          return tab;
        }));
      } else {
        const placementId = firstPlacementIdForImage(0);
        const productMaterial = getMaterialForPosition(placementId);
        const tab = createNewTab("Design 1", productMaterial);
        tab.layers = [createNewLayer(placementId, 0, productMaterial)];
        setTabs([tab]);
      }
    });
  }, [activeEditorProduct?.id, activeEditorProduct?.customizableImages, activeEditorProduct?.placements, designId]);

  const handleSelectCustomizableImage = useCallback((index: number) => {
    // Show loading state
    setIsImageLoading(true);

    // Batch state updates to prevent multiple re-renders on mobile
    requestAnimationFrame(() => {
      setSelectedCustomizableImageIndex(index);
      setActiveTabIndex(index);
    });

    // Load the image and detect when it's ready
    if (activeEditorProduct?.customizableImages) {
      const imageUrl = activeEditorProduct.customizableImages[index];
      if (imageUrl) {
        const img = new Image();
        img.src = imageUrl;
        img.onload = () => {
          setIsImageLoading(false);
        };
        img.onerror = () => {
          setIsImageLoading(false); // Hide loading even on error
        };
      } else {
        setIsImageLoading(false); // No image to load
      }

      // Preload the next and previous images for smoother switching on mobile
      const images = activeEditorProduct.customizableImages;
      const nextIndex = (index + 1) % images.length;
      const prevIndex = (index - 1 + images.length) % images.length;

      // Preload adjacent images
      [images[nextIndex], images[prevIndex]].forEach((imageUrl) => {
        if (imageUrl) {
          const img = new Image();
          img.src = imageUrl;
          img.loading = "eager";
        }
      });
    } else {
      setIsImageLoading(false);
    }
  }, [activeEditorProduct?.customizableImages]);

  const handlePreviewNavigate = useCallback((index: number) => {
    if (previewNavTimerRef.current) clearTimeout(previewNavTimerRef.current);
    setPreviewTransitioning(true);
    previewNavTimerRef.current = setTimeout(() => {
      handleSelectCustomizableImage(index);
      setPreviewTransitioning(false);
    }, 160);
  }, [handleSelectCustomizableImage]);

  const editorCanvasImageUrl =
    (activeEditorProduct?.customizableImages?.length
      ? activeEditorProduct.customizableImages[selectedCustomizableImageIndex] ?? activeEditorProduct.customizableImages[0]
      : null) ||
    activeEditorProduct?.previewImageUrl;

  const [editorImageIntrinsicSize, setEditorImageIntrinsicSize] = useState<
    { width: number; height: number } | null
  >(null);

  useEffect(() => {
    if (!editorCanvasImageUrl) {
      setEditorImageIntrinsicSize(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      setEditorImageIntrinsicSize({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      });
    };
    img.onerror = () => {
      if (cancelled) return;
      setEditorImageIntrinsicSize(null);
    };
    img.src = editorCanvasImageUrl;

    return () => {
      cancelled = true;
    };
  }, [editorCanvasImageUrl]);

  const editorDesignBounds = useMemo(() => {
    const imgLayout = { x: 80, y: 30, width: 640, height: 580 };
    const fallback = {
      x: imgLayout.x,
      y: imgLayout.y,
      width: imgLayout.width,
      height: imgLayout.height,
    };

    if (!editorImageIntrinsicSize || editorImageIntrinsicSize.width <= 0 || editorImageIntrinsicSize.height <= 0) {
      return fallback;
    }

    const boxRatio = imgLayout.width / imgLayout.height;
    const imageRatio = editorImageIntrinsicSize.width / editorImageIntrinsicSize.height;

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
  }, [editorImageIntrinsicSize]);

  // Translate a zone position (by id) from admin SVG space into editor designBounds space.
  // Uses the same formula as basePositions in ProductPreview.
  const toEditorZonePos = useCallback(
    (positionId: DesignPosition): { svgX: number; svgY: number; width: number; height: number } => {
      const allPlacements = activeEditorProduct?.placements ?? getProductPositions();
      const placements = allPlacements.filter(
        (p) => (p.imageIndex ?? 0) === selectedCustomizableImageIndex,
      );
      const zonePos =
        placements.find((p) => p.id === positionId) ??
        allPlacements.find((p) => p.id === positionId) ??
        DEFAULT_POSITION;
      return { svgX: zonePos.svgX, svgY: zonePos.svgY, width: zonePos.width, height: zonePos.height };
    },
    [activeEditorProduct, selectedCustomizableImageIndex],
  );

  // Reset canvas view when product changes to center the image
  useEffect(() => {
    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    setCanvasZoom(isMobile ? 1.45 : 1);
    setCanvasPan({ x: 0, y: 0 });
    setCanvasRotation(0);
  }, [activeEditorProduct?.id]);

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
        Pick<DesignTab, "label" | "activeLayerIndex">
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

  // Refreshes the active tab's layer positions when the selected product changes.
  const refreshActiveTabForProduct = useCallback(() => {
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
            textPosition: { x: DEFAULT_POSITION.svgX, y: DEFAULT_POSITION.svgY },
            designImageTransform: hasImage
              ? getDefaultTransform(DEFAULT_POSITION)
              : null,
          };
        });

        return {
          ...tab,
          layers: nextLayers,
          activeLayerIndex: Math.min(tab.activeLayerIndex, nextLayers.length - 1),
        };
      }),
    );
  }, [activeTabIndex]);

  // ---- Canvas zoom/pan helpers ----
  const handleZoomIn = useCallback(() => {
    setCanvasZoom((prev) => Math.min(prev + 0.15, 3));
  }, []);

  const handleZoomOut = useCallback(() => {
    setCanvasZoom((prev) => Math.max(prev - 0.15, 0.25));
  }, []);

  const handleZoomReset = useCallback(() => {
    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    setCanvasZoom(isMobile ? 1.45 : 1);
    setCanvasPan({ x: 0, y: 0 });
    setCanvasRotation(0);
  }, []);

  const handleCanvasRotate = useCallback(() => {
    setCanvasRotation((prev) => (prev + 90) % 360);
  }, []);

  const handleCanvasWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY;
    setCanvasZoom((prev) => {
      const newZoom = delta > 0 ? prev - 0.15 : prev + 0.15;
      return Math.max(0.25, Math.min(3, newZoom));
    });
  }, []);

  const handleCanvasPointerDown = useCallback((e: React.PointerEvent) => {
    if (!panMode && e.button !== 1) return;
    e.preventDefault();
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: canvasPan.x,
      panY: canvasPan.y,
    };
  }, [panMode, canvasPan]);

  const handleCanvasPointerMove = useCallback((e: PointerEvent) => {
    if (!panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    setCanvasPan({
      x: panStartRef.current.panX + dx,
      y: panStartRef.current.panY + dy,
    });
  }, []);

  const handleCanvasPointerUp = useCallback(() => {
    setIsPanning(false);
    panStartRef.current = null;
  }, []);

  useEffect(() => {
    if (!isPanning) return;
    document.addEventListener("pointermove", handleCanvasPointerMove);
    document.addEventListener("pointerup", handleCanvasPointerUp);
    return () => {
      document.removeEventListener("pointermove", handleCanvasPointerMove);
      document.removeEventListener("pointerup", handleCanvasPointerUp);
    };
  }, [isPanning, handleCanvasPointerMove, handleCanvasPointerUp]);

  // Handle canvas wheel events with passive: false to allow preventDefault
  useEffect(() => {
    if (editorStage !== "canvas") return;
    
    const canvasEl = canvasAreaRef.current;
    if (!canvasEl) return;

    canvasEl.addEventListener("wheel", handleCanvasWheel, { passive: false });
    return () => {
      canvasEl.removeEventListener("wheel", handleCanvasWheel);
    };
  }, [handleCanvasWheel, editorStage]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (editorStage !== "canvas") return;
      
      // Ignore if user is typing in an input/textarea/contenteditable
      const target = e.target as HTMLElement;
      const tagName = target.tagName.toLowerCase();
      if (tagName === "input" || tagName === "textarea" || target.closest("[contenteditable='true']")) {
        return;
      }

      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setPanMode(true);
      } else if (e.key === "h" || e.key === "H") {
        e.preventDefault();
        setPanMode((prev) => !prev);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        handleZoomReset();
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        setIsCanvasPreviewOpen(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setPanMode(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("keyup", handleKeyUp);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("keyup", handleKeyUp);
    };
  }, [editorStage, handleZoomReset]);

  const hasAutoPagedRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    const mapCustomizableProduct = (
      item: CustomizableProductOption,
    ): EditorProductOption => ({
      id: `api-${item.id}`,
      productId: item.id,
      material: item.material,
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
        width: zone.width || 200,
        height: zone.height || 120,
        rotation: zone.rotation ?? 0,
        shape: zone.shape ?? 'rectangle',
        cornerRadius: zone.cornerRadius ?? 0,
        imageIndex: zone.imageIndex ?? 0,
        material: zone.material,
      })),
      imageRotations: item.imageRotations,
      imageScale: item.imageScale,
      customizableImages: item.customizableImages || [],
      inStock: item.inStock,
      totalStock: item.totalStock,
    });

    const loadCustomizableProducts = async () => {
      try {
        setEditorProductsLoading(true);
        const response = await queryClient.fetchQuery({
          queryKey: ["products", "customizable", { page: editorProductsCurrentPage, page_size: 8 }],
          queryFn: () => apiService.getCustomizableProducts({ page: editorProductsCurrentPage, page_size: 8 }),
        });
        
        if (!mounted) return;

        let mapped = response.results.map(mapCustomizableProduct);
        let currentCount = response.count;

        if (selectedEditorProductId !== null) {
          let selected = mapped.find((p) => p.productId === selectedEditorProductId);
          
          if (!selected && !hasAutoPagedRef.current) {
            // Find which page it's on by fetching all only on first load
            try {
              const allRes = await queryClient.fetchQuery({
                queryKey: ["products", "customizable", { page: 1, page_size: 100 }],
                queryFn: () => apiService.getCustomizableProducts({ page: 1, page_size: 100 }),
              });
              const allMapped = allRes.results.map(mapCustomizableProduct);
              const idx = allMapped.findIndex((p) => p.productId === selectedEditorProductId);
              
              if (idx !== -1) {
                const targetPage = Math.floor(idx / 8) + 1;
                if (targetPage !== editorProductsCurrentPage) {
                  mapped = allMapped.slice((targetPage - 1) * 8, targetPage * 8);
                  setEditorProductsCurrentPage(targetPage);
                  currentCount = allRes.count;
                  selected = mapped.find((p) => p.productId === selectedEditorProductId);
                }
              }
            } catch (err) {
              console.warn("Failed to find product on other pages", err);
            }
          }

          hasAutoPagedRef.current = true;

          setEditorProducts(mapped);
          setEditorProductsTotalCount(currentCount);

          if (selected) {
            setSelectedProductCategory(selected.categorySlug);
          }
          return;
        }

        hasAutoPagedRef.current = true;
        setEditorProducts(mapped);
        setEditorProductsTotalCount(currentCount);

        const categoryKey = (productCategory ?? "").toLowerCase().trim();
        const byCategory = mapped.find(
          (p) => (p.categorySlug ?? "").toLowerCase().trim() === categoryKey,
        );
        const preferred = byCategory ?? mapped[0];
        if (preferred) {
          setSelectedEditorProductId(preferred.productId);
          setSelectedProductCategory(preferred.categorySlug);
        }
      } catch (error) {
        console.warn("Unable to load customizable products, using defaults", error);
        if (mounted) addToast("Failed to load products", "error");
        setEditorProducts([]);
        setEditorProductsTotalCount(0);
      } finally {
        setEditorProductsLoading(false);
      }
    };

    void loadCustomizableProducts();
    return () => {
      mounted = false;
    };
  }, [
    productCategory,
    selectedEditorProductId,
    editorProductsCurrentPage,
    addToast,
  ]);

  // Convenience: derived active layer
  const activeLayer: DesignLayer =
    activeTab.layers[activeTab.activeLayerIndex] ?? activeTab.layers[0];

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

  const shapePositions = useMemo(
    () => {
      const defaults = getProductPositions();
      const overrides = activeEditorProduct?.placements?.filter(
        (p) => (p.imageIndex ?? 0) === selectedCustomizableImageIndex,
      );
      // If admin has defined placements, use only those (don't merge with defaults)
      if (overrides && overrides.length > 0) {
        return overrides;
      }
      // Otherwise, use defaults
      return defaults;
    },
    [activeEditorProduct?.placements, selectedCustomizableImageIndex],
  );

  useEffect(() => {
    if (editorStage !== "canvas") return;
    setIsCanvasPreviewOpen(false);
    setCanvasBottomTool("templates");
    setShowCanvasDesignOverlay(true);
    setCanvasElementSearch("");
    setCanvasTemplateSearch("");

  }, [editorStage, activeEditorProduct?.id]);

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

  const handleEditorProductsPageChange = (page: number) => {
    setEditorProductsCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const editorProductsTotalPages = Math.ceil(editorProductsTotalCount / 8);

  const getEditorProductsPageNumbers = () => {
    const pages: (number | "ellipsis")[] = [];
    const maxVisible = 5;
    
    if (editorProductsTotalPages <= maxVisible) {
      for (let i = 1; i <= editorProductsTotalPages; i++) {
        pages.push(i);
      }
    } else {
      pages.push(1);
      if (editorProductsCurrentPage > 3) {
        pages.push("ellipsis");
      }
      const start = Math.max(2, editorProductsCurrentPage - 1);
      const end = Math.min(editorProductsTotalPages - 1, editorProductsCurrentPage + 1);
      for (let i = start; i <= end; i++) {
        pages.push(i);
      }
      if (editorProductsCurrentPage < editorProductsTotalPages - 2) {
        pages.push("ellipsis");
      }
      pages.push(editorProductsTotalPages);
    }
    return pages;
  };

  const handleEditorProductSelect = useCallback(
    (product: EditorProductOption) => {
      setSelectedEditorProductId(product.productId);
      setSelectedProductCategory(product.categorySlug);
      if (product.productId !== activeEditorProduct?.productId) {
        refreshActiveTabForProduct();
      }
    },
    [activeEditorProduct?.productId, refreshActiveTabForProduct],
  );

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

    return [...unique].sort((a, b) => {
      const am = a.label.toLowerCase().includes(query) ? 1 : 0;
      const bm = b.label.toLowerCase().includes(query) ? 1 : 0;
      return bm - am;
    });
  }, [canvasTextFontFilter, fontSearch, systemFontCards, uploadedFonts]);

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
        source: element.source,
        iconRef: element.icon_ref,
        previewUrl: element.preview_url ?? undefined,
        value: element.name,
      })),
    [designElements],
  );

  const combinedElementPresets = useMemo(
    () => remoteElementPresets,
    [remoteElementPresets],
  );

  const filteredCanvasElementPresets = useMemo(() => {
    const query = canvasElementSearch.trim().toLowerCase();
    if (!query) return combinedElementPresets;
    return combinedElementPresets.filter((item) =>
      item.label.toLowerCase().includes(query),
    );
  }, [canvasElementSearch, combinedElementPresets]);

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



  const stepCanvasTool = useCallback((direction: -1 | 1) => {
    const currentIndex = toolNavCenterIndexRef.current;
    const n = CANVAS_BOTTOM_TOOLS.length;
    const nextIndex = (currentIndex + direction + n) % n;
    toolNavCenterIndexRef.current = nextIndex;
    const nextTool = CANVAS_BOTTOM_TOOLS[nextIndex].id;
    setCanvasBottomTool(nextTool);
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

  const setPlacementForActiveLayerGroup = useCallback(
    (position: PositionConfig) => {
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

          // A template/element/image already occupying this zone must also
          // become active, or a later "apply template" click keeps targeting
          // whatever layer was active before this zone was clicked instead of
          // the one the user just selected.
          const existingDesignLayerIndex = tab.layers.findIndex(
            (layer) => layer.hasOwnDesign && layer.designPosition === position.id,
          );

          if (existingDesignLayerIndex >= 0) {
            return {
              ...tab,
              activeLayerIndex: existingDesignLayerIndex,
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


  const showMultiPlacementModal = useCallback((onConfirm: () => void, onCancel: () => void) => {
    if (document.getElementById("kst-multi-placement-modal")) return;

    const overlay = document.createElement("div");
    overlay.id = "kst-multi-placement-modal";
    overlay.style.cssText = "position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.45);padding:16px;";
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:16px;padding:28px;width:100%;max-width:460px;box-shadow:0 25px 60px rgba(0,0,0,0.3);">
        <div style="margin-bottom:16px;">
          <h3 style="margin:0;font-size:17px;font-weight:700;color:#111;">Additional cost applies</h3>
          <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">You already have text in another placement zone. Adding text to <b>multiple placement zones</b> will incur an additional engraving charge of <b>+?50.00</b>.</p>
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

  const handleCanvasPlacementZoneSelect = useCallback(
    (positionId: DesignPosition) => {
      const position = shapePositions.find((item) => item.id === positionId);
      if (!position) return;

      const applySelection = () => {
        setPlacementForActiveLayerGroup(position);
        setSelectedPlacementZone(positionId);

        // Match the bottom tool panel to whatever's already in the clicked
        // zone instead of forcing Text — an empty zone otherwise hijacked the
        // user out of Templates/Elements mid-workflow (e.g. picking a
        // template) every time they clicked a design area.
        const zoneLayers = tabs[activeTabIndex]?.layers ?? [];
        const zoneLayer = zoneLayers.find(
          (l) => l.designPosition === positionId && (l.hasOwnDesign || l.text?.trim()),
        );
        const isAddingText = zoneLayer ? !zoneLayer.hasOwnDesign : canvasBottomTool === "text";

        if (zoneLayer) {
          switchToolForLayer(zoneLayer);
        }

        if (isAddingText && typeof window !== "undefined" && window.innerWidth < 640) {
          setIsMobilePlacementInputOpen(true);
        }
      };

      // Check if clicking a new empty placement while another zone already has text.
      // Skip when the user is in elements/uploads mode or the active layer is an image ? modal is text-only.
      const currentLayers = tabs[activeTabIndex]?.layers ?? [];
      const activeLayer = currentLayers[tabs[activeTabIndex]?.activeLayerIndex ?? 0];
      const isElementLayer = Boolean(activeLayer?.hasOwnDesign);

      if (!isElementLayer) {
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
    // switchToolForLayer is intentionally omitted: it's declared later in this
    // component (TDZ) and is referentially stable, so it's safe to read via
    // closure without listing it here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeTabIndex, canvasBottomTool, setPlacementForActiveLayerGroup, shapePositions, showMultiPlacementModal, tabs, setSelectedPlacementZone],
  );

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
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#16a34a;">+ ?50.00</td>
            </tr>
            <tr style="background:#f9fafb;">
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">3 elements</td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#16a34a;">+ ?70.00</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">4 or more elements</td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#dc2626;">+ ?100.00</td>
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
          <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">You already have text in your design. Adding a <b>graphic element</b> alongside existing text requires additional engraving work and will incur an additional charge of <b>+?50.00</b>.</p>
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
      const presetIconRef = preset.iconifyIcon ?? preset.iconRef;
      const presetIsIconify = !preset.source || preset.source === "iconify";
      if ((presetIsIconify && presetIconRef) || (!presetIsIconify && preset.previewUrl)) {
        try {
          const assetUrl = presetIsIconify
            ? buildIconifySvgUrl(presetIconRef!, activeLayer.textColor || "#ffffff")
            : preset.previewUrl!;
          const response = await fetch(assetUrl);
          if (!response.ok) {
            throw new Error(`Icon request failed (${response.status})`);
          }

          let assetFile: File;
          if (presetIsIconify) {
            const svgMarkup = await response.text();
            const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml" });
            assetFile = new File([svgBlob], `${preset.id}.svg`, {
              type: "image/svg+xml",
            });
          } else {
            const blob = await response.blob();
            const contentType = blob.type || "image/png";
            const ext = contentType.includes("svg") ? "svg" : contentType.includes("png") ? "png" : "jpg";
            assetFile = new File([blob], `${preset.id}.${ext}`, { type: contentType });
          }
          const previewUrl = URL.createObjectURL(assetFile);

          const applyPreset = () => {
            setTabs((prev) =>
              prev.map((tab, i) => {
                if (i !== activeTabIndex) return tab;
                const newLayers = [...tab.layers];
                let layerIdx = tab.activeLayerIndex;
                const currentLayer = newLayers[layerIdx];

                const pickPosition = (fallback: DesignPosition): DesignPosition =>
                  dropPosition ?? selectedPlacementZone ?? fallback;

                if (!currentLayer) {
                  const fallbackPosition = pickPosition(
                    (activeEditorProduct?.placements?.filter(z => (z.imageIndex ?? 0) === selectedCustomizableImageIndex)?.[0]?.id ?? getProductPositions()[0]?.id) as DesignPosition | undefined ?? "center",
                  );
                  newLayers.push(createNewLayer(fallbackPosition, -canvasRotation, getMaterialForPosition(fallbackPosition)));
                  layerIdx = newLayers.length - 1;
                } else {
                  const shouldCreateLayer =
                    currentLayer.isLocked === true ||
                    currentLayer.hasOwnDesign ||
                    Boolean(currentLayer.designImagePreview) ||
                    currentLayer.text.trim().length > 0;

                  if (shouldCreateLayer) {
                    const newPosition = pickPosition(currentLayer.designPosition);
                    newLayers.push(
                      createNewLayer(newPosition, -canvasRotation, getMaterialForPosition(newPosition)),
                    );
                    layerIdx = newLayers.length - 1;
                  }
                }

                const targetLayer = newLayers[layerIdx];
                if (!targetLayer || targetLayer.isLocked) return tab;
                const targetPosition = pickPosition(targetLayer.designPosition);

                newLayers[layerIdx] = {
                  ...targetLayer,
                  name: preset.label,
                  designPosition: targetPosition,
                  textPosition: { x: DEFAULT_POSITION.svgX, y: DEFAULT_POSITION.svgY },
                  hasOwnDesign: true,
                  designImageSource: "element" as const,
                  elementPresetId: preset.id,
                  designImageFile: assetFile,
                  designImagePreview: previewUrl,
                  designImageTransform: getDefaultTransform(
                    toEditorZonePos(targetPosition),
                    -canvasRotation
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
          addToast("Failed to load element", "error");
        }
      }

      if (preset.value) {
        updateActiveLayer({
          text: preset.value,
          hasOwnDesign: false,
        });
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
      activeEditorProduct?.placements,
      selectedCustomizableImageIndex,
      canvasRotation,
      toEditorZonePos,
      selectedPlacementZone,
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
        value: f.placeholder ?? "",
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
              (selectedPlacementZone ??
                (activeEditorProduct?.placements?.filter(z => (z.imageIndex ?? 0) === selectedCustomizableImageIndex)?.[0]?.id ?? getProductPositions()[0]?.id) as
                | DesignPosition
                | undefined) ?? "center";
            newLayers.push(createNewLayer(fallbackPosition, -canvasRotation, getMaterialForPosition(fallbackPosition)));
            layerIdx = newLayers.length - 1;
          } else {
            const shouldCreateLayer =
              currentLayer.isLocked === true ||
              currentLayer.hasOwnDesign ||
              Boolean(currentLayer.designImagePreview) ||
              currentLayer.text.trim().length > 0;

            if (shouldCreateLayer) {
              newLayers.push(createNewLayer(selectedPlacementZone ?? currentLayer.designPosition, -canvasRotation, getMaterialForPosition(selectedPlacementZone ?? currentLayer.designPosition)));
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
              toEditorZonePos(targetLayer.designPosition),
              -canvasRotation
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

      addToast(`"${template.name}" added. ${payload.editable_fields.length} fields to edit text`, "success");
      setShowCanvasDesignOverlay(true);
      setCanvasBottomTool("templates");
      setReadyMadeSubPage("edit");
    },
    [activeTabIndex, addToast, systemFonts, activeEditorProduct?.placements, canvasRotation, toEditorZonePos, selectedPlacementZone, selectedCustomizableImageIndex],
  );

  const updateReadyMadeFieldValue = useCallback(
    (fieldId: string, newValue: string) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const layer = tab.layers[tab.activeLayerIndex];
          if (!layer?.readyMadePayload || !layer.readyMadeValues || layer.isLocked) return tab;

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

  const updateReadyMadeFieldFont = useCallback(
    (fieldId: string, fontName: string) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const layer = tab.layers[tab.activeLayerIndex];
          if (!layer?.readyMadePayload || !layer.readyMadeValues || layer.isLocked) return tab;

          const nextValues = layer.readyMadeValues.map((v) =>
            v.id === fieldId ? { ...v, font_family_override: fontName || undefined } : v,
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
      event.dataTransfer.effectAllowed = "copy";
      event.dataTransfer.setData(ELEMENT_PRESET_DRAG_MIME, preset.id);
      event.dataTransfer.setData("text/plain", preset.label);
      setShowCanvasDesignOverlay(true);
    },
    [],
  );

  const handleElementPresetDrop = useCallback(
    (presetId: string, dropPosition: DesignPosition | null) => {
      const preset = [...ELEMENT_PRESETS, ...remoteElementPresets].find((item) => item.id === presetId);
      if (!preset) return;

      void applyElementPreset(preset, dropPosition ?? undefined);
    },
    [applyElementPreset, remoteElementPresets],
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
            const fallbackPosition = dropPosition ?? selectedPlacementZone ?? 
((activeEditorProduct?.placements?.filter(z => (z.imageIndex ?? 0) === selectedCustomizableImageIndex)?.[0]?.id ?? getProductPositions()[0]?.id) as DesignPosition | undefined) ?? "center";
            newLayers.push(createNewLayer(fallbackPosition, -canvasRotation, getMaterialForPosition(fallbackPosition)));
            layerIdx = newLayers.length - 1;
          } else {
            const shouldCreateLayer =
              currentLayer.isLocked === true ||
              currentLayer.hasOwnDesign ||
              Boolean(currentLayer.designImagePreview) ||
              currentLayer.text.trim().length > 0;

            if (shouldCreateLayer) {
              const targetPosition = dropPosition ?? selectedPlacementZone ?? currentLayer.designPosition;
              newLayers.push(createNewLayer(targetPosition, -canvasRotation, getMaterialForPosition(targetPosition)));
              layerIdx = newLayers.length - 1;
            }
          }

          const targetLayer = newLayers[layerIdx];
          if (!targetLayer || targetLayer.isLocked) return tab;
          const uploadPosition = dropPosition ?? selectedPlacementZone ?? targetLayer.designPosition;

          newLayers[layerIdx] = {
            ...targetLayer,
            designPosition: uploadPosition,
            hasOwnDesign: true,
            designImageSource: "upload" as const,
            elementPresetId: null,
            designImageFile: null,
            designImagePreview: imageUrl,
            designImageTransform: getDefaultTransform(toEditorZonePos(uploadPosition), -canvasRotation),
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
    [activeTabIndex, activeEditorProduct?.placements, canvasRotation, toEditorZonePos, selectedPlacementZone, selectedCustomizableImageIndex],
  );

  const handleUploadedImageDragStart = useCallback(
    (event: React.DragEvent<HTMLButtonElement>, imageId: string) => {
      event.dataTransfer.effectAllowed = "copy";
      event.dataTransfer.setData(UPLOAD_IMAGE_DRAG_MIME, imageId);
      event.dataTransfer.setData("text/plain", "Uploaded Image");
      setShowCanvasDesignOverlay(true);
    },
    [],
  );

  const handleUploadedImageDrop = useCallback(
    (imageId: string, dropPosition: DesignPosition | null) => {
      const image = uploadedImages.find((img) => img.id === imageId);
      if (!image) return;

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

  const addTextBox = useCallback(() => {
    const placements = (activeEditorProduct?.placements ?? getProductPositions()).filter((z) => (z.imageIndex ?? 0) === selectedCustomizableImageIndex);
    const pos = (selectedPlacementZone ? placements.find(p => p.id === selectedPlacementZone) : null) ?? placements[0] ?? DEFAULT_POSITION;
    const newLayer: DesignLayer = {
      ...createNewLayer(pos.id as DesignPosition, -canvasRotation, getMaterialForPosition(pos.id)),
      text: "Your text",
      textPosition: { x: pos.svgX, y: pos.svgY },
    };
    setTabs((prev) =>
      prev.map((tab, i) => {
        if (i !== activeTabIndex) return tab;
        const nextLayers = [...tab.layers, newLayer];
        return { ...tab, layers: nextLayers, activeLayerIndex: nextLayers.length - 1 };
      }),
    );
    setShowCanvasDesignOverlay(true);
    setCanvasBottomTool("text");
  }, [activeTabIndex, activeEditorProduct, canvasRotation, selectedPlacementZone, selectedCustomizableImageIndex]);

  const applyFontChoice = useCallback(
    (fontValue: string) => {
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

  // Register system fonts via FontFace API when loaded from React Query cache
  useEffect(() => {
    const registerFonts = async () => {
      for (const font of systemFonts) {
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
    };
    void registerFonts();
  }, [systemFonts]);

  // Regenerate blob URLs for ready-made template layers after hydration
  useEffect(() => {
    if (systemFonts.length === 0) return;

    let didUpdate = false;
    const fontEntries: FontDataEntry[] = systemFonts
      .filter((f) => f.font_data)
      .map((f) => ({ name: f.name, font_data: f.font_data! }));

    const updatedTabs = tabs.map((tab) => {
      let tabChanged = false;
      const updatedLayers = tab.layers.map((layer) => {
        if (
          layer.readyMadePayload &&
          layer.readyMadeValues &&
          !layer.designImagePreview
        ) {
          const newBlobUrl = renderReadyMadeBlobUrl(
            layer.readyMadePayload,
            layer.readyMadeValues,
            undefined,
            fontEntries,
          );
          if (newBlobUrl) {
            didUpdate = true;
            tabChanged = true;
            return { ...layer, designImagePreview: newBlobUrl };
          }
        }
        return layer;
      });
      return tabChanged ? { ...tab, layers: updatedLayers } : tab;
    });

    if (didUpdate) {
      setTabs(updatedTabs);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [systemFonts, isLoadingDesign]);

  // Generate blob URLs for ready-made templates in the Templates tab
  useEffect(() => {
    if (systemFonts.length === 0 || readyMadeTemplates.length === 0) return;

    let hasNew = false;
    const newUrls: Record<number, string> = {};

    const fontEntries: FontDataEntry[] = systemFonts
      .filter((f) => f.font_data)
      .map((f) => ({ name: f.name, font_data: f.font_data! }));

    readyMadeTemplates.forEach((tpl) => {
      if (readyMadePreviewUrls[tpl.id]) return;

      const payload = tpl.design_payload as unknown as ReadyMadeDesignPayload | undefined;
      if (payload && payload.background_url && Array.isArray(payload.editable_fields)) {
        const initialValues: ReadyMadeFieldValue[] = payload.editable_fields.map((f) => ({
          id: f.id,
          value: f.placeholder ?? "",
        }));

        const blobUrl = renderReadyMadeBlobUrl(payload, initialValues, undefined, fontEntries);
        if (blobUrl) {
          newUrls[tpl.id] = blobUrl;
          hasNew = true;
        }
      }
    });

    if (hasNew) {
      setReadyMadePreviewUrls((prev) => ({ ...prev, ...newUrls }));
    }
  }, [systemFonts, readyMadeTemplates, readyMadePreviewUrls]);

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
        const profile = (await queryClient.fetchQuery({
          queryKey: ["user-profile"],
          queryFn: () => apiService.getUserProfile(),
        })) as {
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
      void queryClient
        .fetchQuery({ queryKey: ["user-profile"], queryFn: () => apiService.getUserProfile() })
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
          addToast("Failed to load font", "error");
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

  // ---- Layer management ----

  const removeLayer = useCallback(
    (layerIndex: number) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const layer = tab.layers[layerIndex];
          if (layer.designImagePreview)
            URL.revokeObjectURL(layer.designImagePreview);
          const newLayers = tab.layers.filter((_, li) => li !== layerIndex);
          // If all layers removed, seed a fresh empty layer
          const currentImagePlacements = (activeEditorProduct?.placements ?? []).filter((z) => (z.imageIndex ?? 0) === selectedCustomizableImageIndex);
          const firstZoneId = (currentImagePlacements[0]?.id ?? getProductPositions()[0]?.id ?? "center") as DesignPosition;
          const finalLayers = newLayers.length > 0 ? newLayers : [createNewLayer(firstZoneId, 0, getMaterialForPosition(firstZoneId))];
          const newActiveLayer = Math.min(
            tab.activeLayerIndex,
            finalLayers.length - 1,
          );
          return {
            ...tab,
            layers: finalLayers,
            activeLayerIndex: newActiveLayer,
          };
        }),
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [activeTabIndex, activeEditorProduct?.placements, selectedCustomizableImageIndex],
  );

  const updateLayerAtIndex = useCallback(
    (layerIndex: number, updates: Partial<DesignLayer>) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          return {
            ...tab,
            layers: tab.layers.map((layer, li) =>
              li === layerIndex ? { ...layer, ...updates } : layer,
            ),
          };
        }),
      );
    },
    [activeTabIndex],
  );

  const duplicateLayer = useCallback(
    (layerIndex: number) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const source = tab.layers[layerIndex];
          if (!source) return tab;
          const clone: DesignLayer = {
            ...source,
            id: crypto.randomUUID(),
            name: `${source.name ?? "Layer"} copy`,
            textPosition: source.textPosition
              ? { x: source.textPosition.x + 15, y: source.textPosition.y + 15 }
              : null,
            designImageTransform: source.designImageTransform
              ? { ...source.designImageTransform, x: source.designImageTransform.x + 15, y: source.designImageTransform.y + 15 }
              : null,
          };
          const newLayers = [...tab.layers];
          newLayers.splice(layerIndex + 1, 0, clone);
          return { ...tab, layers: newLayers, activeLayerIndex: layerIndex + 1 };
        }),
      );
    },
    [activeTabIndex],
  );

  const alignTextToPage = useCallback(
    (layerIndex: number, align: "left" | "center" | "right" | "top" | "middle" | "bottom") => {
      const imgX = editorDesignBounds.x;
      const imgY = editorDesignBounds.y;
      const imgW = editorDesignBounds.width;
      const imgH = editorDesignBounds.height;
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const layer = tab.layers[layerIndex];
          if (!layer) return tab;

          // Element / readymade: move the image transform center
          if (layer.hasOwnDesign && layer.designImageTransform) {
            const t = layer.designImageTransform;
            const hw = t.width / 2;
            const hh = t.height / 2;
            let newX = t.x;
            let newY = t.y;
            if (align === "left") newX = imgX + hw;
            else if (align === "center") newX = imgX + imgW / 2;
            else if (align === "right") newX = imgX + imgW - hw;
            else if (align === "top") newY = imgY + hh;
            else if (align === "middle") newY = imgY + imgH / 2;
            else if (align === "bottom") newY = imgY + imgH - hh;
            return {
              ...tab,
              layers: tab.layers.map((l, li) =>
                li === layerIndex
                  ? { ...l, designImageTransform: { ...t, x: newX, y: newY } }
                  : l,
              ),
            };
          }

          // Text: move textPosition
          const pos = layer.textPosition ?? { x: 400, y: 330 };
          const boxW = layer.textBoxWidth ?? 220;
          const charsPerLine = Math.max(1, Math.floor(boxW / (layer.fontSize * 0.62)));
          const numLines = Math.max(1, Math.ceil(layer.text.length / charsPerLine));
          const boxH = Math.max(28, Math.round(numLines * layer.fontSize * 1.35 + 10));
          const halfW = boxW / 2;
          const halfH = boxH / 2;
          let newX = pos.x;
          let newY = pos.y;
          if (align === "left") newX = imgX + halfW;
          else if (align === "center") newX = imgX + imgW / 2;
          else if (align === "right") newX = imgX + imgW - halfW;
          else if (align === "top") newY = imgY + halfH;
          else if (align === "middle") newY = imgY + imgH / 2;
          else if (align === "bottom") newY = imgY + imgH - halfH;
          return {
            ...tab,
            layers: tab.layers.map((l, li) =>
              li === layerIndex ? { ...l, textPosition: { x: newX, y: newY } } : l,
            ),
          };
        }),
      );
    },
    [activeTabIndex, editorDesignBounds],
  );

  const moveLayer = useCallback(
    (fromIndex: number, toIndex: number) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          if (toIndex < 0 || toIndex >= tab.layers.length) return tab;

          const nextLayers = [...tab.layers];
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
                (selectedPlacementZone ??
                  (activeEditorProduct?.placements?.filter(z => (z.imageIndex ?? 0) === selectedCustomizableImageIndex)?.[0]?.id ?? getProductPositions()[0]?.id) as
                  | DesignPosition
                  | undefined) ?? "center";
              newLayers.push(createNewLayer(fallbackPosition, -canvasRotation, getMaterialForPosition(fallbackPosition)));
              layerIdx = newLayers.length - 1;
            } else {
              const shouldCreateLayer =
                currentLayer.isLocked === true ||
                currentLayer.hasOwnDesign ||
                Boolean(currentLayer.designImagePreview) ||
                currentLayer.text.trim().length > 0;

              if (shouldCreateLayer) {
                newLayers.push(createNewLayer(selectedPlacementZone ?? currentLayer.designPosition, -canvasRotation, getMaterialForPosition(selectedPlacementZone ?? currentLayer.designPosition)));
                layerIdx = newLayers.length - 1;
              }
            }

            const targetLayer = newLayers[layerIdx];
            if (!targetLayer || targetLayer.isLocked) return tab;
            const uploadPosition = selectedPlacementZone ?? targetLayer.designPosition;

            newLayers[layerIdx] = {
              ...targetLayer,
              designPosition: uploadPosition,
              hasOwnDesign: true,
              designImageSource: "upload" as const,
              elementPresetId: null,
              designImageFile: file,
              designImagePreview: url,
              designImageTransform: getDefaultTransform(
                toEditorZonePos(uploadPosition),
                -canvasRotation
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
    [activeTabIndex, tabs, showMultiElementModal, showElementTextComboModal, activeEditorProduct?.placements, canvasRotation, toEditorZonePos, selectedPlacementZone, selectedCustomizableImageIndex],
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
        const layer = tab.layers[layerIdx];
        if (!layer || layer.isLocked) return tab;
        if (layer.designImagePreview) {
          URL.revokeObjectURL(layer.designImagePreview);
        }
        // If the layer has text content, only clear the design (keep text).
        // If no text (design-only layer like SVG element), remove entirely so
        // re-add gets a fresh layer id (fixes invisible-on-re-add bug).
        if (layer.text.trim().length > 0 && (layer.hasOwnDesign || layer.designImagePreview || layer.elementPresetId || layer.readyMadeTemplateId)) {
          const newLayers = tab.layers.map((l, li) => {
            if (li !== layerIdx) return l;
            return {
              ...l,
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
        }
        const newLayers = tab.layers.filter((_, li) => li !== layerIdx);
          const currentImagePlacements2 = (activeEditorProduct?.placements ?? []).filter((z) => (z.imageIndex ?? 0) === selectedCustomizableImageIndex);
          const firstZoneId = (currentImagePlacements2[0]?.id ?? getProductPositions()[0]?.id ?? "center") as DesignPosition;
        const finalLayers = newLayers.length > 0 ? newLayers : [createNewLayer(firstZoneId, 0, getMaterialForPosition(firstZoneId))];
        const newActiveIndex = Math.min(layerIdx, finalLayers.length - 1);
        return { ...tab, layers: finalLayers, activeLayerIndex: newActiveIndex };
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
  }, [activeTabIndex, tabs, activeEditorProduct?.placements, selectedCustomizableImageIndex]);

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

      const hasNoLayerContent =
        !currentLayer.hasOwnDesign &&
        currentLayer.text.trim() === "" &&
        !currentLayer.designImagePreview &&
        !currentLayer.readyMadeTemplateId;
      if (hasNoLayerContent) return;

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
    const onUndoRedo = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      const isTypingContext =
        tagName === "input" ||
        tagName === "textarea" ||
        Boolean(target?.closest("[contenteditable='true']"));
      if (!event.ctrlKey && !event.metaKey) return;
      if (isTypingContext) return;

      if (event.key === "z") {
        event.preventDefault();
        undo();
      } else if (event.key === "y") {
        event.preventDefault();
        redo();
      }
    };

    window.addEventListener("keydown", onUndoRedo);
    return () => window.removeEventListener("keydown", onUndoRedo);
  }, [undo, redo]);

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
            <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">Your element is larger than <b>2.5 cm</b>. An extra engraving charge will be added based on the size range below. Maximum size is <b>4.0 cm</b>.</p>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
          <thead>
            <tr style="background:#f9fafb;">
              <th style="text-align:left;padding:8px 12px;font-weight:600;color:#374151;border:1px solid #e5e7eb;">Size range</th>
              <th style="text-align:right;padding:8px 12px;font-weight:600;color:#374151;border:1px solid #e5e7eb;">Additional Cost</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">2.5 – 3.5 cm</td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#16a34a;">+ &#8369;50.00</td>
            </tr>
            <tr style="background:#f9fafb;">
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">3.5 – 4.0 cm</td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#16a34a;">+ &#8369;70.00</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;color:#374151;">4.0 cm <span style="color:#9ca3af;font-size:12px;">(max)</span></td>
              <td style="padding:8px 12px;border:1px solid #e5e7eb;text-align:right;font-weight:600;color:#dc2626;">+ &#8369;100.00</td>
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
      // Set minimum surcharge immediately ? resizeDims is never updated when the cap fires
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

  // Watch resizeDims ? update surcharge live per layer (modal is triggered by canvas cap)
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

  const [designName, setDesignName] = useState("");
  const [isSavingDesign, setIsSavingDesign] = useState(false);

  const refreshTemplateLibrary = useCallback(async () => {
    await templatesQuery.refetch();
  }, [templatesQuery]);

  const visibleTemplates = useMemo(() => {
    return designTemplates.filter((template) => {
      if (template.template_kind === "kst-ready-made") return false;
      return templateKindFilter === "all" || template.template_kind === templateKindFilter;
    });
  }, [designTemplates, templateKindFilter]);

  const applyTemplate = useCallback(
    async (template: DesignTemplateResponse) => {
      let templateToApply: DesignTemplateResponse = template;
      try {
        templateToApply = await queryClient.fetchQuery({
          queryKey: ["design-templates", template.id],
          queryFn: () => apiService.designTemplates.get(template.id),
        });
      } catch (error) {
        console.warn("Failed to fetch full template payload, using list data:", error);
      }

      let hydratedTabs: DesignTab[] | null = null;

      if (templateToApply.template_kind === "kst-design") {
        if (!templateToApply.is_editable) {
          addToast("This template is not editable.", "info");
          return;
        }
        hydratedTabs = hydrateTabsFromPayload(templateToApply.design_payload, getMaterialForPosition);
      } else {
        hydratedTabs = hydrateTabsFromPayload(templateToApply.design_payload, getMaterialForPosition);

        if (!hydratedTabs) {
          const templateImage =
            templateToApply.preview_url || templateToApply.thumbnail_url;
          if (!templateImage.trim()) {
            addToast("Template image is missing.", "error");
            return;
          }

          const templateMaterial = getMaterialForPosition("center");
          const baseTab = createNewTab("Design 1", templateMaterial);
          hydratedTabs = [
            {
              ...baseTab,
              layers: [
                {
                  ...createNewLayer("center", 0, templateMaterial),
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

      tabsHydratedRef.current = true;
      setTabs(hydratedTabs);
      setActiveTabIndex(0);
      setDesignName(template.name || "");
      setEditorStage("canvas");
      setShowCanvasDesignOverlay(true);
      setSavedDesignSignature(null);
      addToast(`Template "${templateToApply.name}" loaded.`, "success");
    },
    [addToast, getMaterialForPosition],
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
                "rounded-full border px-3 py-1 text-xs font-semibold transition-all",
                templateKindFilter === filter.id
                  ? "border-zinc-900 bg-zinc-900 text-white shadow-[0_2px_6px_rgba(0,0,0,0.25)] dark:border-white dark:bg-white dark:text-zinc-900"
                  : "border-transparent text-zinc-500 hover:border-zinc-900 hover:text-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-300 dark:hover:text-zinc-100",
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
            No templates found for this filter.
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
                        "rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
                        canUseTemplate
                          ? "bg-zinc-900 text-white shadow-[0_2px_6px_rgba(0,0,0,0.25)] hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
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
        const savedDesign = await queryClient.fetchQuery({
          queryKey: ["designs", designId],
          queryFn: () => apiService.designs.get(designId),
        });
        if (savedDesign?.id !== undefined && savedDesign?.id !== null) {
          setSavedDesignId(savedDesign.id as number | string);
        }
        setDesignName(savedDesign.name || "");

        const hydratedTabs = hydrateTabsFromPayload(savedDesign.design_payload, getMaterialForPosition);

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
                if (cmW >= OVERSIZE_TRIGGER_CM) {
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

        // Restore the saved product so the correct product image shows in the canvas.
        const savedProductId = savedDesign.product ? Number(savedDesign.product) : null;
        if (savedProductId && Number.isFinite(savedProductId) && !initialProductId) {
          setSelectedEditorProductId(savedProductId);
        }
      } catch (error) {
        console.error("Failed to load saved design:", error);
          addToast("Failed to load design", "error");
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
      return;
    }

    setIsSavingDesign(true);
    try {
      // Convert first layer with image to preview
      const allDesigns = await Promise.all(
        tabs.map(async (tab) => ({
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
                textRotation: layer.textRotation,
                textBoxWidth: layer.textBoxWidth,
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
        editorCanvasImageUrl || activeEditorProduct?.previewImageUrl,
        activeEditorProduct?.material,
        activeEditorProduct?.placements,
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

      // Guest: Save to localStorage
      if (!user) {
        const guestDesignId = savedDesignId && typeof savedDesignId === "string" ? savedDesignId : generateUUID();
        const guestDesign: GuestDesign = {
          id: guestDesignId,
          name: resolvedDesignName,
          productId: designProductId,
          payload: {
            source: "editor",
            tabs: allDesigns,
            createdAt: new Date().toISOString(),
          },
          previewUrl: savedPreviewUrl,
          thumbnailUrl: savedPreviewUrl,
          createdAt: new Date().toISOString(),
        };

        const result = saveGuestDesignToStorage(designProductId, guestDesign);

        if (!result.success) {
          addToast(result.message || "Failed to save design.", "warning");
          return;
        }

        setSavedDesignId(guestDesignId);
        setSavedDesignSignature(currentDesignSignature);
        setDesignName(resolvedDesignName);

        addToast(`Design "${resolvedDesignName}" saved! Log in to access it later.`, "success");

        // Redirect to product page with design ID to auto-select it
        if (activeEditorProduct?.productId) {
          navigate(`/product/${activeEditorProduct.productId}?design=${guestDesignId}`);
        } else if (activeEditorProduct?.categorySlug) {
          navigate(`/category/${activeEditorProduct.categorySlug}`);
        } else {
          navigate("/");
        }
        return;
      }

      // Authenticated: Save to backend
      const savePayload = {
        name: resolvedDesignName,
        description: "",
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
        queryClient.invalidateQueries({ queryKey: ["designs"] });
      } else {
        const createdDesign = await apiService.designs.create(savePayload);
        queryClient.invalidateQueries({ queryKey: ["designs"] });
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
      setDesignName(resolvedDesignName);

      // Redirect to product page with design ID to auto-select it
      if (activeEditorProduct?.productId && nextSavedDesignId) {
        navigate(`/product/${activeEditorProduct.productId}?design=${nextSavedDesignId}`);
      } else if (activeEditorProduct?.categorySlug) {
        navigate(`/category/${activeEditorProduct.categorySlug}`);
      } else {
        navigate("/");
      }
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
    activeEditorProduct?.categorySlug,
    activeEditorProduct?.productId,
    editorCanvasImageUrl,
    designId,
    savedDesignId,
    savedDesignSignature,
    currentDesignSignature,
    addToast,
    productId,
    selectedEditorProductId,
    navigate,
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
                textRotation: layer.textRotation,
                textBoxWidth: layer.textBoxWidth,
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
          editorCanvasImageUrl || activeEditorProduct?.previewImageUrl,
          activeEditorProduct?.material,
          activeEditorProduct?.placements,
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
        template_kind: templateKindToSave,
        design_payload: { tabs: allDesigns },
        preview_url: templatePreviewUrl,
        thumbnail_url: templatePreviewUrl,
        is_active: templateKindToSave === "kst-design",
      });
      queryClient.invalidateQueries({ queryKey: ["design-templates"] });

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
    editorCanvasImageUrl,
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

    const designCategories = activeEditorProduct?.categorySlug
      ? [activeEditorProduct.categorySlug]
      : [];

    if (!resolvedProductId) {
      try {
        const candidateProducts = await queryClient.fetchQuery({
          queryKey: ["products", "customizable", {}],
          queryFn: () => apiService.getCustomizableProducts(),
        });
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
        const matchingProducts = candidateProducts.results.filter((p) => {
          const productCategoryKey = (p.categorySlug ?? "").toLowerCase().trim();
          return (
            productCategoryKey === preferredCategoryKey ||
            (preferredCategoryKey &&
              productCategoryKey.includes(preferredCategoryKey)) ||
            (preferredCategoryKey &&
              preferredCategoryKey.includes(productCategoryKey))
          );
        });
        const fallbackProduct = matchingProducts[0];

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
            textRotation: layer.textRotation,
            textBoxWidth: layer.textBoxWidth,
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
        editorCanvasImageUrl || activeEditorProduct?.previewImageUrl || product.image,
        product.material || activeEditorProduct?.material,
        activeEditorProduct?.placements,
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
        price: product.price + Object.values(oversizeSurcharges).reduce((s, v) => s + v.amount, 0) + (multiElementSurcharge?.amount ?? 0) + (elementTextComboSurcharge?.amount ?? 0) + (largeFontSurcharge?.amount ?? 0),
        quantity: quantityToSubmit,
        image: cartDesignPreviewUrl,
        isPersonalized: true,
        designName: `${product.name} Custom`,
        designPreviewUrl: cartDesignPreviewUrl,
        designPayload: {
          source: "editor",
          productId: resolvedProductId,
          productSlug: product.slug || "",
          productCategory: selectedProductCategory,
          designs: allDesigns,
          ...(Object.keys(oversizeSurcharges).length > 0 ? { oversizeSurcharges } : {}),
          ...(multiElementSurcharge ? { multiElementSurcharge } : {}),
          ...(elementTextComboSurcharge ? { elementTextComboSurcharge } : {}),
          ...(largeFontSurcharge ? { largeFontSurcharge } : {}),
        },
      });

      addToast("Custom design added to cart", "success", 3000, "Your personalized item is ready for checkout.");
      // Store referrer for cart page back navigation
      localStorage.setItem("cartReferrer", window.location.pathname);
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

      addToast(backendMessage || "Failed to add custom design to cart", "error", 3000, "Please try again or contact support.");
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
    editorCanvasImageUrl,
    quantity,
    cartItems,
    addToCart,
    addToast,
    navigate,
    editorProducts,
    oversizeSurcharges,
    multiElementSurcharge,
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
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      if (tagName === "input" || tagName === "textarea" || target?.closest("[contenteditable='true']")) {
        return;
      }
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() !== "s") return;

      event.preventDefault();
      openSaveDialog();
    };

    window.addEventListener("keydown", onSaveShortcut);
    return () => window.removeEventListener("keydown", onSaveShortcut);
  }, [editorStage, openSaveDialog]);

  const hasUnsavedDesign =
    hasEditedContent &&
    savedDesignSignature !== null &&
    currentDesignSignature !== savedDesignSignature;

  const selectCanvasTool = useCallback((toolId: CanvasBottomTool) => {
    const idx = CANVAS_BOTTOM_TOOLS.findIndex((t) => t.id === toolId);
    if (idx < 0) return;
    toolNavCenterIndexRef.current = idx;
    setCanvasBottomTool(toolId);
  }, []);

  const switchToolForLayer = useCallback(
    (layer: DesignLayer) => {
      if (layer.readyMadePayload && layer.readyMadeValues) return;
      let canvasTool: CanvasBottomTool;
      if (layer.hasOwnDesign && layer.elementPresetId) {
        canvasTool = "elements";
      } else if (layer.hasOwnDesign && layer.designImagePreview) {
        canvasTool = "uploads";
      } else {
        canvasTool = "text";
      }
      selectCanvasTool(canvasTool);
    },
    [selectCanvasTool],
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

  const handleClearCanvas = useCallback(() => {
    setTabs((prev) =>
      prev.map((tab, i) => {
        if (i !== activeTabIndex) return tab;
        const pos = tab.layers[0]?.designPosition ?? "center";
        return {
          ...tab,
          layers: [createNewLayer(pos, 0, getMaterialForPosition(pos))],
          activeLayerIndex: 0,
        };
      })
    );
    addToast("Canvas cleared", "success");
  }, [activeTabIndex, addToast, getMaterialForPosition]);

  const resetEditorToSelection = useCallback(() => {
    setTabs([createNewTab("Design 1")]);
    setActiveTabIndex(0);
    setEditorStage("selection");
    setIsCanvasPreviewOpen(false);
    setCanvasBottomTool("templates");
    setShowCanvasDesignOverlay(true);
    setPreviewMode("flat");
    setDesignName("");
    setSavedDesignId(designId);
    setSavedDesignSignature(null);
  }, [designId]);

  const handleLeaveDesignEditor = useCallback(() => {
    requestLeaveAction(() => {
      if (productSlug && initialProductId) {
        navigate(`/product/${productSlug}`);
      } else {
        resetEditorToSelection();
      }
    });
  }, [requestLeaveAction, resetEditorToSelection, productSlug, initialProductId, navigate]);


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
        <Header />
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
            <div className="hidden sm:flex mb-6 flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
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

            {editorProductsLoading || editorProducts.length === 0 ? (
              <div className="grid grid-cols-2 gap-2 sm:gap-4 md:gap-6 md:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                  <div
                    key={i}
                    className="bg-card rounded-2xl overflow-hidden border border-border animate-pulse"
                  >
                    <div className="aspect-square bg-muted/50"></div>
                    <div className="p-5 space-y-3">
                      <div className="h-5 bg-muted/50 rounded-lg"></div>
                      <div className="h-4 bg-muted/50 rounded-lg w-2/3"></div>
                      <div className="h-7 bg-muted/50 rounded-lg w-1/3"></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:gap-4 md:gap-6 md:grid-cols-2 lg:grid-cols-4">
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
                        <span className="absolute left-3 top-3 z-30 inline-flex items-center justify-center rounded-full border border-border bg-background p-2 shadow-[0_8px_20px_rgba(15,23,42,0.08)]">
                          <PenLine className="size-4 shrink-0 text-foreground" aria-hidden="true" />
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

                        <div className="mt-3 flex items-end justify-between gap-2 sm:mt-4">
                          <div>
                            <p className="text-lg font-bold text-foreground sm:text-xl">
                              ₱{Number(item.price || 0).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </p>
                            <p className="line-clamp-1 text-xs text-muted-foreground">
                              Personalization available
                            </p>
                          </div>
                          <div className="hidden sm:flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-foreground px-4 py-2.5 text-sm font-semibold text-background shadow-md transition-all group-hover:bg-primary group-hover:text-primary-foreground">
                            <PenLine className="size-3.5 shrink-0" aria-hidden="true" />
                            Customize
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Pagination */}
            {editorProductsTotalPages > 1 && (
              <Pagination className="mt-8 mb-4">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      onClick={() => handleEditorProductsPageChange(editorProductsCurrentPage - 1)}
                      disabled={editorProductsCurrentPage === 1}
                      className={editorProductsCurrentPage === 1 ? "opacity-50" : ""}
                    />
                  </PaginationItem>
                  {getEditorProductsPageNumbers().map((page, idx) =>
                    page === "ellipsis" ? (
                      <PaginationItem key={`ellipsis-${idx}`}>
                        <PaginationEllipsis />
                      </PaginationItem>
                    ) : (
                      <PaginationItem key={page}>
                        <PaginationLink
                          onClick={() => handleEditorProductsPageChange(page as number)}
                          isActive={editorProductsCurrentPage === page}
                        >
                          {page}
                        </PaginationLink>
                      </PaginationItem>
                    ),
                  )}
                  <PaginationItem>
                    <PaginationNext
                      onClick={() => handleEditorProductsPageChange(editorProductsCurrentPage + 1)}
                      disabled={editorProductsCurrentPage === editorProductsTotalPages}
                      className={editorProductsCurrentPage === editorProductsTotalPages ? "opacity-50" : ""}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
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
      ...(elementTextComboSurcharge ? [elementTextComboSurcharge] : []),
      ...(largeFontSurcharge ? [largeFontSurcharge] : []),
    ];
    const _totalSurcharge = _surchargeLines.reduce((s, v) => s + v.amount, 0);
    const _basePrice = activeEditorProduct?.price || 0;
    const _fmtTotal = Number(_basePrice + _totalSurcharge).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (
      <div className="flex h-screen flex-col bg-background text-foreground overflow-hidden">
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
            isCanvasPreviewOpen ? "pt-0" : "pt-5 sm:pt-6",
          ].join(" ")}>
            <div className="relative mx-auto h-full w-full max-w-7xl px-10 sm:px-4 md:px-10">
            {/* Mobile product gallery - only visible on mobile */}
            {!isCanvasPreviewOpen && (
              <div className="hidden items-center justify-center gap-2 overflow-x-auto pb-2 pt-1 px-2 scrollbar-hide">
                {editorProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleEditorProductSelect(product)}
                    className={[
                      "relative flex-shrink-0 h-14 w-14 overflow-hidden rounded-xl border-2 bg-white shadow-sm transition-all duration-200",
                      activeEditorProduct?.id === product.id
                        ? "border-zinc-900 ring-2 ring-zinc-900/20 dark:border-white dark:ring-white/20"
                        : "border-border hover:border-zinc-400 opacity-70 hover:opacity-100",
                    ].join(" ")}
                    title={product.label}
                  >
                    <img
                      src={product.previewImageUrl}
                      alt={product.label}
                      className="h-full w-full object-contain p-1"
                    />
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleLeaveDesignEditor}
              className={[
                "animate-slideInLeft absolute left-4 top-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-900 bg-transparent text-sm text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10 md:left-10 sm:top-6 sm:h-11 sm:w-auto sm:min-w-[124px] sm:gap-1.5 sm:px-4 sm:text-base",
                isCanvasPreviewOpen ? "-translate-x-32 opacity-0 pointer-events-none" : "translate-x-0 opacity-100",
              ].join(" ")}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div
              className={[
                "animate-slideInLeft absolute left-4 right-0 top-[0.9rem] z-30 mx-auto w-[min(82vw,21rem)] text-center sm:right-auto sm:mx-0 sm:w-auto sm:text-left sm:top-20 sm:max-w-none md:left-10",
                isCanvasPreviewOpen
                  ? "opacity-0 pointer-events-none"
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
                <div data-tour="product-info">
                  <p className="hidden sm:block line-clamp-1 text-base font-bold text-foreground sm:text-2xl">
                    {activeEditorProduct?.label || "Product name"}
                  </p>
                  {/* Desktop full price + surcharge lines */}
                  <p
                    className={["hidden sm:block mt-1 text-xl font-light text-foreground", _totalSurcharge > 0 ? "cursor-pointer" : ""].join(" ")}
                    onClick={() => { if (_totalSurcharge > 0) setIsSurchargeDetailOpen(true); }}
                  >₱{_fmtTotal}</p>
                  <div className="hidden sm:block">
                    {_surchargeLines.map((s, i) => (
                      <p key={i} className="mt-0.5 text-xs text-orange-500 font-medium">
                        +₱{s.amount}.00 · {s.label}
                      </p>
                    ))}
                  </div>
                </div>

                {/* Product item thumbnails � only when multiple customizable images */}
                {activeEditorProduct?.customizableImages && activeEditorProduct.customizableImages.length > 1 && (
                  <div data-tour="product-items" className="flex mt-0 sm:mt-4 flex-wrap gap-2 justify-center sm:justify-start">
                    {activeEditorProduct.customizableImages.map((url, i) => {
                      const itemTab = tabs[i];
                      const hasDesign = itemTab?.layers.some(
                        (l) => (l.text?.trim()) || l.hasOwnDesign,
                      ) ?? false;
                      return (
                        <button
                          key={`product-thumb-${i}`}
                          type="button"
                          onClick={() => handleSelectCustomizableImage(i)}
                          className={[
                            "relative h-12 w-12 sm:h-16 sm:w-16 overflow-hidden rounded-xl border-2 bg-white shadow-sm transition-all duration-200",
                            selectedCustomizableImageIndex === i
                              ? "border-zinc-900 ring-2 ring-zinc-900/20 dark:border-white dark:ring-white/20"
                              : "border-border hover:border-zinc-400",
                          ].join(" ")}
                          title={`Item ${i + 1}${hasDesign ? " (has design)" : ""}`}
                        >
                          <img
                            src={url}
                            alt={`Product item ${i + 1}`}
                            className="h-full w-full object-contain p-1"
                          />
                          {hasDesign && (
                            <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border border-white bg-emerald-500" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            </div>

            {/* Loading overlay when switching images */}
            {isImageLoading && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/80 backdrop-blur-sm">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-zinc-200 border-t-zinc-900" />
                  <p className="text-sm font-medium text-zinc-600">Loading product...</p>
                </div>
              </div>
            )}

            <div
              className={[
                "animate-slideInRight absolute right-4 top-4 z-30 flex items-start justify-end transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] md:right-10 sm:top-6",
                isCanvasPreviewOpen ? "translate-x-32 opacity-0 pointer-events-none" : "translate-x-0 opacity-100",
              ].join(" ")}
              style={{ animationDelay: "120ms", animationFillMode: "backwards" }}
            >
              <div className="flex flex-col items-end gap-2 sm:hidden">
                <div className="relative">
                  <Button
                    ref={canvasActionMenuTriggerRef}
                    data-tour="actions-mobile"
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
                          ...(canvasActionMenuTriggerRef.current && canvasActionMenuTriggerRef.current.getBoundingClientRect().bottom > window.innerHeight - 300
                            ? { bottom: window.innerHeight - canvasActionMenuTriggerRef.current.getBoundingClientRect().top + 4 }
                            : { top: (canvasActionMenuTriggerRef.current?.getBoundingClientRect().bottom ?? 0) + 4 }
                          ),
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
                                  +?{_totalSurcharge} extra
                                </span>
                              )}
                            </div>
                            {_totalSurcharge > 0 && (
                              <button
                                type="button"
                                className="mt-1.5 flex items-center gap-1 rounded-lg bg-orange-50 border border-orange-200 px-2.5 py-1 text-xs font-medium text-orange-600 hover:bg-orange-100 active:bg-orange-200 transition-colors"
                                onClick={() => { setIsCanvasActionMenuOpen(false); setIsSurchargeDetailOpen(true); }}
                              >
                                View cost breakdown ?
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
                          Add to Cart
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
                        <button
                          type="button"
                          onClick={() => {
                            setIsCanvasActionMenuOpen(false);
                            setTimeout(() => setIsTourOpen(true), 250);
                          }}
                          className="flex h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-foreground transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-900"
                        >
                          <HelpCircle className="h-4 w-4" />
                          Watch Tutorial
                        </button>
                      </div>
                    </>,
                    document.body,
                  )}
                </div>

                {hasEditedContent && (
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
                          Text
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
                        <input
                          type="text"
                          value={activeLayer?.text ?? ""}
                          onChange={(e) => updateLayerText(activeTab.activeLayerIndex, e.target.value)}
                          placeholder="Enter text..."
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
                    </div>
                  </div>,
                  document.body,
                )}
              </div>

              <div data-tour="actions-desktop" className="hidden sm:flex sm:flex-col sm:gap-3">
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
                  Add to Cart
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
                  data-tour="help"
                  onClick={() => setIsTourOpen(true)}
                  className="h-9 w-9 self-end rounded-full border border-zinc-900 bg-transparent p-0 text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10"
                  aria-label="Watch tutorial"
                  title="Watch tutorial"
                >
                  <HelpCircle className="h-4 w-4" />
                </Button>
              </div>

            </div>

            <div className={["relative z-0 flex h-full min-h-0 items-center justify-center overflow-hidden transition-[padding] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]", isCanvasPreviewOpen ? "p-0" : "px-2 py-2 sm:px-4 sm:py-3"].join(" ")}>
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
                  data-tour="canvas"
                  className="preview-product-wrap flex h-full max-h-full w-full items-center justify-center sm:max-w-[41rem] xl:max-w-[43rem]"
                  style={{ transform: (() => {
                    if (isCanvasPreviewOpen) {
                      const isMobile = window.innerWidth < 640;
                      return isMobile ? "scale(1.7) translate(0%, 0%)" : "scale(1.11) translate(0%, 0%)";
                    }
                    const isMobile = window.innerWidth < 640;
                    if (!isMobile) return "scale(1) translate(0%, 0%)";
                    return "scale(1) translate(0%, 0%)";
                  })(),
                  transition: (() => {
                    if (isCanvasPreviewOpen) {
                      const isMobile = window.innerWidth < 640;
                      const duration = isMobile ? "0.6s" : "0.5s";
                      return `opacity ${duration} ease, transform ${duration} cubic-bezier(.25,.46,.45,.94)`;
                    }
                    return "transform 0.5s cubic-bezier(.33,.81,.49,1)";
                  })(),
                  willChange: isCanvasPreviewOpen ? "transform, opacity" : "auto",
                  opacity: isCanvasPreviewOpen && previewTransitioning ? 0 : 1,
                }}
                >
                  <ChoppingBoard3DPreview layers={visibleLayers} />
                </div>
              ) : (
                <div
                  ref={canvasAreaRef}
                  data-tour="canvas"
                  className={["bg-canvas-dots", "relative h-full max-h-full w-full overflow-hidden rounded-2xl sm:max-w-[41rem] xl:max-w-[43rem]", isCanvasPreviewOpen ? "" : "pb-14"].join(" ")}
                  style={{
                    cursor: isPanning ? "grabbing" : panMode ? "grab" : "default",
                    opacity: isCanvasPreviewOpen && previewTransitioning ? 0 : 1,
                    transition: isCanvasPreviewOpen ? "opacity 0.16s ease" : undefined,
                  }}
                  onPointerDown={handleCanvasPointerDown}
                >
                  <div
                    ref={canvasProductRef}
                    className="preview-product-wrap h-full"
                    style={{
                      transform: (() => {
                        if (isCanvasPreviewOpen) {
                          const isMobile = window.innerWidth < 640;
                          const scale = isMobile ? 1.7 : 1;
                          return `scale(${scale}) rotate(${canvasRotation}deg)`;
                        }
                        return `translate(${canvasPan.x}px, ${canvasPan.y}px) scale(${canvasZoom}) rotate(${canvasRotation}deg)`;
                      })(),
                      transition: (() => {
                        if (isPanning) return "none";
                        if (isCanvasPreviewOpen) {
                          const isMobile = window.innerWidth < 640;
                          const duration = isMobile ? "0.6s" : "0.2s";
                          return `transform ${duration} cubic-bezier(.25,.46,.45,.94)`;
                        }
                        return "transform 0.2s cubic-bezier(0.33, 0.81, 0.49, 1)";
                      })(),
                      willChange: isCanvasPreviewOpen ? "transform" : "auto",
                    }}
                  >
                    <ProductPreview
                      productImageUrl={editorCanvasImageUrl}
                      material={activeEditorProduct?.material}
                      canvasZoom={isCanvasPreviewOpen ? 1 : canvasZoom}
                      canvasRotation={isCanvasPreviewOpen ? 0 : canvasRotation}
                    placementsOverride={activeEditorProduct?.placements}
                    selectedImageIndex={selectedCustomizableImageIndex}
                    imageRotationDeg={activeEditorProduct?.imageRotations?.[selectedCustomizableImageIndex] ?? 0}
                    imageScale={activeEditorProduct?.imageScale ?? 1}
                    layers={visibleLayers}
                    activeLayerIndex={activeVisibleLayerIndex}
                    showFrame={false}
                    presentationMode={isCanvasPreviewOpen}
                    showActiveDesignOverlay={showCanvasDesignOverlay}
                    onImageTransformChange={handleImageTransformChange}
                    onResizeLive={handleResizeLive}
                    onResizeEnd={handleResizeEnd}
                    resizeCapPx={oversizeAccepted ? MAX_SIZE_CM * 96 / 2.54 : OVERSIZE_TRIGGER_CM * 96 / 2.54}
                    onResizePastCap={handleResizePastCap}
                    onCanvasPointerDown={() => { setShowCanvasDesignOverlay(false); setReadyMadeSubPage("pick"); }}
                    selectedPlacementZone={selectedPlacementZone}
                    zonesVisible={zonesVisible}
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
                    onTextStyleChange={(idx, updates) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex((l) => l.id === selected.id);
                      if (originalIndex < 0) return;
                      updateLayerAtIndex(originalIndex, updates);
                    }}
                    onTextDelete={(idx) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex((l) => l.id === selected.id);
                      if (originalIndex < 0) return;
                      removeLayer(originalIndex);
                    }}
                    onTextDuplicate={(idx) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex((l) => l.id === selected.id);
                      if (originalIndex < 0) return;
                      duplicateLayer(originalIndex);
                    }}
                    onTextAlignToPage={(idx, align) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex((l) => l.id === selected.id);
                      if (originalIndex < 0) return;
                      alignTextToPage(originalIndex, align);
                    }}
                    onLayerMove={(idx, direction) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex((l) => l.id === selected.id);
                      if (originalIndex < 0) return;
                      const topIndex = activeTab.layers.length - 1;
                      if (direction === "front") {
                        if (originalIndex < topIndex) moveLayer(originalIndex, topIndex);
                      } else if (direction === "forward") {
                        if (originalIndex < topIndex) moveLayer(originalIndex, originalIndex + 1);
                      } else if (direction === "backward") {
                        if (originalIndex > 0) moveLayer(originalIndex, originalIndex - 1);
                      } else if (direction === "back") {
                        if (originalIndex > 0) moveLayer(originalIndex, 0);
                      }
                    }}
                    onTextDrag={(idx, x, y) => {
                      const selected = visibleLayers[idx];
                      if (!selected) return;
                      const originalIndex = activeTab.layers.findIndex((l) => l.id === selected.id);
                      if (originalIndex < 0) return;
                      setTabs((prev) =>
                        prev.map((tab, ti) => {
                          if (ti !== activeTabIndex) return tab;
                          return {
                            ...tab,
                            layers: tab.layers.map((layer, li) =>
                              li === originalIndex
                                ? { ...layer, textPosition: { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } }
                                : layer,
                            ),
                          };
                        }),
                      );
                    }}
                  />
                  </div>

                  {/* Floating bottom toolbar for zoom/pan controls */}
                  {!isCanvasPreviewOpen && (
                    <div data-tour="control-bar" className="absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 sm:gap-1.5 rounded-xl border border-border bg-white px-1.5 sm:px-2.5 py-1.5 shadow-lg dark:bg-zinc-900">
                      <button
                        type="button"
                        onClick={() => setPanMode(!panMode)}
                        className={[
                          "group relative rounded-lg p-1 sm:p-2 transition-all duration-200",
                          panMode
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                            : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800",
                        ].join(" ")}
                        title="Hand tool (H)"
                      >
                        <Hand className="h-3 w-3 sm:h-4 sm:w-4" />
                      </button>
                      <div className="h-5 w-px bg-border" />
                      <button
                        type="button"
                        onClick={handleZoomOut}
                        disabled={canvasZoom <= 0.25}
                        className="rounded-lg p-1.5 sm:p-2 text-zinc-600 transition-all duration-200 hover:bg-zinc-100 hover:scale-105 disabled:opacity-40 disabled:hover:scale-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        title="Zoom out (Ctrl + Scroll)"
                      >
                        <ZoomOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleZoomReset}
                        onMouseEnter={(e) => {
                          const target = e.currentTarget;
                          const span = target.querySelector('span');
                          const icon = target.querySelector('svg');
                          if (span && icon) {
                            span.style.opacity = '0';
                            span.style.width = '0';
                            icon.style.opacity = '1';
                            icon.style.width = 'auto';
                          }
                        }}
                        onMouseLeave={(e) => {
                          const target = e.currentTarget;
                          const span = target.querySelector('span');
                          const icon = target.querySelector('svg');
                          if (span && icon) {
                            span.style.opacity = '1';
                            span.style.width = 'auto';
                            icon.style.opacity = '0';
                            icon.style.width = '0';
                          }
                        }}
                        className="group relative flex items-center justify-center overflow-hidden rounded-lg px-1.5 sm:px-2 py-1.5 sm:py-2 text-zinc-600 transition-all duration-200 dark:text-zinc-400"
                        title="Reset zoom (R)"
                      >
                        <span className="min-w-[2rem] sm:min-w-[2.5rem] text-center text-[10px] sm:text-xs font-medium transition-all duration-200">
                          {Math.round((typeof window !== "undefined" && window.innerWidth < 768 ? canvasZoom / 1.45 : canvasZoom) * 100)}%
                        </span>
                        <RotateCcw className="absolute h-3.5 w-3.5 sm:h-4 sm:w-4 opacity-0 transition-all duration-200" style={{ width: 0 }} />
                      </button>
                      <button
                        type="button"
                        onClick={handleZoomIn}
                        disabled={canvasZoom >= 3}
                        className="rounded-lg p-1.5 sm:p-2 text-zinc-600 transition-all duration-200 hover:bg-zinc-100 hover:scale-105 disabled:opacity-40 disabled:hover:scale-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        title="Zoom in (Scroll)"
                      >
                        <ZoomIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </button>
                      <div className="h-5 w-px bg-border" />
                      <button
                        type="button"
                        onClick={handleCanvasRotate}
                        className="rounded-lg p-1.5 sm:p-2 text-zinc-600 transition-all duration-200 hover:bg-zinc-100 hover:scale-105 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        title="Rotate canvas"
                      >
                        <RotateCw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsCanvasPreviewOpen(true)}
                        className="rounded-lg p-1.5 sm:p-2 text-zinc-600 transition-all duration-200 hover:bg-zinc-100 hover:scale-105 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        title="Preview (P)"
                      >
                        <Maximize2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZonesVisible((v) => !v)}
                        className={[
                          "rounded-lg p-2 transition-all duration-200",
                          zonesVisible
                            ? "text-zinc-600 hover:bg-zinc-100 hover:scale-105 dark:text-zinc-400 dark:hover:bg-zinc-800"
                            : "text-zinc-400 hover:bg-zinc-100 hover:scale-105 dark:text-zinc-500 dark:hover:bg-zinc-800",
                        ].join(" ")}
                        title={zonesVisible ? "Hide zone guides" : "Show zone guides"}
                      >
                        {zonesVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                      </button>
                      <div className="h-5 w-px bg-border" />
                      <button
                        type="button"
                        onClick={() => setPreviewMode("flat")}
                        className={[
                          "rounded-md px-0.5 py-0.5 sm:px-2.5 sm:py-1.5 text-[9px] sm:text-xs font-medium transition-all duration-200",
                          previewMode === "flat"
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                            : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800",
                        ].join(" ")}
                        title="Flat view"
                      >
                        Flat
                      </button>
                      <button
                        type="button"
                        data-tour="preview-3d"
                        onClick={() => setPreviewMode("3d")}
                        disabled={!activeEditorProduct?.supports3d}
                        className={[
                          "rounded-md px-0.5 py-0.5 sm:px-2.5 sm:py-1.5 text-[9px] sm:text-xs font-medium transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed",
                          previewMode === "3d"
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                            : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800",
                        ].join(" ")}
                        title={activeEditorProduct?.supports3d ? "3D view" : "3D not available for this product"}
                      >
                        3D
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Carousel arrows � only in preview mode with multiple items */}
              {isCanvasPreviewOpen && activeEditorProduct?.customizableImages && activeEditorProduct.customizableImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => handlePreviewNavigate(selectedCustomizableImageIndex - 1)}
                    disabled={selectedCustomizableImageIndex === 0}
                    className="absolute left-3 top-1/2 z-20 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background/80 shadow-md backdrop-blur-sm transition-all hover:bg-background hover:scale-105 disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:scale-100"
                    aria-label="Previous item"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePreviewNavigate(selectedCustomizableImageIndex + 1)}
                    disabled={selectedCustomizableImageIndex >= activeEditorProduct.customizableImages.length - 1}
                    className="absolute right-3 top-1/2 z-20 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background/80 shadow-md backdrop-blur-sm transition-all hover:bg-background hover:scale-105 disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:scale-100"
                    aria-label="Next item"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <div className="absolute bottom-5 left-1/2 z-20 -translate-x-1/2 flex items-center gap-1.5">
                    {activeEditorProduct.customizableImages.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handlePreviewNavigate(i)}
                        className={[
                          "rounded-full transition-all duration-200",
                          i === selectedCustomizableImageIndex
                            ? "h-2 w-6 bg-zinc-900 dark:bg-white"
                            : "h-2 w-2 bg-zinc-400 hover:bg-zinc-600 dark:bg-zinc-600 dark:hover:bg-zinc-400",
                        ].join(" ")}
                        aria-label={`Item ${i + 1}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
            </div>
          </section>

          {hasAvailableEditorProducts && (
            <section
              data-tour="tool-dock"
              className={[
                "animate-slideInUp relative z-30 shrink-0 border-t border-border bg-background/98 shadow-[0_-16px_38px_rgba(0,0,0,0.14)] backdrop-blur-md transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]",
                isCanvasPreviewOpen
                  ? "h-0 translate-y-full overflow-hidden border-t-0 py-0 opacity-0 pointer-events-none"
                  : [
                    "translate-y-0 py-2 opacity-100 sm:py-3",
                    canvasToolMode === "collapsed"
                      ? "h-[52px] overflow-hidden"
                      : canvasToolMode === "expanded"
                        ? "h-[min(420px,55vh)] overflow-visible"
                        : "h-[260px] sm:h-[220px] overflow-visible",
                  ].join(" "),
              ].join(" ")}
              style={{ animationDelay: "120ms", animationFillMode: "backwards" }}
            >
              <div className="mx-auto flex h-full w-full flex-col gap-2 sm:gap-3">
                      <input
                        ref={fontUploadInputRef}
                        type="file"
                        accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                        className="hidden"
                        aria-label="Upload font"
                        onClick={(e) => {
                    (e.currentTarget as HTMLInputElement).value = "";
                  }}
                  onChange={(e) => {
                    void handleUploadFont(e.target.files?.[0] ?? null);
                  }}
                />

                {/* -- Header row: mode toggle + tabs + actions (always wide) -- */}
                <div className="relative mx-auto flex w-full max-w-7xl items-center gap-3 px-4 md:px-10">
                  {/* Left: mode toggle */}
                  <div data-tour="dock-toggle" className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={canvasToolMode === "expanded"}
                      onClick={() => setCanvasToolMode(canvasToolMode === "collapsed" ? "normal" : "expanded")}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-900 bg-transparent text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] transition-all hover:bg-black/5 disabled:opacity-30 disabled:pointer-events-none dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10"
                      title={canvasToolMode === "collapsed" ? "Normal view" : "Expand"}
                    >
                      <ChevronUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={canvasToolMode === "collapsed"}
                      onClick={() => setCanvasToolMode(canvasToolMode === "expanded" ? "normal" : "collapsed")}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-900 bg-transparent text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] transition-all hover:bg-black/5 disabled:opacity-30 disabled:pointer-events-none dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10"
                      title={canvasToolMode === "expanded" ? "Normal view" : "Collapse"}
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Center: tool switcher (absolutely centered) */}
                  <div
                    className="absolute inset-0 flex items-center justify-center gap-1 pointer-events-none select-none"
                    onTouchStart={(e) => { toolNavTouchStartXRef.current = e.touches[0].clientX; }}
                    onTouchEnd={(e) => {
                      if (toolNavTouchStartXRef.current === null) return;
                      const dx = e.changedTouches[0].clientX - toolNavTouchStartXRef.current;
                      toolNavTouchStartXRef.current = null;
                      if (Math.abs(dx) < 30) return;
                      stepCanvasTool(dx < 0 ? 1 : -1);
                    }}
                  >
                    {CANVAS_BOTTOM_TOOLS.map((item) => {
                      const isActive = item.id === canvasBottomTool;
                      const displayLabel = item.id === "uploads" ? "Uploads" : item.label;
                      return (
                        <button
                          key={item.id}
                          data-tour="dock-components"
                          type="button"
                          onClick={() => {
                            selectCanvasTool(item.id);
                            if (canvasToolMode === "collapsed") setCanvasToolMode("normal");
                          }}
                          style={{
                            opacity: isActive ? 1 : 0.42,
                            transition: "transform 340ms cubic-bezier(0.16,1,0.3,1), opacity 340ms ease-out, color 340ms ease-out",
                            whiteSpace: "nowrap",
                          }}
                          className={[
                            "pointer-events-auto relative flex flex-col items-center justify-center px-2 py-1 text-center",
                            isActive
                              ? canvasToolMode === "expanded"
                                ? "scale-105 text-xl font-bold text-foreground sm:text-2xl"
                                : "scale-105 text-lg font-bold text-foreground sm:text-xl"
                              : canvasToolMode === "expanded"
                                ? "scale-100 text-sm text-muted-foreground hover:opacity-70 sm:text-base"
                                : "scale-100 text-sm text-muted-foreground hover:opacity-70 sm:text-base",
                            !isActive ? "hidden sm:flex" : "",
                          ].join(" ")}
                        >
                          {displayLabel}
                          {isActive && (
                            <span
                              key={item.id}
                              className="h-[2px] rounded-full bg-primary animate-underline-expand-sm"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Right: context actions */}
                  <div className={["flex shrink-0 items-center gap-2 ml-auto", canvasToolMode === "collapsed" ? "hidden" : ""].join(" ")}>
                    {canvasBottomTool === "elements" && (() => {
                      const dims = resizeDims ?? (activeLayer?.hasOwnDesign && activeLayer?.designImageTransform
                        ? { w: Math.round(activeLayer.designImageTransform.width), h: Math.round(activeLayer.designImageTransform.height) }
                        : null);
                      if (!dims) return null;
                      const toCm = (v: number) => (v * 2.54 / 96).toFixed(1);
                      const cmVal = parseFloat(toCm(dims.w));
                      const isOverMax = cmVal > 4;
                      return (
                        <div className={["rounded-lg border px-2.5 py-1 text-[11px] font-medium", isOverMax ? "border-orange-300 bg-orange-50 text-orange-700" : "border-zinc-200 bg-white text-zinc-800"].join(" ")}>
                          {toCm(dims.w)} cm
                        </div>
                      );
                    })()}
                    <button
                      type="button"
                      data-tour="dock-menu"
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-900 bg-transparent text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.12)] transition-all hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10"
                      title="Menu"
                      onClick={() => {
                        setIsEditorBottomSheetOpen(true);
                      }}
                    >
                      <Menu className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* -- Action row + content: tighter in normal mode -- */}
                <div data-tour="dock-components" className={["mx-auto flex min-h-0 w-full flex-1 flex-col gap-2", canvasToolMode === "expanded" ? "max-w-7xl px-4 md:px-10" : "max-w-4xl px-4 md:px-6"].join(" ")}>

                {/* -- Action row (hidden in collapsed, and hidden for text tool entirely) -- */}
                <div className={["flex items-center gap-2", canvasToolMode === "collapsed" || canvasBottomTool === "text" ? "hidden" : ""].join(" ")}>
                  {canvasBottomTool === "templates" && (
                    <div className="flex items-center bg-transparent rounded-full h-9 max-w-[280px] w-full px-3 border border-zinc-900/20 dark:border-zinc-300/20 focus-within:border-zinc-900/60 dark:focus-within:border-zinc-300/60 focus-within:bg-white dark:focus-within:bg-zinc-900 focus-within:shadow-[0_3px_12px_rgba(0,0,0,0.14)] transition-all">
                      <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                      <input
                        value={canvasTemplateSearch}
                        onChange={(e) => setCanvasTemplateSearch(e.target.value)}
                        placeholder="Search Templates"
                        className="w-full bg-transparent border-none focus:ring-0 focus:outline-none text-sm text-foreground placeholder:text-muted-foreground ml-2"
                      />
                      {canvasTemplateSearch.trim() && (
                        <>
                          <span className="flex-shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-semibold text-primary ml-1">
                            {filteredReadyMadeTemplates.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCanvasTemplateSearch("")}
                            className="ml-1 flex-shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                            title="Clear search"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {canvasBottomTool === "elements" && (
                    <div className="flex items-center bg-transparent rounded-full h-9 max-w-[280px] w-full px-3 border border-zinc-900/20 dark:border-zinc-300/20 focus-within:border-zinc-900/60 dark:focus-within:border-zinc-300/60 focus-within:bg-white dark:focus-within:bg-zinc-900 focus-within:shadow-[0_3px_12px_rgba(0,0,0,0.14)] transition-all">
                      <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                      <input
                        value={canvasElementSearch}
                        onChange={(e) => setCanvasElementSearch(e.target.value)}
                        placeholder="Search Elements"
                        className="w-full bg-transparent border-none focus:ring-0 focus:outline-none text-sm text-foreground placeholder:text-muted-foreground ml-2"
                      />
                      {canvasElementSearch.trim() && (
                        <>
                          <span className="flex-shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-semibold text-primary ml-1">
                            {filteredCanvasElementPresets.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCanvasElementSearch("")}
                            className="ml-1 flex-shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                            title="Clear search"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {canvasBottomTool === "text" && canvasToolMode === "expanded" && (
                    <div className="flex items-center bg-transparent rounded-full h-9 max-w-[280px] w-full px-3 border border-zinc-900/20 dark:border-zinc-300/20 focus-within:border-zinc-900/60 dark:focus-within:border-zinc-300/60 focus-within:bg-white dark:focus-within:bg-zinc-900 focus-within:shadow-[0_3px_12px_rgba(0,0,0,0.14)] transition-all">
                      <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                      <input
                        value={fontSearch}
                        onChange={(e) => setFontSearch(e.target.value)}
                        placeholder="Search Fonts"
                        className="w-full bg-transparent border-none focus:ring-0 focus:outline-none text-sm text-foreground placeholder:text-muted-foreground ml-2"
                      />
                      {fontSearch.trim() && (
                        <>
                          <span className="flex-shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-semibold text-primary ml-1">
                            {canvasTextStyleFonts.filter((f) => f.label.toLowerCase().includes(fontSearch.trim().toLowerCase())).length}
                          </span>
                          <button
                            type="button"
                            onClick={() => setFontSearch("")}
                            className="ml-1 flex-shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                            title="Clear search"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {canvasBottomTool === "uploads" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCanvasImageFilter("current")}
                        className={[
                          "rounded-full border px-2.5 py-1.5 sm:px-3 sm:py-1.5 text-xs sm:text-xs font-medium transition-all",
                          canvasImageFilter === "current"
                            ? "border-zinc-900 bg-zinc-900 text-white shadow-[0_2px_6px_rgba(0,0,0,0.25)]"
                            : "border-transparent text-zinc-500 hover:border-zinc-900 hover:text-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-300 dark:hover:text-zinc-100",
                        ].join(" ")}
                      >
                        Current Session
                      </button>
                      <button
                        type="button"
                        onClick={() => setCanvasImageFilter("uploaded")}
                        className={[
                          "rounded-full border px-2.5 py-1.5 sm:px-3 sm:py-1.5 text-xs sm:text-xs font-medium transition-all",
                          canvasImageFilter === "uploaded"
                            ? "border-zinc-900 bg-zinc-900 text-white shadow-[0_2px_6px_rgba(0,0,0,0.25)]"
                            : "border-transparent text-zinc-500 hover:border-zinc-900 hover:text-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-300 dark:hover:text-zinc-100",
                        ].join(" ")}
                      >
                        Uploaded Images
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="ml-auto inline-flex h-8 sm:h-8 items-center justify-center gap-1.5 sm:gap-1.5 rounded-full border border-zinc-900 bg-transparent px-2.5 sm:px-3 text-xs sm:text-xs font-medium text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.08)] transition-all hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10"
                      >
                        <Upload className="h-4 w-4" />
                        <span className="hidden sm:inline">Upload Image</span>
                      </button>
                    </>
                  )}
                </div>

                {/* -- Content area (hidden in collapsed) -- */}
                <div
                  className={[
                    "min-h-0 flex-1 pr-1",
                    canvasToolMode === "collapsed"
                      ? "hidden"
                      : "overflow-y-auto sm:overflow-hidden",
                  ].join(" ")}
                >

                {canvasBottomTool === "text" && (
                  /* -- Text tool layout (Unified for normal and expanded modes) -- */
                  <div className="flex h-full min-h-0 flex-col gap-2 sm:gap-4">
                    {/* Top Row: Search + Filters */}
                    <div className="flex w-full shrink-0 flex-col gap-2 sm:flex-row sm:gap-4">
                      <div className="flex w-full sm:w-[296px] shrink-0 flex-row sm:flex-col gap-2 border-r border-zinc-900/10 pr-0 sm:pr-4 pb-0 sm:pb-3 dark:border-zinc-300/10">
                        <div className="flex h-8 sm:h-9 flex-1 sm:w-full items-center rounded-full border border-zinc-900/20 bg-transparent px-2.5 sm:px-3 transition-all focus-within:border-zinc-900/60 focus-within:bg-white focus-within:shadow-[0_3px_12px_rgba(0,0,0,0.14)] dark:border-zinc-300/20 dark:focus-within:border-zinc-300/60 dark:focus-within:bg-zinc-900">
                          <Search className="h-3.5 w-3.5 sm:h-4 sm:w-4 flex-shrink-0 text-muted-foreground" />
                          <input
                            value={fontSearch}
                            onChange={(e) => setFontSearch(e.target.value)}
                            placeholder="Search Fonts"
                            className="ml-1.5 sm:ml-2 w-full border-none bg-transparent text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-0"
                          />
                          {fontSearch.trim() && (
                            <>
                              <span className="ml-1 flex-shrink-0 rounded-full bg-primary/15 px-1 py-0.5 text-[8px] sm:text-[9px] font-semibold text-primary">
                                {canvasTextStyleFonts.filter((f) => f.label.toLowerCase().includes(fontSearch.trim().toLowerCase())).length}
                              </span>
                              <button
                                type="button"
                                onClick={() => setFontSearch("")}
                                className="ml-1 flex-shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                                title="Clear search"
                              >
                                <X className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                              </button>
                            </>
                          )}
                        </div>
                        {/* Mobile: Add Text Box + Upload Font buttons next to search */}
                        <div className="flex gap-2 sm:hidden">
                          <button
                            type="button"
                            onClick={addTextBox}
                            className="flex-1 justify-center items-center gap-1 rounded-full border border-zinc-900 bg-transparent px-3 py-2 text-xs font-medium text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.08)] transition-all hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10"
                          >
                            <span>+T</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => fontUploadInputRef.current?.click()}
                            className="flex-1 justify-center items-center gap-1 rounded-full border border-zinc-900 bg-transparent px-3 py-2 text-xs font-medium text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.08)] transition-all hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10"
                          >
                            <Upload className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Filter row */}
                      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2 pb-0 sm:pb-3 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setCanvasTextFontFilter("all")}
                          className={[
                            "rounded-full border px-3 py-1.5 sm:px-3 sm:py-1.5 text-xs sm:text-xs font-medium transition-all",
                            canvasTextFontFilter === "all"
                              ? "border-zinc-900 bg-zinc-900 text-white shadow-[0_2px_6px_rgba(0,0,0,0.25)]"
                              : "border-transparent text-zinc-500 hover:border-zinc-900 hover:text-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-300 dark:hover:text-zinc-100",
                          ].join(" ")}
                        >
                          All
                        </button>
                        <button
                          type="button"
                          onClick={() => setCanvasTextFontFilter("downloaded")}
                          className={[
                            "rounded-full border px-3 py-1.5 sm:px-3 sm:py-1.5 text-xs sm:text-xs font-medium transition-all",
                            canvasTextFontFilter === "downloaded"
                              ? "border-zinc-900 bg-zinc-900 text-white shadow-[0_2px_6px_rgba(0,0,0,0.25)]"
                              : "border-transparent text-zinc-500 hover:border-zinc-900 hover:text-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-300 dark:hover:text-zinc-100",
                          ].join(" ")}
                        >
                          Uploaded Fonts
                        </button>
                      </div>
                    </div>

                    {/* Bottom Row: Add Text Box + Font cards */}
                    <div className="flex h-full min-h-0 flex-col sm:flex-row gap-2 sm:gap-4">
                      {!fontSearch.trim() && (
                        <div className="hidden sm:flex w-full sm:w-[296px] shrink-0 flex-col gap-2 sm:gap-3 border-r border-zinc-900/10 pr-4 pb-3 dark:border-zinc-300/10">
                          <button
                            type="button"
                            onClick={addTextBox}
                            className="inline-flex w-full justify-center items-center gap-1.5 rounded-full border border-zinc-900 bg-transparent px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.08)] transition-all hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10"
                          >
                            <Type className="h-3.5 w-3.5" />
                            Add Text Box
                          </button>
                          <button
                            type="button"
                            onClick={() => fontUploadInputRef.current?.click()}
                            className="inline-flex w-full justify-center items-center gap-1.5 rounded-full border border-zinc-900 bg-transparent px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.08)] transition-all hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            Upload Font
                          </button>
                        </div>
                      )}

                      {/* Font cards */}
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div
                          ref={canvasFontsScrollRef}
                          className={
                            canvasToolMode === "expanded"
                              ? `grid gap-3 sm:gap-4 pb-4 overflow-y-auto scrollbar-hide ${
                                  !fontSearch.trim()
                                    ? "grid-cols-1 sm:grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                                    : "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
                                }`
                              : "flex h-full min-h-0 cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide items-start"
                          }
                          onWheel={canvasToolMode === "expanded" ? undefined : handleHorizontalWheelScroll}
                          onMouseDown={canvasToolMode === "expanded" ? undefined : handleHorizontalDragStart}
                          onClickCapture={canvasToolMode === "expanded" ? undefined : handleHorizontalDragClickCapture}
                        >
                          {canvasTextStyleFonts.map((font) => {
                            const isUsedFont = usedFontValues.has(font.label);
                            const fontQuery = fontSearch.trim().toLowerCase();
                            const isFontMatch = !fontQuery || font.label.toLowerCase().includes(fontQuery);
                            return (
                              <button
                                key={`canvas-fonts-${font.label}`}
                                type="button"
                                onClick={() => {
                                  if (!activeLayer?.text?.trim()) {
                                    addTextBox();
                                  }
                                  applyFontChoice(font.label);
                                }}
                                className={[
                                  canvasToolMode === "expanded" ? "min-h-[160px] px-4 py-4" : "w-[96px] flex-shrink-0 px-2 py-2",
                                  "group relative flex flex-col items-center justify-center rounded-xl border transition-all duration-300 hover:shadow-md",
                                  fontQuery
                                    ? (isFontMatch ? "bg-background border-primary/50 ring-2 ring-inset ring-primary/30 shadow-sm hover:border-primary/70" : "bg-transparent border-border opacity-30 grayscale pointer-events-none")
                                    : (isUsedFont ? "bg-transparent border-zinc-900 ring-2 ring-zinc-900/15 dark:border-white dark:ring-white/20 hover:border-zinc-900" : "bg-transparent border-zinc-900/20 hover:bg-background hover:border-zinc-900/60"),
                                ].join(" ")}
                                title={`Use ${font.label}`}
                              >
                                <div className={["flex w-full flex-col rounded-lg bg-transparent overflow-hidden", canvasToolMode === "expanded" ? "h-40" : "h-20"].join(" ")}>
                                  <div className="flex w-full flex-1 items-center justify-center px-2">
                                    <p
                                      className={["w-full text-center leading-tight text-foreground"].join(" ")}
                                      style={{
                                        fontFamily: font.stack,
                                        fontSize: canvasToolMode === "expanded"
                                          ? `clamp(1rem, ${100 / Math.max(font.label.length, 1)}rem, 2.25rem)`
                                          : `clamp(0.6rem, ${40 / Math.max(font.label.length, 1)}rem, 0.875rem)`
                                      }}
                                    >
                                      {font.label}
                                    </p>
                                  </div>
                                  <div className={["flex w-full shrink-0 items-center justify-center px-1", canvasToolMode === "expanded" ? "pb-3" : "pb-1"].join(" ")}>
                                    <p
                                      className={["w-full text-center text-muted-foreground", canvasToolMode === "expanded" ? "text-base px-2" : "text-[10px]"].join(" ")}
                                      style={{ fontFamily: font.stack }}
                                    >
                                      {activeLayer.text.trim().slice(0, 14) || "Custom Engraving"}
                                    </p>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                          {canvasTextStyleFonts.length === 0 && (
                            <p className="w-[200px] flex-shrink-0 rounded-xl border border-dashed border-border px-4 py-4 text-xs text-muted-foreground">
                              {canvasTextFontFilter === "downloaded"
                                ? "No downloaded fonts yet."
                                : "No fonts available."}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {canvasBottomTool === "templates" && (
                  <div className="flex h-full min-h-0 flex-col gap-3">
                    {readyMadeSubPage === "edit" && activeLayer.readyMadePayload && activeLayer.readyMadeValues ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setReadyMadeSubPage("pick")}
                            className="rounded-full border border-zinc-900 p-1.5 text-zinc-900 shadow-[0_2px_6px_rgba(0,0,0,0.08)] transition-all hover:bg-black/5 dark:border-zinc-200 dark:text-zinc-100 dark:hover:bg-white/10"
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
                              <div key={field.id} className="min-w-[160px] flex-1 space-y-1.5">
                                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                                  {field.label}
                                  {field.required && <span className="ml-0.5 text-red-500">*</span>}
                                </label>
                                <input
                                  ref={(el) => { readyMadeFieldRefs.current[field.id] = el; }}
                                  type="text"
                                  value={fieldValue?.value ?? ""}
                                  onChange={(e) => updateReadyMadeFieldValue(field.id, e.target.value)}
                                  placeholder=""
                                  aria-label={field.label}
                                  maxLength={field.max_chars ?? 100}
                                  autoFocus={focusedReadyMadeFieldId === field.id}
                                  onFocus={() => setFocusedReadyMadeFieldId(field.id)}
                                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                                />
                                {(field.allow_font_change ?? true) && (
                                  <select
                                    value={fieldValue?.font_family_override || field.font_family}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateReadyMadeFieldFont(field.id, val === field.font_family ? "" : val);
                                    }}
                                    className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-[11px] text-foreground outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                                    title="Change font"
                                  >
                                    <option value={field.font_family}>{field.font_family} (default)</option>
                                    {systemFonts
                                      .filter((f) => f.name !== field.font_family)
                                      .map((f) => (
                                        <option key={f.id} value={f.name}>{f.name}</option>
                                      ))
                                    }
                                  </select>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <p className="text-center text-[10px] text-muted-foreground">
                          Type to update &middot; changes appear live
                        </p>
                      </div>
                    ) : (
                      readyMadeTemplates.length > 0 ? (
                        <div
                          ref={canvasTemplatesScrollRef}
                          className={canvasToolMode === "expanded" ? "grid h-full min-h-0 content-start grid-cols-2 gap-4 overflow-y-auto pr-1 scrollbar-hide sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" : "flex h-full min-h-0 cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide items-start"}
                          onWheel={canvasToolMode === "expanded" ? undefined : handleHorizontalWheelScroll}
                          onMouseDown={canvasToolMode === "expanded" ? undefined : handleHorizontalDragStart}
                          onClickCapture={canvasToolMode === "expanded" ? undefined : handleHorizontalDragClickCapture}
                        >
                          {(canvasTemplateSearch.trim()
                            ? [...readyMadeTemplates].sort((a, b) => {
                                const q = canvasTemplateSearch.trim().toLowerCase();
                                return (b.name.toLowerCase().includes(q) ? 1 : 0) - (a.name.toLowerCase().includes(q) ? 1 : 0);
                              })
                            : readyMadeTemplates
                          ).map((tpl) => {
                            const tplQuery = canvasTemplateSearch.trim().toLowerCase();
                            const isMatch = !tplQuery || tpl.name.toLowerCase().includes(tplQuery);
                            return (
                              <button
                                key={`canvas-rm-${tpl.id}`}
                                type="button"
                                onClick={() => applyReadyMadeTemplate(tpl)}
                                className={[canvasToolMode === "expanded" ? "min-h-[160px] px-4 py-4" : "w-[96px] flex-shrink-0 px-2 py-2", "group flex flex-col items-center justify-center rounded-xl border transition-all duration-300 hover:shadow-md active:scale-[0.97]", tplQuery ? (isMatch ? "bg-background border-primary/50 ring-2 ring-inset ring-primary/30 shadow-sm hover:border-primary/70" : "bg-transparent border-zinc-900/20 opacity-30 grayscale pointer-events-none") : "bg-transparent border-zinc-900/20 hover:bg-background hover:border-zinc-900/60"].join(" ")}
                                title={`Click to add "${tpl.name}"`}
                              >
                                {readyMadePreviewUrls[tpl.id] || tpl.thumbnail_url || tpl.preview_url ? (
                                  <div className={["flex w-full items-center justify-center rounded-lg bg-transparent overflow-hidden transition-colors group-hover:bg-primary/5", canvasToolMode === "expanded" ? "h-32" : "h-14"].join(" ")}>
                                    <img
                                      src={readyMadePreviewUrls[tpl.id] || tpl.thumbnail_url || tpl.preview_url}
                                      alt={tpl.name}
                                      className="h-full w-full object-contain mix-blend-multiply dark:mix-blend-normal"
                                    />
                                  </div>
                                ) : (
                                  <div className={["flex w-full items-center justify-center rounded-lg border border-dashed border-border bg-transparent transition-colors group-hover:bg-primary/5", canvasToolMode === "expanded" ? "h-32" : "h-14"].join(" ")}>
                                    <Layers className="h-5 w-5 text-muted-foreground" />
                                  </div>
                                )}
                                <p className={["mt-3 w-full text-center text-muted-foreground", canvasToolMode === "expanded" ? "text-sm font-medium" : "text-[11px] mt-2 truncate"].join(" ")}>{tpl.name}</p>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No ready-made designs available for this product.
                        </p>
                      )
                    )}
                  </div>
                )}

                {canvasBottomTool === "elements" && (
                  <div className="flex h-full min-h-0 flex-col gap-3">
                    {combinedElementPresets.length > 0 ? (
                    <div
                      ref={canvasElementsScrollRef}
                      className={canvasToolMode === "expanded" ? "grid h-full min-h-0 content-start grid-cols-2 gap-4 overflow-y-auto pr-1 scrollbar-hide sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" : "flex h-full min-h-0 cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide items-start"}
                      onWheel={canvasToolMode === "expanded" ? undefined : handleHorizontalWheelScroll}
                      onMouseDown={canvasToolMode === "expanded" ? undefined : handleHorizontalDragStart}
                      onClickCapture={canvasToolMode === "expanded" ? undefined : handleHorizontalDragClickCapture}
                    >
                      {(canvasElementSearch.trim()
                        ? [...combinedElementPresets].sort((a, b) => {
                            const q = canvasElementSearch.trim().toLowerCase();
                            return (b.label.toLowerCase().includes(q) ? 1 : 0) - (a.label.toLowerCase().includes(q) ? 1 : 0);
                          })
                        : combinedElementPresets
                      ).map((preset) => {
                        const elemQuery = canvasElementSearch.trim().toLowerCase();
                        const isElemMatch = !elemQuery || preset.label.toLowerCase().includes(elemQuery);
                        return (
                          <button
                            key={`canvas-element-${preset.id}`}
                            type="button"
                            draggable={isElemMatch}
                            onDragStart={(event) => handleElementPresetDragStart(event, preset)}
                            onClick={() => {
                              void applyElementPreset(preset);
                            }}
                            className={[canvasToolMode === "expanded" ? "min-h-[160px] px-4 py-4" : "w-[96px] flex-shrink-0 px-2 py-2", "group flex flex-col items-center justify-center rounded-xl border transition-all duration-300 hover:shadow-md active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50", elemQuery ? (isElemMatch ? "bg-background border-primary/50 ring-2 ring-inset ring-primary/30 shadow-sm hover:border-primary/70" : "bg-transparent border-zinc-900/20 opacity-30 grayscale pointer-events-none") : "bg-transparent border-zinc-900/20 hover:bg-background hover:border-zinc-900/60"].join(" ")}
                            title={`Drag ${preset.label} to canvas or click to insert`}
                          >
                            {preset.iconRef ? (
                              <div className={["flex w-full items-center justify-center rounded-lg bg-transparent transition-colors group-hover:bg-primary/5", canvasToolMode === "expanded" ? "h-32" : "h-14"].join(" ")}>
                                <img
                                  src={resolveElementImageUrl(preset, "#a1a1aa")}
                                  alt={preset.label}
                                  className={canvasToolMode === "expanded" ? "h-12 w-12 object-contain mix-blend-multiply dark:mix-blend-normal" : "h-7 w-7 object-contain mix-blend-multiply dark:mix-blend-normal"}
                                />
                              </div>
                            ) : (
                              <p className="text-sm font-semibold text-foreground">{(preset as { value?: string }).value}</p>
                            )}
                            <p className={["mt-3 w-full text-center text-muted-foreground", canvasToolMode === "expanded" ? "text-sm font-medium" : "text-[11px] mt-2 truncate"].join(" ")}>{preset.label}</p>
                          </button>
                        );
                      })}
                    </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No elements available.</p>
                    )}
                  </div>
                )}

                {canvasBottomTool === "uploads" && (
                  <div className="flex h-full min-h-0 flex-col gap-3">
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

                    {canvasImageFilter === "current" ? (
                      <>
                        {uploadedImageLayers.length > 0 ? (
                          <div
                            className={canvasToolMode === "expanded" ? "grid h-full min-h-0 content-start grid-cols-2 gap-4 overflow-y-auto pr-1 scrollbar-hide sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" : "flex h-full min-h-0 cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide pb-1 items-start"}
                            onWheel={canvasToolMode === "expanded" ? undefined : handleHorizontalWheelScroll}
                            onMouseDown={canvasToolMode === "expanded" ? undefined : handleHorizontalDragStart}
                            onClickCapture={canvasToolMode === "expanded" ? undefined : handleHorizontalDragClickCapture}
                          >
                            {uploadedImageLayers.map((item) => (
                              <div
                                key={`upload-card-${item.id}`}
                                className={[
                                  canvasToolMode === "expanded" ? "min-h-[132px] px-3 py-3" : "w-[96px] flex-shrink-0 px-2 py-2",
                                  "group relative flex flex-col items-center justify-center rounded-xl border bg-transparent transition-all duration-200 hover:bg-background hover:border-zinc-900/60 hover:shadow-md",
                                  item.isActive ? "border-primary" : "border-zinc-900/20",
                                ].join(" ")}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleSelectUploadedImageLayer(item.layerIndex)}
                                  className={["flex w-full items-center justify-center rounded-lg bg-transparent overflow-hidden transition-colors group-hover:bg-primary/5 active:scale-[0.97]", canvasToolMode === "expanded" ? "h-32" : "h-14"].join(" ")}
                                  title={`Use ${item.label}`}
                                >
                                  <img
                                    src={item.preview ?? ""}
                                    alt={item.label}
                                    className="h-full w-full object-contain mix-blend-multiply dark:mix-blend-normal"
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); handleRemoveUploadedImageLayer(item.layerIndex); }}
                                  disabled={item.isLocked}
                                  className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-red-500 shadow-sm transition-all opacity-0 group-hover:opacity-100 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-900/90 dark:hover:bg-zinc-900"
                                  title={item.isLocked ? "Layer is locked" : "Delete image"}
                                  aria-label={`Delete ${item.label}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                                <p className={["mt-3 w-full text-center text-muted-foreground", canvasToolMode === "expanded" ? "text-sm font-medium" : "text-[11px] mt-2 truncate"].join(" ")}>{item.label}</p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="flex h-28 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
                            <ImageIcon className="h-4 w-4" />
                            <p>No images yet</p>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {uploadedImages.length > 0 ? (
                          <div
                            className={canvasToolMode === "expanded" ? "grid h-full min-h-0 content-start grid-cols-2 gap-4 overflow-y-auto pr-1 scrollbar-hide sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" : "flex h-full min-h-0 cursor-grab gap-3 overflow-x-auto overflow-y-hidden scrollbar-hide pb-1 items-start"}
                            onWheel={canvasToolMode === "expanded" ? undefined : handleHorizontalWheelScroll}
                            onMouseDown={canvasToolMode === "expanded" ? undefined : handleHorizontalDragStart}
                            onClickCapture={canvasToolMode === "expanded" ? undefined : handleHorizontalDragClickCapture}
                          >
                            {uploadedImages.map((image) => {
                              const toCm = (v: number) => (v * 2.54 / 96).toFixed(1);
                              const cmVal = image.width ? parseFloat(toCm(image.width)) : 0;
                              const isOverMax = cmVal > 4;
                              return (
                                <div
                                  key={`uploaded-image-${image.id}`}
                                  className={[
                                    canvasToolMode === "expanded" ? "min-h-[160px] px-4 py-4" : "w-[96px] flex-shrink-0 px-2 py-2",
                                    "group relative flex flex-col items-center justify-center rounded-xl border border-zinc-900/20 bg-transparent transition-all duration-200 hover:bg-background hover:border-zinc-900/60 hover:shadow-md",
                                  ].join(" ")}
                                >
                                  <button
                                    type="button"
                                    draggable
                                    onDragStart={(event) => handleUploadedImageDragStart(event, image.id)}
                                    onClick={() => void applyUploadedImage(image.source)}
                                    className={["relative flex w-full items-center justify-center rounded-lg bg-transparent overflow-hidden transition-colors group-hover:bg-primary/5 active:scale-[0.97]", canvasToolMode === "expanded" ? "h-32" : "h-14"].join(" ")}
                                    title={`Drag ${image.name} to canvas or click to insert`}
                                  >
                                    <img
                                      src={image.source}
                                      alt={image.name}
                                      className="h-full w-full object-contain mix-blend-multiply dark:mix-blend-normal"
                                    />
                                    {image.width && (
                                      <div className="absolute bottom-1 right-1">
                                        <div className={["rounded-lg border px-2 py-0.5 text-[10px] font-medium", isOverMax ? "border-orange-300 bg-orange-50 text-orange-700" : "border-zinc-200 bg-white text-zinc-800"].join(" ")}>
                                          {toCm(image.width)} cm
                                        </div>
                                      </div>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setUploadedImages((prev) => prev.filter((img) => img.id !== image.id));
                                    }}
                                    className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-red-500 shadow-sm transition-all opacity-0 group-hover:opacity-100 hover:bg-white dark:bg-zinc-900/90 dark:hover:bg-zinc-900"
                                    title="Delete image"
                                    aria-label={`Delete ${image.name}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                  <p className={["mt-3 w-full text-center text-muted-foreground", canvasToolMode === "expanded" ? "text-sm font-medium" : "text-[11px] mt-2 truncate"].join(" ")}>{image.name}</p>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="flex h-28 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
                            <ImageIcon className="h-4 w-4" />
                            <p>No uploaded images yet</p>
                          </div>
                        )}
                      </>
                    )}

                  </div>
                )}


                </div>
                </div>
              </div>
            </section>
          )}

          {/* Expanded Bottom Sheet Panel for Editor Menu */}
          <div className={["absolute inset-0 z-50 flex flex-col justify-end transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]", isEditorBottomSheetOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"].join(" ")}>
            {/* Blur overlay */}
            <div 
              className="absolute inset-0 backdrop-blur-md bg-black/10 dark:bg-black/40 transition-opacity cursor-pointer"
              onClick={() => setIsEditorBottomSheetOpen(false)}
            />
            
            {/* Bottom Sheet */}
            <div className={["relative z-10 w-full bg-background border-t border-border shadow-[0_-8px_30px_rgba(0,0,0,0.12)] h-[min(420px,55vh)] overflow-y-auto overflow-x-hidden transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]", isEditorBottomSheetOpen ? "translate-y-0" : "translate-y-full"].join(" ")}>
              <div className="mx-auto flex h-full w-full max-w-7xl flex-col px-4 md:px-10 py-6 md:py-8 lg:py-10">
                <div className="flex items-center justify-between mb-8 shrink-0">
                  <div className="flex items-center gap-3">
                    {editorSubView !== "none" && (
                      <button
                        type="button"
                        aria-label="Go back"
                        onClick={() => seteditorSubView("none")}
                        className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      >
                        <ArrowLeft className="h-5 w-5 text-foreground" />
                      </button>
                    )}
                    <h2 className="text-2xl font-bold text-foreground tracking-tight">
                      {editorSubView === "none" && "Menu"}
                      {editorSubView === "shortcuts" && "Keyboard Shortcuts"}
                      {editorSubView === "checkout" && "Order Summary"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Close menu"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 transition-colors"
                    onClick={() => {
                      setIsEditorBottomSheetOpen(false);
                      setTimeout(() => seteditorSubView("none"), 300);
                    }}
                  >
                    <X className="h-5 w-5 text-foreground" />
                  </button>
                </div>
                
                {/* Scrollable Content Area */}
                <div className="flex-1 overflow-y-auto scrollbar-hide pb-10">
                  
                  {/* MAIN 3-COLUMN VIEW */}
                  {editorSubView === "none" && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-12 w-full">
                      
                      {/* Column 1: Design Components */}
                      <div className="space-y-6">
                        <h3 className="text-sm font-bold text-foreground tracking-tight flex items-center gap-2">
                          Design Components
                        </h3>
                        <div className="flex flex-col gap-2">
                          {CANVAS_BOTTOM_TOOLS.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                selectCanvasTool(item.id);
                                setCanvasToolMode("expanded");
                                setIsEditorBottomSheetOpen(false);
                              }}
                              className="text-left py-2 px-3 -mx-3 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors flex items-center justify-between group"
                            >
                              <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors flex items-center gap-3"><span className="w-1 h-1 rounded-full bg-zinc-400 group-hover:bg-foreground transition-colors"></span>{item.id === "uploads" ? "Uploads" : item.label}</span>
                              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 group-hover:text-foreground transition-colors opacity-0 group-hover:opacity-100" />
                            </button>
                          ))}
                          </div>
                      </div>

                      {/* Column 2: Global Actions */}
                      <div className="space-y-6">
                        <h3 className="text-sm font-bold text-foreground tracking-tight flex items-center gap-2">
                          Global Actions
                        </h3>
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => seteditorSubView("checkout")}
                            className="text-left py-2 px-3 -mx-3 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors flex items-center justify-between group"
                          >
                            <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors flex items-center gap-3"><span className="w-1 h-1 rounded-full bg-zinc-400 group-hover:bg-foreground transition-colors"></span>Continue to Order</span>
                            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 group-hover:text-foreground transition-colors opacity-0 group-hover:opacity-100" />
                          </button>
                          
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditorBottomSheetOpen(false);
                              setTimeout(() => openSaveDialog(), 300);
                            }}
                            disabled={!hasAvailableEditorProducts || isLoadingDesign || isSavingDesign}
                            className="text-left py-2 px-3 -mx-3 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors flex items-center justify-between group disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors flex items-center gap-3"><span className="w-1 h-1 rounded-full bg-zinc-400 group-hover:bg-foreground transition-colors"></span>{isSavingDesign ? "Saving..." : "Save My Design"}</span>
                            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 group-hover:text-foreground transition-colors opacity-0 group-hover:opacity-100" />
                          </button>

                          <div className="pt-4 mt-2 border-t border-border">
                            <button 
                              type="button"
                              className="text-left py-2 px-3 -mx-3 w-full rounded-lg text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/20 flex items-center gap-3 group"
                              onClick={() => {
                                if (window.confirm("Are you sure you want to clear the canvas? All unsaved changes will be lost.")) {
                                  handleClearCanvas();
                                  setIsEditorBottomSheetOpen(false);
                                }
                              }}
                            >
                              <span className="w-1 h-1 rounded-full bg-red-400 group-hover:bg-red-600 dark:group-hover:bg-red-400 transition-colors"></span>
                              Clear Canvas
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Column 3: Help */}
                      <div className="space-y-6">
                        <h3 className="text-sm font-bold text-foreground tracking-tight flex items-center gap-2">
                          Help & Info
                        </h3>
                        <div className="flex flex-col gap-2">
                          <button 
                            onClick={() => seteditorSubView("shortcuts")}
                            className="text-left py-2 px-3 -mx-3 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors flex items-center justify-between group"
                          >
                            <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors flex items-center gap-3"><span className="w-1 h-1 rounded-full bg-zinc-400 group-hover:bg-foreground transition-colors"></span>Keyboard Shortcuts</span>
                            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 group-hover:text-foreground transition-colors opacity-0 group-hover:opacity-100" />
                          </button>
                        </div>
                      </div>
                      
                    </div>
                  )}

                  {/* SHORTCUTS VIEW */}
                  {editorSubView === "shortcuts" && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
                      {[
                        { keys: ["Ctrl", "S"], label: "Save Design" },
                        { keys: ["P"], label: "Toggle Preview Mode" },
                        { keys: ["H"], label: "Toggle Pan Tool" },
                        { keys: ["Space (Hold)"], label: "Pan Canvas" },
                        { keys: ["R"], label: "Reset Canvas Zoom" },
                        { keys: ["Backspace"], label: "Delete Element" },
                        { keys: ["Esc"], label: "Cancel / Close Menu" },
                      ].map((shortcut, i) => (
                        <div key={i} className="flex items-center justify-between p-4 rounded-xl border border-border bg-background">
                          <span className="text-sm font-medium text-foreground">{shortcut.label}</span>
                          <div className="flex gap-1.5">
                            {shortcut.keys.map((k, j) => (
                              <kbd key={j} className="px-2 py-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 text-xs font-mono font-bold rounded-md">
                                {k}
                              </kbd>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* CHECKOUT / ORDER SUMMARY VIEW */}
                  {editorSubView === "checkout" && (
                    <div className="max-w-2xl mx-auto space-y-6">
                      {/* Product Info */}
                      <div className="flex items-start gap-4 p-4 rounded-xl border border-border bg-background">
                        <div className="h-20 w-20 rounded-lg bg-zinc-100 dark:bg-zinc-800 overflow-hidden flex-shrink-0">
                          {activeEditorProduct?.previewImageUrl && (
                            <img
                              src={activeEditorProduct.previewImageUrl}
                              alt={activeEditorProduct.label}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-foreground truncate">{activeEditorProduct?.label || "Product"}</h3>
                          <p className="text-sm text-muted-foreground mt-1">{activeEditorProduct?.description}</p>
                        </div>
                      </div>

                      {/* Price Breakdown */}
                      <div className="p-4 rounded-xl border border-border bg-background space-y-3">
                        <h4 className="font-semibold text-foreground">Price Details</h4>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Base Price</span>
                          <span className="text-foreground">₱{Number(_basePrice).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                        {_surchargeLines.map((s, i) => (
                          <div key={i} className="flex justify-between text-sm">
                            <span className="text-muted-foreground">{s.label}</span>
                            <span className="text-orange-600">+₱{s.amount}.00</span>
                          </div>
                        ))}
                        <div className="border-t border-border pt-3 flex justify-between font-semibold">
                          <span className="text-foreground">Total</span>
                          <span className="text-foreground">₱{_fmtTotal}</span>
                        </div>
                      </div>

                      {/* Quantity */}
                      <div className="p-4 rounded-xl border border-border bg-background">
                        <h4 className="font-semibold text-foreground mb-3">Quantity</h4>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() => setQuantity(Math.max(editorMinQuantity, quantity - 1))}
                            disabled={quantity <= editorMinQuantity}
                            className="h-9 w-9 rounded-lg border border-border bg-background hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center"
                          >
                            <ChevronDown className="h-4 w-4" />
                          </button>
                          <span className="w-12 text-center font-medium text-foreground">{quantity}</span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() => setQuantity(Math.min(editorEffectiveMaxQuantity, quantity + 1))}
                            disabled={quantity >= editorEffectiveMaxQuantity}
                            className="h-9 w-9 rounded-lg border border-border bg-background hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center"
                          >
                            <ChevronUp className="h-4 w-4" />
                          </button>
                        </div>
                        {editorReachedCartLimit && (
                          <p className="text-xs text-orange-600 mt-2">Maximum quantity reached</p>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div className="flex gap-3">
                        <Button
                          onClick={() => {
                            setIsEditorBottomSheetOpen(false);
                            void handleSave();
                          }}
                          disabled={!isValid || isLoadingDesign || isSavingDesign || editorOutOfStock || editorReachedCartLimit}
                          className="flex-1 h-11 bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {isSavingDesign ? "Adding..." : "Add to Cart"}
                        </Button>
                        <Button
                          onClick={() => seteditorSubView("none")}
                          variant="outline"
                          className="h-11"
                        >
                          Back
                        </Button>
                      </div>
                    </div>
                  )}


                </div>
              </div>
            </div>
            </div>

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
                      <span className="text-lg leading-none">?</span>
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
        {isTourOpen && (
          <SpotlightTour
            steps={buildEditorTourSteps({
              isMobile: window.innerWidth < 640,
              supports3d: Boolean(activeEditorProduct?.supports3d),
              hasMultipleItems: (activeEditorProduct?.customizableImages?.length ?? 0) > 1,
              ensureToolDockOpen: () =>
                setCanvasToolMode((mode) => (mode === "collapsed" ? "normal" : mode)),
              ensureZonesVisible: () => setZonesVisible(true),
              selectTool: (tool) => {
                selectCanvasTool(tool);
                setCanvasToolMode((mode) => (mode === "collapsed" ? "normal" : mode));
              },
            })}
            onClose={handleTourClose}
          />
        )}
      </div>
    );
  }
};

export default Editor;