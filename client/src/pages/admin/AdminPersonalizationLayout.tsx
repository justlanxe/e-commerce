import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Loader2,
  Plus,
  RotateCw,
  Save,
  Search,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import api, {
  apiService,
  type CustomizableProductOption,
  type CustomizationPlacementZone,
} from "../../services/api";
import { useToast } from "../../context/ToastContext";

type ProductType = "chopping-board" | "knife-handle" | "mug-lid";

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
  "knife-handle": [
    {
      id: "center",
      label: "Handle Center",
      description: "Center area of the handle",
      svgX: 400,
      svgY: 548,
    },
  ],
  "mug-lid": [
    {
      id: "center",
      label: "Center",
      description: "Center of the lid",
      svgX: 400,
      svgY: 330,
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
      Math.round(x.svgY) !== Math.round(y.svgY)
    ) {
      return false;
    }
  }
  return true;
};

const AdminPersonalizationLayout: React.FC = () => {
  const { addToast } = useToast();
  const [products, setProducts] = useState<CustomizableProductOption[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<number | null>(null);
  const [draftPlacements, setDraftPlacements] = useState<
    CustomizationPlacementZone[]
  >([]);
  const [draftRotation, setDraftRotation] = useState<number>(0);
  const [draggingZoneId, setDraggingZoneId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [renamingZoneId, setRenamingZoneId] = useState<string | null>(null);
  const [renameLabel, setRenameLabel] = useState("");
  const [renameDescription, setRenameDescription] = useState("");

  const svgRef = useRef<SVGSVGElement | null>(null);

  const fetchProducts = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await apiService.getCustomizableProducts();
      setProducts(list);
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
    () => products.find((item) => item.id === activeId) ?? null,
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

  // Reset draft when switching products.
  useEffect(() => {
    if (!activeProduct) {
      setDraftPlacements([]);
      setDraftRotation(0);
      return;
    }
    setDraftPlacements(effectiveSavedPlacements.map((zone) => ({ ...zone })));
    setDraftRotation(activeProduct.imageRotation || 0);
  }, [activeProduct, effectiveSavedPlacements]);

  const filteredProducts = useMemo(() => {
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
    return !arePlacementsEqual(effectiveSavedPlacements, draftPlacements);
  }, [
    activeProduct,
    draftRotation,
    effectiveSavedPlacements,
    draftPlacements,
  ]);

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

  const handleResetDefaults = useCallback(() => {
    if (!activeProduct) return;
    setDraftPlacements(baseDefaults.map((zone) => ({ ...zone })));
    setDraftRotation(0);
  }, [activeProduct, baseDefaults]);

  const handleRevert = useCallback(() => {
    if (!activeProduct) return;
    setDraftPlacements(effectiveSavedPlacements.map((zone) => ({ ...zone })));
    setDraftRotation(activeProduct.imageRotation || 0);
  }, [activeProduct, effectiveSavedPlacements]);

  const handleAddPlacement = useCallback(() => {
    const newId = `custom-${Date.now()}`;
    const newZone: CustomizationPlacementZone = {
      id: newId,
      label: `Custom Zone ${draftPlacements.length + 1}`,
      description: "Custom placement zone",
      svgX: SVG_VIEWBOX_WIDTH / 2,
      svgY: SVG_VIEWBOX_HEIGHT / 2,
    };
    setDraftPlacements((prev) => [...prev, newZone]);
  }, [draftPlacements.length]);

  const handleDeletePlacement = useCallback(
    (zoneId: string) => {
      setDraftPlacements((prev) => prev.filter((zone) => zone.id !== zoneId));
    },
    [],
  );

  const handleRenamePlacement = useCallback(
    (zoneId: string) => {
      const zone = draftPlacements.find((z) => z.id === zoneId);
      if (!zone) return;
      setRenamingZoneId(zoneId);
      setRenameLabel(zone.label);
      setRenameDescription(zone.description || "");
    },
    [draftPlacements],
  );

  const handleSaveRename = useCallback(() => {
    if (!renamingZoneId || !renameLabel.trim()) return;
    setDraftPlacements((prev) =>
      prev.map((z) =>
        z.id === renamingZoneId
          ? { ...z, label: renameLabel.trim(), description: renameDescription.trim() || undefined }
          : z,
      ),
    );
    setRenamingZoneId(null);
    setRenameLabel("");
    setRenameDescription("");
  }, [renamingZoneId, renameLabel, renameDescription]);

  const handleCancelRename = useCallback(() => {
    setRenamingZoneId(null);
    setRenameLabel("");
    setRenameDescription("");
  }, []);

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
        })),
        customization_image_rotation: draftRotation,
      };
      await api.patch(`/products/${activeProduct.id}/`, payload);
      addToast("Personalization layout saved.", "success");
      await fetchProducts();
    } catch (error) {
      console.error("Failed to save personalization layout:", error);
      addToast("Failed to save personalization layout.", "error");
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
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveId(null)}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to products
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              title="Reset to built-in defaults"
            >
              <Undo2 className="h-4 w-4" />
              Reset to defaults
            </button>
            <button
              type="button"
              onClick={handleRevert}
              disabled={!isDirty || isSaving}
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              Revert changes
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
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                {activeProduct.displayName || activeProduct.name}
              </h2>
              <p className="text-sm text-muted-foreground">
                Drag the placement markers to fix where customer text appears.
                Use rotation to orient the product image.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
                <RotateCw className="h-4 w-4" />
                Rotation
              </span>
              <div className="inline-flex rounded-lg border border-border bg-background p-1">
                {ROTATION_OPTIONS.map((option) => {
                  const isActive = draftRotation === option;
                  return (
                    <button
                      key={`rotation-${option}`}
                      type="button"
                      onClick={() => setDraftRotation(option)}
                      className={[
                        "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                        isActive
                          ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                          : "text-muted-foreground hover:text-foreground",
                      ].join(" ")}
                    >
                      {option}°
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <div className="rounded-xl border border-border bg-zinc-50 p-3 dark:bg-zinc-900/40">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${SVG_VIEWBOX_WIDTH} ${SVG_VIEWBOX_HEIGHT}`}
                preserveAspectRatio="xMidYMid meet"
                className="block w-full max-h-[60vh] touch-none select-none"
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
                    transform={`rotate(${draftRotation} 400 330)`}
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
                  return (
                    <g
                      key={zone.id}
                      transform={`translate(${zone.svgX} ${zone.svgY})`}
                      style={{ cursor: isDragging ? "grabbing" : "grab" }}
                      onPointerDown={handlePointerDown(zone.id)}
                    >
                      <rect
                        x={-90}
                        y={-30}
                        width={180}
                        height={60}
                        rx={10}
                        ry={10}
                        fill="rgba(255,255,255,0.92)"
                        stroke={isDragging ? "#0f172a" : "#3f3f46"}
                        strokeWidth={isDragging ? 3 : 2}
                        strokeDasharray="6 4"
                      />
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={20}
                        fontWeight={600}
                        fill="#18181b"
                        style={{ pointerEvents: "none" }}
                      >
                        {zone.label}
                      </text>
                      <circle
                        cx={0}
                        cy={0}
                        r={6}
                        fill="#0f172a"
                        style={{ pointerEvents: "none" }}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="space-y-3 rounded-xl border border-border bg-background p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  Placement zones
                </h3>
                <button
                  type="button"
                  onClick={handleAddPlacement}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add zone
                </button>
              </div>
              {draftPlacements.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No placement zones defined for this product type.
                </p>
              ) : (
                <ul className="space-y-2">
                  {draftPlacements.map((zone) => (
                    <li
                      key={zone.id}
                      className="flex items-start justify-between rounded-lg border border-border bg-muted/30 p-3"
                    >
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-foreground">
                          {zone.label}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {zone.description ?? zone.id}
                        </p>
                        <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                          x: {Math.round(zone.svgX)} · y: {Math.round(zone.svgY)}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => handleRenamePlacement(zone.id)}
                          className="mt-1 inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                          title="Rename zone"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePlacement(zone.id)}
                          className="mt-1 inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10"
                          title="Delete zone"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-muted-foreground">
                Tip: drag a marker on the canvas. Customers will see this exact
                placement in the Design Your Own editor once you save.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Personalization Layout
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

      {/* Rename Modal */}
      {renamingZoneId && (
        <div
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={handleCancelRename}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/5 to-transparent p-6">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold text-foreground">
                  Rename Placement Zone
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Update the label and description for this placement zone
                </p>
              </div>
              <button
                onClick={handleCancelRename}
                className="rounded-xl p-3 text-muted-foreground transition-all duration-200 hover:scale-105 hover:bg-muted/80 hover:text-foreground"
                title="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Form */}
            <div className="space-y-6 p-6">
              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">
                    Label *
                  </label>
                  <input
                    type="text"
                    value={renameLabel}
                    onChange={(e) => setRenameLabel(e.target.value)}
                    placeholder="e.g., Lower Left, Center"
                    className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-foreground">
                    Description (optional)
                  </label>
                  <textarea
                    value={renameDescription}
                    onChange={(e) => setRenameDescription(e.target.value)}
                    placeholder="Brief description of this placement zone"
                    rows={3}
                    className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex justify-end gap-3 border-t border-border pt-6">
                <button
                  type="button"
                  onClick={handleCancelRename}
                  className="rounded-xl border border-border bg-background px-6 py-2.5 text-sm font-medium text-foreground transition-all duration-200 hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveRename}
                  disabled={!renameLabel.trim()}
                  className="rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-all duration-200 hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPersonalizationLayout;
