import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCw,
  Save,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import AdminSearchFilterBar from "../../components/admin/AdminSearchFilterBar";
import type { FilterRow } from "../../components/admin/AdminSearchFilterBar";
import api, {
  apiService,
  type CustomizableProductOption,
  type CustomizationPlacementZone,
} from "../../services/api";
import { useToast } from "../../context/ToastContext";

type ProductType = string;

const SVG_VIEWBOX_WIDTH = 800;
const SVG_VIEWBOX_HEIGHT = 660;

const DEFAULT_ZONE_SIZE = { width: 200, height: 120 };

const DEFAULT_PLACEMENTS: Record<ProductType, CustomizationPlacementZone[]> = {
  "chopping-board": [
    {
      id: "design-area",
      label: "Design Area",
      description: "Main design/engraving area",
      svgX: 400,
      svgY: 330,
      width: 300,
      height: 200,
      rotation: 0,
      shape: "rectangle",
      cornerRadius: 6,
    },
  ],
};

const ROTATION_OPTIONS = [0, 90, 180, 270] as const;

const SHAPE_OPTIONS: { value: NonNullable<CustomizationPlacementZone['shape']>; label: string; icon: string }[] = [
  { value: 'rectangle', label: 'Rectangle', icon: '▭' },
  { value: 'circle', label: 'Circle', icon: '○' },
];


// Must match the imgLayout used in Editor.tsx so that
// svgX/svgY coordinates captured here land on the same visual spot in the
// customer-facing editor.
const PRODUCT_IMAGE_LAYOUT: Record<
  ProductType,
  { x: number; y: number; width: number; height: number; rotate: number }
