import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  Eye,
  Heart,
  Loader2,
  Moon,
  Pencil,
  Plus,
  RotateCw,
  Save,
  Search,
  ShoppingBag,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import api, {
  apiService,
  type CustomizableProductOption,
  type CustomizationPlacementZone,
} from "../../services/api";
import { useToast } from "../../context/ToastContext";
import boatLogo from "../../assets/KST LOGO.png";

type ProductType = string;

const SVG_VIEWBOX_WIDTH = 800;
const SVG_VIEWBOX_HEIGHT = 660;

const DEFAULT_PLACEMENTS: Record<ProductType, CustomizationPlacementZone[]> = {
  "chopping-board": [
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
  "knife-handle": [
    {
      id: "center",
      label: "Handle Center",
      description: "Center area of the handle",
      svgX: 400,
      svgY: 548,
      rotation: 0,
    },
  ],
  "mug-lid": [
    {
      id: "center",
      label: "Center",
      description: "Center of the lid",
      svgX: 400,
      svgY: 330,
      rotation: 0,
    },
  ],
};

const ROTATION_OPTIONS = [0, 90, 180, 270] as const;


// Must match the imgLayout used by WoodProductPreview in Editor.tsx so that
// svgX/svgY coordinates captured here land on the same visual spot in the
// customer-facing editor.
const PRODUCT_IMAGE_LAYOUT: Record<
  ProductType,
  { x: number; y: number; width: number; height: number; rotate: number }
> = {
  "chopping-board": { x: 10, y: 0, width: 780, height: 640, rotate: 0 },
  "knife-handle": { x: 200, y: -30, width: 400, height: 720, rotate: 0 },
  "mug-lid": { x: 150, y: 30, width: 500, height: 600, rotate: 0 },
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const arePlacementsEqual = (
  a: CustomizationPlacementZone[],
  b: CustomizationPlacementZone[],
): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.label !== y.label ||
      Math.round(x.svgX) !== Math.round(y.svgX) ||
      Math.round(x.svgY) !== Math.round(y.svgY) ||
      (x.rotation ?? 0) !== (y.rotation ?? 0)
    ) {
      return false;
    }
  }
  return true;
};

interface AdminPersonalizationLayoutProps {
  onDirtyChange?: (dirty: boolean) => void;
}

