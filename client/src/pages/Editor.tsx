import React, { useState, useMemo, useRef, useCallback } from "react";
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
} from "lucide-react";
import Header from "../components/Header";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ScrollArea } from "../components/ui/scroll-area";
import { Select } from "../components/ui/select";
import choppingBoardImg from "../assets/chopping-board.png";
import knifeHandleImg from "../assets/knife-handle.png";

// ---------------------------------------------------------------------------
// Image map
// ---------------------------------------------------------------------------

const PRODUCT_IMAGES: Record<string, string> = {
  "chopping-board": choppingBoardImg,
  "knife-handle": knifeHandleImg,
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type DesignPosition = "lower-left" | "lower-right" | "center";
type WoodProductType = "chopping-board" | "knife-handle";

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
}

const WoodProductPreview: React.FC<WoodProductPreviewProps> = ({
  designPosition,
  customText,
  customFont,
  designImageUrl,
  hasOwnDesign,
  productType,
}) => {
  const config = PRODUCT_SHAPES[productType];
  const activePos = config.positions.find((p) => p.id === designPosition);

  // Image dimensions per product type
  const getImageLayout = () => {
    switch (productType) {
      case "chopping-board":
        return { x: 10, y: 0, width: 780, height: 640 };
      case "knife-handle":
        return { x: 200, y: -30, width: 400, height: 720 };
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
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-white dark:bg-card/60 shadow-lg overflow-hidden">
      <svg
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

        {/* Design zones clipped to shape */}
        <g clipPath="url(#board-clip)">
          {config.positions.map((pos) => {
            const isActive = designPosition === pos.id;
            const zoneW = productType === "knife-handle" ? 120 : 180;
            const zoneH = productType === "knife-handle" ? 60 : 80;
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

        {activePos && (
          <g>
            {hasOwnDesign && designImageUrl && (
              <image
                href={designImageUrl}
                x={activePos.svgX - (productType === "knife-handle" ? 50 : 70)}
                y={activePos.svgY - (productType === "knife-handle" ? 50 : 35)}
                width={productType === "knife-handle" ? 100 : 140}
                height={
                  productType === "knife-handle"
                    ? customText
                      ? 60
                      : 100
                    : customText
                      ? 50
                      : 70
                }
                preserveAspectRatio="xMidYMid meet"
              />
            )}

            {customText && (
              <text
                x={activePos.svgX}
                y={
                  activePos.svgY +
                  (hasOwnDesign && designImageUrl
                    ? productType === "knife-handle"
                      ? 45
                      : 30
                    : 5)
                }
                textAnchor="middle"
                fontSize={productType === "knife-handle" ? 13 : 16}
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

  const [text, setText] = useState("");
  const [font, setFont] = useState("Inter");
  const [designPosition, setDesignPosition] =
    useState<DesignPosition>("center");
  const [hasOwnDesign, setHasOwnDesign] = useState(false);
  const [designImageFile, setDesignImageFile] = useState<File | null>(null);
  const [designImagePreview, setDesignImagePreview] = useState<string | null>(
    null,
  );
  const [premadeFont] = useState("Inter");
  const [productType, setProductType] =
    useState<WoodProductType>("chopping-board");
  const shapeConfig = PRODUCT_SHAPES[productType];

  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
                      const isSelected = productType === shape.id;
                      return (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() => setProductType(shape.id)}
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
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    className="w-full text-sm"
                  />
                  <Select
                    aria-label="Custom text font"
                    value={font}
                    onChange={(e) => setFont(e.target.value)}
                    options={FONT_OPTIONS}
                    className="w-full"
                  />
                  {text.trim() && (
                    <div className="rounded-lg bg-zinc-50 dark:bg-zinc-800/40 px-3 py-2.5 text-center">
                      <p
                        className="text-sm truncate text-foreground"
                        style={{ fontFamily: font }}
                      >
                        {text}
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
                    const isSelected = designPosition === pos.id;
                    return (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setDesignPosition(pos.id)}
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
                        !hasOwnDesign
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
                        hasOwnDesign
                          ? "bg-white dark:bg-zinc-700 text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      ].join(" ")}
                    >
                      Custom Image
                    </button>
                  </div>

                  {hasOwnDesign && (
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
                      {designImagePreview ? (
                        <div className="space-y-2">
                          <div className="relative rounded-lg overflow-hidden border border-border">
                            <img
                              src={designImagePreview}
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

                  {!hasOwnDesign && (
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
      </div>
    </div>
  );
};

export default Editor;
