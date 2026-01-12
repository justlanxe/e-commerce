import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  BringToFront,
  Copy,
  Layers,
  SendToBack,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Header from "../components/Header";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ScrollArea } from "../components/ui/scroll-area";
import { Select } from "../components/ui/select";
import { Separator } from "../components/ui/separator";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../components/ui/tabs";
import { useFabricCanvas } from "../hooks/useFabricCanvas";
import { apiService } from "../services/api";
// Lightweight DOM-to-image export for PNG
import { toPng } from "html-to-image";
// Lightweight PDF export from image
import { jsPDF } from "jspdf";

type ProductTemplateKey = "tote" | "mug" | "shirt";
type ProductType = ProductTemplateKey | "generic";

const fontOptions = [
  { label: "Inter", value: "Inter" },
  { label: "Manrope", value: "Manrope" },
  { label: "Space Grotesk", value: "Space Grotesk" },
  { label: "Playfair Display", value: "Playfair Display" },
  { label: "DM Sans", value: "DM Sans" },
];

const productTemplates: Array<{
  key: ProductTemplateKey;
  title: string;
  subtitle: string;
}> = [
  { key: "tote", title: "Tote Bags", subtitle: "Carry your style" },
  { key: "mug", title: "Mugs", subtitle: "Sip in style" },
  { key: "shirt", title: "Shirts", subtitle: "Wear your design" },
];

const textBlocks = [
  { title: "Heading", description: "Add a hero headline" },
  { title: "Subheading", description: "Secondary emphasis" },
  { title: "Body Text", description: "Paragraph or notes" },
];

const hslToHex = (h: number, s: number, l: number) => {
  // Convert theme HSL tokens to hex so inputs and canvas defaults stay readable on theme switches.
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to255 = (n: number) => Math.round(255 * n);
  return `#${[f(0), f(8), f(4)]
    .map(to255)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("")}`;
};