const AdminPersonalizationLayout: React.FC<AdminPersonalizationLayoutProps> = ({ onDirtyChange }) => {
  const { addToast } = useToast();
  const [products, setProducts] = useState<CustomizableProductOption[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<number | null>(null);
  const [draftPlacements, setDraftPlacements] = useState<
    CustomizationPlacementZone[]
  >([]);
  const [draftRotation, setDraftRotation] = useState<number>(0);
  const [draftScale, setDraftScale] = useState<number>(1);
  const [draggingZoneId, setDraggingZoneId] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");

  const svgRef = useRef<SVGSVGElement | null>(null);

  // Undo/Redo history
  type LayoutSnapshot = {
    placements: CustomizationPlacementZone[];
    rotation: number;
    scale: number;
  };
  const [history, setHistory] = useState<LayoutSnapshot[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const isUndoRedoRef = useRef(false);

  const pushHistory = useCallback((snapshot: LayoutSnapshot) => {
    if (isUndoRedoRef.current) return;
    setHistory((prev) => {
      const trimmed = prev.slice(0, historyIndex + 1);
      return [...trimmed, snapshot];
    });
    setHistoryIndex((prev) => prev + 1);
  }, [historyIndex]);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    const prevIndex = historyIndex - 1;
    const snapshot = history[prevIndex];
    isUndoRedoRef.current = true;
    setDraftPlacements(snapshot.placements.map((z) => ({ ...z })));
    setDraftRotation(snapshot.rotation);
    setDraftScale(snapshot.scale);
    setHistoryIndex(prevIndex);
    setTimeout(() => { isUndoRedoRef.current = false; }, 0);
  }, [canUndo, historyIndex, history]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    const nextIndex = historyIndex + 1;
    const snapshot = history[nextIndex];
    isUndoRedoRef.current = true;
    setDraftPlacements(snapshot.placements.map((z) => ({ ...z })));
    setDraftRotation(snapshot.rotation);
    setDraftScale(snapshot.scale);
    setHistoryIndex(nextIndex);
    setTimeout(() => { isUndoRedoRef.current = false; }, 0);
  }, [canRedo, historyIndex, history]);

  // Push to history whenever draft state changes (debounced for drag)
  const historyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (isUndoRedoRef.current) return;
    if (!activeId) return;
    if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    historyTimerRef.current = setTimeout(() => {
      pushHistory({
        placements: draftPlacements.map((z) => ({ ...z })),
        rotation: draftRotation,
        scale: draftScale,
      });
    }, 300);
    return () => {
      if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    };
  }, [draftPlacements, draftRotation, draftScale, activeId, pushHistory]);

  // Ctrl+Z / Ctrl+Shift+Z keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (editingZoneId) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleUndo, handleRedo, editingZoneId]);

  const fetchProducts = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await apiService.getCustomizableProducts();
      setProducts(Array.isArray(list) ? list : list.results || []);
    } catch (error) {
      console.error("Failed to load customizable products:", error);
      addToast("Failed to load customizable products.", "error");
    } finally {
      setIsLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  const activeProduct = useMemo(
    () => (Array.isArray(products) ? products.find((item) => item.id === activeId) : null) ?? null,
    [products, activeId],
  );

  const baseDefaults = useMemo<CustomizationPlacementZone[]>(() => {
    if (!activeProduct) return [];
    return DEFAULT_PLACEMENTS[activeProduct.productType] ?? [];
  }, [activeProduct]);

  const effectiveSavedPlacements = useMemo<CustomizationPlacementZone[]>(() => {
    if (!activeProduct) return [];
    if (activeProduct.placements.length > 0) return activeProduct.placements;
    return baseDefaults;
  }, [activeProduct, baseDefaults]);

  // Reset draft and history when switching products.
  useEffect(() => {
    if (!activeProduct) {
      setDraftPlacements([]);
      setDraftRotation(0);
      setDraftScale(1);
      setHistory([]);
      setHistoryIndex(-1);
      return;
    }
    const initialPlacements = effectiveSavedPlacements.map((zone) => ({ ...zone }));
    const initialRotation = activeProduct.imageRotation || 0;
    const initialScale = activeProduct.imageScale || 1;
    setDraftPlacements(initialPlacements);
    setDraftRotation(initialRotation);
    setDraftScale(initialScale);
    // Seed history with initial state
    setHistory([{ placements: initialPlacements, rotation: initialRotation, scale: initialScale }]);
    setHistoryIndex(0);
  }, [activeProduct, effectiveSavedPlacements]);

  const filteredProducts = useMemo(() => {
    if (!Array.isArray(products)) return [];
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((item) =>
      [item.name, item.displayName, item.categorySlug, item.productType]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(q)),
    );
  }, [products, search]);

  const isDirty = useMemo(() => {
    if (!activeProduct) return false;
    if ((activeProduct.imageRotation || 0) !== draftRotation) return true;
    if ((activeProduct.imageScale || 1) !== draftScale) return true;
    return !arePlacementsEqual(effectiveSavedPlacements, draftPlacements);
  }, [
    activeProduct,
    draftRotation,
    draftScale,
    effectiveSavedPlacements,
    draftPlacements,
  ]);

  // Notify parent of dirty state changes
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);

  const confirmLeaveOrDo = useCallback((action: () => void) => {
    if (isDirty) {
      setPendingLeaveAction(() => action);
      setShowLeaveModal(true);
    } else {
      action();
    }
  }, [isDirty]);

  const toSVGCoords = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const inverted = pt.matrixTransform(ctm.inverse());
    return { x: inverted.x, y: inverted.y };
  }, []);

  const handlePointerDown = useCallback(
    (zoneId: string) => (event: React.PointerEvent<SVGElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setDraggingZoneId(zoneId);
      (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    },
    [],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<SVGElement>) => {
      if (!draggingZoneId) return;
      const { x, y } = toSVGCoords(event.clientX, event.clientY);
      const nextX = clamp(x, 30, SVG_VIEWBOX_WIDTH - 30);
      const nextY = clamp(y, 30, SVG_VIEWBOX_HEIGHT - 30);
      setDraftPlacements((prev) =>
        prev.map((zone) =>
          zone.id === draggingZoneId
            ? { ...zone, svgX: Math.round(nextX), svgY: Math.round(nextY) }
            : zone,
        ),
      );
    },
    [draggingZoneId, toSVGCoords],
  );

  const handlePointerUp = useCallback(() => {
    setDraggingZoneId(null);
  }, []);


  const handleAddPlacement = useCallback(() => {
    const newId = `custom-${Date.now()}`;
    const newZone: CustomizationPlacementZone = {
      id: newId,
      label: `Custom Zone ${draftPlacements.length + 1}`,
      description: "Custom placement zone",
      svgX: SVG_VIEWBOX_WIDTH / 2,
      svgY: SVG_VIEWBOX_HEIGHT / 2,
      rotation: 0,
    };
    setDraftPlacements((prev) => [...prev, newZone]);
  }, [draftPlacements.length]);

  const handleDeletePlacement = useCallback(
    (zoneId: string) => {
      setDraftPlacements((prev) => prev.filter((zone) => zone.id !== zoneId));
    },
    [],
  );

  // Global keyboard listener: Backspace/Delete removes selected zone
  useEffect(() => {
    if (!selectedZoneId || editingZoneId) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        handleDeletePlacement(selectedZoneId);
        setSelectedZoneId(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [selectedZoneId, editingZoneId, handleDeletePlacement]);

  const handleRenamePlacement = useCallback(
    (zoneId: string) => {
      const zone = draftPlacements.find((z) => z.id === zoneId);
      if (!zone) return;
      setEditingZoneId(zoneId);
      setEditingLabel(zone.label);
    },
    [draftPlacements],
  );

  const handleSaveInlineEdit = useCallback(() => {
    if (!editingZoneId || !editingLabel.trim()) return;
    setDraftPlacements((prev) =>
      prev.map((z) =>
        z.id === editingZoneId ? { ...z, label: editingLabel.trim() } : z,
      ),
    );
    setEditingZoneId(null);
    setEditingLabel("");
  }, [editingZoneId, editingLabel]);

  const handleCancelInlineEdit = useCallback(() => {
    setEditingZoneId(null);
    setEditingLabel("");
  }, []);

  const handleZoneRotationChange = useCallback(
    (zoneId: string, rotation: number) => {
      setDraftPlacements((prev) =>
        prev.map((zone) =>
          zone.id === zoneId ? { ...zone, rotation } : zone,
        ),
      );
    },
    [],
  );

  const handleSave = useCallback(async () => {
    if (!activeProduct || !isDirty || isSaving) return;
    setIsSaving(true);
    try {
      const payload = {
        customization_placements: draftPlacements.map((zone) => ({
          id: zone.id,
          label: zone.label,
          description: zone.description ?? "",
          svgX: Math.round(zone.svgX),
          svgY: Math.round(zone.svgY),
          rotation: zone.rotation ?? 0,
        })),
        customization_image_rotation: draftRotation,
        customization_image_scale: draftScale,
      };
      await api.patch(`/products/${activeProduct.id}/`, payload);
      addToast("Product layout saved.", "success");
      await fetchProducts();
    } catch (error) {
      console.error("Failed to save product layout:", error);
      addToast("Failed to save product layout.", "error");
    } finally {
      setIsSaving(false);
    }
  }, [
    activeProduct,
    addToast,
    draftPlacements,
    draftRotation,
    draftScale,
    fetchProducts,
    isDirty,
    isSaving,
  ]);

  if (activeProduct) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => confirmLeaveOrDo(() => setActiveId(null))}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to products
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-4 w-4" />
              Undo
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 className="h-4 w-4" />
              Redo
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!isDirty || isSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isSaving ? "Saving..." : "Save layout"}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-background p-4">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-foreground">
              {activeProduct.displayName || activeProduct.name}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Drag markers to set text placement. Use the tools on the right to configure.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <div
              aria-label="Design Your Own page mockup — realtime preview of customer layout"
              className="relative flex flex-col overflow-hidden rounded-xl bg-background border border-border"
            >
              {/* Preview indicator badge */}
              <div className="flex items-center justify-center gap-1.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200/60 dark:border-amber-800/40 px-3 py-1.5">
                <Eye className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Preview Only</span>
                <span className="text-[10px] text-amber-600/70 dark:text-amber-400/60">— This is how the Design Your Own page will look to customers</span>
              </div>
              {/* Faux header — stacked above the canvas, like the real
                  customer Design Your Own page. */}
              <div className="flex h-14 shrink-0 items-center gap-4 border-b border-border bg-card px-4">
                <div className="flex items-center gap-2">
                  <img src={boatLogo} alt="KST" className="h-7 w-7 shrink-0" />
                  <span className="hidden text-sm font-bold tracking-tight text-foreground md:inline">
                    KST Merchandising
                  </span>
                </div>
                <nav className="hidden items-center gap-3 text-xs font-medium text-muted-foreground md:flex">
                  <span className="flex items-center gap-0.5">
                    Products <ChevronDown className="h-3 w-3" />
                  </span>
                  <span>Design Your Own</span>
                </nav>
                <div className="ml-auto flex flex-1 items-center justify-end gap-2">
                  <div className="hidden h-7 max-w-[180px] flex-1 items-center gap-1.5 rounded-full border border-border bg-muted/40 px-3 text-[11px] text-muted-foreground sm:flex">
                    <Search className="h-3 w-3" />
                    <span className="truncate">Search products...</span>
                  </div>
                  <Moon className="h-4 w-4 text-muted-foreground" />
                  <ShoppingBag className="h-4 w-4 text-muted-foreground" />
                  <Heart className="h-4 w-4 text-muted-foreground" />
                  <div className="h-6 w-6 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                </div>
              </div>

              {/* Gray canvas — matches customer Design Your Own background.
                  Uses an aspect ratio close to the real customer's visible
                  canvas area (between header & Font Combinations strip), so
                  the product image clips at top/bottom at scale 1.00x just
                  like the real page. */}
              <div className="relative aspect-[16/9] overflow-hidden bg-zinc-200 dark:bg-zinc-900/35">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${SVG_VIEWBOX_WIDTH} ${SVG_VIEWBOX_HEIGHT}`}
                preserveAspectRatio="xMidYMid meet"
                className="absolute left-1/2 top-1/2 block w-[min(656px,90%)] -translate-x-1/2 -translate-y-1/2 touch-none select-none"
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                <rect
                  x={0}
                  y={0}
                  width={SVG_VIEWBOX_WIDTH}
                  height={SVG_VIEWBOX_HEIGHT}
                  fill="transparent"
                />

                {activeProduct.previewImageUrl ? (
                  <g
                    transform={`translate(400 330) scale(${draftScale}) rotate(${draftRotation}) translate(-400 -330)`}
                  >
                    <image
                      href={activeProduct.previewImageUrl}
                      x={PRODUCT_IMAGE_LAYOUT[activeProduct.productType].x}
                      y={PRODUCT_IMAGE_LAYOUT[activeProduct.productType].y}
                      width={PRODUCT_IMAGE_LAYOUT[activeProduct.productType].width}
                      height={PRODUCT_IMAGE_LAYOUT[activeProduct.productType].height}
                      preserveAspectRatio="xMidYMid meet"
                    />
                  </g>
                ) : (
                  <g>
                    <rect
                      x={120}
                      y={120}
                      width={SVG_VIEWBOX_WIDTH - 240}
                      height={SVG_VIEWBOX_HEIGHT - 240}
                      rx={24}
                      fill="#e4e4e7"
                    />
                    <text
                      x={SVG_VIEWBOX_WIDTH / 2}
                      y={SVG_VIEWBOX_HEIGHT / 2}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={24}
                      fill="#71717a"
                    >
                      No preview image
                    </text>
                  </g>
                )}

                {draftPlacements.map((zone) => {
                  const isDragging = zone.id === draggingZoneId;
                  const isSelected = zone.id === selectedZoneId;
                  const rotation = zone.rotation ?? 0;
                  return (
                    <g key={zone.id} transform={`translate(${zone.svgX} ${zone.svgY})`}>
                      {/* Main draggable marker (rotates) */}
                      <g
                        transform={`rotate(${rotation})`}
                        style={{ cursor: isDragging ? "grabbing" : "grab" }}
                        tabIndex={0}
                        onPointerDown={(e) => {
                          setSelectedZoneId(zone.id);
                          handlePointerDown(zone.id)(e);
                        }}
                        onDoubleClick={() => handleRenamePlacement(zone.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Backspace" || e.key === "Delete") {
                            e.preventDefault();
                            handleDeletePlacement(zone.id);
                            setSelectedZoneId(null);
                          }
                        }}
                        onFocus={() => setSelectedZoneId(zone.id)}
                        onBlur={() => setSelectedZoneId(null)}
                      >
                        <rect
                          x={-90}
                          y={-30}
                          width={180}
                          height={60}
                          rx={10}
                          ry={10}
                          fill="rgba(255,255,255,0.92)"
                          stroke={isSelected ? "#2563eb" : isDragging ? "#0f172a" : "#3f3f46"}
                          strokeWidth={isSelected ? 2.5 : isDragging ? 3 : 2}
                          strokeDasharray="6 4"
                        />
                        <text
                          x={0}
                          y={2}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize={18}
                          fontWeight={600}
                          fill="#18181b"
                          style={{ pointerEvents: "none" }}
                        >
                          {zone.label}
                        </text>
                        {/* Rotation badge (top center, inside rotation) */}
                        <g>
                          <rect
                            x={-18}
                            y={-48}
                            width={36}
                            height={16}
                            rx={8}
                            fill="#2563eb"
                            opacity={rotation !== 0 ? 0.9 : 0.4}
                          />
                          <text
                            x={0}
                            y={-39}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fontSize={9}
                            fontWeight={700}
                            fill="white"
                            style={{ pointerEvents: "none" }}
                          >
                            {rotation}°
                          </text>
                        </g>
                        {/* Delete button (top-right corner, inside rotation) */}
                        <g
                          transform="translate(88 -28)"
                          style={{ cursor: "pointer" }}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleDeletePlacement(zone.id);
                          }}
                        >
                          <circle r={12} fill="white" stroke="#e5e7eb" strokeWidth={1} />
                          <circle r={10} fill="#ef4444" />
                          <line x1={-3.5} y1={-3.5} x2={3.5} y2={3.5} stroke="white" strokeWidth={2} strokeLinecap="round" />
                          <line x1={3.5} y1={-3.5} x2={-3.5} y2={3.5} stroke="white" strokeWidth={2} strokeLinecap="round" />
                        </g>
                      </g>
                    </g>
                  );
                })}
              </svg>
              </div>

              {/* Faux bottom toolbar — stacked below the canvas. */}
              <div className="border-t border-border bg-card/95 px-4 pt-3 pb-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="flex h-7 max-w-[140px] flex-1 items-center gap-1.5 rounded-md border border-border bg-background px-2 text-[11px] text-muted-foreground">
                    <Search className="h-3 w-3" />
                    <span>Search Fonts</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-border text-[10px] text-muted-foreground">
                      ‹
                    </span>
                    <p className="text-xs font-bold text-foreground">
                      Font Combinations
                    </p>
                    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-border text-[10px] text-muted-foreground">
                      ›
                    </span>
                  </div>
                  <div className="w-[140px]" aria-hidden />
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                  {[
                    { title: "GOLDEN HOUR", subtitle: "CRAFTED KITCHEN" },
                    { title: "KITCHEN STUDIO", subtitle: "BATCH 01" },
                    { title: "THE CRAFT HOUSE", subtitle: "WOOD & STEEL EDIT" },
                    { title: "COASTAL CLUB", subtitle: "EST. 2026" },
                    { title: "AUBURN & OAK", subtitle: "KITCHEN COLLECTION" },
                  ].map((combo) => (
                    <div
                      key={combo.title}
                      className="rounded-md border border-border bg-background px-2 py-2"
                    >
                      <p className="text-[10px] font-extrabold leading-tight text-foreground">
                        {combo.title}
                      </p>
                      <p className="mt-0.5 text-[8px] uppercase tracking-wide text-muted-foreground">
                        {combo.subtitle}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {/* Image Controls Panel */}
              <div className="flex flex-col rounded-xl border border-border bg-background overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-2.5 bg-muted/20 border-b border-border/50">
                  <div className="flex items-center justify-center w-6 h-6 rounded-md bg-primary/10">
                    <RotateCw className="h-3 w-3 text-primary" />
                  </div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Image Controls
                  </h3>
                </div>
                <div className="px-4 py-3 space-y-3">
                  {/* Rotation */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Rotation</label>
                    <div className="inline-flex w-full rounded-md border border-border bg-muted/20 p-0.5">
                      {ROTATION_OPTIONS.map((option) => {
                        const isActive = draftRotation === option;
                        return (
                          <button
                            key={`rotation-${option}`}
                            type="button"
                            onClick={() => setDraftRotation(option)}
                            className={[
                              "flex-1 rounded px-2 py-1.5 text-[11px] font-semibold transition-all text-center",
                              isActive
                                ? "bg-primary text-primary-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground hover:bg-background",
                            ].join(" ")}
                          >
                            {option}°
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {/* Scale */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Scale</label>
                      <span className="text-[11px] font-bold tabular-nums text-foreground">
                        {draftScale.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="2"
                      step="0.05"
                      value={draftScale}
                      onChange={(e) => setDraftScale(Number(e.target.value))}
                      className="w-full h-1.5 bg-muted rounded-full appearance-none cursor-pointer accent-primary"
                    />
                    <div className="flex justify-between text-[9px] text-muted-foreground/60">
                      <span>0.5x</span>
                      <span>2.0x</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Placement Zones Panel */}
              <div className="flex flex-col rounded-xl border border-border bg-background overflow-hidden">
              {/* Panel Header */}
              <div className="flex items-center justify-between px-4 py-3 bg-muted/20 border-b border-border/50">
                <div className="flex items-center gap-2">
                  <div className="flex items-center justify-center w-6 h-6 rounded-md bg-primary/10">
                    <Plus className="h-3 w-3 text-primary" />
                  </div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Zones
                  </h3>
                  <span className="text-[10px] font-medium text-muted-foreground bg-muted rounded-full px-1.5 py-0.5">
                    {draftPlacements.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAddPlacement}
                  className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground transition-all hover:bg-primary/90 shadow-sm"
                >
                  <Plus className="h-3 w-3" />
                  Add
                </button>
              </div>

              {/* Zone List */}
              {draftPlacements.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
                  <div className="w-10 h-10 rounded-full bg-muted/50 flex items-center justify-center mb-2">
                    <Plus className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    No zones yet. Add one to get started.
                  </p>
                </div>
              ) : (
                <ul className="max-h-[280px] overflow-y-auto divide-y divide-border/40">
                  {draftPlacements.map((zone, index) => (
                    <li
                      key={zone.id}
                      className="group px-3.5 py-3 transition-colors hover:bg-muted/15"
                    >
                      {editingZoneId === zone.id ? (
                        <div className="flex flex-col gap-2">
                          <input
                            type="text"
                            value={editingLabel}
                            onChange={(e) => setEditingLabel(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleSaveInlineEdit();
                              if (e.key === "Escape") handleCancelInlineEdit();
                            }}
                            className="w-full rounded-md border border-primary/30 bg-background px-2.5 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                            autoFocus
                          />
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={handleSaveInlineEdit}
                              className="flex-1 rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelInlineEdit}
                              className="flex-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="flex items-center justify-center w-5 h-5 rounded-md bg-muted text-[10px] font-bold text-muted-foreground flex-shrink-0">
                                {index + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="text-[13px] font-semibold text-foreground truncate">
                                  {zone.label}
                                </p>
                                <p className="text-[10px] text-muted-foreground truncate">
                                  {zone.description ?? zone.id}
                                </p>
                              </div>
                            </div>
                            <div className="flex gap-0.5 flex-shrink-0 opacity-60 group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => handleRenamePlacement(zone.id)}
                                className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                title="Rename zone"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePlacement(zone.id)}
                                className="p-1 rounded-md text-destructive hover:bg-destructive/10 transition-colors"
                                title="Delete zone"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <RotateCw className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                            <input
                              type="range"
                              min="0"
                              max="360"
                              step="1"
                              value={zone.rotation ?? 0}
                              onChange={(e) =>
                                handleZoneRotationChange(zone.id, Number(e.target.value))
                              }
                              className="flex-1 h-1 bg-muted rounded-full appearance-none cursor-pointer accent-primary"
                            />
                            <span className="text-[10px] font-bold tabular-nums text-muted-foreground min-w-[2rem] text-right">
                              {Math.round(zone.rotation ?? 0)}°
                            </span>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {/* Panel Footer Tip */}
              <div className="px-3.5 py-2.5 border-t border-border/40 bg-muted/10">
                <p className="text-[10px] text-muted-foreground leading-relaxed">
                  Drag markers on the canvas to position zones. Changes appear in the Design Your Own editor after saving.
                </p>
              </div>
            </div>
            </div>
          </div>
        </div>

        {/* Leave without saving modal */}
        {showLeaveModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowLeaveModal(false)} />
            <div className="relative bg-background rounded-xl border border-border shadow-2xl p-6 w-full max-w-sm mx-4">
              <h3 className="text-lg font-semibold text-foreground">Leave without saving?</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Unsaved design will be deleted if you don&apos;t save it.
              </p>
              <div className="mt-5 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowLeaveModal(false)}
                  className="px-4 py-2 text-sm font-medium text-foreground border border-border rounded-lg hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLeaveModal(false);
                    pendingLeaveAction?.();
                    setPendingLeaveAction(null);
                  }}
                  className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
                >
                  Leave
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Product Layouts
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure default text placement and product image rotation for the
            Design Your Own editor.
          </p>
        </div>

        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search products..."
            className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm outline-none transition-colors focus:border-zinc-500"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-background p-4">
        {isLoading ? (
          <div className="flex h-40 items-center justify-center text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading customizable products...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
            No personalized products available.
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => {
              const hasOverrides = product.placements.length > 0;
              const rotation = product.imageRotation || 0;
              return (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(product.id)}
                    className="group flex h-full w-full flex-col gap-3 rounded-xl border border-border bg-background p-3 text-left transition-all hover:-translate-y-0.5 hover:border-zinc-500 hover:shadow-md"
                  >
                    <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900/40">
                      {product.previewImageUrl ? (
                        <img
                          src={product.previewImageUrl}
                          alt={product.displayName || product.name}
                          className="h-full w-full object-contain transition-transform"
                          style={{
                            transform: `rotate(${rotation}deg)`,
                          }}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          No preview image
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col gap-1">
                      <p className="line-clamp-1 text-sm font-semibold text-foreground">
                        {product.displayName || product.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {product.productType}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <span
                          className={[
                            "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                            hasOverrides
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200"
                              : "border-border bg-muted text-muted-foreground",
                          ].join(" ")}
                        >
                          {hasOverrides
                            ? `${product.placements.length} custom zones`
                            : "Defaults"}
                        </span>
                        {rotation !== 0 && (
                          <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {rotation}° rotated
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

    </div>
  );
};

export default AdminPersonalizationLayout;
