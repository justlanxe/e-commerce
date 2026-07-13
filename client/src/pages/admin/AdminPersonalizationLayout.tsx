import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  GripVertical,
  HelpCircle,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import AdminSearchFilterBar from "../../components/admin/AdminSearchFilterBar";
import type { FilterRow } from "../../components/admin/AdminSearchFilterBar";
import AdminActionButton from "../../components/admin/AdminActionButton";
import SpotlightTour from "../../components/tutorial/SpotlightTour";
import { useAdminToolTour } from "../../components/tutorial/adminTour";
import { buildLayoutEditorTourSteps } from "../../components/tutorial/adminTourSteps";
import api, {
  apiService,
  type CustomizableProductOption,
  type CustomizationPlacementZone,
} from "../../services/api";
import { useToast } from "../../context/ToastContext";

const SVG_VIEWBOX_WIDTH = 800;
const SVG_VIEWBOX_HEIGHT = 660;

const DEFAULT_ZONE_SIZE = { width: 200, height: 120 };

// Defaults to the full product image (matches PRODUCT_IMAGE_LAYOUT below) so a
// newly-customizable product starts with the whole image as its design area,
// rather than a small centered box, until an admin narrows it down.
const DEFAULT_PLACEMENTS: CustomizationPlacementZone[] = [
  {
    id: "design-area",
    label: "Design Area",
    description: "Main design/engraving area",
    svgX: 400,
    svgY: 320,
    width: 640,
    height: 580,
    rotation: 0,
    shape: "rectangle",
    cornerRadius: 0,
  },
];

const ROTATION_OPTIONS = [0, 90, 180, 270] as const;

const SHAPE_OPTIONS: { value: NonNullable<CustomizationPlacementZone['shape']>; label: string; icon: string }[] = [
  { value: 'rectangle', label: 'Rectangle', icon: '▭' },
  { value: 'circle', label: 'Circle', icon: '○' },
];

const MATERIAL_OPTIONS: { value: NonNullable<CustomizationPlacementZone['material']> | undefined; label: string }[] = [
  { value: undefined, label: 'Default' },
  { value: 'wood', label: 'Wood' },
  { value: 'slate', label: 'Slate' },
  { value: 'glass', label: 'Glass' },
];

const MATERIAL_BADGE_STYLES: Record<'wood' | 'slate' | 'glass', string> = {
  wood: "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-200",
  slate: "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800/40 dark:text-slate-200",
  glass: "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-700 dark:bg-sky-900/30 dark:text-sky-200",
};


