import React, {
  useState,
  useMemo,
  useRef,
  useCallback,
  useEffect,
} from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  Upload,
  Trash2,
  Type,
  MapPin,
  ShoppingCart,
  Image as ImageIcon,
  Paintbrush,
  AlertCircle,
  ChevronRight,
  ArrowLeft,
  Plus,
  X,
  Copy,
} from "lucide-react";
import Header from "../components/Header";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ScrollArea } from "../components/ui/scroll-area";
import { Select } from "../components/ui/select";
import { useToast } from "../context/ToastContext";
import { useCart } from "../context/CartContext";
import { apiService } from "../services/api";
import choppingBoardImg from "../assets/chopping-board.png";
import knifeHandleImg from "../assets/knife-handle.png";
import mugLidImg from "../assets/wooden-muglid.png";

// ---------------------------------------------------------------------------
// Image map
// ---------------------------------------------------------------------------

const PRODUCT_IMAGES: Record<string, string> = {
  "chopping-board": choppingBoardImg,
  "knife-handle": knifeHandleImg,
  "mug-lid": mugLidImg,
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type DesignPosition = "lower-left" | "lower-right" | "center";
type WoodProductType = "chopping-board" | "knife-handle" | "mug-lid";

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

interface PositionConfig {
  id: DesignPosition;
  label: string;
  description: string;
  svgX: number;
  svgY: number;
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

interface DesignLayer {
  id: string;
  text: string;
  font: string;
  designPosition: DesignPosition;
  hasOwnDesign: boolean;
  designImageFile: File | null;
  designImagePreview: string | null;
  designImageTransform: ImageTransform | null;
  premadeFont: string;
}

interface DesignTab {
  id: string;
  label: string;
  productType: WoodProductType;
  layers: DesignLayer[];
  activeLayerIndex: number;
}

const createNewLayer = (position: DesignPosition = "center"): DesignLayer => ({
  id: crypto.randomUUID(),
  text: "",
  font: "Inter",
  designPosition: position,
  hasOwnDesign: false,
  designImageFile: null,
  designImagePreview: null,
  designImageTransform: null,
  premadeFont: "Inter",
});

const createNewTab = (
  label = "Design",
  productType: WoodProductType = "chopping-board",
): DesignTab => ({
  id: crypto.randomUUID(),
  label,
  productType,
  layers: [createNewLayer()],
  activeLayerIndex: 0,
});

const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read design image"));
    reader.readAsDataURL(file);
  });

const getDefaultTransform = (
  productType: WoodProductType,
  position: DesignPosition,
): ImageTransform => {
  const config = PRODUCT_SHAPES[productType];
  const pos =
    config.positions.find((p) => p.id === position) ?? config.positions[0];
  const sizes: Record<WoodProductType, { w: number; h: number }> = {
    "chopping-board": { w: 160, h: 120 },
    "knife-handle": { w: 90, h: 90 },
    "mug-lid": { w: 130, h: 130 },
  };
  const s = sizes[productType];
  return { x: pos.svgX, y: pos.svgY, width: s.w, height: s.h, rotation: 0 };
};

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const FONT_OPTIONS = [
  { label: "Inter", value: "Inter" },
  { label: "Manrope", value: "Manrope" },
  { label: "Space Grotesk", value: "Space Grotesk" },
  { label: "Playfair Display", value: "Playfair Display" },
  { label: "DM Sans", value: "DM Sans" },
  { label: "Georgia", value: "Georgia" },
  { label: "Courier New", value: "Courier New" },
];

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
      },
      {
        id: "lower-right",
        label: "Lower Right",
        description: "Bottom-right area",
        svgX: 550,
        svgY: 480,
      },
      {
        id: "center",
        label: "Center",
        description: "Center of the board",
        svgX: 400,
        svgY: 350,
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
        label: "Lower Handle",
        description: "Bottom of the handle",
        svgX: 380,
        svgY: 570,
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
  layers: DesignLayer[];
  activeLayerIndex: number;
  hideZoneBorders?: boolean;
  onImageTransformChange?: (t: ImageTransform) => void;
  onLayerSelect?: (index: number) => void;
}