> = {
  "chopping-board": { x: 80, y: 30, width: 640, height: 580, rotate: 0 },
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
      Math.round(x.width) !== Math.round(y.width) ||
      Math.round(x.height) !== Math.round(y.height) ||
      (x.rotation ?? 0) !== (y.rotation ?? 0) ||
      (x.shape ?? 'rectangle') !== (y.shape ?? 'rectangle') ||
      (x.cornerRadius ?? 0) !== (y.cornerRadius ?? 0)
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
  const [zoneFilter, setZoneFilter] = useState<"all" | "has-zones" | "defaults">("all");
  const [categories, setCategories] = useState<{ slug: string; name: string }[]>([]);
  const [activeCategory, setActiveCategory] = useState("all");
  const categoryTabsRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [draftPlacements, setDraftPlacements] = useState<
    CustomizationPlacementZone[]
  >([]);
  const [draftRotation, setDraftRotation] = useState<number>(0);
  const [draggingZoneId, setDraggingZoneId] = useState<string | null>(null);
  const [resizingZone, setResizingZone] = useState<{ zoneId: string; handle: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w' } | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");

  const svgRef = useRef<SVGSVGElement | null>(null);

  // Undo/Redo history
  type LayoutSnapshot = {
    placements: CustomizationPlacementZone[];
    rotation: number;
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
      });
    }, 300);
    return () => {
      if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    };
  }, [draftPlacements, draftRotation, activeId, pushHistory]);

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

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const data = await apiService.getCategories();
        const arr = Array.isArray(data) ? data : [];
        setCategories(arr.map((c) => ({ slug: c.slug, name: c.name })));
      } catch {
        // silently fail
      }
    };
    void fetchCategories();
  }, []);

  // Intercept wheel on category tabs to scroll horizontally
  useEffect(() => {
    const el = categoryTabsRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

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
      setHistory([]);
      setHistoryIndex(-1);
      return;
    }
    const initialPlacements = effectiveSavedPlacements.map((zone) => ({ ...zone }));
    const initialRotation = activeProduct.imageRotation || 0;
    setDraftPlacements(initialPlacements);
    setDraftRotation(initialRotation);
    // Seed history with initial state
    setHistory([{ placements: initialPlacements, rotation: initialRotation }]);
    setHistoryIndex(0);
  }, [activeProduct, effectiveSavedPlacements]);

  const filteredProducts = useMemo(() => {
    if (!Array.isArray(products)) return [];
    const q = search.trim().toLowerCase();
    return products.filter((item) => {
      const matchesSearch = !q || [item.name, item.displayName, item.categorySlug, item.productType]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(q));
      const matchesZone = zoneFilter === "all" ||
        (zoneFilter === "has-zones" ? item.placements.length > 0 : item.placements.length === 0);
      const matchesCategory = activeCategory === "all" || item.categorySlug === activeCategory;
      return matchesSearch && matchesZone && matchesCategory;
    });
  }, [products, search, zoneFilter, activeCategory]);

  const filterRows: FilterRow[] = useMemo(() => [
    {
      key: "zones",
      label: "Customization",
      options: [
        { value: "all", label: "All" },
        { value: "has-zones", label: "Has Custom Zones" },
        { value: "defaults", label: "Defaults Only" },
      ],
      value: zoneFilter,
      onChange: (v: string) => setZoneFilter(v as "all" | "has-zones" | "defaults"),
      resetValue: "all",
    },
  ], [zoneFilter]);

  const currentImagePlacements = useMemo(
    () => draftPlacements.filter((z) => (z.imageIndex ?? 0) === selectedImageIndex),
    [draftPlacements, selectedImageIndex],
  );

  const isDirty = useMemo(() => {
    if (!activeProduct) return false;
    if ((activeProduct.imageRotation || 0) !== draftRotation) return true;
    return !arePlacementsEqual(effectiveSavedPlacements, draftPlacements);
  }, [
    activeProduct,
    draftRotation,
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

  const handleResizePointerDown = useCallback(
    (zoneId: string, handle: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w') => (event: React.PointerEvent<SVGElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setResizingZone({ zoneId, handle });
      (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
    },
    [],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<SVGElement>) => {
      if (draggingZoneId) {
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
      } else if (resizingZone) {
        const { zoneId, handle } = resizingZone;
        const { x, y } = toSVGCoords(event.clientX, event.clientY);
        setDraftPlacements((prev) =>
          prev.map((zone) => {
            if (zone.id !== zoneId) return zone;
            const cx = zone.svgX;
            const cy = zone.svgY;
            let newW = zone.width;
            let newH = zone.height;
            switch (handle) {
              case 'e':
                newW = Math.max(40, (x - cx) * 2);
                break;
              case 'w':
                newW = Math.max(40, (cx - x) * 2);
                break;
              case 's':
                newH = Math.max(30, (y - cy) * 2);
                break;
              case 'n':
                newH = Math.max(30, (cy - y) * 2);
                break;
              case 'ne':
                newW = Math.max(40, (x - cx) * 2);
                newH = Math.max(30, (cy - y) * 2);
                break;
              case 'nw':
                newW = Math.max(40, (cx - x) * 2);
                newH = Math.max(30, (cy - y) * 2);
                break;
              case 'se':
                newW = Math.max(40, (x - cx) * 2);
                newH = Math.max(30, (y - cy) * 2);
                break;
              case 'sw':
                newW = Math.max(40, (cx - x) * 2);
                newH = Math.max(30, (y - cy) * 2);
                break;
            }
            return { ...zone, width: Math.round(newW), height: Math.round(newH) };
          }),
        );
      }
    },
    [draggingZoneId, resizingZone, toSVGCoords],
  );

  const handlePointerUp = useCallback(() => {
    setDraggingZoneId(null);
    setResizingZone(null);
  }, []);


  const handleAddPlacement = useCallback(() => {
    const newId = `custom-${Date.now()}`;
    const newZone: CustomizationPlacementZone = {
      id: newId,
      label: `Custom Zone ${currentImagePlacements.length + 1}`,
      description: "Custom placement zone",
      svgX: SVG_VIEWBOX_WIDTH / 2,
      svgY: SVG_VIEWBOX_HEIGHT / 2,
      width: DEFAULT_ZONE_SIZE.width,
      height: DEFAULT_ZONE_SIZE.height,
      rotation: 0,
      shape: "rectangle",
      cornerRadius: 6,
      imageIndex: selectedImageIndex,
    };
    setDraftPlacements((prev) => [...prev, newZone]);
  }, [currentImagePlacements.length, selectedImageIndex]);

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
          width: Math.round(zone.width),
          height: Math.round(zone.height),
          rotation: zone.rotation ?? 0,
          shape: zone.shape ?? 'rectangle',
          cornerRadius: zone.cornerRadius ?? 0,
          imageIndex: zone.imageIndex ?? 0,
        })),
        customization_image_rotation: draftRotation,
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
    fetchProducts,
    isDirty,
    isSaving,
  ]);

  if (activeProduct) {
    return (
      <div className="flex flex-col gap-4 h-full">
        <div className="flex items-center justify-between gap-3 flex-wrap shrink-0">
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
              onClick={() => confirmLeaveOrDo(() => setActiveId(null))}
              className="rounded-lg border border-input px-3 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
            >
              Cancel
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
              {isSaving ? "Saving..." : "Save Layout"}
            </button>
          </div>
        </div>

        <div className="flex flex-col rounded-xl border border-border bg-background p-4 flex-1 min-h-0">
          <div className="mb-4 shrink-0">
            <h2 className="text-lg font-semibold text-foreground">
              {activeProduct.displayName || activeProduct.name}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Drag zones to position, drag handles to resize design/engraving areas. Use the tools on the right to configure dimensions and rotation.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-[2fr_1fr] flex-1 min-h-0">
            <div className="relative overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-900/35 border border-border min-h-0 bg-canvas-dots">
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
                <rect x={0} y={0} width={SVG_VIEWBOX_WIDTH} height={SVG_VIEWBOX_HEIGHT} fill="transparent" />

                {(activeProduct.customizableImages?.[selectedImageIndex] ?? activeProduct.previewImageUrl) ? (
                  <g transform={`translate(400 330) rotate(${draftRotation}) translate(-400 -330)`}>
                    <image
                      href={activeProduct.customizableImages?.[selectedImageIndex] ?? activeProduct.previewImageUrl}
                      x={PRODUCT_IMAGE_LAYOUT["chopping-board"].x}
                      y={PRODUCT_IMAGE_LAYOUT["chopping-board"].y}
                      width={PRODUCT_IMAGE_LAYOUT["chopping-board"].width}
                      height={PRODUCT_IMAGE_LAYOUT["chopping-board"].height}
                      preserveAspectRatio="xMidYMid meet"
                    />
                  </g>
                ) : (
                  <g>
                    <rect x={120} y={120} width={SVG_VIEWBOX_WIDTH - 240} height={SVG_VIEWBOX_HEIGHT - 240} rx={24} fill="#e4e4e7" />
                    <text x={SVG_VIEWBOX_WIDTH / 2} y={SVG_VIEWBOX_HEIGHT / 2} textAnchor="middle" dominantBaseline="middle" fontSize={24} fill="#71717a">No preview image</text>
                  </g>
                )}

                {currentImagePlacements.map((zone) => {
                  const isDragging = zone.id === draggingZoneId;
                  const isResizing = resizingZone?.zoneId === zone.id;
                  const isSelected = zone.id === selectedZoneId;
                  const rotation = zone.rotation ?? 0;
                  const hw = zone.width / 2;
                  const hh = zone.height / 2;
                  const handleSize = 10;
                  const isActive = isDragging || isResizing || isSelected;
                  const shape = zone.shape ?? 'rectangle';
                  const cr = zone.cornerRadius ?? 0;

                  const renderZoneShape = () => {
                    if (shape === 'circle') {
                      const rx = zone.width / 2;
                      const ry = zone.height / 2;
                      return <ellipse cx={0} cy={0} rx={rx} ry={ry} fill={isActive ? "rgba(37,99,235,0.08)" : "rgba(255,255,255,0.06)"} stroke={isSelected ? "#2563eb" : isDragging ? "#0f172a" : "#3f3f46"} strokeWidth={isSelected ? 2.5 : isDragging ? 3 : 1.5} strokeDasharray={isSelected ? "none" : "6 4"} />;
                    }
                    return <rect x={-hw} y={-hh} width={zone.width} height={zone.height} rx={cr} ry={cr} fill={isActive ? "rgba(37,99,235,0.08)" : "rgba(255,255,255,0.06)"} stroke={isSelected ? "#2563eb" : isDragging ? "#0f172a" : "#3f3f46"} strokeWidth={isSelected ? 2.5 : isDragging ? 3 : 1.5} strokeDasharray={isSelected ? "none" : "6 4"} />;
                  };

                  const renderResizeHandles = () => {
                    if (shape === 'circle') {
                      return (
                        <>
                          <rect x={-hw - handleSize / 2} y={-hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "nwse-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'nw')(e); }} />
                          <rect x={hw - handleSize / 2} y={-hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "nesw-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'ne')(e); }} />
                          <rect x={-hw - handleSize / 2} y={hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "nesw-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'sw')(e); }} />
                          <rect x={hw - handleSize / 2} y={hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "nwse-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'se')(e); }} />
                        </>
                      );
                    }
                    return (
                      <>
                        <rect x={-hw - handleSize / 2} y={-hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "nwse-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'nw')(e); }} />
                        <rect x={hw - handleSize / 2} y={-hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "nesw-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'ne')(e); }} />
                        <rect x={-hw - handleSize / 2} y={hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "nesw-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'sw')(e); }} />
                        <rect x={hw - handleSize / 2} y={hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "nwse-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'se')(e); }} />
                        <rect x={-handleSize / 2} y={-hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "ns-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'n')(e); }} />
                        <rect x={-handleSize / 2} y={hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "ns-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 's')(e); }} />
                        <rect x={hw - handleSize / 2} y={-handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "ew-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'e')(e); }} />
                        <rect x={-hw - handleSize / 2} y={-handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="#2563eb" strokeWidth={1.5} style={{ cursor: "ew-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'w')(e); }} />
                      </>
                    );
                  };

                  return (
                    <g key={zone.id}>
                      <g
                        transform={`translate(${zone.svgX} ${zone.svgY}) rotate(${rotation})`}
                        style={{ cursor: isDragging ? "grabbing" : isResizing ? "nwse-resize" : "grab" }}
                        tabIndex={0}
                        onPointerDown={(e) => {
                          setSelectedZoneId(zone.id);
                          handlePointerDown(zone.id)(e);
                        }}
                        onDoubleClick={() => handleRenamePlacement(zone.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); handleDeletePlacement(zone.id); setSelectedZoneId(null); }
                        }}
                        onFocus={() => setSelectedZoneId(zone.id)}
                        onBlur={() => setSelectedZoneId(null)}
                      >
                        {renderZoneShape()}

                        <text x={0} y={-hh + 16} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={600} fill={isSelected ? "#2563eb" : "#18181b"} style={{ pointerEvents: "none" }}>
                          {zone.label}
                        </text>

                        <text x={0} y={-hh + 32} textAnchor="middle" dominantBaseline="middle" fontSize={9} fill="#71717a" style={{ pointerEvents: "none" }}>
                          {zone.width} x {zone.height}
                        </text>

                        {rotation !== 0 && (
                          <g transform={`translate(${hw - 20}, ${-hh + 14})`}>
                            <rect x={-14} y={-8} width={28} height={16} rx={8} fill="#2563eb" opacity={0.9} />
                            <text x={0} y={1} textAnchor="middle" dominantBaseline="middle" fontSize={9} fontWeight={700} fill="white" style={{ pointerEvents: "none" }}>{rotation} deg</text>
                          </g>
                        )}

                        <g transform={`translate(${-hw - 14}, ${-hh - 14})`} style={{ cursor: "pointer" }} onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); handleDeletePlacement(zone.id); }}>
                          <circle r={12} fill="white" stroke="#e5e7eb" strokeWidth={1} />
                          <circle r={10} fill="#ef4444" />
                          <line x1={-3.5} y1={-3.5} x2={3.5} y2={3.5} stroke="white" strokeWidth={2} strokeLinecap="round" />
                          <line x1={3.5} y1={-3.5} x2={-3.5} y2={3.5} stroke="white" strokeWidth={2} strokeLinecap="round" />
                        </g>

                        {isActive && renderResizeHandles()}
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="space-y-4 rounded-xl border border-border bg-background p-4 overflow-y-auto min-h-0">
              {/* Image selector */}
              {activeProduct.customizableImages?.length > 1 && (
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Images</h3>
                  <div className="flex gap-1.5 flex-wrap">
                    {activeProduct.customizableImages.map((url, i) => (
                      <button
                        key={`img-select-${i}`}
                        type="button"
                        onClick={() => setSelectedImageIndex(i)}
                        className={[
                          "relative h-12 w-12 overflow-hidden rounded-lg border-2 transition-all duration-200",
                          selectedImageIndex === i
                            ? "border-zinc-900 ring-2 ring-zinc-900/20 dark:border-white dark:ring-white/20"
                            : "border-border hover:border-zinc-400 opacity-60 hover:opacity-100",
                        ].join(" ")}
                        title={`Image ${i + 1}`}
                      >
                        <img src={url} alt={`Image ${i + 1}`} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Image Controls */}
              <section className="space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Image Controls</h3>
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
              </section>

              {/* Placement Zones */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Placement Zones</h3>
                    <span className="text-[10px] font-medium text-muted-foreground bg-muted rounded-full px-1.5 py-0.5">
                      {currentImagePlacements.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddPlacement}
                    className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2 py-1 text-[11px] font-semibold text-white transition-all hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100 shadow-sm"
                  >
                    <Plus className="h-3 w-3" />
                    Add
                  </button>
                </div>

                {currentImagePlacements.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
                    <div className="w-10 h-10 rounded-full bg-muted/50 flex items-center justify-center mb-2">
                      <Plus className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      No zones yet. Add one to get started.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-border/40">
                    {currentImagePlacements.map((zone, index) => (
                      <li
                        key={zone.id}
                        className="group py-3 transition-colors hover:bg-muted/15 first:pt-0 last:pb-0"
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
                                className="flex-1 rounded-md bg-zinc-900 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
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
                              <div className="flex items-center gap-1 min-w-0 flex-1">
                                <span className="text-[10px] text-muted-foreground whitespace-nowrap">W:</span>
                                <input
                                  type="number"
                                  min={40}
                                  max={SVG_VIEWBOX_WIDTH}
                                  value={zone.width}
                                  onChange={(e) => {
                                    const v = Math.max(40, Number(e.target.value));
                                    setDraftPlacements((prev) =>
                                      prev.map((z) =>
                                        z.id === zone.id ? { ...z, width: v } : z,
                                      ),
                                    );
                                  }}
                                  className="w-14 rounded border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium text-foreground text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <span className="text-[10px] text-muted-foreground whitespace-nowrap">H:</span>
                                <input
                                  type="number"
                                  min={30}
                                  max={SVG_VIEWBOX_HEIGHT}
                                  value={zone.height}
                                  onChange={(e) => {
                                    const v = Math.max(30, Number(e.target.value));
                                    setDraftPlacements((prev) =>
                                      prev.map((z) =>
                                        z.id === zone.id ? { ...z, height: v } : z,
                                      ),
                                    );
                                  }}
                                  className="w-14 rounded border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium text-foreground text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                />
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="flex gap-0.5 flex-1">
                                {SHAPE_OPTIONS.map((opt) => {
                                  const current = zone.shape ?? 'rectangle';
                                  const isActive = current === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() =>
                                        setDraftPlacements((prev) =>
                                          prev.map((z) =>
                                            z.id === zone.id ? { ...z, shape: opt.value } : z,
                                          ),
                                        )
                                      }
                                      className={[
                                        'flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-semibold transition-all',
                                        isActive
                                          ? 'bg-primary text-primary-foreground shadow-sm'
                                          : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                                      ].join(' ')}
                                      title={opt.label}
                                    >
                                      <span className="text-[11px]">{opt.icon}</span>
                                      <span className="hidden sm:inline">{opt.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                            {(zone.shape ?? 'rectangle') === 'rectangle' && (
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] text-muted-foreground whitespace-nowrap">R:</span>
                                <input
                                  type="range"
                                  min="0"
                                  max={Math.min(zone.width, zone.height) / 2}
                                  step="1"
                                  value={zone.cornerRadius ?? 0}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    setDraftPlacements((prev) =>
                                      prev.map((z) =>
                                        z.id === zone.id ? { ...z, cornerRadius: v } : z,
                                      ),
                                    );
                                  }}
                                  className="flex-1 h-1 bg-muted rounded-full appearance-none cursor-pointer accent-primary"
                                />
                                <span className="text-[10px] font-bold tabular-nums text-muted-foreground min-w-[1.5rem] text-right">
                                  {zone.cornerRadius ?? 0}
                                </span>
                              </div>
                            )}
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
              </section>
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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">
            Product Layouts
          </h1>
          <p className="text-muted-foreground">
            Configure design/engraving areas and product image settings for the
            Design Your Own editor.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchProducts()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* Category tabs */}
      <div className="relative">
        {/* Fade indicator on the right */}
        <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-20 bg-gradient-to-l from-background to-transparent z-10" />
        <div
          ref={categoryTabsRef}
          className="flex gap-2 border-b border-border overflow-x-auto flex-nowrap cursor-grab active:cursor-grabbing [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] scroll-smooth"
        >
          <button
            type="button"
            onClick={() => setActiveCategory("all")}
            className={`shrink-0 px-4 py-2 text-sm font-medium transition-colors ${
              activeCategory === "all"
                ? "border-b-2 border-primary text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => setActiveCategory(cat.slug)}
              className={`shrink-0 px-4 py-2 text-sm font-medium transition-colors ${
                activeCategory === cat.slug
                  ? "border-b-2 border-primary text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border">
        <AdminSearchFilterBar
          searchQuery={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search products..."
          filters={filterRows}
          countLabel={`${filteredProducts.length} product${filteredProducts.length !== 1 ? "s" : ""}`}
        />
        <div className="p-4">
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
                              ? `${product.placements.length} zone${product.placements.length > 1 ? 's' : ''}`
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

    </div>
  );
};

export default AdminPersonalizationLayout;
