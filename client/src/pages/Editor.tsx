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

interface CustomizationPayload {
  text: string;
  font: string;
  designPosition: DesignPosition;
  designImage: File | string | null;
  hasOwnDesign: boolean;
  premadeFont: string;
  productId: string | null;
  productCategory: string;
  productType: WoodProductType;
}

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

interface DesignTab {
  id: string;
  label: string;
  text: string;
  font: string;
  designPosition: DesignPosition;
  hasOwnDesign: boolean;
  designImageFile: File | null;
  designImagePreview: string | null;
  designImageTransform: ImageTransform | null;
  premadeFont: string;
  productType: WoodProductType;
}

const createNewTab = (label = "Design"): DesignTab => ({
  id: crypto.randomUUID(),
  label,
  text: "",
  font: "Inter",
  designPosition: "center",
  hasOwnDesign: false,
  designImageFile: null,
  designImagePreview: null,
  designImageTransform: null,
  premadeFont: "Inter",
  productType: "chopping-board",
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
  designPosition: DesignPosition;
  customText: string;
  customFont: string;
  designImageUrl: string | null;
  hasOwnDesign: boolean;
  productType: WoodProductType;
  hideZoneBorders?: boolean;
  imageTransform?: ImageTransform | null;
  onImageTransformChange?: (t: ImageTransform) => void;
}

const WoodProductPreview: React.FC<WoodProductPreviewProps> = ({
  designPosition,
  customText,
  customFont,
  designImageUrl,
  hasOwnDesign,
  productType,
  hideZoneBorders = false,
  imageTransform,
  onImageTransformChange,
}) => {
  const config = PRODUCT_SHAPES[productType];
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
          fill="none"
          stroke="#8B5CF6"
          strokeWidth="1.5"
          strokeDasharray="7 5"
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
              return (
                <g key={pos.id}>
                  <rect
                    x={pos.svgX - zoneW / 2}
                    y={pos.svgY - zoneH / 2}
                    width={zoneW}
                    height={zoneH}
                    rx="6"
                    fill={
                      isActive
                        ? "rgba(255,255,255,0.15)"
                        : "rgba(255,255,255,0.06)"
                    }
                    stroke={isActive ? "#ffffff" : "rgba(255,255,255,0.7)"}
                    strokeWidth={isActive ? "2" : "1"}
                    strokeDasharray={isActive ? "none" : "4 3"}
                    opacity={isActive ? 1 : 0.5}
                  />
                  {!isActive && (
                    <text
                      x={pos.svgX}
                      y={pos.svgY + 4}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#ffffff"
                      fontFamily="Inter, sans-serif"
                      opacity="0.85"
                      fontWeight="500"
                    >
                      {pos.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        )}

        {/* Design image — clipped to product shape */}
        {activePos && hasOwnDesign && designImageUrl && currentTransform && (
          <g clipPath="url(#board-clip)">
            <g
              transform={`translate(${currentTransform.x},${currentTransform.y}) rotate(${currentTransform.rotation})`}
            >
              <image
                href={designImageUrl}
                x={-currentTransform.width / 2}
                y={-currentTransform.height / 2}
                width={currentTransform.width}
                height={currentTransform.height}
                preserveAspectRatio="xMidYMid meet"
              />
            </g>
          </g>
        )}

        {/* Transform handles — above all layers, not clipped */}
        {renderTransformOverlay()}

        {activePos && (
          <g>
            {customText && (
              <text
                x={activePos.svgX}
                y={
                  activePos.svgY +
                  (hasOwnDesign && designImageUrl && currentTransform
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
                fontFamily={customFont}
                fill="#ffffff"
                fontWeight="600"
                stroke="rgba(0,0,0,0.25)"
                strokeWidth="0.4"
                paintOrder="stroke"
              >
                {customText.length > 24
                  ? customText.slice(0, 24) + "\u2026"
                  : customText}
              </text>
            )}

            {!customText && !(hasOwnDesign && designImageUrl) && (
              <g>
                <rect
                  x={activePos.svgX - 55}
                  y={activePos.svgY - 15}
                  width="110"
                  height="32"
                  rx="6"
                  fill="#ffffff"
                  opacity="0.35"
                />
                <text
                  x={activePos.svgX}
                  y={activePos.svgY + 2}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#ffffff"
                  fontFamily="Inter, sans-serif"
                  fontWeight="500"
                >
                  {"Your design here"}
                </text>
                <text
                  x={activePos.svgX}
                  y={activePos.svgY + 14}
                  textAnchor="middle"
                  fontSize="8"
                  fill="rgba(255,255,255,0.8)"
                  fontFamily="Inter, sans-serif"
                  opacity="0.7"
                >
                  {"Add text or upload an image"}
                </text>
              </g>
            )}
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
// Editor Component
// ---------------------------------------------------------------------------

const Editor: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const productCategory = searchParams.get("category") ?? "";
  const productId = searchParams.get("productId") ?? null;

  // ---- Tab-based state ----
  const [tabs, setTabs] = useState<DesignTab[]>(() => [
    createNewTab("Design 1"),
  ]);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const activeTab = tabs[activeTabIndex];
  const shapeConfig = PRODUCT_SHAPES[activeTab.productType];

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const updateActiveTab = useCallback(
    (updates: Partial<DesignTab>) => {
      setTabs((prev) =>
        prev.map((tab, i) =>
          i === activeTabIndex ? { ...tab, ...updates } : tab,
        ),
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
      let newPreview = current.designImagePreview;
      if (current.designImageFile) {
        newPreview = URL.createObjectURL(current.designImageFile);
      }
      const newTab: DesignTab = {
        ...current,
        id: crypto.randomUUID(),
        label: `Design ${prev.length + 1}`,
        designImagePreview: newPreview,
      };
      setActiveTabIndex(prev.length);
      return [...prev, newTab];
    });
  }, [activeTabIndex]);

  const removeTab = useCallback(
    (index: number) => {
      if (tabs.length <= 1) return;
      const tab = tabs[index];
      if (tab.designImagePreview) URL.revokeObjectURL(tab.designImagePreview);
      setTabs((prev) => prev.filter((_, i) => i !== index));
      setActiveTabIndex((prev) => {
        if (prev >= tabs.length - 1) return Math.max(0, tabs.length - 2);
        if (prev > index) return prev - 1;
        return prev;
      });
    },
    [tabs],
  );

  const isValid = useMemo(() => {
    const hasText = activeTab.text.trim().length > 0;
    const hasImage = activeTab.designImageFile !== null;
    return hasText || hasImage;
  }, [activeTab.text, activeTab.designImageFile]);

  const handleImageUpload = useCallback(
    (file: File | null) => {
      if (!file) return;
      const url = URL.createObjectURL(file);
      setTabs((prev) =>
        prev.map((tab, i) => {
          if (i !== activeTabIndex) return tab;
          if (tab.designImagePreview)
            URL.revokeObjectURL(tab.designImagePreview);
          return {
            ...tab,
            designImageFile: file,
            designImagePreview: url,
            designImageTransform: getDefaultTransform(
              tab.productType,
              tab.designPosition,
            ),
          };
        }),
      );
    },
    [activeTabIndex],
  );

  const handleRemoveImage = useCallback(() => {
    setTabs((prev) =>
      prev.map((tab, i) => {
        if (i !== activeTabIndex) return tab;
        if (tab.designImagePreview) URL.revokeObjectURL(tab.designImagePreview);
        return {
          ...tab,
          designImageFile: null,
          designImagePreview: null,
          designImageTransform: null,
        };
      }),
    );
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [activeTabIndex]);

  const handleImageTransformChange = useCallback(
    (transform: ImageTransform) => {
      updateActiveTab({ designImageTransform: transform });
    },
    [updateActiveTab],
  );

  const handleToggleOwnDesign = useCallback(
    (enabled: boolean) => {
      if (!enabled) {
        setTabs((prev) =>
          prev.map((tab, i) => {
            if (i !== activeTabIndex) return tab;
            if (tab.designImagePreview)
              URL.revokeObjectURL(tab.designImagePreview);
            return {
              ...tab,
              hasOwnDesign: false,
              designImageFile: null,
              designImagePreview: null,
              designImageTransform: null,
            };
          }),
        );
        if (fileInputRef.current) fileInputRef.current.value = "";
      } else {
        updateActiveTab({ hasOwnDesign: true });
      }
    },
    [activeTabIndex, updateActiveTab],
  );

  const handleSave = useCallback(() => {
    if (!isValid) return;
    const allDesigns = tabs.map((tab) => ({
      text: tab.text,
      font: tab.font,
      designPosition: tab.designPosition,
      designImage: tab.designImageFile ? "pending-upload" : null,
      hasOwnDesign: tab.hasOwnDesign,
      premadeFont: tab.premadeFont,
      productId,
      productCategory,
      productType: tab.productType,
    }));
    sessionStorage.setItem("customizationData", JSON.stringify(allDesigns));
    navigate("/cart?customized=true");
  }, [isValid, tabs, productId, productCategory, navigate]);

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

              {/* Custom Text */}
              <Section
                icon={<Type className="h-3.5 w-3.5" />}
                title="Engraving Text"
              >
                <div className="space-y-2.5">
                  <Input
                    type="text"
                    placeholder="Enter text to engrave..."
                    value={activeTab.text}
                    onChange={(e) => updateActiveTab({ text: e.target.value })}
                    className="w-full text-sm"
                  />
                  <Select
                    aria-label="Custom text font"
                    value={activeTab.font}
                    onChange={(e) => updateActiveTab({ font: e.target.value })}
                    options={FONT_OPTIONS}
                    className="w-full"
                  />
                  {activeTab.text.trim() && (
                    <div className="rounded-lg bg-zinc-50 dark:bg-zinc-800/40 px-3 py-2.5 text-center">
                      <p
                        className="text-sm truncate text-foreground"
                        style={{ fontFamily: activeTab.font }}
                      >
                        {activeTab.text}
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
                    const isSelected = activeTab.designPosition === pos.id;
                    return (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => {
                          const updates: Partial<DesignTab> = {
                            designPosition: pos.id,
                          };
                          if (activeTab.designImageTransform) {
                            updates.designImageTransform = {
                              ...activeTab.designImageTransform,
                              x: pos.svgX,
                              y: pos.svgY,
                            };
                          }
                          updateActiveTab(updates);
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
                        !activeTab.hasOwnDesign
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
                        activeTab.hasOwnDesign
                          ? "bg-white dark:bg-zinc-700 text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      ].join(" ")}
                    >
                      Custom Image
                    </button>
                  </div>

                  {activeTab.hasOwnDesign && (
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
                      {activeTab.designImagePreview ? (
                        <div className="space-y-2">
                          <div className="relative rounded-lg overflow-hidden border border-border">
                            <img
                              src={activeTab.designImagePreview}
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
                                  (p) => p.id === activeTab.designPosition,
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

                  {!activeTab.hasOwnDesign && (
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
            <Button
              onClick={handleSave}
              disabled={!isValid}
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
                designPosition={activeTab.designPosition}
                customText={activeTab.text}
                customFont={activeTab.font}
                designImageUrl={activeTab.designImagePreview}
                hasOwnDesign={activeTab.hasOwnDesign}
                productType={activeTab.productType}
                hideZoneBorders={
                  activeTab.hasOwnDesign && !!activeTab.designImagePreview
                }
                imageTransform={activeTab.designImageTransform}
                onImageTransformChange={handleImageTransformChange}
              />
            </div>
          </main>
        </section>
      </div>
    </div>
  );
};

export default Editor;
