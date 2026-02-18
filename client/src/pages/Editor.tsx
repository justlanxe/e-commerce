import React, { useState, useMemo, useRef, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  Lock,
  Upload,
  Trash2,
  Type,
  MapPin,
  ShoppingCart,
  Check,
  Image as ImageIcon,
  Paintbrush,
  AlertCircle,
  ChevronRight,
  ArrowLeft,
  Info,
  X,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import Header from "../components/Header";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ScrollArea } from "../components/ui/scroll-area";
import { Select } from "../components/ui/select";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type DesignPosition = "lower-left" | "lower-right" | "center";
type WoodProductType =
  | "chopping-board"
  | "paddle-board"
  | "round-board"
  | "knife-handle";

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
        svgX: 210,
        svgY: 340,
      },
      {
        id: "lower-right",
        label: "Lower Right",
        description: "Bottom-right area",
        svgX: 390,
        svgY: 340,
      },
      {
        id: "center",
        label: "Center",
        description: "Center of the board",
        svgX: 300,
        svgY: 260,
      },
    ],
    premadeText: [
      {
        id: "brand",
        content: "KST Merchandising",
        x: 300,
        y: 130,
        fontSize: 20,
        anchor: "middle",
      },
      {
        id: "tagline",
        content: "Crafted with care",
        x: 300,
        y: 155,
        fontSize: 12,
        anchor: "middle",
      },
    ],
    lockBadge: { x: 200, y: 107 },
  },
  "paddle-board": {
    id: "paddle-board",
    label: "Paddle Board",
    description: "Serving board with integral handle",
    positions: [
      {
        id: "lower-left",
        label: "Bottom Left",
        description: "Lower-left area",
        svgX: 220,
        svgY: 345,
      },
      {
        id: "lower-right",
        label: "Bottom Right",
        description: "Lower-right area",
        svgX: 380,
        svgY: 345,
      },
      {
        id: "center",
        label: "Center",
        description: "Center of the board face",
        svgX: 300,
        svgY: 270,
      },
    ],
    premadeText: [
      {
        id: "brand",
        content: "KST Merchandising",
        x: 300,
        y: 175,
        fontSize: 18,
        anchor: "middle",
      },
      {
        id: "tagline",
        content: "Crafted with care",
        x: 300,
        y: 197,
        fontSize: 11,
        anchor: "middle",
      },
    ],
    lockBadge: { x: 205, y: 154 },
  },
  "round-board": {
    id: "round-board",
    label: "Round Board",
    description: "Circular cheese or serving board",
    positions: [
      {
        id: "lower-left",
        label: "Lower Left",
        description: "Lower-left area",
        svgX: 230,
        svgY: 310,
      },
      {
        id: "lower-right",
        label: "Lower Right",
        description: "Lower-right area",
        svgX: 370,
        svgY: 310,
      },
      {
        id: "center",
        label: "Center",
        description: "Center of the board",
        svgX: 300,
        svgY: 240,
      },
    ],
    premadeText: [
      {
        id: "brand",
        content: "KST Merchandising",
        x: 300,
        y: 140,
        fontSize: 18,
        anchor: "middle",
      },
      {
        id: "tagline",
        content: "Crafted with care",
        x: 300,
        y: 162,
        fontSize: 11,
        anchor: "middle",
      },
    ],
    lockBadge: { x: 207, y: 119 },
  },
  "knife-handle": {
    id: "knife-handle",
    label: "Knife Handle",
    description: "Elongated handle shape for engraving",
    positions: [
      {
        id: "lower-left",
        label: "Upper",
        description: "Near the bolster",
        svgX: 300,
        svgY: 140,
      },
      {
        id: "lower-right",
        label: "Lower",
        description: "Near the pommel",
        svgX: 300,
        svgY: 360,
      },
      {
        id: "center",
        label: "Center",
        description: "Center of the handle",
        svgX: 300,
        svgY: 250,
      },
    ],
    premadeText: [
      {
        id: "brand",
        content: "KST",
        x: 300,
        y: 108,
        fontSize: 16,
        anchor: "middle",
      },
      {
        id: "tagline",
        content: "Crafted with care",
        x: 300,
        y: 125,
        fontSize: 9,
        anchor: "middle",
      },
    ],
    lockBadge: { x: 266, y: 89 },
  },
};

