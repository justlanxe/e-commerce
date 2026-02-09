import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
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
  RotateCcw,
  RotateCw,
} from "lucide-react";
import Header from "../components/Header";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ScrollArea } from "../components/ui/scroll-area";
import { Select } from "../components/ui/select";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../components/ui/tabs";
import {
  useFabricCanvas,
  MUG_ZONES,
  type MugZone,
} from "../hooks/useFabricCanvas";
import { apiService } from "../services/api";
import { warpDesignForMug, type WarpAngle } from "../lib/warpUtils";
// Lightweight DOM-to-image export for PNG
import { toPng } from "html-to-image";
// Lightweight PDF export from image
import { jsPDF } from "jspdf";
import Mug3DPreview from "../components/Mug3DPreview";
import ToteBag3DPreview from "../components/ToteBag3DPreview";
import Shirt3DPreview from "../components/Shirt3DPreview";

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
    getCssVarHex("--foreground", "#111827"),
  );
  const [canvasBg, setCanvasBg] = useState(() =>
    getCssVarHex("--background", "#ffffff"),
  );

  // Undo/Redo history state
  const [history, setHistory] = useState<string[]>([]);
  const [historyStep, setHistoryStep] = useState<number>(-1);

  // Angle selector state
  const [angleModalOpen, setAngleModalOpen] = useState(false);
  const [selectedAngle, setSelectedAngle] = useState<string>("front");

  // Sidebar visibility states
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);
  const [showPreview, setShowPreview] = useState(true);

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
    setMugMode,
    mugMode,
    activeZone,
    setActiveZone,
    scrollToZone,
    zoomIn,
    zoomOut,
    resetZoom,
    zoomLevel,
    isPanning,
  } = useFabricCanvas({
    backgroundColor: canvasBg,
  });

  // Fullscreen state
  const [isCanvasFullscreen, setIsCanvasFullscreen] = useState(false);
  const [isPreviewFullscreen, setIsPreviewFullscreen] = useState(false);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  // Fullscreen toggle functions
  const toggleCanvasFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current
        .requestFullscreen()
        .then(() => {
          setIsCanvasFullscreen(true);
        })
        .catch(console.error);
    } else {
      document
        .exitFullscreen()
        .then(() => {
          setIsCanvasFullscreen(false);
        })
        .catch(console.error);
    }
  }, []);

  const togglePreviewFullscreen = useCallback(() => {
    if (!previewContainerRef.current) return;
    if (!document.fullscreenElement) {
      previewContainerRef.current
        .requestFullscreen()
        .then(() => {
          setIsPreviewFullscreen(true);
        })
        .catch(console.error);
    } else {
      document
        .exitFullscreen()
        .then(() => {
          setIsPreviewFullscreen(false);
        })
        .catch(console.error);
    }
  }, []);

  // Listen for fullscreen changes
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsCanvasFullscreen(false);
        setIsPreviewFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  // Keyboard shortcuts for toggling panels
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      // Toggle left sidebar with '1'
      if (e.key === "1" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const activeElement = document.activeElement;
        if (
          activeElement?.tagName !== "INPUT" &&
          activeElement?.tagName !== "TEXTAREA"
        ) {
          setLeftSidebarOpen((prev) => !prev);
        }
      }
      // Toggle right sidebar with '2'
      if (e.key === "2" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const activeElement = document.activeElement;
        if (
          activeElement?.tagName !== "INPUT" &&
          activeElement?.tagName !== "TEXTAREA"
        ) {
          setRightSidebarOpen((prev) => !prev);
        }
      }
      // Toggle preview with '3'
      if (e.key === "3" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const activeElement = document.activeElement;
        if (
          activeElement?.tagName !== "INPUT" &&
          activeElement?.tagName !== "TEXTAREA"
        ) {
          setShowPreview((prev) => !prev);
        }
      }
    };
    document.addEventListener("keydown", handleKeyPress);
    return () => document.removeEventListener("keydown", handleKeyPress);
  }, []);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);

  // State for canvas preview on the product mockup
  const [canvasPreviewUrl, setCanvasPreviewUrl] = useState<string>("");

  // Warped previews for mug angles (cylindrical distortion)
  const [warpedPreviews, setWarpedPreviews] = useState<
    Record<WarpAngle, string>
  >({
    front: "",
    back: "",
    left: "",
    right: "",
    detail: "",
  });
  const warpDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track active selection for live updates
  const [activeKind, setActiveKind] = useState<"none" | "text" | "image">(
    "none",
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

    const fetchById = async () => {
      if (immediate) {
        setProductType(immediate as ProductType);
      }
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

  // Auto-enable mug mode when product type is mug
  useEffect(() => {
    if (productType === "mug") {
      setMugMode(true);
    } else {
      setMugMode(false);
    }
  }, [productType, setMugMode]);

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
      canvas.set({ backgroundColor: canvasBg });
      canvas.renderAll();
    }
  }, [canvas, canvasBg]);

  // Sync active zone with preview angle for mugs
  useEffect(() => {
    if (!mugMode || productType !== "mug" || !activeZone) return;

    // Map zones to preview angles
    const zoneToAngle: Record<MugZone, string> = {
      "left-wrap": "left",
      front: "front",
      "right-wrap": "right",
      back: "back",
    };

    const mappedAngle = zoneToAngle[activeZone];
    if (mappedAngle && mappedAngle !== selectedAngle) {
      setSelectedAngle(mappedAngle);
    }
  }, [activeZone, mugMode, productType, selectedAngle]);

  const canvasHint = useMemo(
    () => `${fontFamily} • ${fontSize}px • ${color.toUpperCase()}`,
    [fontFamily, fontSize, color],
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
        key === "shirt" ? "shirts" : key === "tote" ? "tote-bags" : "mugs",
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
    if (!active || !active.type?.includes("image")) return;
    const { left = 0, top = 0, scaleX = 1, scaleY = 1 } = active;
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
    // @ts-ignore - fabric.js clone method
    active.clone().then((cloned) => {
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
    // @ts-ignore - accessing custom name property
    const safe = objects.find((o) => o.name === "printArea");
    if (!safe) return null;
    const b = safe.getBoundingRect();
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

  // Undo/Redo functions with ref to avoid stale closures
  const historyRef = useRef<string[]>([]);
  const historyStepRef = useRef<number>(-1);
  const isLoadingHistoryRef = useRef<boolean>(false);

  const saveToHistory = useCallback(() => {
    if (!canvas || isLoadingHistoryRef.current) return;
    const json = JSON.stringify(canvas.toJSON());

    // Remove any future history if we're not at the end
    if (historyStepRef.current < historyRef.current.length - 1) {
      historyRef.current = historyRef.current.slice(
        0,
        historyStepRef.current + 1,
      );
    }

    historyRef.current.push(json);
    historyStepRef.current = historyRef.current.length - 1;

    // Update state to trigger re-renders
    setHistory([...historyRef.current]);
    setHistoryStep(historyStepRef.current);
  }, [canvas]);

  const undo = useCallback(() => {
    if (!canvas || historyStepRef.current <= 0) return;

    isLoadingHistoryRef.current = true;
    historyStepRef.current -= 1;

    const json = historyRef.current[historyStepRef.current];
    canvas.loadFromJSON(json, () => {
      canvas.renderAll();
      setHistoryStep(historyStepRef.current);
      isLoadingHistoryRef.current = false;
    });
  }, [canvas]);

  const redo = useCallback(() => {
    if (!canvas || historyStepRef.current >= historyRef.current.length - 1)
      return;

    isLoadingHistoryRef.current = true;
    historyStepRef.current += 1;

    const json = historyRef.current[historyStepRef.current];
    canvas.loadFromJSON(json, () => {
      canvas.renderAll();
      setHistoryStep(historyStepRef.current);
      isLoadingHistoryRef.current = false;
    });
  }, [canvas]);

  // Keep Fabric safe area in sync with SVG print area for accurate placement
  const updateSafeAreaToProductType = useCallback(() => {
    if (!canvas) return;
    const objects = canvas.getObjects();
    // @ts-ignore - accessing custom name property
    const safe = objects.find((o) => o.name === "printArea");
    if (!safe) return;
    const W = canvas.getWidth();
    const H = canvas.getHeight();

    // For mugs in wrap mode, use panoramic dimensions (4:1 aspect ratio for full cylinder wrap)
    // This allows editing across all 4 zones: Left Wrap (25%), Front (25%), Right Wrap (25%), Back (25%)
    const mugPanoramic = mugMode && productType === "mug";

    // Sizes derived from MockupSVG viewBox (1000x640) but centered for visual alignment
    const rects = {
      tote: {
        width: 0.4 * W,
        height: (280 / 640) * H,
      },
      mug: mugPanoramic
        ? {
            // Panoramic mode: full width minus padding, maintains good height
            width: W * 0.92,
            height: H * 0.5,
          }
        : {
            // Single zone mode (legacy): smaller area for single angle editing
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
    safe.set({
      left,
      top,
      width: cfg.width,
      height: cfg.height,
    });
    safe.setCoords();
    canvas.renderAll();
  }, [canvas, productType, mugMode]);

  useEffect(() => {
    updateSafeAreaToProductType();
  }, [canvas, productType, mugMode, updateSafeAreaToProductType]);

  // Update canvas preview whenever canvas changes
  useEffect(() => {
    if (!canvas) return;

    const updatePreview = () => {
      // Small delay to ensure rendering is complete
      setTimeout(() => {
        try {
          // Get the print area bounds for cropping
          const objects = canvas.getObjects();
          // @ts-ignore - accessing custom name property
          const printArea = objects.find((o) => o.name === "printArea");

          console.log(
            "[Editor] Generating canvas preview, printArea found:",
            !!printArea,
          );

          if (!printArea) {
            const dataUrl = canvas.toDataURL({
              format: "png",
              quality: 1,
              multiplier: 2,
            });
            console.log(
              "[Editor] Canvas preview generated (full), length:",
              dataUrl.length,
            );
            setCanvasPreviewUrl(dataUrl);
            return;
          }

          // Hide all guides for clean export
          const guidesAndLabels = objects.filter((o) => {
            // @ts-ignore
            const name = o.name || "";
            return (
              name === "printArea" ||
              name.startsWith("zoneGuide-") ||
              name.startsWith("zoneLabel-")
            );
          });

          const originalVisibility = guidesAndLabels.map((o) => o.visible);
          guidesAndLabels.forEach((o) => o.set({ visible: false }));
          canvas.renderAll();

          const safeBounds = printArea.getBoundingRect();
          console.log("[Editor] Safe bounds:", safeBounds);

          const dataUrl = canvas.toDataURL({
            format: "png",
            quality: 1,
            multiplier: 2,
            left: safeBounds.left,
            top: safeBounds.top,
            width: safeBounds.width,
            height: safeBounds.height,
          });

          guidesAndLabels.forEach((o, i) =>
            o.set({ visible: originalVisibility[i] }),
          );
          canvas.renderAll();

          console.log(
            "[Editor] Canvas preview generated (cropped), length:",
            dataUrl.length,
          );
          setCanvasPreviewUrl(dataUrl);
        } catch (error) {
          console.error("Error generating canvas preview:", error);
        }
      }, 50);
    };

    // Update preview on various canvas events
    canvas.on("object:added", updatePreview);
    canvas.on("object:modified", updatePreview);
    canvas.on("object:removed", updatePreview);
    canvas.on("selection:updated", updatePreview);
    canvas.on("selection:cleared", updatePreview);

    // Initial preview
    updatePreview();

    return () => {
      canvas.off("object:added", updatePreview);
      canvas.off("object:modified", updatePreview);
      canvas.off("object:removed", updatePreview);
      canvas.off("selection:updated", updatePreview);
      canvas.off("selection:cleared", updatePreview);
    };
  }, [canvas]);

  // Generate warped previews for mug product type
  useEffect(() => {
    if (productType !== "mug" || !canvasPreviewUrl) {
      return;
    }

    // Debounce warp generation
    if (warpDebounceRef.current) {
      clearTimeout(warpDebounceRef.current);
    }

    warpDebounceRef.current = setTimeout(async () => {
      const angles: WarpAngle[] = ["front", "back", "left", "right", "detail"];
      const newPreviews: Record<WarpAngle, string> = {
        front: "",
        back: "",
        left: "",
        right: "",
        detail: "",
      };

      try {
        // Generate warped previews for all angles in parallel
        const results = await Promise.all(
          angles.map(async (angle) => {
            const warped = await warpDesignForMug(
              canvasPreviewUrl,
              angle,
              260, // Match the mug print area width
              210, // Match the mug print area height
            );
            return { angle, warped };
          }),
        );

        results.forEach(({ angle, warped }) => {
          newPreviews[angle] = warped;
        });

        setWarpedPreviews(newPreviews);
      } catch (error) {
        console.error("Error generating warped previews:", error);
      }
    }, 150);

    return () => {
      if (warpDebounceRef.current) {
        clearTimeout(warpDebounceRef.current);
      }
    };
  }, [canvasPreviewUrl, productType]);

  // Track canvas changes for undo/redo
  useEffect(() => {
    if (!canvas) return;

    // Initialize history with current canvas state
    const initialJson = JSON.stringify(canvas.toJSON());
    historyRef.current = [initialJson];
    historyStepRef.current = 0;
    // Use timeout to avoid synchronous setState in effect
    requestAnimationFrame(() => {
      setHistory([initialJson]);
      setHistoryStep(0);
    });

    const onObjectChange = () => {
      saveToHistory();
    };

    canvas.on("object:added", onObjectChange);
    canvas.on("object:modified", onObjectChange);
    canvas.on("object:removed", onObjectChange);

    return () => {
      canvas.off("object:added", onObjectChange);
      canvas.off("object:modified", onObjectChange);
      canvas.off("object:removed", onObjectChange);
    };
  }, [canvas, saveToHistory]);

  // Selection listeners for live UI binding
  useEffect(() => {
    if (!canvas) return;
    const onSelect = () => {
      const active = canvas.getActiveObject();
      if (!active) {
        setActiveKind("none");
        return;
      }
      const type = active.type || "";
      if (type.includes("i-text") || type.includes("text")) {
        // @ts-ignore - IText properties
        const textObj = active;
        setActiveKind("text");
        setActiveTextValue(textObj.text || "");
        setFontFamily(textObj.fontFamily || fontFamily);
        setFontSize(textObj.fontSize || fontSize);
        setFontWeight(
          (textObj.fontWeight as number) >= 700
            ? 700
            : (textObj.fontWeight as number) >= 600
              ? 600
              : (textObj.fontWeight as number) >= 500
                ? 500
                : 400,
        );
        setColor((textObj.fill as string) || color);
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
  }, [canvas, color, fontFamily, fontSize, fontWeight]);

  const applyActiveTextUpdates = () => {
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active) return;
    // @ts-ignore - IText properties
    const textObj = active;
    textObj.set({
      text: activeTextValue,
      fontFamily,
      fontSize,
      fontWeight,
      fill: color,
    });
    textObj.setCoords();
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

      <div className="relative flex flex-1 overflow-hidden">
        {/* Left Sidebar - Collapsible */}
        <aside
          className={`border-r border-border bg-white dark:bg-card/70 transition-all duration-300 ease-in-out ${
            leftSidebarOpen ? "w-[280px]" : "w-0"
          } overflow-hidden`}
        >
          <div className="w-[280px] h-full">
            {" "}
            {/* Keep inner width fixed */}
            <div className="p-5">
              <div className="mb-6 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center">
                    <svg
                      className="h-5 w-5 text-white"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path d="M10.75 2.75a.75.75 0 00-1.5 0v8.614L6.295 8.235a.75.75 0 10-1.09 1.03l4.25 4.5a.75.75 0 001.09 0l4.25-4.5a.75.75 0 00-1.09-1.03l-2.955 3.129V2.75z" />
                      <path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z" />
                    </svg>
                  </div>
                  <h2 className="text-xl font-bold text-foreground">Design</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  Create something amazing
                </p>
              </div>
              <Tabs
                defaultValue="templates"
                value={activeTab}
                onValueChange={setActiveTab}
                className="space-y-4"
              >
                <TabsList className="w-full grid grid-cols-3 gap-2 bg-transparent p-0">
                  <TabsTrigger
                    value="templates"
                    className="flex flex-col items-center gap-1.5 py-3 rounded-xl data-[state=active]:bg-purple-50 dark:data-[state=active]:bg-purple-500/10 data-[state=active]:text-purple-600 dark:data-[state=active]:text-purple-400 data-[state=active]:shadow-sm"
                  >
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 5a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 16a1 1 0 011-1h4a1 1 0 011 1v3a1 1 0 01-1 1H5a1 1 0 01-1-1v-3zM14 16a1 1 0 011-1h4a1 1 0 011 1v3a1 1 0 01-1 1h-4a1 1 0 01-1-1v-3z"
                      />
                    </svg>
                    <span className="text-xs font-medium">Templates</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="text"
                    className="flex flex-col items-center gap-1.5 py-3 rounded-xl data-[state=active]:bg-blue-50 dark:data-[state=active]:bg-blue-500/10 data-[state=active]:text-blue-600 dark:data-[state=active]:text-blue-400 data-[state=active]:shadow-sm"
                  >
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    <span className="text-xs font-medium">Text</span>
                  </TabsTrigger>
                  <TabsTrigger
                    value="uploads"
                    className="flex flex-col items-center gap-1.5 py-3 rounded-xl data-[state=active]:bg-green-50 dark:data-[state=active]:bg-green-500/10 data-[state=active]:text-green-600 dark:data-[state=active]:text-green-400 data-[state=active]:shadow-sm"
                  >
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                      />
                    </svg>
                    <span className="text-xs font-medium">Uploads</span>
                  </TabsTrigger>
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
                            className={`group relative flex w-full items-center gap-3 rounded-2xl border bg-white dark:bg-background p-3 text-left transition-all duration-200 ${
                              isLocked
                                ? "cursor-not-allowed opacity-50"
                                : "hover:border-purple-300 dark:hover:border-purple-500/60 hover:shadow-lg hover:scale-[1.02]"
                            } ${
                              productType === tpl.key
                                ? "border-purple-500 bg-purple-50 dark:bg-purple-500/5 shadow-md ring-2 ring-purple-100 dark:ring-purple-500/20"
                                : "border-border hover:bg-gray-50 dark:hover:bg-card"
                            }`}
                          >
                            <div className="size-14 shrink-0 rounded-xl bg-gradient-to-br from-gray-100 to-gray-200 dark:from-muted/60 dark:to-muted/40 flex items-center justify-center relative shadow-sm">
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
                    <div className="space-y-3 pr-1">
                      <Button
                        className="w-full h-12 rounded-xl bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600 text-white font-semibold shadow-md"
                        onClick={() => handleAddText()}
                      >
                        <svg
                          className="h-5 w-5 mr-2"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 4v16m8-8H4"
                          />
                        </svg>
                        Add Text
                      </Button>

                      {textBlocks.map((block) => (
                        <div
                          key={block.title}
                          className="group rounded-2xl border border-border bg-white dark:bg-background p-4 hover:shadow-md hover:border-blue-200 dark:hover:border-blue-500/40 transition-all duration-200"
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
                              className="rounded-lg bg-blue-500 text-white hover:bg-blue-600 font-medium px-4 opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={() => handleAddText(block.title)}
                            >
                              Add
                            </Button>
                          </div>
                        </div>
                      ))}

                      <div className="rounded-2xl border border-dashed border-purple-200 dark:border-purple-500/30 bg-gradient-to-br from-purple-50 to-blue-50 dark:from-purple-500/5 dark:to-blue-500/5 p-6 text-center">
                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-purple-100 dark:bg-purple-500/20 mb-3">
                          <svg
                            className="h-6 w-6 text-purple-600 dark:text-purple-400"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
                            />
                          </svg>
                        </div>
                        <p className="text-sm font-semibold text-foreground mb-1">
                          AI Text Ideas
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Coming soon: Get instant creative suggestions
                        </p>
                      </div>
                    </div>
                  </ScrollArea>
                </TabsContent>

                <TabsContent value="uploads">
                  <div className="h-[calc(100vh-180px)]">
                    <div
                      className="flex h-full flex-col items-center justify-center gap-5 rounded-2xl border-2 border-dashed border-green-300 dark:border-green-500/40 bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-500/5 dark:to-emerald-500/5 p-8 text-center transition-all hover:border-green-400 dark:hover:border-green-500/60 hover:bg-green-50 dark:hover:bg-green-500/10"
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

                      <div className="flex size-16 items-center justify-center rounded-full bg-gradient-to-br from-green-400 to-emerald-500 text-white shadow-lg">
                        <Upload className="h-8 w-8" />
                      </div>
                      <div className="space-y-2">
                        <p className="text-base font-bold text-foreground">
                          Drop your images here
                        </p>
                        <p className="text-sm text-muted-foreground">
                          PNG, JPG up to 10MB • Auto-fitted to canvas
                        </p>
                      </div>
                      <div className="flex gap-3">
                        <Button
                          className="rounded-xl bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white font-semibold px-6 shadow-md"
                          onClick={triggerFileInput}
                        >
                          Upload Image
                        </Button>
                        <Button
                          className="rounded-xl"
                          variant="outline"
                          onClick={triggerFileInput}
                        >
                          Browse
                        </Button>
                      </div>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            </div>{" "}
            {/* Close p-5 div */}
          </div>{" "}
          {/* Close w-[280px] h-full div */}
        </aside>

        {/* Main Canvas Area */}
        <section className="flex min-w-0 flex-1 flex-col bg-gradient-to-br from-gray-50 via-white to-gray-50 dark:from-muted/30 dark:via-background dark:to-muted/30 relative">
          {/* Floating Toggle Buttons */}
          <div className="absolute top-4 left-4 z-10 flex gap-2">
            <Button
              onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
              size="sm"
              variant="outline"
              className="rounded-full h-10 w-10 p-0 shadow-lg bg-white dark:bg-card hover:scale-110 transition-transform"
              title={
                leftSidebarOpen
                  ? "Hide sidebar (Press 1)"
                  : "Show sidebar (Press 1)"
              }
            >
              <svg
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                {leftSidebarOpen ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M11 19l-7-7 7-7m8 14l-7-7 7-7"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 5l7 7-7 7M5 5l7 7-7 7"
                  />
                )}
              </svg>
            </Button>
          </div>

          <div className="absolute top-4 right-4 z-10 flex gap-2">
            <Button
              onClick={() => setShowPreview(!showPreview)}
              size="sm"
              variant="outline"
              className="rounded-full h-10 px-4 shadow-lg bg-white dark:bg-card hover:scale-105 transition-transform"
              title={
                showPreview
                  ? "Hide preview (Press 3)"
                  : "Show preview (Press 3)"
              }
            >
              <svg
                className="h-4 w-4 mr-1.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                {showPreview ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                  />
                )}
              </svg>
              <span className="text-xs font-medium">
                {showPreview ? "Hide" : "Show"}
              </span>
            </Button>
            <Button
              onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
              size="sm"
              variant="outline"
              className="rounded-full h-10 w-10 p-0 shadow-lg bg-white dark:bg-card hover:scale-110 transition-transform"
              title={
                rightSidebarOpen
                  ? "Hide properties (Press 2)"
                  : "Show properties (Press 2)"
              }
            >
              <svg
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                {rightSidebarOpen ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 5l7 7-7 7M5 5l7 7-7 7"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M11 19l-7-7 7-7m8 14l-7-7 7-7"
                  />
                )}
              </svg>
            </Button>
          </div>

          <main className="flex flex-1 flex-col overflow-auto p-6 lg:p-8 xl:p-10">
            <div className="mx-auto flex h-full w-full max-w-6xl flex-col items-center justify-center px-2 xl:max-w-7xl gap-4">
              <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-white/90 dark:bg-background/80 p-4 shadow-lg backdrop-blur-xl">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center shadow-md">
                      <span className="text-white font-bold text-lg">
                        {productType.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-foreground">
                          {productType === "generic"
                            ? "Custom Product"
                            : productType.charAt(0).toUpperCase() +
                              productType.slice(1)}
                        </h3>
                        <span className="inline-flex items-center gap-1 rounded-full bg-green-100 dark:bg-green-500/20 px-2.5 py-0.5 text-[11px] font-medium text-green-700 dark:text-green-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse"></span>
                          Saved
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Last edited just now
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={() => setAngleModalOpen(true)}
                    variant="outline"
                    size="sm"
                    className="rounded-xl border-purple-200 dark:border-purple-500/30 hover:bg-purple-50 dark:hover:bg-purple-500/10 hover:border-purple-300 dark:hover:border-purple-500/50"
                  >
                    <svg
                      className="h-4 w-4 mr-1.5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                    View
                  </Button>
                  <div className="h-6 w-px bg-border mx-1"></div>
                  <Button
                    onClick={undo}
                    disabled={historyStep <= 0}
                    variant="ghost"
                    size="sm"
                    title="Undo (Ctrl+Z)"
                    className="gap-2 rounded-xl hover:bg-gray-100 dark:hover:bg-muted disabled:opacity-30"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span className="hidden sm:inline">Undo</span>
                  </Button>
                  <Button
                    onClick={redo}
                    disabled={historyStep >= history.length - 1}
                    variant="ghost"
                    size="sm"
                    title="Redo (Ctrl+Y)"
                    className="gap-2 rounded-xl hover:bg-gray-100 dark:hover:bg-muted disabled:opacity-30"
                  >
                    <RotateCw className="h-4 w-4" />
                    <span className="hidden sm:inline">Redo</span>
                  </Button>
                </div>
              </div>

              {/* Split view: Canvas on left, Mockup preview on right */}
              <div
                className={`flex w-full gap-6 h-[640px] transition-all duration-300 ${!showPreview ? "justify-center" : ""}`}
              >
                {/* Canvas editor with mug zone selector */}
                <div
                  className={`flex-1 ${!showPreview ? "max-w-5xl" : ""} min-w-0 flex flex-col gap-2`}
                >
                  {/* Mug Zone Selector - Only shown when in mug mode */}
                  {mugMode && productType === "mug" && (
                    <div className="flex items-center gap-2 p-2 bg-card/80 rounded-xl border border-border">
                      <span className="text-xs font-medium text-muted-foreground mr-2">
                        Zones:
                      </span>
                      {MUG_ZONES.map((zone) => (
                        <button
                          key={zone.id}
                          onClick={() => {
                            setActiveZone(zone.id);
                            scrollToZone(zone.id);
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                            activeZone === zone.id
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                          }`}
                          style={{
                            borderLeft: `3px solid ${zone.color}`,
                          }}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: zone.color }}
                          />
                          {zone.label}
                        </button>
                      ))}
                      <div className="ml-auto text-xs text-muted-foreground">
                        Design wraps around entire mug
                      </div>
                    </div>
                  )}

                  <div
                    ref={containerRef}
                    className={`relative flex-1 min-w-0 overflow-hidden rounded-3xl border border-dashed border-primary/40 bg-gradient-to-br from-background via-background to-muted/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] ${
                      printPreview
                        ? paperSize === "a4"
                          ? "print-preview-a4"
                          : "print-preview-letter"
                        : ""
                    }`}
                  >
                    {/* Canvas editor layer */}
                    <canvas ref={canvasRef} className="block h-full w-full" />
                    <div className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(circle_at_1px_1px,_#e5e7eb_1px,_transparent_0)] [background-size:24px_24px] dark:bg-[radial-gradient(circle_at_1px_1px,_#1f2937_1px,_transparent_0)]" />
                    <div className="pointer-events-none absolute bottom-4 right-4 rounded-lg bg-background/90 px-4 py-2 text-xs text-muted-foreground shadow-sm">
                      {canvasHint}
                    </div>

                    {/* Zone indicator overlay for mug mode */}
                    {mugMode && productType === "mug" && activeZone && (
                      <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-2 rounded-lg bg-background/95 px-3 py-1.5 shadow-sm border border-border">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              MUG_ZONES.find((z) => z.id === activeZone)
                                ?.color || "#22c55e",
                          }}
                        />
                        <span className="text-xs font-medium">
                          Editing:{" "}
                          {MUG_ZONES.find((z) => z.id === activeZone)?.label ||
                            "Zone"}
                        </span>
                      </div>
                    )}

                    {/* Zoom controls */}
                    <div className="absolute bottom-4 left-4 flex items-center gap-1 rounded-lg bg-background/95 px-2 py-1 shadow-sm border border-border">
                      <button
                        type="button"
                        onClick={zoomOut}
                        className="p-1.5 hover:bg-muted rounded transition-colors"
                        title="Zoom out"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="11" cy="11" r="8" />
                          <line x1="21" y1="21" x2="16.65" y2="16.65" />
                          <line x1="8" y1="11" x2="14" y2="11" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={resetZoom}
                        className="px-2 py-1 text-xs font-medium hover:bg-muted rounded transition-colors min-w-[48px]"
                        title="Reset zoom"
                      >
                        {Math.round(zoomLevel * 100)}%
                      </button>
                      <button
                        type="button"
                        onClick={zoomIn}
                        className="p-1.5 hover:bg-muted rounded transition-colors"
                        title="Zoom in"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="11" cy="11" r="8" />
                          <line x1="21" y1="21" x2="16.65" y2="16.65" />
                          <line x1="11" y1="8" x2="11" y2="14" />
                          <line x1="8" y1="11" x2="14" y2="11" />
                        </svg>
                      </button>
                      {isPanning && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          Panning...
                        </span>
                      )}
                      <div className="w-px h-4 bg-border mx-1" />
                      <button
                        type="button"
                        onClick={toggleCanvasFullscreen}
                        className="p-1.5 hover:bg-muted rounded transition-colors"
                        title={
                          isCanvasFullscreen ? "Exit fullscreen" : "Fullscreen"
                        }
                      >
                        {isCanvasFullscreen ? (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polyline points="4 14 10 14 10 20" />
                            <polyline points="20 10 14 10 14 4" />
                            <line x1="14" y1="10" x2="21" y2="3" />
                            <line x1="3" y1="21" x2="10" y2="14" />
                          </svg>
                        ) : (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polyline points="15 3 21 3 21 9" />
                            <polyline points="9 21 3 21 3 15" />
                            <line x1="21" y1="3" x2="14" y2="10" />
                            <line x1="3" y1="21" x2="10" y2="14" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live mockup preview */}
                {showPreview && (
                  <div
                    ref={previewContainerRef}
                    className={`w-[380px] flex-shrink-0 rounded-3xl border border-border bg-card/60 p-4 flex flex-col shadow-md transition-all duration-300 ${isPreviewFullscreen ? "fixed inset-0 z-50 w-full h-full" : ""}`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-semibold text-foreground">
                        {selectedAngle.charAt(0).toUpperCase() +
                          selectedAngle.slice(1)}{" "}
                        Preview
                      </h3>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground capitalize">
                          {productType}
                        </span>
                        <button
                          type="button"
                          onClick={togglePreviewFullscreen}
                          className="p-1 hover:bg-muted rounded transition-colors"
                          title={
                            isPreviewFullscreen
                              ? "Exit fullscreen"
                              : "Fullscreen"
                          }
                        >
                          {isPreviewFullscreen ? (
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polyline points="4 14 10 14 10 20" />
                              <polyline points="20 10 14 10 14 4" />
                              <line x1="14" y1="10" x2="21" y2="3" />
                              <line x1="3" y1="21" x2="10" y2="14" />
                            </svg>
                          ) : (
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polyline points="15 3 21 3 21 9" />
                              <polyline points="9 21 3 21 3 15" />
                              <line x1="21" y1="3" x2="14" y2="10" />
                              <line x1="3" y1="21" x2="10" y2="14" />
                            </svg>
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-muted/20 to-muted/5 rounded-2xl overflow-hidden border border-border/40">
                      {productType === "mug" ? (
                        <Mug3DPreview
                          designUrl={canvasPreviewUrl}
                          mugColor="#ffffff"
                          autoRotate={true}
                          enableZoom={true}
                          height="100%"
                        />
                      ) : productType === "tote" ? (
                        <ToteBag3DPreview
                          designUrl={canvasPreviewUrl}
                          bagColor="#f5f5f0"
                          autoRotate={true}
                          enableZoom={true}
                          height="100%"
                        />
                      ) : productType === "shirt" ? (
                        <Shirt3DPreview
                          designUrl={canvasPreviewUrl}
                          shirtColor="#ffffff"
                          autoRotate={true}
                          enableZoom={true}
                          height="100%"
                        />
                      ) : (
                        <MockupSVG
                          type={productType}
                          angle={selectedAngle}
                          canvasPreview={canvasPreviewUrl}
                          warpedPreview={
                            warpedPreviews[selectedAngle as WarpAngle]
                          }
                        />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground text-center mt-3">
                      Live preview with cylindrical warp
                    </p>
                  </div>
                )}
              </div>
            </div>
          </main>
        </section>

        {/* Right Sidebar - Collapsible */}
        <aside
          className={`border-l border-border bg-white dark:bg-card/70 transition-all duration-300 ease-in-out ${
            rightSidebarOpen ? "w-[340px]" : "w-0"
          } overflow-hidden`}
        >
          <div className="w-[340px] h-full">
            {" "}
            {/* Keep inner width fixed */}
            <ScrollArea className="h-full">
              <div className="flex flex-col gap-4 p-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                      Typography
                    </h4>
                    <span className="text-[11px] text-muted-foreground">
                      {activeKind === "none"
                        ? "No selection"
                        : `Editing ${activeKind}`}
                    </span>
                  </div>
                  <div className="space-y-3 rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
                    <div className="flex flex-wrap items-center gap-3">
                      <Select
                        aria-label="Font family"
                        value={fontFamily}
                        onChange={(e) => setFontFamily(e.target.value)}
                        options={fontOptions}
                        className="w-48"
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          Size
                        </span>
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
                            setFontWeight(
                              Number(e.target.value) as 400 | 500 | 600 | 700,
                            )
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
                        <span className="text-xs text-muted-foreground">
                          Color
                        </span>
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
                </div>

                <div className="space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                    Alignment
                  </h4>
                  <div className="flex items-center gap-2 rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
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
                </div>

                <div className="space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                    Layers & Order
                  </h4>
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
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
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                    Export & Print
                  </h4>
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
                    <Select
                      aria-label="Paper size"
                      value={paperSize}
                      onChange={(e) =>
                        setPaperSize(e.target.value as "a4" | "letter")
                      }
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
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={exportMockupPdf}
                    >
                      Export PDF
                    </Button>
                  </div>
                </div>
              </div>{" "}
              {/* Close flex flex-col gap-4 p-4 div */}
            </ScrollArea>
          </div>{" "}
          {/* Close w-[340px] h-full div */}
        </aside>

        {/* Angle Selector Modal */}
        {angleModalOpen && (
          <AngleSelectorModal
            productType={productType}
            selectedAngle={selectedAngle}
            canvasPreview={canvasPreviewUrl}
            warpedPreviews={warpedPreviews}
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
  canvasPreview: string;
  warpedPreviews: Record<WarpAngle, string>;
  onAngleSelect: (angle: string) => void;
  onClose: () => void;
}

const AngleSelectorModal: React.FC<AngleSelectorModalProps> = ({
  productType,
  selectedAngle,
  canvasPreview,
  warpedPreviews,
  onAngleSelect,
  onClose,
}) => {
  const selectedOption = angleOptions.find((o) => o.id === selectedAngle);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="flex w-full max-w-4xl h-auto max-h-[90vh] flex-col bg-background rounded-3xl border border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden animate-scaleIn">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-800 bg-gradient-to-r from-primary/5 to-transparent">
          <div>
            <h2 className="text-2xl font-bold text-foreground">Select Angle</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Choose a product view to customize
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-card border border-gray-200 dark:border-gray-800 text-muted-foreground hover:text-foreground hover:bg-primary/10 transition-all duration-300"
            aria-label="Close angle selector"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Main content */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left: Angle options */}
          <div className="w-full sm:w-40 border-r border-gray-200 dark:border-gray-800 bg-card/50 overflow-y-auto">
            <div className="grid grid-cols-2 sm:grid-cols-1 gap-2 p-4">
              {angleOptions.map((option) => (
                <button
                  key={option.id}
                  onClick={() => onAngleSelect(option.id)}
                  className={`flex flex-col items-center gap-2 rounded-xl p-3 text-center transition-all duration-300 border-2 ${
                    selectedAngle === option.id
                      ? "bg-primary/20 border-primary shadow-lg scale-105"
                      : "bg-background border-transparent hover:bg-primary/5 hover:border-primary/30"
                  }`}
                >
                  <AngleThumbnail
                    angle={option.id}
                    productType={productType}
                    className="h-16 w-16"
                  />
                  <span className="text-xs font-semibold text-foreground">
                    {option.label}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {option.description}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Right: Preview area */}
          <div className="flex-1 flex flex-col items-center justify-center bg-gradient-to-br from-muted/30 to-muted/5 p-6 overflow-y-auto">
            {/* Preview info */}
            <div className="mb-4 text-center">
              <h3 className="text-lg font-bold text-foreground">
                {selectedOption?.label}
              </h3>
              <p className="text-sm text-muted-foreground mt-1">
                {selectedOption?.description}
              </p>
            </div>

            {/* Preview */}
            <div className="relative bg-white/50 dark:bg-white/5 backdrop-blur-sm rounded-2xl border border-gray-200 dark:border-gray-800 p-6 flex items-center justify-center h-full w-full overflow-hidden shadow-inner">
              <div className="relative w-full h-full max-w-sm">
                <MockupSVG
                  type={productType}
                  angle={selectedAngle}
                  canvasPreview={canvasPreview}
                  warpedPreview={warpedPreviews[selectedAngle as WarpAngle]}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 bg-card border-t border-gray-200 dark:border-gray-800">
          <p className="text-xs text-muted-foreground">
            ✨ Tap any angle option to preview your design
          </p>
          <button
            onClick={onClose}
            className="h-10 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 transition-all duration-300 text-sm"
          >
            Done
          </button>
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
  canvasPreview?: string;
  warpedPreview?: string;
}> = ({ type, angle = "front", canvasPreview, warpedPreview }) => {
  // For mugs, use warpedPreview if available (cylindrical distortion)
  const mugDesignPreview =
    type === "mug" && warpedPreview ? warpedPreview : canvasPreview;

  return (
    <svg
      className="pointer-events-none w-full h-full"
      viewBox="0 0 1000 640"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Background with realistic shadows */}
      <defs>
        <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="8" />
          <feOffset dx="2" dy="4" result="offsetblur" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.3" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="softShadow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="15" />
          <feOffset dx="0" dy="8" result="offsetblur" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.15" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient
          id="productGradient"
          x1="0%"
          y1="0%"
          x2="100%"
          y2="100%"
        >
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="100%" stopColor="#f3f4f6" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="handleGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#d1d5db" stopOpacity="1" />
          <stop offset="100%" stopColor="#9ca3af" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="shineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.8" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="1000" height="640" fill="transparent" />

      {/* Render based on product type and angle */}
      {type === "mug" && angle === "front" && (
        <g filter="url(#softShadow)">
          {/* Mug body with 3D effect */}
          <ellipse
            cx="500"
            cy="220"
            rx="152"
            ry="15"
            fill="#d1d5db"
            opacity="0.3"
          />
          <rect
            x="348"
            y="220"
            width="304"
            height="260"
            fill="url(#productGradient)"
            stroke="#9ca3af"
            strokeWidth="2"
          />
          <ellipse
            cx="500"
            cy="480"
            rx="152"
            ry="15"
            fill="#9ca3af"
            opacity="0.5"
          />
          <ellipse cx="500" cy="220" rx="150" ry="15" fill="#e5e7eb" />

          {/* Handle with 3D look */}
          <path
            d="M652,270 Q720,270 720,350 Q720,430 652,430"
            stroke="url(#handleGradient)"
            strokeWidth="20"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M658,275 Q715,275 715,350 Q715,425 658,425"
            stroke="#f3f4f6"
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
            opacity="0.6"
          />

          {/* Design area with cylindrical warp */}
          {mugDesignPreview && (
            <g>
              <defs>
                <clipPath id="mug-front-clip">
                  <rect x="370" y="245" width="260" height="210" rx="5" />
                </clipPath>
              </defs>
              <image
                href={mugDesignPreview}
                x="370"
                y="245"
                width="260"
                height="210"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#mug-front-clip)"
              />
              {/* Shine/gloss effect */}
              <rect
                x="370"
                y="245"
                width="130"
                height="210"
                fill="url(#shineGradient)"
                opacity="0.15"
                clipPath="url(#mug-front-clip)"
              />
            </g>
          )}

          {/* Print area guide */}
          <rect
            x="370"
            y="245"
            width="260"
            height="210"
            rx="5"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="6 4"
            strokeWidth="2"
          />
        </g>
      )}

      {type === "mug" && angle === "back" && (
        <g filter="url(#softShadow)">
          <ellipse
            cx="500"
            cy="220"
            rx="152"
            ry="15"
            fill="#d1d5db"
            opacity="0.3"
          />
          <rect
            x="348"
            y="220"
            width="304"
            height="260"
            fill="#d1d5db"
            stroke="#9ca3af"
            strokeWidth="2"
          />
          <ellipse
            cx="500"
            cy="480"
            rx="152"
            ry="15"
            fill="#9ca3af"
            opacity="0.5"
          />
          <ellipse cx="500" cy="220" rx="150" ry="15" fill="#d1d5db" />

          {/* Handle on opposite side */}
          <path
            d="M348,270 Q280,270 280,350 Q280,430 348,430"
            stroke="url(#handleGradient)"
            strokeWidth="20"
            fill="none"
            strokeLinecap="round"
          />

          {mugDesignPreview && (
            <g>
              <defs>
                <clipPath id="mug-back-clip">
                  <rect x="370" y="245" width="260" height="210" rx="5" />
                </clipPath>
              </defs>
              <image
                href={mugDesignPreview}
                x="370"
                y="245"
                width="260"
                height="210"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#mug-back-clip)"
              />
            </g>
          )}

          <rect
            x="370"
            y="245"
            width="260"
            height="210"
            rx="5"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="6 4"
            strokeWidth="2"
          />
        </g>
      )}

      {type === "mug" && (angle === "left" || angle === "right") && (
        <g filter="url(#softShadow)">
          <ellipse
            cx="500"
            cy="220"
            rx="100"
            ry="15"
            fill="#d1d5db"
            opacity="0.3"
          />
          <rect
            x="400"
            y="220"
            width="200"
            height="260"
            fill="url(#productGradient)"
            stroke="#9ca3af"
            strokeWidth="2"
          />
          <ellipse
            cx="500"
            cy="480"
            rx="100"
            ry="15"
            fill="#9ca3af"
            opacity="0.5"
          />
          <ellipse cx="500" cy="220" rx="98" ry="15" fill="#e5e7eb" />

          {angle === "left" && (
            <path
              d="M600,270 Q650,270 650,350 Q650,430 600,430"
              stroke="url(#handleGradient)"
              strokeWidth="16"
              fill="none"
              strokeLinecap="round"
            />
          )}

          {mugDesignPreview && (
            <g>
              <defs>
                <clipPath id="mug-side-clip">
                  <rect x="420" y="245" width="160" height="210" rx="5" />
                </clipPath>
              </defs>
              <image
                href={mugDesignPreview}
                x="420"
                y="245"
                width="160"
                height="210"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#mug-side-clip)"
                opacity="0.85"
              />
            </g>
          )}

          <rect
            x="420"
            y="245"
            width="160"
            height="210"
            rx="5"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="6 4"
            strokeWidth="2"
          />
        </g>
      )}

      {type === "tote" && angle === "front" && (
        <g filter="url(#softShadow)">
          {/* Handles with 3D effect */}
          <path
            d="M310,170 C315,125 385,125 390,170"
            stroke="url(#handleGradient)"
            strokeWidth="14"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M610,170 C615,125 685,125 690,170"
            stroke="url(#handleGradient)"
            strokeWidth="14"
            fill="none"
            strokeLinecap="round"
          />

          {/* Bag body with realistic shading */}
          <rect
            x="250"
            y="180"
            width="500"
            height="380"
            rx="20"
            fill="#f3f4f6"
            stroke="#9ca3af"
            strokeWidth="3"
          />

          {/* Left side shadow for depth */}
          <rect
            x="250"
            y="180"
            width="30"
            height="380"
            rx="20"
            fill="#000000"
            opacity="0.08"
          />

          {/* Right side highlight */}
          <rect
            x="720"
            y="180"
            width="30"
            height="380"
            rx="20"
            fill="#ffffff"
            opacity="0.15"
          />

          {/* Bottom shadow */}
          <ellipse
            cx="500"
            cy="560"
            rx="240"
            ry="12"
            fill="#000000"
            opacity="0.1"
          />

          {/* Canvas preview on product */}
          {canvasPreview && (
            <g>
              <defs>
                <clipPath id="tote-front-clip">
                  <rect x="300" y="230" width="400" height="280" rx="12" />
                </clipPath>
              </defs>
              <image
                href={canvasPreview}
                x="300"
                y="230"
                width="400"
                height="280"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#tote-front-clip)"
              />
              {/* Fabric texture overlay */}
              <rect
                x="300"
                y="230"
                width="400"
                height="280"
                rx="12"
                fill="url(#fabricTexture)"
                opacity="0.05"
                clipPath="url(#tote-front-clip)"
              />
            </g>
          )}

          {/* Print area indicator */}
          <rect
            x="300"
            y="230"
            width="400"
            height="280"
            rx="12"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="6 4"
            strokeWidth="2"
          />
        </g>
      )}

      {type === "tote" && angle === "back" && (
        <g filter="url(#softShadow)">
          <path
            d="M310,170 C315,125 385,125 390,170"
            stroke="url(#handleGradient)"
            strokeWidth="14"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M610,170 C615,125 685,125 690,170"
            stroke="url(#handleGradient)"
            strokeWidth="14"
            fill="none"
            strokeLinecap="round"
          />

          <rect
            x="250"
            y="180"
            width="500"
            height="380"
            rx="20"
            fill="#e5e7eb"
            stroke="#9ca3af"
            strokeWidth="3"
          />

          <rect
            x="250"
            y="180"
            width="30"
            height="380"
            rx="20"
            fill="#000000"
            opacity="0.08"
          />

          <ellipse
            cx="500"
            cy="560"
            rx="240"
            ry="12"
            fill="#000000"
            opacity="0.1"
          />

          {canvasPreview && (
            <g>
              <defs>
                <clipPath id="tote-back-clip">
                  <rect x="300" y="230" width="400" height="280" rx="12" />
                </clipPath>
              </defs>
              <image
                href={canvasPreview}
                x="300"
                y="230"
                width="400"
                height="280"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#tote-back-clip)"
              />
            </g>
          )}

          <rect
            x="300"
            y="230"
            width="400"
            height="280"
            rx="12"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="6 4"
            strokeWidth="2"
          />
        </g>
      )}

      {type === "shirt" && angle === "front" && (
        <g filter="url(#softShadow)">
          {/* Shirt with realistic folds and shading */}
          <path
            d="M285,185 L385,128 L445,175 L555,175 L615,128 L715,185 L710,520 L295,520 Z"
            fill="#f3f4f6"
            stroke="#9ca3af"
            strokeWidth="3"
          />

          {/* Sleeves shading */}
          <path d="M285,185 L385,128 L420,185" fill="#000000" opacity="0.05" />
          <path d="M715,185 L615,128 L580,185" fill="#000000" opacity="0.05" />

          {/* Neck opening */}
          <ellipse
            cx="500"
            cy="175"
            rx="25"
            ry="15"
            fill="#e5e7eb"
            stroke="#9ca3af"
            strokeWidth="2"
          />

          {canvasPreview && (
            <g>
              <defs>
                <clipPath id="shirt-front-clip">
                  <rect x="385" y="255" width="230" height="210" rx="10" />
                </clipPath>
              </defs>
              <image
                href={canvasPreview}
                x="385"
                y="255"
                width="230"
                height="210"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#shirt-front-clip)"
              />
            </g>
          )}

          <rect
            x="385"
            y="255"
            width="230"
            height="210"
            rx="10"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="6 4"
            strokeWidth="2"
          />
        </g>
      )}

      {type === "shirt" && angle === "back" && (
        <g filter="url(#softShadow)">
          <path
            d="M285,185 L385,128 L445,175 L555,175 L615,128 L715,185 L710,520 L295,520 Z"
            fill="#e5e7eb"
            stroke="#9ca3af"
            strokeWidth="3"
          />

          <path d="M285,185 L385,128 L420,185" fill="#000000" opacity="0.05" />
          <path d="M715,185 L615,128 L580,185" fill="#000000" opacity="0.05" />

          {canvasPreview && (
            <g>
              <defs>
                <clipPath id="shirt-back-clip">
                  <rect x="385" y="255" width="230" height="210" rx="10" />
                </clipPath>
              </defs>
              <image
                href={canvasPreview}
                x="385"
                y="255"
                width="230"
                height="210"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#shirt-back-clip)"
              />
            </g>
          )}

          <rect
            x="385"
            y="255"
            width="230"
            height="210"
            rx="10"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="6 4"
            strokeWidth="2"
          />
        </g>
      )}

      {type === "generic" && (
        <g filter="url(#softShadow)">
          <rect
            x="300"
            y="180"
            width="400"
            height="320"
            rx="16"
            fill="url(#productGradient)"
            stroke="#9ca3af"
            strokeWidth="3"
          />

          {canvasPreview && (
            <g>
              <defs>
                <clipPath id="generic-clip">
                  <rect x="330" y="215" width="340" height="250" rx="10" />
                </clipPath>
              </defs>
              <image
                href={canvasPreview}
                x="330"
                y="215"
                width="340"
                height="250"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#generic-clip)"
              />
            </g>
          )}

          <rect
            x="330"
            y="215"
            width="340"
            height="250"
            rx="10"
            fill="transparent"
            stroke="#2563EB"
            strokeDasharray="6 4"
            strokeWidth="2"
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