const getCssVarHex = (varName: string, fallback: string) => {
  if (typeof window === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(varName)
    .trim();
  if (!raw) return fallback;
  const [h, s, l] = raw.split(/\s+/);
  const hNum = parseFloat(h);
  const sNum = parseFloat(s?.replace("%", ""));
  const lNum = parseFloat(l?.replace("%", ""));
  if ([hNum, sNum, lNum].some((v) => Number.isNaN(v))) return fallback;
  return hslToHex(hNum, sNum, lNum);
};

const normalizeProductType = (val: string): ProductTemplateKey | "" => {
  if (!val) return "";
  const lower = val.toLowerCase();
  if (lower.includes("tote")) return "tote";
  if (lower.includes("mug")) return "mug";
  if (lower.includes("shirt") || lower.includes("tee")) return "shirt";
  return "";
};

const Editor: React.FC = () => {
  // Product-type detection from URL, localStorage, or API
  const [searchParams] = useSearchParams();
  const isTemplateLocked = searchParams.get("locked") === "true";
  const [productType, setProductType] = useState<ProductType>("generic");
  const [paperSize, setPaperSize] = useState<"a4" | "letter">("a4");
  const [printPreview, setPrintPreview] = useState(false);
  const [activeTab, setActiveTab] = useState("templates");
  const [fontFamily, setFontFamily] = useState("Inter");
  const [fontSize, setFontSize] = useState(32);
  const [userColorDirty, setUserColorDirty] = useState(false);
  const [color, setColor] = useState(() =>
    getCssVarHex("--foreground", "#111827")
  );
  const [canvasBg, setCanvasBg] = useState(() =>
    getCssVarHex("--background", "#ffffff")
  );

  // Angle selector state
  const [angleModalOpen, setAngleModalOpen] = useState(false);
  const [selectedAngle, setSelectedAngle] = useState<string>("front");

  const {
    containerRef,
    canvasRef,
    addText,
    addImage,
    bringForward,
    sendBackward,
    bringToFront,
    sendToBack,
    canvas,
  } = useFabricCanvas({
    backgroundColor: canvasBg,
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);

  // Track active selection for live updates
  const [activeKind, setActiveKind] = useState<"none" | "text" | "image">(
    "none"
  );
  const [activeTextValue, setActiveTextValue] = useState("");
  const [fontWeight, setFontWeight] = useState<400 | 500 | 600 | 700>(600);

  // Infer product type
  useEffect(() => {
    const fromQueryCategory = searchParams.get("category") || "";
    const fromLocalStorage =
      (typeof window !== "undefined" &&
        localStorage.getItem("lastProductCategory")) ||
      "";
    const productIdStr = searchParams.get("productId");

    const immediate =
      normalizeProductType(fromQueryCategory) ||
      normalizeProductType(fromLocalStorage || "");
    if (immediate) {
      setProductType(immediate as ProductType);
    }

    const fetchById = async () => {
      if (!productIdStr) return;
      const id = Number(productIdStr);
      if (!Number.isFinite(id)) return;
      try {
        const product = await apiService.getProductById(id);
        const normalized = normalizeProductType(product.category);
        setProductType((normalized as ProductType) || "generic");
        if (normalized && typeof window !== "undefined") {
          localStorage.setItem("lastProductCategory", product.category);
        }
      } catch {
        setProductType("generic");
      }
    };

    fetchById();
  }, [searchParams]);

  useEffect(() => {
    const refreshThemeDefaults = () => {
      const nextText = getCssVarHex("--foreground", "#111827");
      const nextBg = getCssVarHex("--background", "#ffffff");
      setCanvasBg(nextBg);
      if (!userColorDirty) {
        setColor(nextText);
      }
    };

    refreshThemeDefaults();
    const observer = new MutationObserver(refreshThemeDefaults);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, [userColorDirty]);

  useEffect(() => {
    if (canvas) {
      canvas.backgroundColor = canvasBg;
      canvas.renderAll();
    }
  }, [canvas, canvasBg]);

  const canvasHint = useMemo(
    () => `${fontFamily} • ${fontSize}px • ${color.toUpperCase()}`,
    [fontFamily, fontSize, color]
  );

  const handleColorChange = (value: string) => {
    setUserColorDirty(true);
    setColor(value);
  };

  const handleProductSelect = (key: ProductTemplateKey) => {
    setProductType(key);
    if (typeof window !== "undefined") {
      localStorage.setItem(
        "lastProductCategory",
        key === "shirt" ? "shirts" : key === "tote" ? "tote-bags" : "mugs"
      );
    }
  };

  const handleAddText = (label?: string) => {
    addText(label || "Your text", {
      fontFamily,
      fontSize,
      fontWeight,
      fill: color,
    });
  };

  const handleFileChange = async (file?: File | null) => {
    if (!file) return;
    await addImage(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const handleUploadDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file) handleFileChange(file);
  };

  const handleReplaceImage = async (file?: File | null) => {
    if (!file || !canvas) return;
    const active = canvas.getActiveObject();
    if (!active || !(active as any).type?.includes("image")) return;
    const { left = 0, top = 0, scaleX = 1, scaleY = 1 } = active as any;
    canvas.remove(active);
    const img = await addImage(file);
    if (img) {
      img.set({ left, top, scaleX, scaleY });
      img.setCoords();
      canvas.setActiveObject(img);
      canvas.renderAll();
    }
    if (replaceFileInputRef.current) replaceFileInputRef.current.value = "";
  };

  const removeActiveObject = () => {
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active) return;
    canvas.remove(active);
    canvas.discardActiveObject();
    canvas.renderAll();
  };

  const duplicateActiveObject = () => {
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active) return;
    (active as any).clone().then((cloned: any) => {
      cloned.set({
        left: (active.left || 0) + 16,
        top: (active.top || 0) + 16,
      });
      cloned.setCoords();
      canvas.add(cloned);
      canvas.setActiveObject(cloned);
      canvas.renderAll();
    });
  };

  // Align helpers using the safe area rect named "printArea"
  const getSafeBounds = () => {
    if (!canvas) return null;
    const objects = canvas.getObjects();
    const safe = objects.find((o: any) => o.name === "printArea");
    if (!safe) return null;
    const b = (safe as any).getBoundingRect();
    return b;
  };

  const alignLeft = () => {
    const b = getSafeBounds();
    if (!b || !canvas) return;
    const target = canvas.getActiveObject();
    if (!target) return;
    target.set({ left: b.left + 8 });
    target.setCoords();
    canvas.renderAll();
  };

  const alignCenter = () => {
    const b = getSafeBounds();
    if (!b || !canvas) return;
    const target = canvas.getActiveObject();
    if (!target) return;
    const bounds = (target as any).getBoundingRect();
    target.set({ left: b.left + b.width / 2 - bounds.width / 2 });
    target.setCoords();
    canvas.renderAll();
  };

  const alignRight = () => {
    const b = getSafeBounds();
    if (!b || !canvas) return;
    const target = canvas.getActiveObject();
    if (!target) return;
    const bounds = (target as any).getBoundingRect();
    target.set({ left: b.left + b.width - bounds.width - 8 });
    target.setCoords();
    canvas.renderAll();
  };

  // Keep Fabric safe area in sync with SVG print area for accurate placement
  const updateSafeAreaToProductType = () => {
    if (!canvas) return;
    const objects = canvas.getObjects();
    const safe = objects.find((o: any) => o.name === "printArea");
    if (!safe) return;
    const W = canvas.getWidth();
    const H = canvas.getHeight();
    // Sizes derived from MockupSVG viewBox (1000x640) but centered for visual alignment
    const rects = {
      tote: {
        width: 0.4 * W,
        height: (280 / 640) * H,
      },
      mug: {
        width: 0.24 * W,
        height: (220 / 640) * H,
      },
      shirt: {
        width: 0.24 * W,
        height: (220 / 640) * H,
      },
      generic: {
        width: 0.34 * W,
        height: (240 / 640) * H,
      },
    } as const;
    const cfg = rects[productType] || rects.generic;
    const left = (W - cfg.width) / 2;
    const top = (H - cfg.height) / 2;
    (safe as any).set({
      left,
      top,
      width: cfg.width,
      height: cfg.height,
    });
    (safe as any).setCoords();
    canvas.renderAll();
  };

  useEffect(() => {
    updateSafeAreaToProductType();
  }, [canvas, productType]);

  // Selection listeners for live UI binding
  useEffect(() => {
    if (!canvas) return;
    const onSelect = () => {
      const active = canvas.getActiveObject();
      if (!active) {
        setActiveKind("none");
        return;
      }
      const type = (active as any).type || "";
      if (type.includes("i-text") || type.includes("text")) {
        setActiveKind("text");
        setActiveTextValue((active as any).text || "");
        setFontFamily((active as any).fontFamily || fontFamily);
        setFontSize((active as any).fontSize || fontSize);
        setFontWeight(((active as any).fontWeight as any) || fontWeight);
        setColor((active as any).fill || color);
      } else if (type.includes("image")) {
        setActiveKind("image");
      } else {
        setActiveKind("none");
      }
    };
    const onClear = () => setActiveKind("none");
    canvas.on("selection:created", onSelect);
    canvas.on("selection:updated", onSelect);
    canvas.on("selection:cleared", onClear);
    return () => {
      canvas.off("selection:created", onSelect);
      canvas.off("selection:updated", onSelect);
      canvas.off("selection:cleared", onClear);
    };
  }, [canvas]);

  const applyActiveTextUpdates = () => {
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active) return;
    (active as any).set({
      text: activeTextValue,
      fontFamily,
      fontSize,
      fontWeight,
      fill: color,
    });
    (active as any).setCoords();
    canvas.renderAll();
  };

  // Export full mockup as PNG using html-to-image
  const exportMockupPng = async () => {
    if (!containerRef.current) return;
    const dataUrl = await toPng(containerRef.current, {
      cacheBust: true,
      pixelRatio: 2,
      quality: 1,
      backgroundColor: canvasBg,
    });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `mockup-${productType}.png`;
    a.click();
  };

  // Export full mockup as PDF (A4/Letter)
  const exportMockupPdf = async () => {
    if (!containerRef.current) return;
    const dataUrl = await toPng(containerRef.current, { pixelRatio: 2 });
    const isA4 = paperSize === "a4";
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: isA4 ? "a4" : "letter",
    });
    const pageW = isA4 ? 210 : 216; // mm
    const pageH = isA4 ? 297 : 279; // mm
    // Fit image within page while preserving aspect ratio
    const img = new Image();
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.src = dataUrl;
    });
    const ratio = img.width / img.height;
    const maxW = pageW - 20;
    const maxH = pageH - 20;
    let w = maxW;
    let h = w / ratio;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    pdf.addImage(dataUrl, "PNG", (pageW - w) / 2, (pageH - h) / 2, w, h);
    pdf.save(`mockup-${productType}.pdf`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />

      <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[260px_minmax(0,1fr)_340px] xl:grid-cols-[280px_minmax(0,1fr)_380px]">
        <aside className="border-r border-border bg-card/70 backdrop-blur-sm">
          <div className="p-4">
            <Tabs
              defaultValue="templates"
              value={activeTab}
              onValueChange={setActiveTab}
              className="space-y-4"
            >
              <TabsList className="w-full">
                <TabsTrigger value="templates">Templates</TabsTrigger>
                <TabsTrigger value="text">Text</TabsTrigger>
                <TabsTrigger value="uploads">Uploads</TabsTrigger>
              </TabsList>

              <TabsContent value="templates">
                <ScrollArea className="h-[calc(100vh-180px)]">
                  <div className="space-y-3 pr-1">
                    {productTemplates.map((tpl) => {
                      const isLocked =
                        isTemplateLocked && productType !== tpl.key;
                      return (
                        <button
                          key={tpl.key}
                          onClick={() =>
                            !isLocked && handleProductSelect(tpl.key)
                          }
                          disabled={isLocked}
                          className={`flex w-full items-center gap-3 rounded-xl border bg-background p-3 text-left transition ${
                            isLocked
                              ? "cursor-not-allowed opacity-50"
                              : "hover:border-primary hover:shadow-sm"
                          } ${
                            productType === tpl.key
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-border"
                          }`}
                        >
                          <div className="size-12 shrink-0 rounded-md bg-muted/60 flex items-center justify-center relative">
                            <MockupPreviewSVG type={tpl.key} />
                            {isLocked && (
                              <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded-md">
                                <svg
                                  className="w-5 h-5 text-muted-foreground"
                                  fill="currentColor"
                                  viewBox="0 0 20 20"
                                >
                                  <path
                                    fillRule="evenodd"
                                    d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
                                    clipRule="evenodd"
                                  />
                                </svg>
                              </div>
                            )}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {tpl.title}
                              {isLocked && (
                                <span className="ml-2 text-xs text-muted-foreground">
                                  🔒
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {isLocked
                                ? "Locked for this product"
                                : tpl.subtitle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              </TabsContent>

              <TabsContent value="text">
                <ScrollArea className="h-[calc(100vh-180px)]">
                  <div className="space-y-4 pr-1">
                    <Button className="w-full" onClick={() => handleAddText()}>
                      Add Text
                    </Button>

                    {textBlocks.map((block) => (
                      <div
                        key={block.title}
                        className="rounded-xl border border-border bg-background p-4"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {block.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {block.description}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleAddText(block.title)}
                          >
                            Add
                          </Button>
                        </div>
                      </div>
                    ))}

                    <div className="rounded-xl border border-dashed border-border bg-muted/50 p-4 text-center">
                      <p className="text-sm font-semibold text-foreground">
                        Smart Suggestions
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Coming soon: prompts for instant text ideas.
                      </p>
                    </div>
                  </div>
                </ScrollArea>
              </TabsContent>

              <TabsContent value="uploads">
                <div className="h-[calc(100vh-180px)]">
                  <div
                    className="flex h-full flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-border bg-muted/50 p-4 text-center"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleUploadDrop}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={(e) =>
                        handleFileChange(e.target.files?.[0] ?? null)
                      }
                    />

                    <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Upload className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-foreground">
                        Drop PNG or JPG
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Images are fitted to the print area automatically.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={triggerFileInput}>
                        Upload
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={triggerFileInput}
                      >
                        Browse files
                      </Button>
                    </div>
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col bg-muted/30">
          <main className="flex flex-1 flex-col overflow-auto p-6 lg:p-6 xl:p-8">
            <div className="mx-auto flex h-full w-full max-w-6xl flex-col items-center justify-center px-2 xl:max-w-7xl gap-4">
              <div className="flex w-full gap-2">
                <Button
                  onClick={() => setAngleModalOpen(true)}
                  variant="outline"
                  size="sm"
                >
                  Change Angle
                </Button>
              </div>
              <div
                ref={containerRef}
                className={`relative h-[640px] w-full overflow-hidden rounded-2xl border border-dashed border-primary/40 bg-gradient-to-br from-background via-background to-muted/60 shadow-inner ${
                  printPreview
                    ? paperSize === "a4"
                      ? "print-preview-a4"
                      : "print-preview-letter"
                    : ""
                }`}
              >
                {/* SVG Mockup overlay based on product type */}
                <MockupSVG type={productType} angle={selectedAngle} />
                <canvas ref={canvasRef} className="block h-full w-full" />
                <div className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(circle_at_1px_1px,_#e5e7eb_1px,_transparent_0)] [background-size:24px_24px] dark:bg-[radial-gradient(circle_at_1px_1px,_#1f2937_1px,_transparent_0)]" />
                <div className="pointer-events-none absolute bottom-4 right-4 rounded-lg bg-background/90 px-4 py-2 text-xs text-muted-foreground shadow-sm">
                  {canvasHint}
                </div>
              </div>
            </div>
          </main>
        </section>

        <aside className="border-l border-border bg-card/70 backdrop-blur-sm">
          <ScrollArea className="h-full">
            <div className="flex flex-col gap-4 p-4">
              <div className="space-y-3 rounded-xl border border-border bg-card/80 p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <Select
                    aria-label="Font family"
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value)}
                    options={fontOptions}
                    className="w-48"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Size</span>
                    <Input
                      type="number"
                      min={8}
                      max={120}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="w-20"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      Weight
                    </span>
                    <Select
                      aria-label="Font weight"
                      value={String(fontWeight)}
                      onChange={(e) =>
                        setFontWeight(Number(e.target.value) as any)
                      }
                      options={[
                        { label: "Regular", value: "400" },
                        { label: "Medium", value: "500" },
                        { label: "Semibold", value: "600" },
                        { label: "Bold", value: "700" },
                      ]}
                      className="w-32"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Color</span>
                    <Input
                      type="color"
                      value={color}
                      onChange={(e) => handleColorChange(e.target.value)}
                      className="h-10 w-12 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      Background
                    </span>
                    <Input
                      type="color"
                      value={canvasBg}
                      onChange={(e) => setCanvasBg(e.target.value)}
                      className="h-10 w-12 cursor-pointer"
                    />
                  </div>
                  {activeKind === "text" && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        Text
                      </span>
                      <Input
                        type="text"
                        value={activeTextValue}
                        onChange={(e) => setActiveTextValue(e.target.value)}
                        onBlur={applyActiveTextUpdates}
                        className="w-56"
                        placeholder="Edit selected text"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-border bg-card/80 p-4 shadow-sm">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Align left"
                  onClick={alignLeft}
                >
                  <AlignLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Align center"
                  onClick={alignCenter}
                >
                  <AlignCenter className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Align right"
                  onClick={alignRight}
                >
                  <AlignRight className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card/80 p-4 shadow-sm">
                <Button variant="secondary" size="sm" className="gap-2">
                  <Layers className="h-4 w-4" /> Layers
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Bring forward"
                  onClick={bringForward}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Send backward"
                  onClick={sendBackward}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Bring to front"
                  onClick={bringToFront}
                >
                  <BringToFront className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Send to back"
                  onClick={sendToBack}
                >
                  <SendToBack className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Duplicate layer"
                  onClick={duplicateActiveObject}
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete layer"
                  onClick={removeActiveObject}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
                {activeKind === "image" && (
                  <>
                    <input
                      ref={replaceFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={(e) =>
                        handleReplaceImage(e.target.files?.[0] ?? null)
                      }
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => replaceFileInputRef.current?.click()}
                    >
                      Replace Image
                    </Button>
                  </>
                )}
                <Separator
                  orientation="vertical"
                  className="hidden h-8 md:block"
                />
                <Select
                  aria-label="Paper size"
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as any)}
                  options={[
                    { label: "A4", value: "a4" },
                    { label: "Letter", value: "letter" },
                  ]}
                  className="w-28"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPrintPreview((p) => !p)}
                >
                  {printPreview ? "Exit Preview" : "Print Preview"}
                </Button>
                <Button size="sm" onClick={exportMockupPng}>
                  Export PNG
                </Button>
                <Button size="sm" variant="secondary" onClick={exportMockupPdf}>
                  Export PDF
                </Button>
              </div>
            </div>
          </ScrollArea>
        </aside>

        {/* Angle Selector Modal */}
        {angleModalOpen && (
          <AngleSelectorModal
            productType={productType}
            selectedAngle={selectedAngle}
            onAngleSelect={(angle) => {
              setSelectedAngle(angle);
              // Keep modal open after selecting an angle
            }}
            onClose={() => setAngleModalOpen(false)}
          />
        )}
      </div>
    </div>
  );
};

// Angle Selector Modal Component
const angleOptions = [
  { id: "front", label: "Front", description: "Front view" },
  { id: "back", label: "Back", description: "Back view" },
  { id: "left", label: "Left", description: "Left side" },
  { id: "right", label: "Right", description: "Right side" },
  { id: "detail", label: "Detail", description: "Close-up" },
];

interface AngleSelectorModalProps {
  productType: ProductType;
  selectedAngle: string;
  onAngleSelect: (angle: string) => void;
  onClose: () => void;
}

const AngleSelectorModal: React.FC<AngleSelectorModalProps> = ({
  productType,
  selectedAngle,
  onAngleSelect,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="flex w-[90vw] max-w-5xl h-[85vh] bg-background rounded-2xl border border-border shadow-2xl overflow-hidden">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 left-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-background/80 hover:bg-background transition-colors"
          aria-label="Close angle selector"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Left sidebar with angle thumbnails */}
        <div className="w-32 border-r border-border bg-card/50 overflow-y-auto">
          <div className="flex flex-col gap-2 p-3">
            {angleOptions.map((option) => (
              <button
                key={option.id}
                onClick={() => onAngleSelect(option.id)}
                className={`flex flex-col items-center gap-1 rounded-lg p-2 text-center transition-all ${
                  selectedAngle === option.id
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "bg-muted/50 hover:bg-muted text-foreground"
                }`}
              >
                <AngleThumbnail
                  angle={option.id}
                  productType={productType}
                  className="h-12 w-12"
                />
                <span className="text-xs font-medium">{option.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Center preview area */}
        <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-muted/20 to-muted/10 p-8">
          <div className="bg-white/5 backdrop-blur-sm rounded-xl border border-border/50 p-8 flex items-center justify-center h-full w-full max-w-2xl">
            <svg viewBox="0 0 1000 640" className="h-full w-full max-h-96">
              <rect x="0" y="0" width="1000" height="640" fill="transparent" />
              {productType === "mug" && renderMugAngle(selectedAngle)}
              {productType === "tote" && renderToteAngle(selectedAngle)}
              {productType === "shirt" && renderShirtAngle(selectedAngle)}
              {productType === "generic" && renderGenericAngle(selectedAngle)}
            </svg>
          </div>
        </div>

        {/* Right info panel */}
        <div className="w-48 border-l border-border bg-card/50 p-4 overflow-y-auto">
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold text-sm mb-2">Selected Angle</h3>
              <p className="text-sm text-muted-foreground">
                {angleOptions.find((o) => o.id === selectedAngle)?.label}
              </p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                {angleOptions.find((o) => o.id === selectedAngle)?.description}
              </p>
            </div>
            <div className="pt-4 border-t border-border">
              <p className="text-xs text-muted-foreground">
                Click on a thumbnail to change the angle view for your product
                design.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// Angle Thumbnail Component
interface AngleThumbnailProps {
  angle: string;
  productType: ProductType;
  className?: string;
}

const AngleThumbnail: React.FC<AngleThumbnailProps> = ({
  angle,
  productType,
  className = "h-8 w-8",
}) => {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      {productType === "mug" && (
        <g>
          {angle === "front" && (
            <>
              <rect
                x="25"
                y="30"
                width="50"
                height="50"
                rx="8"
                fill="#E5E7EB"
                stroke="#6B7280"
                strokeWidth="2"
              />
              <path
                d="M75,40 C85,40 85,65 75,65"
                stroke="#6B7280"
                strokeWidth="4"
                fill="none"
              />
            </>
          )}
          {angle === "back" && (
            <>
              <rect
                x="25"
                y="30"
                width="50"
                height="50"
                rx="8"
                fill="#D1D5DB"
                stroke="#6B7280"
                strokeWidth="2"
              />
              <path
                d="M25,40 C15,40 15,65 25,65"
                stroke="#6B7280"
                strokeWidth="4"
                fill="none"
              />
            </>
          )}
          {angle === "left" && (
            <>
              <rect
                x="30"
                y="30"
                width="35"
                height="50"
                rx="6"
                fill="#D1D5DB"
                stroke="#6B7280"
                strokeWidth="2"
              />
              <path
                d="M65,40 C72,40 72,65 65,65"
                stroke="#6B7280"
                strokeWidth="3"
                fill="none"
              />
            </>
          )}
          {angle === "right" && (
            <>
              <rect
                x="35"
                y="30"
                width="35"
                height="50"
                rx="6"
                fill="#D1D5DB"
                stroke="#6B7280"
                strokeWidth="2"
              />
              <path
                d="M35,40 C28,40 28,65 35,65"
                stroke="#6B7280"
                strokeWidth="3"
                fill="none"
              />
            </>
          )}
          {angle === "detail" && (
            <>
              <circle
                cx="50"
                cy="50"
                r="20"
                fill="#E5E7EB"
                stroke="#6B7280"
                strokeWidth="2"
              />
              <circle cx="45" cy="45" r="4" fill="#2563EB" />
            </>
          )}
        </g>
      )}
      {productType === "tote" && (
        <g>
          {angle === "front" && (
            <>
              <path
                d="M30,25 C32,15 40,15 42,25"
                stroke="#6B7280"
                strokeWidth="3"
                fill="none"
              />
              <path
                d="M58,25 C60,15 68,15 70,25"
                stroke="#6B7280"
                strokeWidth="3"
                fill="none"
              />
              <rect
                x="25"
                y="28"
                width="50"
                height="52"
                rx="4"
                fill="#E5E7EB"
                stroke="#6B7280"
                strokeWidth="2"
              />
            </>
          )}
          {angle === "back" && (
            <>
              <path
                d="M30,25 C32,15 40,15 42,25"
                stroke="#6B7280"
                strokeWidth="3"
                fill="none"
              />
              <path
                d="M58,25 C60,15 68,15 70,25"
                stroke="#6B7280"
                strokeWidth="3"
                fill="none"
              />
              <rect
                x="25"
                y="28"
                width="50"
                height="52"
                rx="4"
                fill="#D1D5DB"
                stroke="#6B7280"
                strokeWidth="2"
              />
            </>
          )}
          {angle === "left" && (
            <>
              <path
                d="M35,25 C37,15 43,15 45,25"
                stroke="#6B7280"
                strokeWidth="3"
                fill="none"
              />
              <rect
                x="30"
                y="28"
                width="25"
                height="52"
                rx="3"
                fill="#D1D5DB"
                stroke="#6B7280"
                strokeWidth="2"
              />
            </>
          )}
          {angle === "right" && (
            <>
              <path
                d="M55,25 C57,15 63,15 65,25"
                stroke="#6B7280"
                strokeWidth="3"
                fill="none"
              />
              <rect
                x="45"
                y="28"
                width="25"
                height="52"
                rx="3"
                fill="#D1D5DB"
                stroke="#6B7280"
                strokeWidth="2"
              />
            </>
          )}
          {angle === "detail" && (
            <>
              <rect
                x="30"
                y="30"
                width="40"
                height="40"
                rx="4"
                fill="#E5E7EB"
                stroke="#6B7280"
                strokeWidth="2"
              />
              <circle cx="50" cy="50" r="8" fill="#2563EB" opacity="0.3" />
            </>
          )}
        </g>
      )}
      {productType === "shirt" && (
        <g>
          {angle === "front" && (
            <>
              <path
                d="M30,30 L45,20 L50,28 L55,28 L60,20 L70,30 L68,70 L32,70 Z"
                fill="#E5E7EB"
                stroke="#6B7280"
                strokeWidth="2"
              />
              <circle cx="42" cy="45" r="3" fill="#2563EB" />
              <circle cx="58" cy="45" r="3" fill="#2563EB" />
            </>
          )}
          {angle === "back" && (
            <>
              <path
                d="M30,30 L45,20 L50,28 L55,28 L60,20 L70,30 L68,70 L32,70 Z"
                fill="#D1D5DB"
                stroke="#6B7280"
                strokeWidth="2"
              />
            </>
          )}
          {angle === "left" && (
            <>
              <path
                d="M40,30 L50,20 L52,28 L65,30 L63,70 L35,70 Z"
                fill="#D1D5DB"
                stroke="#6B7280"
                strokeWidth="2"
              />
            </>
          )}
          {angle === "right" && (
            <>
              <path
                d="M35,30 L48,20 L50,28 L60,30 L62,70 L35,70 Z"
                fill="#D1D5DB"
                stroke="#6B7280"
                strokeWidth="2"
              />
            </>
          )}
          {angle === "detail" && (
            <>
              <rect
                x="30"
                y="35"
                width="40"
                height="30"
                fill="#E5E7EB"
                stroke="#6B7280"
                strokeWidth="2"
              />
              <text
                x="50"
                y="55"
                textAnchor="middle"
                fontSize="12"
                fill="#2563EB"
              >
                LOGO
              </text>
            </>
          )}
        </g>
      )}
    </svg>
  );
};

// Render functions for different angles
const renderMugAngle = (angle: string) => {
  const commonAttrs = { stroke: "#9CA3AF", strokeWidth: "2" };

  if (angle === "front") {
    return (
      <g>
        <rect
          x="350"
          y="210"
          width="300"
          height="280"
          rx="30"
          fill="#F3F4F6"
          {...commonAttrs}
        />
        <path
          d="M650,260 C710,260 710,440 650,440"
          stroke="#9CA3AF"
          strokeWidth="16"
          fill="none"
        />
        <rect
          x="380"
          y="240"
          width="240"
          height="220"
          rx="12"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else if (angle === "back") {
    return (
      <g>
        <rect
          x="350"
          y="210"
          width="300"
          height="280"
          rx="30"
          fill="#D1D5DB"
          {...commonAttrs}
        />
        <path
          d="M350,260 C290,260 290,440 350,440"
          stroke="#9CA3AF"
          strokeWidth="16"
          fill="none"
        />
        <rect
          x="380"
          y="240"
          width="240"
          height="220"
          rx="12"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else if (angle === "left") {
    return (
      <g>
        <rect
          x="400"
          y="210"
          width="200"
          height="280"
          rx="30"
          fill="#E5E7EB"
          {...commonAttrs}
        />
        <path
          d="M600,260 C650,260 650,440 600,440"
          stroke="#9CA3AF"
          strokeWidth="12"
          fill="none"
        />
        <rect
          x="420"
          y="240"
          width="160"
          height="220"
          rx="12"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else if (angle === "right") {
    return (
      <g>
        <rect
          x="400"
          y="210"
          width="200"
          height="280"
          rx="30"
          fill="#E5E7EB"
          {...commonAttrs}
        />
        <path
          d="M400,260 C350,260 350,440 400,440"
          stroke="#9CA3AF"
          strokeWidth="12"
          fill="none"
        />
        <rect
          x="420"
          y="240"
          width="160"
          height="220"
          rx="12"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else {
    return (
      <g>
        <circle cx="500" cy="350" r="120" fill="#F3F4F6" {...commonAttrs} />
        <circle
          cx="500"
          cy="350"
          r="80"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  }
};

const renderToteAngle = (angle: string) => {
  const commonAttrs = { stroke: "#9CA3AF", strokeWidth: "2" };

  if (angle === "front") {
    return (
      <g>
        <path
          d="M300,170 C310,120 390,120 400,170"
          stroke="#9CA3AF"
          strokeWidth="10"
          fill="none"
        />
        <path
          d="M600,170 C610,120 690,120 700,170"
          stroke="#9CA3AF"
          strokeWidth="10"
          fill="none"
        />
        <rect
          x="250"
          y="180"
          width="500"
          height="380"
          rx="24"
          fill="#E5E7EB"
          {...commonAttrs}
        />
        <rect
          x="300"
          y="230"
          width="400"
          height="280"
          rx="8"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else if (angle === "back") {
    return (
      <g>
        <path
          d="M300,170 C310,120 390,120 400,170"
          stroke="#9CA3AF"
          strokeWidth="10"
          fill="none"
        />
        <path
          d="M600,170 C610,120 690,120 700,170"
          stroke="#9CA3AF"
          strokeWidth="10"
          fill="none"
        />
        <rect
          x="250"
          y="180"
          width="500"
          height="380"
          rx="24"
          fill="#D1D5DB"
          {...commonAttrs}
        />
        <rect
          x="300"
          y="230"
          width="400"
          height="280"
          rx="8"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else if (angle === "left") {
    return (
      <g>
        <path
          d="M320,170 C325,120 380,120 385,170"
          stroke="#9CA3AF"
          strokeWidth="8"
          fill="none"
        />
        <rect
          x="280"
          y="180"
          width="250"
          height="380"
          rx="24"
          fill="#E5E7EB"
          {...commonAttrs}
        />
        <rect
          x="310"
          y="230"
          width="190"
          height="280"
          rx="8"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else if (angle === "right") {
    return (
      <g>
        <path
          d="M615,170 C620,120 675,120 680,170"
          stroke="#9CA3AF"
          strokeWidth="8"
          fill="none"
        />
        <rect
          x="470"
          y="180"
          width="250"
          height="380"
          rx="24"
          fill="#E5E7EB"
          {...commonAttrs}
        />
        <rect
          x="500"
          y="230"
          width="190"
          height="280"
          rx="8"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else {
    return (
      <g>
        <rect
          x="350"
          y="200"
          width="300"
          height="300"
          rx="20"
          fill="#E5E7EB"
          {...commonAttrs}
        />
        <rect
          x="380"
          y="240"
          width="240"
          height="220"
          rx="10"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  }
};

const renderShirtAngle = (angle: string) => {
  const commonAttrs = { stroke: "#9CA3AF", strokeWidth: "2" };

  if (angle === "front") {
    return (
      <g>
        <path
          d="M280,180 L380,120 L450,170 L550,170 L620,120 L720,180 L700,520 L300,520 Z"
          fill="#E5E7EB"
          {...commonAttrs}
        />
        <rect
          x="380"
          y="250"
          width="240"
          height="220"
          rx="12"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else if (angle === "back") {
    return (
      <g>
        <path
          d="M280,180 L380,120 L450,170 L550,170 L620,120 L720,180 L700,520 L300,520 Z"
          fill="#D1D5DB"
          {...commonAttrs}
        />
        <rect
          x="380"
          y="250"
          width="240"
          height="220"
          rx="12"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else if (angle === "left") {
    return (
      <g>
        <path
          d="M350,180 L400,130 L450,170 L520,520 L350,520 Z"
          fill="#D1D5DB"
          {...commonAttrs}
        />
        <rect
          x="370"
          y="250"
          width="120"
          height="220"
          rx="12"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else if (angle === "right") {
    return (
      <g>
        <path
          d="M550,180 L600,130 L650,170 L650,520 L480,520 Z"
          fill="#D1D5DB"
          {...commonAttrs}
        />
        <rect
          x="510"
          y="250"
          width="120"
          height="220"
          rx="12"
          fill="transparent"
          stroke="#2563EB"
          strokeDasharray="8 6"
        />
      </g>
    );
  } else {
    return (
      <g>
        <rect
          x="350"
          y="200"
          width="300"
          height="300"
          rx="20"
          fill="#E5E7EB"
          {...commonAttrs}
        />
        <text
          x="500"
          y="350"
          textAnchor="middle"
          fontSize="40"
          fill="#2563EB"
          opacity="0.5"
        >
          DETAIL
        </text>
      </g>
    );
  }
};

const renderGenericAngle = (angle: string) => {
  const opacityMap: { [key: string]: number } = {
    front: 1,
    back: 0.7,
    left: 0.85,
    right: 0.85,
    detail: 1,
  };

  return (
    <g opacity={opacityMap[angle] || 1}>
      <rect
        x="300"
        y="180"
        width="400"
        height="300"
        rx="16"
        fill="#F3F4F6"
        stroke="#9CA3AF"
        strokeWidth="2"
      />
      <rect
        x="330"
        y="210"
        width="340"
        height="240"
        rx="8"
        fill="transparent"
        stroke="#2563EB"
        strokeDasharray="8 6"
      />
    </g>
  );
};
const MockupSVG: React.FC<{
  type: "tote" | "mug" | "shirt" | "generic";
  angle?: string;
}> = ({ type, angle = "front" }) => {
  return (
    <svg
      className="pointer-events-none absolute inset-0"
      viewBox="0 0 1000 640"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Background */}
      <rect x="0" y="0" width="1000" height="640" fill="transparent" />
      {type === "tote" && (
        <g>
          {/* Handles */}
          <path
            d="M300,170 C310,120 390,120 400,170"
            stroke="#9CA3AF"
            strokeWidth="10"
            fill="none"
          />
          <path
            d="M600,170 C610,120 690,120 700,170"
            stroke="#9CA3AF"
            strokeWidth="10"
            fill="none"
          />
          {/* Bag body */}
          <rect
            x="250"
            y="180"
            width="500"
            height="380"
            rx="24"
            fill="#E5E7EB"
            stroke="#9CA3AF"
            strokeWidth="2"
          />
          {/* Print area indicator */}
          <rect
            x="300"
            y="230"
            width="400"
            height="280"
            rx="8"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="8 6"
          />
        </g>
      )}
      {type === "mug" && (
        <g>
          {/* Mug body */}
          <rect
            x="350"
            y="210"
            width="300"
            height="280"
            rx="30"
            fill="#F3F4F6"
            stroke="#9CA3AF"
            strokeWidth="2"
          />
          {/* Handle */}
          <path
            d="M650,260 C710,260 710,440 650,440"
            stroke="#9CA3AF"
            strokeWidth="16"
            fill="none"
          />
          {/* Print area */}
          <rect
            x="380"
            y="240"
            width="240"
            height="220"
            rx="12"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="8 6"
          />
        </g>
      )}
      {type === "shirt" && (
        <g>
          {/* Shirt silhouette */}
          <path
            d="M280,180 L380,120 L450,170 L550,170 L620,120 L720,180 L700,520 L300,520 Z"
            fill="#E5E7EB"
            stroke="#9CA3AF"
            strokeWidth="2"
          />
          {/* Print area */}
          <rect
            x="380"
            y="250"
            width="240"
            height="220"
            rx="12"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="8 6"
          />
        </g>
      )}
      {type === "generic" && (
        <g>
          <rect
            x="300"
            y="180"
            width="400"
            height="300"
            rx="16"
            fill="#F3F4F6"
            stroke="#9CA3AF"
            strokeWidth="2"
          />
          <rect
            x="330"
            y="210"
            width="340"
            height="240"
            rx="8"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="8 6"
          />
        </g>
      )}
    </svg>
  );
};

// Small template icon previews
const MockupPreviewSVG: React.FC<{ type: "tote" | "mug" | "shirt" }> = ({
  type,
}) => {
  return (
    <svg viewBox="0 0 100 64" className="w-8 h-8" aria-hidden>
      {type === "tote" && (
        <g>
          <rect
            x="25"
            y="18"
            width="50"
            height="38"
            rx="6"
            fill="#E5E7EB"
            stroke="#9CA3AF"
            strokeWidth="1.5"
          />
          <path
            d="M30,18 C32,10 48,10 50,18"
            stroke="#9CA3AF"
            strokeWidth="4"
            fill="none"
          />
          <path
            d="M70,18 C72,10 88,10 90,18"
            stroke="#9CA3AF"
            strokeWidth="4"
            fill="none"
          />
        </g>
      )}
      {type === "mug" && (
        <g>
          <rect
            x="35"
            y="18"
            width="30"
            height="28"
            rx="8"
            fill="#F3F4F6"
            stroke="#9CA3AF"
            strokeWidth="1.5"
          />
          <path
            d="M65,24 C75,24 75,40 65,40"
            stroke="#9CA3AF"
            strokeWidth="5"
            fill="none"
          />
        </g>
      )}
      {type === "shirt" && (
        <g>
          <path
            d="M28,18 L38,12 L45,16 L55,16 L62,12 L72,18 L70,54 L30,54 Z"
            fill="#E5E7EB"
            stroke="#9CA3AF"
            strokeWidth="1.5"
          />
        </g>
      )}
    </svg>
  );
};

export default Editor;