const WoodProductPreview: React.FC<WoodProductPreviewProps> = ({
  productType,
  layers,
  activeLayerIndex,
  hideZoneBorders = false,
  onImageTransformChange,
  onLayerSelect,
}) => {
  const config = PRODUCT_SHAPES[productType];

  // Derive active-layer values for drag / zone display
  const activeLayer = layers[activeLayerIndex] ?? layers[0];
  const designPosition = activeLayer?.designPosition ?? "center";
  const hasOwnDesign = activeLayer?.hasOwnDesign ?? false;
  const designImageUrl = activeLayer?.designImagePreview ?? null;
  const imageTransform = activeLayer?.designImageTransform ?? null;

  const activePos = config.positions.find((p) => p.id === designPosition);
  const svgRef = useRef<SVGSVGElement>(null);

  // --- Interactive drag / resize / rotate state ---
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [liveTransform, setLiveTransform] = useState<ImageTransform | null>(
    null,
  );
  const latestTransformRef = useRef<ImageTransform | null>(null);

  const currentTransform = liveTransform ?? imageTransform ?? null;

  const toSVGCoords = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const svgPt = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: svgPt.x, y: svgPt.y };
  }, []);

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
        return { x: 10, y: 0, width: 780, height: 640 };
      case "knife-handle":
        return { x: 200, y: -30, width: 400, height: 720 };
      case "mug-lid":
        return { x: 150, y: 30, width: 500, height: 600 };
    }
  };

  const imgLayout = getImageLayout();

  const renderShape = () => {
    return (
      <g filter="url(#product-shadow)">
        <image
          href={PRODUCT_IMAGES[productType]}
          x={imgLayout.x}
          y={imgLayout.y}
          width={imgLayout.width}
          height={imgLayout.height}
          preserveAspectRatio="xMidYMid meet"
        />
      </g>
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
    if (!currentTransform || !hasOwnDesign || !designImageUrl) return null;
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
      </g>
    );
  };

  return (
    <div className="rounded-2xl border border-border bg-white dark:bg-card/60 shadow-lg overflow-hidden">
      <svg
        ref={svgRef}
        viewBox="0 0 800 660"
        className="w-full"
        style={{ display: "block" }}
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
          <clipPath id="board-clip">{renderClipPath()}</clipPath>
        </defs>

        <rect width="800" height="660" fill="transparent" />

        {renderShape()}

        {/* Design zones clipped to shape — hidden when image uploaded */}
        {!hideZoneBorders && (
          <g clipPath="url(#board-clip)">
            {config.positions.map((pos) => {
              const isActive = designPosition === pos.id;
              const zoneW =
                productType === "knife-handle"
                  ? 120
                  : productType === "mug-lid"
                    ? 160
                    : 180;
              const zoneH =
                productType === "knife-handle"
                  ? 60
                  : productType === "mug-lid"
                    ? 70
                    : 80;
              const x0 = pos.svgX - zoneW / 2;
              const y0 = pos.svgY - zoneH / 2;
              const x1 = pos.svgX + zoneW / 2;
              const y1 = pos.svgY + zoneH / 2;
              const arm = 14; // corner bracket arm length
              return (
                <g key={pos.id}>
                  {isActive ? (
                    // Active zone: subtle fill + clean corner brackets
                    <>
                      <rect
                        x={x0}
                        y={y0}
                        width={zoneW}
                        height={zoneH}
                        rx="8"
                        fill="rgba(255,255,255,0.08)"
                        stroke="none"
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
                          stroke="rgba(255,255,255,0.9)"
                          strokeWidth="2"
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
                        fill="rgba(255,255,255,0.03)"
                        stroke="rgba(255,255,255,0.45)"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={pos.svgX}
                        y={pos.svgY + 4}
                        textAnchor="middle"
                        fontSize="10"
                        fill="rgba(255,255,255,0.65)"
                        fontFamily="Inter, sans-serif"
                        fontWeight="400"
                      >
                        {pos.label}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </g>
        )}

        {/* All design images — clipped to product shape, rendered bottom to top */}
        <g clipPath="url(#board-clip)">
          {layers.map((layer, idx) => {
            const layerPos = config.positions.find(
              (p) => p.id === layer.designPosition,
            );
            if (!layerPos || !layer.hasOwnDesign || !layer.designImagePreview)
              return null;
            const isActive = idx === activeLayerIndex;
            const t = isActive
              ? (liveTransform ?? layer.designImageTransform)
              : layer.designImageTransform;
            if (!t) return null;
            const hw = t.width / 2;
            const hh = t.height / 2;
            return (
              <g
                key={layer.id}
                transform={`translate(${t.x},${t.y}) rotate(${t.rotation})`}
                style={!isActive ? { cursor: "pointer" } : undefined}
                onClick={
                  !isActive
                    ? (e) => {
                        e.stopPropagation();
                        onLayerSelect?.(idx);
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
                  style={{ opacity: isActive ? 1 : 0.85 }}
                />
                {/* Hover / selection ring for non-active layers */}
                {!isActive && (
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
                {/* Layer index badge for non-active layers */}
                {!isActive && (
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
            );
          })}
        </g>

        {/* Transform handles — above all layers, not clipped */}
        {renderTransformOverlay()}

        {/* Text for all layers */}
        {layers.map((layer, idx) => {
          const layerPos = config.positions.find(
            (p) => p.id === layer.designPosition,
          );
          if (!layerPos || !layer.text) return null;
          const t =
            idx === activeLayerIndex
              ? (liveTransform ?? layer.designImageTransform)
              : layer.designImageTransform;
          const hasImage = layer.hasOwnDesign && layer.designImagePreview;
          return (
            <text
              key={layer.id}
              x={layerPos.svgX}
              y={
                layerPos.svgY +
                (hasImage && t
                  ? productType === "knife-handle"
                    ? 45
                    : productType === "mug-lid"
                      ? 35
                      : 30
                  : 5)
              }
              textAnchor="middle"
              fontSize={
                productType === "knife-handle"
                  ? 13
                  : productType === "mug-lid"
                    ? 15
                    : 16
              }
              fontFamily={layer.font}
              fill="#ffffff"
              fontWeight="600"
              stroke="rgba(0,0,0,0.25)"
              strokeWidth="0.4"
              paintOrder="stroke"
            >
              {layer.text.length > 24
                ? layer.text.slice(0, 24) + "\u2026"
                : layer.text}
            </text>
          );
        })}

        {/* Placeholder shown only when active layer has nothing */}
        {activePos &&
          !activeLayer?.text &&
          !(activeLayer?.hasOwnDesign && activeLayer?.designImagePreview) && (
            <g>
              <text
                x={activePos.svgX}
                y={activePos.svgY - 4}
                textAnchor="middle"
                fontSize="12"
                fill="rgba(255,255,255,0.9)"
                fontFamily="Inter, sans-serif"
                fontWeight="500"
              >
                {"Your design here"}
              </text>
              <text
                x={activePos.svgX}
                y={activePos.svgY + 11}
                textAnchor="middle"
                fontSize="9"
                fill="rgba(255,255,255,0.55)"
                fontFamily="Inter, sans-serif"
                fontWeight="400"
              >
                {"Add text or upload an image"}
              </text>
            </g>
          )}

        <text
          x="400"
          y="645"
          textAnchor="middle"
          fontSize="12"
          fill="#78716c"
          fontFamily="Inter, sans-serif"
        >
          {"Flat preview \u2022 " + config.label}
        </text>
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Design signature — used for quantity rule enforcement
// Image identity is approximated by name + size + lastModified so we avoid
// reading file bytes synchronously.
// ---------------------------------------------------------------------------

const computeDesignSignature = (tab: DesignTab): string => {
  const layerSigs = tab.layers.map((layer) => {
    const imagePart = layer.designImageFile
      ? `${layer.designImageFile.name}|${layer.designImageFile.size}|${layer.designImageFile.lastModified}`
      : "no-image";
    return [
      layer.text.trim(),
      layer.font,
      layer.designPosition,
      layer.hasOwnDesign ? "custom" : "premade",
      layer.premadeFont,
      imagePart,
    ].join("||");
  });
  return [tab.productType, ...layerSigs].join("@@");
};

// ---------------------------------------------------------------------------
// Editor Component
// ---------------------------------------------------------------------------

const Editor: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const productCategory = searchParams.get("category") ?? "";
  const productId = searchParams.get("productId") ?? null;
  const designId = searchParams.get("design") ?? null;
  const initialProductType = categoryToProductType(productCategory);

  // ---- Tab-based state ----
  const [tabs, setTabs] = useState<DesignTab[]>(() => [
    createNewTab("Design 1", initialProductType),
  ]);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const activeTab = tabs[activeTabIndex];
  const shapeConfig = PRODUCT_SHAPES[activeTab.productType];

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // ---- Quantity rules ----
  const { addToast } = useToast();
  const [quantity, setQuantity] = useState(1);

  const hasMixedDesigns = useMemo(() => {
    if (tabs.length <= 1) return false;
    const sigs = tabs.map(computeDesignSignature);
    return new Set(sigs).size > 1;
  }, [tabs]);

  const quantityLocked = hasMixedDesigns;

  // Derived — when locked, always 1; otherwise respect user's choice.
  const effectiveQuantity = quantityLocked ? 1 : quantity;

  // Show a toast the moment designs diverge and the user had qty > 1.
  const prevLockedRef = useRef(false);
  useEffect(() => {
    if (quantityLocked && !prevLockedRef.current && quantity > 1) {
      addToast(
        "Quantity reset to 1 — different personalized designs are limited to 1 per order.",
        "warning",
        4000,
      );
    }
    prevLockedRef.current = quantityLocked;
  }, [quantityLocked, addToast, quantity]);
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

  // Convenience: derived active layer
  const activeLayer: DesignLayer =
    activeTab.layers[activeTab.activeLayerIndex] ?? activeTab.layers[0];

  const updateActiveLayer = useCallback(
    (updates: Partial<DesignLayer>) => {
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const layerIdx = tab.activeLayerIndex;
          const newLayers = tab.layers.map((layer, li) =>
            li === layerIdx ? { ...layer, ...updates } : layer,
          );
          return { ...tab, layers: newLayers };
        }),
      );
    },
    [activeTabIndex],
  );

  const addTab = useCallback(() => {
    setTabs((prev) => {
      const newTab = createNewTab(`Design ${prev.length + 1}`);
      setActiveTabIndex(prev.length);
      return [...prev, newTab];
    });
  }, []);

  const duplicateTab = useCallback(() => {
    setTabs((prev) => {
      const current = prev[activeTabIndex];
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
        label: `Design ${prev.length + 1}`,
        layers: newLayers,
        activeLayerIndex: 0,
      };
      setActiveTabIndex(prev.length);
      return [...prev, newTab];
    });
  }, [activeTabIndex]);

  const removeTab = useCallback(
    (index: number) => {
      if (tabs.length <= 1) return;
      const tab = tabs[index];
      tab.layers.forEach((layer) => {
        if (layer.designImagePreview)
          URL.revokeObjectURL(layer.designImagePreview);
      });
      setTabs((prev) => prev.filter((_, i) => i !== index));
      setActiveTabIndex((prev) => {
        if (prev >= tabs.length - 1) return Math.max(0, tabs.length - 2);
        if (prev > index) return prev - 1;
        return prev;
      });
    },
    [tabs],
  );

  // ---- Layer management ----

  const addLayer = useCallback(() => {
    setTabs((prev) =>
      prev.map((tab, i) => {
        if (i !== activeTabIndex) return tab;
        // Restriction: only allow adding another layer if it shares the same design signature (same type)
        // We allow adding a blank layer — the user fills it in; mismatch is caught at save/checkout
        const pos =
          PRODUCT_SHAPES[tab.productType].positions[0]?.id ?? "center";
        const newLayer = createNewLayer(pos as DesignPosition);
        const newLayers = [...tab.layers, newLayer];
        return {
          ...tab,
          layers: newLayers,
          activeLayerIndex: newLayers.length - 1,
        };
      }),
    );
  }, [activeTabIndex]);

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

  // ---- /Layer management ----

  const isValid = useMemo(() => {
    // At least one layer in the active tab must have text or an image
    return activeTab.layers.some(
      (l) => l.text.trim().length > 0 || l.designImageFile !== null,
    );
  }, [activeTab.layers]);

  const handleImageUpload = useCallback(
    (file: File | null) => {
      if (!file) return;
      const url = URL.createObjectURL(file);
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          const layerIdx = tab.activeLayerIndex;
          const newLayers = tab.layers.map((layer, li) => {
            if (li !== layerIdx) return layer;
            if (layer.designImagePreview)
              URL.revokeObjectURL(layer.designImagePreview);
            return {
              ...layer,
              designImageFile: file,
              designImagePreview: url,
              designImageTransform: getDefaultTransform(
                tab.productType,
                layer.designPosition,
              ),
            };
          });
          return { ...tab, layers: newLayers };
        }),
      );
    },
    [activeTabIndex],
  );

  const handleRemoveImage = useCallback(() => {
    setTabs((prev) =>
      prev.map((tab, i) => {
        if (i !== activeTabIndex) return tab;
        const layerIdx = tab.activeLayerIndex;
        const newLayers = tab.layers.map((layer, li) => {
          if (li !== layerIdx) return layer;
          if (layer.designImagePreview)
            URL.revokeObjectURL(layer.designImagePreview);
          return {
            ...layer,
            designImageFile: null,
            designImagePreview: null,
            designImageTransform: null,
          };
        });
        return { ...tab, layers: newLayers };
      }),
    );
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [activeTabIndex]);

  const handleImageTransformChange = useCallback(
    (transform: ImageTransform) => {
      updateActiveLayer({ designImageTransform: transform });
    },
    [updateActiveLayer],
  );

  const handleToggleOwnDesign = useCallback(
    (enabled: boolean) => {
      if (!enabled) {
        setTabs((prev) =>
          prev.map((tab, i) => {
            if (i !== activeTabIndex) return tab;
            const layerIdx = tab.activeLayerIndex;
            const newLayers = tab.layers.map((layer, li) => {
              if (li !== layerIdx) return layer;
              if (layer.designImagePreview)
                URL.revokeObjectURL(layer.designImagePreview);
              return {
                ...layer,
                hasOwnDesign: false,
                designImageFile: null,
                designImagePreview: null,
                designImageTransform: null,
              };
            });
            return { ...tab, layers: newLayers };
          }),
        );
        if (fileInputRef.current) fileInputRef.current.value = "";
      } else {
        updateActiveLayer({ hasOwnDesign: true });
      }
    },
    [activeTabIndex, updateActiveLayer],
  );
  const { addToCart } = useCart();

  // Design saving state
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [designName, setDesignName] = useState("");
  const [isSavingDesign, setIsSavingDesign] = useState(false);
  const [isLoadingDesign, setIsLoadingDesign] = useState(false);

  useEffect(() => {
    const loadDesign = async () => {
      if (!designId) return;

      setIsLoadingDesign(true);
      try {
        const savedDesign = await apiService.designs.get(designId);
        setDesignName(savedDesign.name || "");

        const payload = savedDesign.design_payload as {
          tabs?: Array<{
            productType?: WoodProductType;
            layers?: Array<{
              text?: string;
              font?: string;
              designPosition?: DesignPosition;
              designImage?: string | null;
              hasOwnDesign?: boolean;
              premadeFont?: string;
              imageTransform?: ImageTransform | null;
            }>;
          }>;
        };

        if (payload?.tabs && Array.isArray(payload.tabs) && payload.tabs.length > 0) {
          const hydratedTabs: DesignTab[] = payload.tabs.map((tab, index) => ({
            id: crypto.randomUUID(),
            label: `Design ${index + 1}`,
            productType: tab.productType ?? "chopping-board",
            activeLayerIndex: 0,
            layers:
              tab.layers?.map((layer) => ({
                id: crypto.randomUUID(),
                text: layer.text ?? "",
                font: layer.font ?? "Inter",
                designPosition: layer.designPosition ?? "center",
                hasOwnDesign: layer.hasOwnDesign ?? false,
                designImageFile: null,
                designImagePreview: layer.designImage ?? null,
                designImageTransform: layer.imageTransform ?? null,
                premadeFont: layer.premadeFont ?? "Inter",
              })) ?? [createNewLayer()],
          }));
          setTabs(hydratedTabs);
          setActiveTabIndex(0);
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
  const handleSaveDesign = useCallback(async () => {
    if (!designName.trim()) {
      addToast("Please enter a design name", "error");
      return;
    }

    setIsSavingDesign(true);
    try {
      // Convert first layer with image to preview
      const allDesigns = await Promise.all(
        tabs.map(async (tab) => ({
          productType: tab.productType,
          layers: await Promise.all(
            tab.layers.map(async (layer) => ({
              text: layer.text,
              font: layer.font,
              designPosition: layer.designPosition,
              designImage:
                layer.designImageFile && layer.hasOwnDesign
                  ? await fileToDataUrl(layer.designImageFile)
                  : null,
              hasOwnDesign: layer.hasOwnDesign,
              premadeFont: layer.premadeFont,
              imageTransform: layer.designImageTransform,
            })),
          ),
        })),
      );

      const firstLayerWithImage = allDesigns
        .flatMap((tab) => tab.layers)
        .find((layer) => typeof layer.designImage === "string");

      // Save to backend
      await apiService.designs.create({
        name: designName.trim(),
        description: "",
        product_type: activeTab.productType,
        design_payload: {
          source: "editor",
          tabs: allDesigns,
          createdAt: new Date().toISOString(),
        },
        preview_url: (firstLayerWithImage?.designImage as string | undefined) || "",
        thumbnail_url: (firstLayerWithImage?.designImage as string | undefined) || "",
        is_draft: true,
      });

      addToast(`Design "${designName}" saved successfully!`, "success");
      setShowSaveDialog(false);
      setDesignName("");
      
      // Optionally navigate to dashboard
      // navigate("/dashboard?tab=designs");
    } catch (error) {
      console.error("Failed to save design:", error);
      addToast("Failed to save design. Please try again.", "error");
    } finally {
      setIsSavingDesign(false);
    }
  }, [designName, tabs, activeTab.productType, addToast]);
  const handleSave = useCallback(async () => {
    if (!isValid) return;
    let resolvedProductId: number | null = null;
    if (productId) {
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
        const candidateProducts = await apiService.getProducts({ page_size: 100 });
        const preferredCategory =
          productCategory ||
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
          const productCategoryKey = normalizeCategoryKey(p.category);
          return (
            productCategoryKey === preferredCategoryKey ||
            (preferredCategoryKey &&
              productCategoryKey.includes(preferredCategoryKey)) ||
            (preferredCategoryKey &&
              preferredCategoryKey.includes(productCategoryKey))
          );
        });
        const fallbackProduct =
          matchingProducts.find((p) => p.isPersonalized) || matchingProducts[0];

        if (!fallbackProduct) {
          addToast(
            `No ${preferredCategory} product exists in the database yet. Please create one first.`,
            "error",
          );
          return;
        }

        resolvedProductId = Number(fallbackProduct.id);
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
            designPosition: layer.designPosition,
            designImage:
              layer.designImageFile && layer.hasOwnDesign
                ? await fileToDataUrl(layer.designImageFile)
                : null,
            hasOwnDesign: layer.hasOwnDesign,
            premadeFont: layer.premadeFont,
            imageTransform: layer.designImageTransform,
          })),
        ),
        productId,
        productCategory,
      })),
    );

    try {
      const product = await apiService.getProductById(resolvedProductId);
      const firstLayerWithImage = allDesigns
        .flatMap((tab) => tab.layers)
        .find((layer) => typeof layer.designImage === "string");

      await addToCart({
        id: `custom-${Date.now()}`,
        productId: resolvedProductId,
        name: `${product.name} (Custom Design)`,
        price: product.price,
        quantity: effectiveQuantity,
        image: (firstLayerWithImage?.designImage as string | undefined) || product.image,
        isPersonalized: true,
        designName: `${product.name} Custom`,
        designPreviewUrl:
          (firstLayerWithImage?.designImage as string | undefined) || "",
        designPayload: {
          source: "editor",
          productId: resolvedProductId,
          productSlug: searchParams.get("productSlug") || product.slug || "",
          productCategory,
          designs: allDesigns,
        },
      });

      addToast("Custom design added to cart", "success");
      navigate("/cart?customized=true");
    } catch (error) {
      console.error("Failed to save custom design to cart:", error);
      addToast("Failed to add custom design to cart", "error");
    }
  }, [
    isValid,
    productId,
    productCategory,
    tabs,
    effectiveQuantity,
    addToCart,
    addToast,
    navigate,
    searchParams,
  ]);

  const openSaveDialog = useCallback(() => {
    if (!isValid) {
      addToast("Add text or upload a design before saving.", "warning");
      return;
    }
    if (!designName.trim()) {
      setDesignName(`${shapeConfig.label} Design`);
    }
    setShowSaveDialog(true);
  }, [isValid, designName, shapeConfig.label, addToast]);

  return (
    <div className="flex h-screen flex-col bg-background text-foreground overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0">
        {/* LEFT SIDEBAR */}
        <aside className="w-[320px] flex-shrink-0 border-r border-border bg-white dark:bg-card/70 flex flex-col">
          {/* Header */}
          <div className="px-4 pt-4 pb-3 border-b border-border">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors group mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
              Back to product
            </button>
            <h2 className="text-sm font-bold text-foreground">
              Customize {shapeConfig.label}
            </h2>
          </div>

          {/* Tab Bar */}
          <div className="px-3 pt-2 pb-0 border-b border-border">
            <div className="flex items-center gap-1 overflow-x-auto">
              {tabs.map((tab, index) => (
                <div
                  key={tab.id}
                  className={[
                    "group relative flex items-center gap-1.5 px-3 py-1.5 rounded-t-lg text-xs font-medium cursor-pointer transition-all shrink-0 border border-b-0",
                    index === activeTabIndex
                      ? "bg-white dark:bg-card/70 border-border text-foreground -mb-px z-10"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:bg-zinc-50 dark:hover:bg-zinc-800/50",
                  ].join(" ")}
                  onClick={() => setActiveTabIndex(index)}
                >
                  <span>{tab.label}</span>
                  {tabs.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeTab(index);
                      }}
                      className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-red-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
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

          {/* Scrollable content */}
          <ScrollArea className="flex-1">
            <div className="p-4 space-y-5">
              {/* Product Type */}
              <Section
                icon={<Paintbrush className="h-3.5 w-3.5" />}
                title="Product"
              >
                <div className="flex gap-2">
                  {(Object.keys(PRODUCT_SHAPES) as WoodProductType[]).map(
                    (key) => {
                      const shape = PRODUCT_SHAPES[key];
                      const isSelected = activeTab.productType === shape.id;
                      return (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() =>
                            updateActiveTab({ productType: shape.id })
                          }
                          className={[
                            "flex-1 rounded-lg border py-2 px-3 text-center text-xs font-medium transition-all",
                            isSelected
                              ? "border-zinc-900 dark:border-white bg-zinc-900 dark:bg-white text-white dark:text-zinc-900"
                              : "border-border text-muted-foreground hover:border-zinc-400 hover:text-foreground",
                          ].join(" ")}
                        >
                          {shape.label}
                        </button>
                      );
                    },
                  )}
                </div>
              </Section>

              {/* ---- Layer sub-bar ---- */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Copy className="h-3.5 w-3.5" />
                    Design Layers
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      // Warn if existing layers have content (so user knows they'll overlay)
                      const hasContent = activeTab.layers.some(
                        (l) => l.text.trim() || l.designImagePreview,
                      );
                      if (hasContent) {
                        addToast(
                          "New layer will overlay on the same product. For a completely different design, use a new tab instead.",
                          "info",
                          4000,
                        );
                      }
                      addLayer();
                    }}
                    className="flex items-center gap-1 text-[11px] font-medium text-violet-600 dark:text-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors"
                  >
                    <Plus className="h-3 w-3" />
                    Add Layer
                  </button>
                </div>

                {/* Layer pills */}
                <div className="flex flex-wrap gap-1.5">
                  {activeTab.layers.map((layer, li) => {
                    const isActiveLayer = li === activeTab.activeLayerIndex;
                    return (
                      <div
                        key={layer.id}
                        className={[
                          "group flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer border transition-all",
                          isActiveLayer
                            ? "bg-violet-600 border-violet-600 text-white"
                            : "border-border text-muted-foreground hover:border-violet-400 hover:text-foreground",
                        ].join(" ")}
                        onClick={() =>
                          updateActiveTab({ activeLayerIndex: li })
                        }
                      >
                        <span>Layer {li + 1}</span>
                        {(layer.text || layer.designImagePreview) && (
                          <span
                            className={
                              isActiveLayer
                                ? "text-violet-200"
                                : "text-violet-500"
                            }
                          >
                            •
                          </span>
                        )}
                        {activeTab.layers.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeLayer(li);
                            }}
                            className="opacity-0 group-hover:opacity-100 transition-opacity ml-0.5 hover:text-red-400"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {activeTab.layers.length > 1 && (
                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    <strong>{activeTab.layers.length} layers</strong> overlay on
                    the product simultaneously. Use a new tab for a completely
                    different design.
                  </p>
                )}
              </div>
              {/* ---- /Layer sub-bar ---- */}

              {/* Custom Text */}
              <Section
                icon={<Type className="h-3.5 w-3.5" />}
                title="Engraving Text"
              >
                <div className="space-y-2.5">
                  <Input
                    type="text"
                    placeholder="Enter text to engrave..."
                    value={activeLayer.text}
                    onChange={(e) =>
                      updateActiveLayer({ text: e.target.value })
                    }
                    className="w-full text-sm"
                  />
                  <Select
                    aria-label="Custom text font"
                    value={activeLayer.font}
                    onChange={(e) =>
                      updateActiveLayer({ font: e.target.value })
                    }
                    options={FONT_OPTIONS}
                    className="w-full"
                  />
                  {activeLayer.text.trim() && (
                    <div className="rounded-lg bg-zinc-50 dark:bg-zinc-800/40 px-3 py-2.5 text-center">
                      <p
                        className="text-sm truncate text-foreground"
                        style={{ fontFamily: activeLayer.font }}
                      >
                        {activeLayer.text}
                      </p>
                    </div>
                  )}
                </div>
              </Section>

              {/* Design Position */}
              <Section
                icon={<MapPin className="h-3.5 w-3.5" />}
                title="Placement"
              >
                <div className="flex gap-1.5">
                  {shapeConfig.positions.map((pos) => {
                    const isSelected = activeLayer.designPosition === pos.id;
                    return (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => {
                          const updates: Partial<DesignLayer> = {
                            designPosition: pos.id,
                          };
                          if (activeLayer.designImageTransform) {
                            updates.designImageTransform = {
                              ...activeLayer.designImageTransform,
                              x: pos.svgX,
                              y: pos.svgY,
                            };
                          }
                          updateActiveLayer(updates);
                        }}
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
              </Section>

              {/* Design Source */}
              <Section
                icon={<ImageIcon className="h-3.5 w-3.5" />}
                title="Upload Design"
              >
                <div className="space-y-3">
                  <div className="flex rounded-lg bg-zinc-100 dark:bg-zinc-800/50 p-0.5">
                    <button
                      type="button"
                      onClick={() => handleToggleOwnDesign(false)}
                      className={[
                        "flex-1 rounded-md py-1.5 text-xs font-medium transition-all",
                        !activeLayer.hasOwnDesign
                          ? "bg-white dark:bg-zinc-700 text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      ].join(" ")}
                    >
                      Pre-made
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleOwnDesign(true)}
                      className={[
                        "flex-1 rounded-md py-1.5 text-xs font-medium transition-all",
                        activeLayer.hasOwnDesign
                          ? "bg-white dark:bg-zinc-700 text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      ].join(" ")}
                    >
                      Custom Image
                    </button>
                  </div>

                  {activeLayer.hasOwnDesign && (
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/svg+xml"
                        className="hidden"
                        onChange={(e) =>
                          handleImageUpload(e.target.files?.[0] ?? null)
                        }
                      />
                      {activeLayer.designImagePreview ? (
                        <div className="space-y-2">
                          <div className="relative rounded-lg overflow-hidden border border-border">
                            <img
                              src={activeLayer.designImagePreview}
                              alt="Uploaded design"
                              className="w-full h-28 object-contain bg-zinc-50 dark:bg-muted/30"
                            />
                            <div className="absolute top-1.5 right-1.5 flex gap-1">
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-6 px-2 rounded text-[11px]"
                                onClick={() => fileInputRef.current?.click()}
                              >
                                Replace
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-6 w-6 p-0 rounded text-red-500"
                                onClick={handleRemoveImage}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                          <p className="text-[10px] text-muted-foreground text-center">
                            Placed at{" "}
                            <strong>
                              {
                                shapeConfig.positions.find(
                                  (p) => p.id === activeLayer.designPosition,
                                )?.label
                              }
                            </strong>
                          </p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-600 bg-zinc-50/50 dark:bg-zinc-800/20 py-4 transition-all hover:border-zinc-400"
                        >
                          <Upload className="h-5 w-5 text-zinc-400" />
                          <span className="text-xs font-medium text-foreground">
                            Upload image
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            PNG, JPG, SVG
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  {!activeLayer.hasOwnDesign && (
                    <p className="text-[11px] text-muted-foreground">
                      Using the default pre-made design.
                    </p>
                  )}
                </div>
              </Section>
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
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  className="h-7 w-7 rounded-md border border-border flex items-center justify-center text-sm font-semibold transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  −
                </button>
                <span className="w-6 text-center text-sm font-semibold tabular-nums">
                  {effectiveQuantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  disabled={quantityLocked}
                  className="h-7 w-7 rounded-md border border-border flex items-center justify-center text-sm font-semibold transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  +
                </button>
              </div>
            </div>
            {quantityLocked && (
              <p className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 pb-1">
                <AlertCircle className="h-3 w-3 flex-shrink-0" />
                Different personalized designs are limited to 1 quantity per
                order.
              </p>
            )}
            <Button
              onClick={openSaveDialog}
              disabled={!isValid || isLoadingDesign}
              variant="outline"
              className="w-full h-10 rounded-lg text-sm font-semibold"
            >
              Save to My Designs
            </Button>
            <Button
              onClick={handleSave}
              disabled={!isValid || isLoadingDesign}
              className="w-full h-10 rounded-lg bg-zinc-900 dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed gap-2"
            >
              <ShoppingCart className="h-4 w-4" />
              Continue to Checkout
              <ChevronRight className="h-4 w-4" />
            </Button>
            {!isValid && (
              <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                <AlertCircle className="h-3 w-3 flex-shrink-0" />
                Add text or upload a design to proceed
              </p>
            )}
          </div>
        </aside>

        {/* MAIN CONTENT - Product Preview */}
        <section className="flex flex-1 flex-col min-w-0 bg-zinc-50 dark:bg-zinc-900/30">
          <main className="flex flex-1 items-center justify-center p-8 overflow-auto">
            <div className="w-full max-w-2xl">
              <WoodProductPreview
                productType={activeTab.productType}
                layers={activeTab.layers}
                activeLayerIndex={activeTab.activeLayerIndex}
                hideZoneBorders={activeTab.layers.some(
                  (l) => l.hasOwnDesign && !!l.designImagePreview,
                )}
                onImageTransformChange={handleImageTransformChange}
                onLayerSelect={(idx) =>
                  updateActiveTab({ activeLayerIndex: idx })
                }
              />
            </div>
          </main>
        </section>
      </div>

      {showSaveDialog && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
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
              <Button onClick={handleSaveDesign} disabled={isSavingDesign}>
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