// Must match the imgLayout used in Editor.tsx so that
// svgX/svgY coordinates captured here land on the same visual spot in the
// customer-facing editor.
const PRODUCT_IMAGE_LAYOUT: { x: number; y: number; width: number; height: number; rotate: number } = {
  x: 80,
  y: 30,
  width: 640,
  height: 580,
  rotate: 0,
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
      (x.cornerRadius ?? 0) !== (y.cornerRadius ?? 0) ||
      (x.material ?? undefined) !== (y.material ?? undefined)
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
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const categoryTabsRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [draftPlacements, setDraftPlacements] = useState<
    CustomizationPlacementZone[]
  >([]);
  const [draftRotations, setDraftRotations] = useState<Record<number, number>>({});
  const [draggingZoneId, setDraggingZoneId] = useState<string | null>(null);
  const [resizingZone, setResizingZone] = useState<{ zoneId: string; handle: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w' } | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [resettingId, setResettingId] = useState<number | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  // Undo/Redo history
  type LayoutSnapshot = {
    placements: CustomizationPlacementZone[];
    rotations: Record<number, number>;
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
    setDraftRotations({ ...snapshot.rotations });
    setHistoryIndex(prevIndex);
    setTimeout(() => { isUndoRedoRef.current = false; }, 0);
  }, [canUndo, historyIndex, history]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    const nextIndex = historyIndex + 1;
    const snapshot = history[nextIndex];
    isUndoRedoRef.current = true;
    setDraftPlacements(snapshot.placements.map((z) => ({ ...z })));
    setDraftRotations({ ...snapshot.rotations });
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
        rotations: { ...draftRotations },
      });
    }, 300);
    return () => {
      if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    };
  }, [draftPlacements, draftRotations, activeId, pushHistory]);

  // Ctrl+Z / Ctrl+Shift+Z keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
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
  }, [handleUndo, handleRedo]);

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

  // Spotlight tour for the zone editor (auto-starts the first time a product is opened)
  const {
    enabled: isTourEnabled,
    isTourOpen,
    openTour,
    closeTour,
  } = useAdminToolTour("layout-editor", Boolean(activeProduct));

  const baseDefaults = useMemo<CustomizationPlacementZone[]>(() => {
    if (!activeProduct) return [];
    return DEFAULT_PLACEMENTS;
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
      setDraftRotations({});
      setHistory([]);
      setHistoryIndex(-1);
      return;
    }
    const initialPlacements = effectiveSavedPlacements.map((zone) => ({ ...zone }));
    const initialRotations = { ...(activeProduct.imageRotations ?? {}) };
    setDraftPlacements(initialPlacements);
    setDraftRotations(initialRotations);
    // Seed history with initial state
    setHistory([{ placements: initialPlacements, rotations: initialRotations }]);
    setHistoryIndex(0);
  }, [activeProduct, effectiveSavedPlacements]);

  const filteredProducts = useMemo(() => {
    if (!Array.isArray(products)) return [];
    const q = search.trim().toLowerCase();
    return products.filter((item) => {
      const matchesSearch = !q || [item.name, item.displayName, item.categorySlug]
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
        { value: "has-zones", label: "Has Design Areas" },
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
    const savedRotations = activeProduct.imageRotations ?? {};
    const rotationKeys = new Set([
      ...Object.keys(savedRotations),
      ...Object.keys(draftRotations),
    ]);
    for (const key of rotationKeys) {
      if ((savedRotations[Number(key)] ?? 0) !== (draftRotations[Number(key)] ?? 0)) return true;
    }
    return !arePlacementsEqual(effectiveSavedPlacements, draftPlacements);
  }, [
    activeProduct,
    draftRotations,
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
            const hw = zone.width / 2;
            const hh = zone.height / 2;
            let left = zone.svgX - hw;
            let right = zone.svgX + hw;
            let top = zone.svgY - hh;
            let bottom = zone.svgY + hh;
            switch (handle) {
              case 'e':   right = x;    break;
              case 'w':   left = x;     break;
              case 's':   bottom = y;   break;
              case 'n':   top = y;      break;
              case 'ne':  right = x; top = y;    break;
              case 'nw':  left = x;  top = y;    break;
              case 'se':  right = x; bottom = y; break;
              case 'sw':  left = x;  bottom = y; break;
            }
            const newW = Math.max(40, right - left);
            const newH = Math.max(30, bottom - top);
            return {
              ...zone,
              svgX: Math.round((left + left + newW) / 2),
              svgY: Math.round((top + top + newH) / 2),
              width: Math.round(newW),
              height: Math.round(newH),
            };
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
      label: `Design Area ${currentImagePlacements.length + 1}`,
      description: "Custom design area",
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
    if (!selectedZoneId) return;
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        handleDeletePlacement(selectedZoneId);
        setSelectedZoneId(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [selectedZoneId, handleDeletePlacement]);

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
          material: zone.material,
        })),
        customization_image_rotations: draftRotations,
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
    draftRotations,
    fetchProducts,
    isDirty,
    isSaving,
  ]);

  const handleResetToDefault = useCallback(
    async (product: CustomizableProductOption) => {
      const confirmed = window.confirm(
        `Reset "${product.displayName || product.name}" to its default layout? This removes all custom design areas and image rotations.`,
      );
      if (!confirmed) return;
      setResettingId(product.id);
      try {
        await api.patch(`/products/${product.id}/`, {
          customization_placements: [],
          customization_image_rotations: {},
        });
        addToast("Product layout reset to default.", "success");
        if (activeId === product.id) setActiveId(null);
        await fetchProducts();
      } catch (error) {
        console.error("Failed to reset product layout:", error);
        addToast("Failed to reset product layout.", "error");
      } finally {
        setResettingId(null);
      }
    },
    [activeId, addToast, fetchProducts],
  );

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
            {isTourEnabled && (
              <button
                type="button"
                onClick={openTour}
                className="inline-flex items-center justify-center rounded-lg border border-border bg-background p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title="Tool tutorial"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              data-tour="ple-history"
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
              data-tour="ple-history"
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
              data-tour="ple-save"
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
              Drag design areas to position, drag handles to resize. Use the tools on the right to configure dimensions and rotation.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-[2fr_1fr] flex-1 min-h-0">
            <div data-tour="ple-canvas" className="relative overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-900/35 border border-border min-h-0 bg-canvas-dots">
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
                  <g transform={`translate(400 330) rotate(${draftRotations[selectedImageIndex] ?? 0}) translate(-400 -330)`}>
                    <image
                      href={activeProduct.customizableImages?.[selectedImageIndex] ?? activeProduct.previewImageUrl}
                      x={PRODUCT_IMAGE_LAYOUT.x}
                      y={PRODUCT_IMAGE_LAYOUT.y}
                      width={PRODUCT_IMAGE_LAYOUT.width}
                      height={PRODUCT_IMAGE_LAYOUT.height}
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
                  const handleSize = 8;
                  const isActive = isDragging || isResizing || isSelected;
                  const shape = zone.shape ?? 'rectangle';
                  const cr = zone.cornerRadius ?? 0;

                  const renderZoneShape = () => {
                    if (shape === 'circle') {
                      const rx = zone.width / 2;
                      const ry = zone.height / 2;
                      return <ellipse cx={0} cy={0} rx={rx} ry={ry} fill={isActive ? "rgba(99,102,241,0.08)" : "transparent"} stroke={isSelected ? "rgba(99,102,241,0.7)" : isDragging ? "rgba(99,102,241,0.9)" : "#3f3f46"} strokeWidth={1.5} strokeDasharray={isActive ? "none" : "6 4"} />;
                    }
                    return <rect x={-hw} y={-hh} width={zone.width} height={zone.height} rx={cr} ry={cr} fill={isActive ? "rgba(99,102,241,0.08)" : "transparent"} stroke={isSelected ? "rgba(99,102,241,0.7)" : isDragging ? "rgba(99,102,241,0.9)" : "#3f3f46"} strokeWidth={1.5} strokeDasharray={isActive ? "none" : "6 4"} />;
                  };

                  const renderResizeHandles = () => {
                    if (shape === 'circle') {
                      return (
                        <>
                          <rect x={-hw - handleSize / 2} y={-hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "nwse-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'nw')(e); }} />
                          <rect x={hw - handleSize / 2} y={-hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "nesw-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'ne')(e); }} />
                          <rect x={-hw - handleSize / 2} y={hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "nesw-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'sw')(e); }} />
                          <rect x={hw - handleSize / 2} y={hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "nwse-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'se')(e); }} />
                        </>
                      );
                    }
                    return (
                      <>
                        <rect x={-hw - handleSize / 2} y={-hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "nwse-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'nw')(e); }} />
                        <rect x={hw - handleSize / 2} y={-hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "nesw-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'ne')(e); }} />
                        <rect x={-hw - handleSize / 2} y={hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "nesw-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'sw')(e); }} />
                        <rect x={hw - handleSize / 2} y={hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "nwse-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'se')(e); }} />
                        <rect x={-handleSize / 2} y={-hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "ns-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'n')(e); }} />
                        <rect x={-handleSize / 2} y={hh - handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "ns-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 's')(e); }} />
                        <rect x={hw - handleSize / 2} y={-handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "ew-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'e')(e); }} />
                        <rect x={-hw - handleSize / 2} y={-handleSize / 2} width={handleSize} height={handleSize} rx={2} fill="white" stroke="rgba(99,102,241,0.9)" strokeWidth={1.5} style={{ cursor: "ew-resize" }} onPointerDown={(e) => { e.stopPropagation(); handleResizePointerDown(zone.id, 'w')(e); }} />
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
                          onKeyDown={(e) => {
                          if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); handleDeletePlacement(zone.id); setSelectedZoneId(null); }
                        }}
                        onFocus={() => setSelectedZoneId(zone.id)}
                        onBlur={() => setSelectedZoneId(null)}
                      >
                        {renderZoneShape()}

                        <text x={0} y={-hh + 16} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={600} fill={isSelected ? "rgba(99,102,241,0.9)" : "#18181b"} style={{ pointerEvents: "none" }}>
                          {zone.label}
                        </text>

                        <text x={0} y={-hh + 32} textAnchor="middle" dominantBaseline="middle" fontSize={9} fill="#71717a" style={{ pointerEvents: "none" }}>
                          {zone.width} x {zone.height}
                        </text>

                        {rotation !== 0 && (
                          <g transform={`translate(${hw - 20}, ${-hh + 14})`}>
                            <rect x={-14} y={-8} width={28} height={16} rx={8} fill="rgba(99,102,241,0.9)" />
                            <text x={0} y={1} textAnchor="middle" dominantBaseline="middle" fontSize={9} fontWeight={700} fill="white" style={{ pointerEvents: "none" }}>{rotation} deg</text>
                          </g>
                        )}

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
                <section data-tour="ple-images" className="space-y-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Images</h3>
                  <div className="flex gap-1.5 flex-wrap">
                    {activeProduct.customizableImages.map((url, i) => (
                      <button
                        key={`img-select-${i}`}
                        type="button"
                        onClick={() => setSelectedImageIndex(i)}
                        className={[
                          "relative h-20 w-20 overflow-hidden rounded-lg border-2 transition-all duration-200",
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
              <section data-tour="ple-rotation" className="space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Image Controls</h3>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Rotation</label>
                  <div className="flex gap-1">
                    {ROTATION_OPTIONS.map((option) => (
                      <button
                        key={`rotation-${option}`}
                        type="button"
                        onClick={() => setDraftRotations((prev) => ({ ...prev, [selectedImageIndex]: option }))}
                        className={[
                          "flex-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-all text-center",
                          (draftRotations[selectedImageIndex] ?? 0) === option
                            ? "bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-900"
                            : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                        ].join(" ")}
                      >
                        {option}°
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Design Areas */}
              <section data-tour="ple-zones" className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Design Areas</h3>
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
                      No design areas yet. Add one to get started.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Zone list */}
                    <div className="space-y-1.5">
                      {currentImagePlacements.map((zone, _index) => (
                        <div
                          key={zone.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedZoneId(zone.id)}
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedZoneId(zone.id); } }}
                          className={[
                            "flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition cursor-pointer",
                            selectedZoneId === zone.id
                              ? "border-zinc-900 bg-zinc-900/5 dark:border-white dark:bg-white/5"
                              : "border-border hover:bg-muted/40",
                          ].join(" ")}
                        >
                          <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <span className="flex-1 truncate font-medium">{zone.label}</span>
                          {currentImagePlacements.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleDeletePlacement(zone.id); if (selectedZoneId === zone.id) setSelectedZoneId(null); }}
                              className="rounded p-0.5 text-muted-foreground transition hover:text-destructive"
                              aria-label="Remove design area"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Selected zone settings */}
                    {(() => {
                      const selectedZone = selectedZoneId
                        ? currentImagePlacements.find((z) => z.id === selectedZoneId) ?? null
                        : null;
                      return selectedZone ? (
                        <div data-tour="ple-zone-settings" className="space-y-3 rounded-xl border border-border bg-muted/20 p-3">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Design Area Settings
                          </h3>

                          {/* Label */}
                          <label className="block space-y-1 text-sm">
                            <span className="text-xs font-medium text-foreground">Label</span>
                            <input
                              type="text"
                              value={selectedZone.label}
                              onChange={(e) =>
                                setDraftPlacements((prev) =>
                                  prev.map((z) =>
                                    z.id === selectedZone.id ? { ...z, label: e.target.value } : z,
                                  ),
                                )
                              }
                              className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                            />
                          </label>

                          {/* W / H */}
                          <div className="grid grid-cols-2 gap-2">
                            <label className="space-y-1 text-sm">
                              <span className="text-xs font-medium text-foreground">Width</span>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={40}
                                  max={SVG_VIEWBOX_WIDTH}
                                  value={selectedZone.width}
                                  onChange={(e) => {
                                    const v = Math.max(40, Number(e.target.value));
                                    setDraftPlacements((prev) =>
                                      prev.map((z) =>
                                        z.id === selectedZone.id ? { ...z, width: v } : z,
                                      ),
                                    );
                                  }}
                                  className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [&::-moz-appearance]:textfield"
                                />
                                <span className="text-xs font-medium text-muted-foreground">px</span>
                              </div>
                            </label>
                            <label className="space-y-1 text-sm">
                              <span className="text-xs font-medium text-foreground">Height</span>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={30}
                                  max={SVG_VIEWBOX_HEIGHT}
                                  value={selectedZone.height}
                                  onChange={(e) => {
                                    const v = Math.max(30, Number(e.target.value));
                                    setDraftPlacements((prev) =>
                                      prev.map((z) =>
                                        z.id === selectedZone.id ? { ...z, height: v } : z,
                                      ),
                                    );
                                  }}
                                  className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [&::-moz-appearance]:textfield"
                                />
                                <span className="text-xs font-medium text-muted-foreground">px</span>
                              </div>
                            </label>
                          </div>

                          {/* Shape */}
                          <div className="space-y-1.5">
                            <span className="text-xs font-medium text-foreground">Shape</span>
                            <div className="flex gap-1">
                              {SHAPE_OPTIONS.map((opt) => {
                                const current = selectedZone.shape ?? 'rectangle';
                                const isActive = current === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() =>
                                      setDraftPlacements((prev) =>
                                        prev.map((z) =>
                                          z.id === selectedZone.id ? { ...z, shape: opt.value } : z,
                                        ),
                                      )
                                    }
                                    className={[
                                      'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all border',
                                      isActive
                                        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900'
                                        : 'border-input text-muted-foreground hover:text-foreground hover:bg-muted',
                                    ].join(' ')}
                                  >
                                    <span className="text-sm">{opt.icon}</span>
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Corner radius (rectangle only) */}
                          {(selectedZone.shape ?? 'rectangle') === 'rectangle' && (
                            <div className="space-y-1">
                              <span className="text-xs font-medium text-foreground">Corner Radius</span>
                              <div className="flex items-center gap-2">
                                <input
                                  type="range"
                                  min="0"
                                  max={Math.min(selectedZone.width, selectedZone.height) / 2}
                                  step="1"
                                  value={selectedZone.cornerRadius ?? 0}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    setDraftPlacements((prev) =>
                                      prev.map((z) =>
                                        z.id === selectedZone.id ? { ...z, cornerRadius: v } : z,
                                      ),
                                    );
                                  }}
                                  className="flex-1 h-1 bg-muted rounded-full appearance-none cursor-pointer accent-primary"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  max={Math.min(selectedZone.width, selectedZone.height) / 2}
                                  step={1}
                                  value={selectedZone.cornerRadius ?? 0}
                                  onChange={(e) => {
                                    const v = Math.max(0, Math.min(Math.min(selectedZone.width, selectedZone.height) / 2, Number(e.target.value) || 0));
                                    setDraftPlacements((prev) =>
                                      prev.map((z) =>
                                        z.id === selectedZone.id ? { ...z, cornerRadius: v } : z,
                                      ),
                                    );
                                  }}
                                  className="w-16 rounded-lg border border-input bg-background px-2 py-1.5 text-sm text-center outline-none focus:border-primary focus:ring-1 focus:ring-primary [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [&::-moz-appearance]:textfield"
                                />
                              </div>
                            </div>
                          )}

                          {/* Material — overrides the product's material for layers in this zone only */}
                          <div className="space-y-1.5">
                            <span className="text-xs font-medium text-foreground">Material</span>
                            <p className="text-[11px] text-muted-foreground">
                              Overrides the product&apos;s material ({activeProduct?.material ?? 'wood'}) for design
                              layers placed in this zone. Use this for composite products (e.g. a wood
                              container with a glass insert).
                            </p>
                            <div className="flex flex-wrap gap-1">
                              {MATERIAL_OPTIONS.map((opt) => {
                                const isActive = (selectedZone.material ?? undefined) === opt.value;
                                return (
                                  <button
                                    key={opt.label}
                                    type="button"
                                    onClick={() =>
                                      setDraftPlacements((prev) =>
                                        prev.map((z) =>
                                          z.id === selectedZone.id ? { ...z, material: opt.value } : z,
                                        ),
                                      )
                                    }
                                    className={[
                                      'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all border',
                                      isActive
                                        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900'
                                        : 'border-input text-muted-foreground hover:text-foreground hover:bg-muted',
                                    ].join(' ')}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Rotation — slider + number input + presets */}
                          <div className="space-y-1.5">
                            <span className="text-xs font-medium text-foreground">Rotation</span>
                            <input
                              type="range"
                              min={0}
                              max={360}
                              step={1}
                              value={selectedZone.rotation ?? 0}
                              onChange={(e) =>
                                handleZoneRotationChange(selectedZone.id, Number(e.target.value))
                              }
                              className="w-full h-1 bg-muted rounded-full appearance-none cursor-pointer accent-primary"
                            />
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={360}
                                value={selectedZone.rotation ?? 0}
                                onChange={(e) =>
                                  handleZoneRotationChange(selectedZone.id, Math.max(0, Math.min(360, Number(e.target.value) || 0)))
                                }
                                className="w-16 rounded-lg border border-input bg-background px-2 py-1.5 text-sm text-center outline-none focus:border-primary focus:ring-1 focus:ring-primary [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [&::-moz-appearance]:textfield"
                              />
                              <span className="text-xs font-medium text-muted-foreground">°</span>
                              <div className="flex gap-1 ml-auto">
                                {ROTATION_OPTIONS.map((option) => (
                                  <button
                                    key={`zone-rotation-${option}`}
                                    type="button"
                                    onClick={() => handleZoneRotationChange(selectedZone.id, option)}
                                    className={[
                                      "rounded-md px-2 py-1 text-[10px] font-semibold transition-all",
                                      (selectedZone.rotation ?? 0) === option
                                        ? "bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-900"
                                        : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                                    ].join(" ")}
                                  >
                                    {option}°
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => { handleDeletePlacement(selectedZone.id); setSelectedZoneId(null); }}
                            className="w-full rounded-lg border border-destructive/30 px-3 py-1.5 text-xs font-semibold text-destructive transition hover:bg-destructive/10"
                          >
                            Delete design area
                          </button>
                        </div>
                      ) : null;
                    })()}
                  </>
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

        {isTourOpen && (
          <SpotlightTour
            steps={buildLayoutEditorTourSteps({
              hasMultipleImages: (activeProduct.customizableImages?.length ?? 0) > 1,
              selectFirstZone: () => {
                setSelectedZoneId((current) => current ?? currentImagePlacements[0]?.id ?? null);
              },
            })}
            onClose={closeTour}
          />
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
          trailing={
            <div className="flex items-center rounded-lg border border-input overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`p-2 transition-colors ${
                  viewMode === "grid"
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="Grid view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`p-2 transition-colors ${
                  viewMode === "list"
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="List view"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          }
        />
        {isLoading ? (
          <div className="flex h-40 items-center justify-center text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading customizable products...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
            No personalized products available.
          </div>
        ) : viewMode === "grid" ? (
          <div className="p-4">
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredProducts.map((product) => {
                const hasOverrides = product.placements.length > 0;
                const rotation = product.imageRotations?.[0] || 0;
                const material = product.material ?? 'wood';
                const canReset = hasOverrides || rotation !== 0;
                return (
                  <li key={product.id}>
                    <div
                      onClick={() => setActiveId(product.id)}
                      className="group relative flex h-full w-full cursor-pointer flex-col gap-3 rounded-xl border border-border bg-background p-3 text-left transition-all hover:-translate-y-0.5 hover:border-zinc-500 hover:shadow-md"
                    >
                      {canReset && (
                        <div
                          className="absolute right-1.5 top-1.5 z-10 opacity-0 transition-opacity group-hover:opacity-100"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <AdminActionButton
                            variant="restore"
                            title="Reset to Default"
                            loading={resettingId === product.id}
                            disabled={resettingId === product.id}
                            onClick={() => void handleResetToDefault(product)}
                            iconSize="w-3.5 h-3.5"
                            className="bg-background/90 border border-border/50 shadow-sm"
                          />
                        </div>
                      )}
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
                        <div className="mt-1 flex flex-wrap gap-1">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${MATERIAL_BADGE_STYLES[material]}`}
                          >
                            {material}
                          </span>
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
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="border-b border-border bg-muted/30">
                <tr>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Product
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Material
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Zones
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Rotation
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredProducts.map((product) => {
                  const hasOverrides = product.placements.length > 0;
                  const rotation = product.imageRotations?.[0] || 0;
                  const material = product.material ?? 'wood';
                  const canReset = hasOverrides || rotation !== 0;
                  return (
                    <tr
                      key={product.id}
                      onClick={() => setActiveId(product.id)}
                      className="cursor-pointer hover:bg-muted/20"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-zinc-100 dark:bg-zinc-900/40">
                            {product.previewImageUrl ? (
                              <img
                                src={product.previewImageUrl}
                                alt={product.displayName || product.name}
                                className="h-full w-full object-contain"
                                style={{ transform: `rotate(${rotation}deg)` }}
                              />
                            ) : (
                              <span className="text-[10px] text-muted-foreground">
                                N/A
                              </span>
                            )}
                          </div>
                          <p className="line-clamp-1 text-sm font-semibold text-foreground">
                            {product.displayName || product.name}
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${MATERIAL_BADGE_STYLES[material]}`}
                        >
                          {material}
                        </span>
                      </td>
                      <td className="px-4 py-3">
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
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {rotation !== 0 ? `${rotation}°` : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div
                          className="flex items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <AdminActionButton
                            variant="edit"
                            onClick={() => setActiveId(product.id)}
                            label="Edit"
                          />
                          {canReset && (
                            <AdminActionButton
                              variant="restore"
                              title="Reset to Default"
                              label="Reset"
                              loading={resettingId === product.id}
                              disabled={resettingId === product.id}
                              onClick={() => void handleResetToDefault(product)}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
};

export default AdminPersonalizationLayout;