// ---------------------------------------------------------------------------
// Helper Components
// ---------------------------------------------------------------------------

interface SectionProps {
  icon: React.ReactNode;
  title: string;
  badge?: string;
  children: React.ReactNode;
}

const Section: React.FC<SectionProps> = ({ icon, title, badge, children }) => (
  <div className="space-y-2">
    <div className="flex items-center gap-2">
      <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
        {icon}
        {title}
      </h4>
      {badge && (
        <span className="rounded-full bg-zinc-100 dark:bg-zinc-700/50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
          {badge}
        </span>
      )}
    </div>
    <div className="rounded-xl border border-border bg-card/80 p-4 shadow-sm">
      {children}
    </div>
  </div>
);

const SummaryRow: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="flex justify-between">
    <span className="text-muted-foreground">{label}</span>
    <span className="font-medium text-foreground truncate max-w-[140px] text-right">
      {children}
    </span>
  </div>
);

// ---------------------------------------------------------------------------
// WoodProductPreview
// ---------------------------------------------------------------------------

interface WoodProductPreviewProps {
  premadeFont: string;
  designPosition: DesignPosition;
  customText: string;
  customFont: string;
  designImageUrl: string | null;
  hasOwnDesign: boolean;
  productType: WoodProductType;
}

const WoodProductPreview: React.FC<WoodProductPreviewProps> = ({
  premadeFont,
  designPosition,
  customText,
  customFont,
  designImageUrl,
  hasOwnDesign,
  productType,
}) => {
  const config = PRODUCT_SHAPES[productType];
  const activePos = config.positions.find((p) => p.id === designPosition);

  const renderShape = () => {
    switch (productType) {
      case "chopping-board":
        return (
          <g filter="url(#product-shadow)">
            <rect
              x={130}
              y={55}
              width={340}
              height={370}
              rx={14}
              fill="url(#wood-grain)"
              stroke="#A0764E"
              strokeWidth={2}
            />
            <rect
              x={130}
              y={55}
              width={340}
              height={6}
              rx={3}
              fill="url(#wood-edge)"
              opacity={0.5}
            />
            <rect
              x={130}
              y={55}
              width={170}
              height={370}
              rx={14}
              fill="#ffffff"
              opacity={0.04}
            />
            <circle
              cx={300}
              cy={82}
              r={10}
              fill="none"
              stroke="#8B6D4A"
              strokeWidth={1.5}
              opacity={0.7}
            />
          </g>
        );
      case "paddle-board":
        return (
          <g filter="url(#product-shadow)">
            <path
              d="M 272,35 H 328 Q 340,35 340,47 V 115 H 460 Q 475,115 475,130 V 425 Q 475,440 460,440 H 140 Q 125,440 125,425 V 130 Q 125,115 140,115 H 260 V 47 Q 260,35 272,35 Z"
              fill="url(#wood-grain)"
              stroke="#A0764E"
              strokeWidth={2}
            />
            <circle
              cx={300}
              cy={55}
              r={7}
              fill="none"
              stroke="#8B6D4A"
              strokeWidth={1.5}
              opacity={0.7}
            />
          </g>
        );
      case "round-board":
        return (
          <g filter="url(#product-shadow)">
            <ellipse
              cx={300}
              cy={240}
              rx={190}
              ry={190}
              fill="url(#wood-grain)"
              stroke="#A0764E"
              strokeWidth={2}
            />
            <ellipse
              cx={265}
              cy={240}
              rx={155}
              ry={190}
              fill="#ffffff"
              opacity={0.04}
            />
          </g>
        );
      case "knife-handle":
        return (
          <g filter="url(#product-shadow)">
            <path
              d="M 265,55 H 335 Q 358,55 362,85 L 368,375 Q 372,415 300,435 Q 228,415 232,375 L 238,85 Q 242,55 265,55 Z"
              fill="url(#wood-grain)"
              stroke="#A0764E"
              strokeWidth={2}
            />
          </g>
        );
    }
  };

  const renderClipPath = () => {
    switch (productType) {
      case "chopping-board":
        return <rect x={130} y={55} width={340} height={370} rx={14} />;
      case "paddle-board":
        return (
          <path d="M 272,35 H 328 Q 340,35 340,47 V 115 H 460 Q 475,115 475,130 V 425 Q 475,440 460,440 H 140 Q 125,440 125,425 V 130 Q 125,115 140,115 H 260 V 47 Q 260,35 272,35 Z" />
        );
      case "round-board":
        return <ellipse cx={300} cy={240} rx={190} ry={190} />;
      case "knife-handle":
        return (
          <path d="M 265,55 H 335 Q 358,55 362,85 L 368,375 Q 372,415 300,435 Q 228,415 232,375 L 238,85 Q 242,55 265,55 Z" />
        );
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-white dark:bg-card/60 shadow-lg overflow-hidden">
      <svg
        viewBox="0 0 600 480"
        className="w-full"
        style={{ display: "block" }}
      >
        <defs>
          <pattern
            id="wood-grain"
            x="0"
            y="0"
            width="120"
            height="120"
            patternUnits="userSpaceOnUse"
          >
            <rect width="120" height="120" fill="#D4A574" />
            <path
              d="M0,8 Q30,6 60,10 T120,8"
              stroke="#C4956A"
              strokeWidth="1.2"
              fill="none"
              opacity="0.5"
            />
            <path
              d="M0,24 Q35,20 70,26 T120,22"
              stroke="#BA8A5E"
              strokeWidth="0.8"
              fill="none"
              opacity="0.35"
            />
            <path
              d="M0,42 Q28,39 56,44 T120,41"
              stroke="#C4956A"
              strokeWidth="1"
              fill="none"
              opacity="0.45"
            />
            <path
              d="M0,60 Q40,56 80,62 T120,58"
              stroke="#BA8A5E"
              strokeWidth="0.8"
              fill="none"
              opacity="0.3"
            />
            <path
              d="M0,78 Q30,75 60,80 T120,77"
              stroke="#C4956A"
              strokeWidth="1.2"
              fill="none"
              opacity="0.4"
            />
            <path
              d="M0,96 Q38,92 76,98 T120,94"
              stroke="#BA8A5E"
              strokeWidth="0.8"
              fill="none"
              opacity="0.35"
            />
            <path
              d="M0,112 Q25,109 50,114 T120,111"
              stroke="#C4956A"
              strokeWidth="1"
              fill="none"
              opacity="0.3"
            />
          </pattern>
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
          <linearGradient id="wood-edge" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#E8C49A" />
            <stop offset="100%" stopColor="#B8885A" />
          </linearGradient>
          <clipPath id="board-clip">{renderClipPath()}</clipPath>
        </defs>

        <rect width="600" height="480" fill="transparent" />

        {renderShape()}

        {config.premadeText.map((layer) => (
          <text
            key={layer.id}
            x={layer.x}
            y={layer.y}
            textAnchor={layer.anchor}
            fontSize={layer.fontSize}
            fontFamily={premadeFont}
            fill="#5D3A1A"
            fontWeight="600"
          >
            {layer.content}
          </text>
        ))}

        {/* Lock icon badge */}
        <g opacity="0.55">
          <rect
            x={config.lockBadge.x}
            y={config.lockBadge.y}
            width="16"
            height="16"
            rx="4"
            fill="#71717a"
          />
          <text
            x={config.lockBadge.x + 8}
            y={config.lockBadge.y + 12}
            textAnchor="middle"
            fontSize="10"
            fill="white"
            fontFamily="sans-serif"
          >
            {"\uD83D\uDD12"}
          </text>
        </g>

        {/* Design zones clipped to shape */}
        <g clipPath="url(#board-clip)">
          {config.positions.map((pos) => {
            const isActive = designPosition === pos.id;
            const zoneW = productType === "knife-handle" ? 100 : 150;
            const zoneH = productType === "knife-handle" ? 50 : 70;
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
                  stroke={isActive ? "#52525b" : "#a0764e"}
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
                    fill="#8B6D4A"
                    fontFamily="Inter, sans-serif"
                    opacity="0.7"
                    fontWeight="500"
                  >
                    {pos.label}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {activePos && (
          <g>
            {hasOwnDesign && designImageUrl && (
              <image
                href={designImageUrl}
                x={activePos.svgX - 70}
                y={activePos.svgY - 35}
                width="140"
                height={customText ? 50 : 70}
                preserveAspectRatio="xMidYMid meet"
              />
            )}

            {customText && (
              <text
                x={activePos.svgX}
                y={activePos.svgY + (hasOwnDesign && designImageUrl ? 30 : 5)}
                textAnchor="middle"
                fontSize={productType === "knife-handle" ? 13 : 16}
                fontFamily={customFont}
                fill="#3B1F0B"
                fontWeight="500"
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
                  opacity="0.25"
                />
                <text
                  x={activePos.svgX}
                  y={activePos.svgY + 2}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#5D3A1A"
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
                  fill="#8B6D4A"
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
          x="300"
          y="465"
          textAnchor="middle"
          fontSize="10"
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

  const [text, setText] = useState("");
  const [font, setFont] = useState("Inter");
  const [designPosition, setDesignPosition] =
    useState<DesignPosition>("center");
  const [hasOwnDesign, setHasOwnDesign] = useState(false);
  const [designImageFile, setDesignImageFile] = useState<File | null>(null);
  const [designImagePreview, setDesignImagePreview] = useState<string | null>(
    null,
  );
  const [premadeFont, setPremadeFont] = useState("Inter");
  const [productType, setProductType] =
    useState<WoodProductType>("chopping-board");
  const shapeConfig = PRODUCT_SHAPES[productType];

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showRightPanel, setShowRightPanel] = useState(true);

  const isValid = useMemo(() => {
    const hasText = text.trim().length > 0;
    const hasImage = designImageFile !== null;
    return hasText || hasImage;
  }, [text, designImageFile]);

  const payload = useMemo<CustomizationPayload>(
    () => ({
      text,
      font,
      designPosition,
      designImage: designImageFile,
      hasOwnDesign,
      premadeFont,
      productId,
      productCategory,
      productType,
    }),
    [
      text,
      font,
      designPosition,
      designImageFile,
      hasOwnDesign,
      premadeFont,
      productId,
      productCategory,
      productType,
    ],
  );

  const handleImageUpload = useCallback((file: File | null) => {
    if (!file) return;
    setDesignImageFile(file);
    const url = URL.createObjectURL(file);
    setDesignImagePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
  }, []);

  const handleRemoveImage = useCallback(() => {
    if (designImagePreview) URL.revokeObjectURL(designImagePreview);
    setDesignImageFile(null);
    setDesignImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [designImagePreview]);

  const handleToggleOwnDesign = useCallback(
    (enabled: boolean) => {
      setHasOwnDesign(enabled);
      if (!enabled) handleRemoveImage();
    },
    [handleRemoveImage],
  );

  const handleSave = useCallback(() => {
    if (!isValid) return;
    sessionStorage.setItem(
      "customizationData",
      JSON.stringify({
        ...payload,
        designImage: designImageFile ? "pending-upload" : null,
      }),
    );
    navigate("/cart?customized=true");
  }, [isValid, payload, designImageFile, navigate]);

  return (
    <div className="flex h-screen flex-col bg-background text-foreground overflow-hidden">
      <Header />
      <div className="flex flex-1 min-h-0">
        {/* LEFT SIDEBAR */}
        <aside className="w-[340px] flex-shrink-0 border-r border-border bg-white dark:bg-card/70 flex flex-col">
          <ScrollArea className="flex-1">
            <div className="p-5 space-y-5">
              {/* Back + Title */}
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors group"
                >
                  <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                  Back to product
                </button>
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-white dark:bg-zinc-800 border border-border flex items-center justify-center shadow-sm">
                    <Paintbrush className="h-4 w-4 text-foreground" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-foreground leading-tight">
                      Customize Product
                    </h2>
                    <p className="text-[11px] text-muted-foreground">
                      {shapeConfig.label} personalization
                    </p>
                  </div>
                </div>
              </div>

              {/* 0. Product Shape */}
              <Section
                icon={<Paintbrush className="h-3.5 w-3.5" />}
                title="Product Shape"
              >
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(PRODUCT_SHAPES) as WoodProductType[]).map(
                    (key) => {
                      const shape = PRODUCT_SHAPES[key];
                      return (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() => setProductType(shape.id)}
                          className={[
                            "rounded-xl border py-2.5 px-3 text-center transition-all text-xs font-medium",
                            productType === shape.id
                              ? "border-zinc-900 dark:border-white bg-zinc-50 dark:bg-zinc-800/50 text-foreground shadow-sm ring-2 ring-zinc-200 dark:ring-zinc-600"
                              : "border-border bg-white dark:bg-background text-muted-foreground hover:border-zinc-400 dark:hover:border-zinc-500 hover:text-foreground",
                          ].join(" ")}
                        >
                          {shape.label}
                        </button>
                      );
                    },
                  )}
                </div>
                <p className="mt-2 text-[10px] text-muted-foreground">
                  {shapeConfig.description}
                </p>
              </Section>

              {/* 1. Pre-made Design Font */}
              <Section
                icon={<Lock className="h-3.5 w-3.5" />}
                title="Pre-made Design Font"
                badge="Locked Content"
              >
                <p className="text-xs text-muted-foreground mb-2">
                  Change the font for all pre-made design text. Content and
                  position cannot be modified.
                </p>
                <Select
                  aria-label="Pre-made design font"
                  value={premadeFont}
                  onChange={(e) => setPremadeFont(e.target.value)}
                  options={FONT_OPTIONS}
                  className="w-full"
                />
                <div className="mt-3 space-y-1.5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-600 bg-zinc-50/60 dark:bg-zinc-800/30 p-3">
                  {shapeConfig.premadeText.map((layer) => (
                    <div
                      key={layer.id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Lock className="h-3 w-3 text-zinc-400 dark:text-zinc-500 flex-shrink-0" />
                      <span
                        className="truncate text-foreground"
                        style={{ fontFamily: premadeFont }}
                      >
                        {layer.content}
                      </span>
                    </div>
                  ))}
                </div>
              </Section>

              {/* 2. Custom Text */}
              <Section
                icon={<Type className="h-3.5 w-3.5" />}
                title="Custom Text"
              >
                <Input
                  type="text"
                  placeholder="Enter your custom text..."
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="w-full"
                />
                <div className="mt-2">
                  <label className="text-xs text-muted-foreground block mb-1">
                    Custom Text Font
                  </label>
                  <Select
                    aria-label="Custom text font"
                    value={font}
                    onChange={(e) => setFont(e.target.value)}
                    options={FONT_OPTIONS}
                    className="w-full"
                  />
                </div>
                {text.trim() && (
                  <div className="mt-3 rounded-xl border border-dashed border-blue-200 dark:border-blue-500/30 bg-blue-50/60 dark:bg-blue-500/5 p-3 text-center">
                    <p
                      className="text-base truncate text-foreground"
                      style={{ fontFamily: font }}
                    >
                      {text}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Text preview
                    </p>
                  </div>
                )}
              </Section>

              {/* 3. Design Position */}
              <Section
                icon={<MapPin className="h-3.5 w-3.5" />}
                title="Design Position"
              >
                <div className="space-y-2">
                  {shapeConfig.positions.map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => setDesignPosition(pos.id)}
                      className={[
                        "group relative flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all duration-200",
                        designPosition === pos.id
                          ? "border-zinc-900 dark:border-white bg-zinc-50 dark:bg-zinc-800/50 shadow-sm ring-2 ring-zinc-200 dark:ring-zinc-600"
                          : "border-border bg-white dark:bg-background hover:border-zinc-400 dark:hover:border-zinc-500 hover:shadow-sm",
                      ].join(" ")}
                    >
                      <div
                        className={[
                          "flex h-9 w-9 items-center justify-center rounded-lg transition-all",
                          designPosition === pos.id
                            ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900"
                            : "bg-zinc-100 dark:bg-zinc-700/50 text-zinc-500 dark:text-zinc-400",
                        ].join(" ")}
                      >
                        {designPosition === pos.id ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <MapPin className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {pos.label}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {pos.description}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </Section>

              {/* 4. Design Source */}
              <Section
                icon={<ImageIcon className="h-3.5 w-3.5" />}
                title="Design Source"
              >
                <div className="flex rounded-xl border border-border overflow-hidden">
                  <button
                    type="button"
                    onClick={() => handleToggleOwnDesign(false)}
                    className={[
                      "flex-1 py-2.5 text-sm font-medium transition-all",
                      !hasOwnDesign
                        ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900"
                        : "bg-white dark:bg-background text-muted-foreground hover:bg-muted/50",
                    ].join(" ")}
                  >
                    Pre-made Design
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleOwnDesign(true)}
                    className={[
                      "flex-1 py-2.5 text-sm font-medium transition-all",
                      hasOwnDesign
                        ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900"
                        : "bg-white dark:bg-background text-muted-foreground hover:bg-muted/50",
                    ].join(" ")}
                  >
                    Own Design
                  </button>
                </div>

                {hasOwnDesign && (
                  <div className="mt-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml"
                      className="hidden"
                      onChange={(e) =>
                        handleImageUpload(e.target.files?.[0] ?? null)
                      }
                    />
                    {designImagePreview ? (
                      <div className="space-y-2">
                        <div className="relative rounded-xl overflow-hidden border border-border">
                          <img
                            src={designImagePreview}
                            alt="Uploaded design"
                            className="w-full h-32 object-contain bg-white dark:bg-muted/30"
                          />
                          <div className="absolute top-2 right-2 flex gap-1">
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 px-2 rounded-lg text-xs"
                              onClick={() => fileInputRef.current?.click()}
                            >
                              Replace
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 w-7 p-0 rounded-lg text-red-500"
                              onClick={handleRemoveImage}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-[10px] text-muted-foreground text-center">
                          Image will snap to:{" "}
                          <strong>
                            {
                              shapeConfig.positions.find(
                                (p) => p.id === designPosition,
                              )?.label
                            }
                          </strong>
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-300 dark:border-zinc-600 bg-zinc-50/40 dark:bg-zinc-800/20 p-5 text-center transition-all hover:border-zinc-400 dark:hover:border-zinc-500"
                      >
                        <Upload className="h-6 w-6 text-zinc-400 dark:text-zinc-500" />
                        <span className="text-sm font-medium text-foreground">
                          Upload your design
                        </span>
                        <span className="text-xs text-muted-foreground">
                          PNG, JPG, SVG - max 10 MB
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {!hasOwnDesign && (
                  <p className="mt-2 text-xs text-muted-foreground italic">
                    Using pre-made design. Switch to &quot;Own Design&quot; to
                    upload a custom image.
                  </p>
                )}
              </Section>

              {/* 5. Summary & Save */}
              <div className="space-y-3 pt-2 border-t border-border">
                <h4 className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Summary
                </h4>
                <div className="rounded-xl border border-border bg-card/80 p-3 space-y-1.5 text-sm">
                  <SummaryRow label="Product">{shapeConfig.label}</SummaryRow>
                  <SummaryRow label="Position">
                    {
                      shapeConfig.positions.find((p) => p.id === designPosition)
                        ?.label
                    }
                  </SummaryRow>
                  <SummaryRow label="Custom Text">
                    {text.trim() || (
                      <span className="text-muted-foreground">None</span>
                    )}
                  </SummaryRow>
                  <SummaryRow label="Custom Font">{font}</SummaryRow>
                  <SummaryRow label="Pre-made Font">{premadeFont}</SummaryRow>
                  <SummaryRow label="Design">
                    {hasOwnDesign
                      ? designImageFile
                        ? "Uploaded"
                        : "Not uploaded"
                      : "Pre-made"}
                  </SummaryRow>
                </div>

                <Button
                  onClick={handleSave}
                  disabled={!isValid}
                  className="w-full h-11 rounded-xl bg-zinc-900 dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-100 text-white dark:text-zinc-900 font-semibold shadow-md disabled:opacity-50 disabled:cursor-not-allowed gap-2"
                >
                  <ShoppingCart className="h-4 w-4" />
                  Continue to Checkout
                  <ChevronRight className="h-4 w-4" />
                </Button>

                {!isValid && (
                  <p className="flex items-center gap-1.5 text-xs text-red-500 dark:text-red-400">
                    <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                    Add custom text or upload a design to continue
                  </p>
                )}
              </div>
            </div>
          </ScrollArea>
        </aside>

        {/* MAIN CONTENT - Product Preview */}
        <section className="flex flex-1 flex-col min-w-0 bg-gradient-to-br from-stone-50 via-white to-stone-50 dark:from-stone-900/40 dark:via-background dark:to-stone-900/40">
          {/* Compact toolbar */}
          <div className="flex items-center justify-between border-b border-border bg-white/80 dark:bg-card/60 px-5 py-2 backdrop-blur-sm">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-700/50 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <Paintbrush className="h-3 w-3" />
                {shapeConfig.label}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-700/50 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <MapPin className="h-3 w-3" />
                {
                  shapeConfig.positions.find((p) => p.id === designPosition)
                    ?.label
                }
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <Lock className="h-3 w-3" />
                Locked
              </span>
              {isValid && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-100 dark:bg-blue-500/15 px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-400">
                  <Check className="h-3 w-3" />
                  Ready
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowRightPanel(!showRightPanel)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
            >
              {showRightPanel ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              {showRightPanel ? "Hide guide" : "Show guide"}
            </button>
          </div>

          <main className="flex flex-1 items-center justify-center p-6 overflow-auto">
            <div className="w-full max-w-2xl">
              <WoodProductPreview
                premadeFont={premadeFont}
                designPosition={designPosition}
                customText={text}
                customFont={font}
                designImageUrl={designImagePreview}
                hasOwnDesign={hasOwnDesign}
                productType={productType}
              />
            </div>
          </main>
        </section>

        {/* RIGHT SIDEBAR - Instructions (collapsible) */}
        {showRightPanel && (
          <aside className="w-[260px] flex-shrink-0 border-l border-border bg-white dark:bg-card/70 flex flex-col animate-in slide-in-from-right-4 duration-200">
            <ScrollArea className="flex-1">
              <div className="p-4 space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Info className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                    <h3 className="text-sm font-bold text-foreground">Guide</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRightPanel(false)}
                    className="h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      step: 1,
                      title: "Choose a design font",
                      desc: "Change the font of the pre-made design text. The text content stays locked.",
                    },
                    {
                      step: 2,
                      title: "Add your custom text",
                      desc: "Type your own message and pick a font for it.",
                    },
                    {
                      step: 3,
                      title: "Select placement",
                      desc: "Choose where your custom design appears: lower-left, lower-right, or center.",
                    },
                    {
                      step: 4,
                      title: "Upload or use pre-made",
                      desc: "Optionally upload your own image by selecting Own Design.",
                    },
                    {
                      step: 5,
                      title: "Continue to checkout",
                      desc: "Review your choices and proceed when ready.",
                    },
                  ].map(({ step, title, desc }) => (
                    <div key={step} className="flex items-start gap-3">
                      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-700/50 text-zinc-700 dark:text-zinc-300 text-[11px] font-bold">
                        {step}
                      </span>
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {title}
                        </p>
                        <p className="text-xs text-muted-foreground">{desc}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                    Editing Rules
                  </h4>
                  <div className="rounded-xl border border-border bg-card/80 p-3 space-y-2">
                    {[
                      "Base design text is read-only",
                      "Products have a fixed size - no resizing",
                      "Uploaded images snap to the selected position",
                      "Images cannot be freely moved or scaled",
                      "Font changes apply globally to all pre-made text",
                    ].map((rule) => (
                      <div
                        key={rule}
                        className="flex items-start gap-2 text-xs text-foreground"
                      >
                        <Lock className="h-3 w-3 text-zinc-400 dark:text-zinc-500 flex-shrink-0 mt-0.5" />
                        <span>{rule}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-dashed border-border bg-muted/30 p-3 text-center space-y-0.5">
                  <p className="text-[11px] font-medium text-foreground">
                    {shapeConfig.label}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {shapeConfig.description}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Category: {productCategory || "N/A"}
                  </p>
                  {productId && (
                    <p className="text-[10px] text-muted-foreground">
                      ID: {productId}
                    </p>
                  )}
                </div>
              </div>
            </ScrollArea>
          </aside>
        )}
      </div>
    </div>
  );
};

export default Editor;
