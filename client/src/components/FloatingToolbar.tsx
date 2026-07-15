import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Bold,
  Italic,
  Underline,
  Lock,
  Unlock,
  Trash2,
  MoreHorizontal,
  Copy,
  Clipboard,
  Layers,
  ChevronDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  RefreshCcw,
  Move,
  Check,
} from "lucide-react";
import type { DesignLayer, DesignType, ActiveLayerPosition } from "../types/editor";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface FloatingToolbarProps {
  /** Which design type the active layer is — drives which buttons appear */
  designType: DesignType;
  /** Resolved position + metrics of the active layer */
  position: ActiveLayerPosition;
  /** Ref to the parent SVG so rotate/move can compute screen coordinates */
  svgRef: React.RefObject<SVGSVGElement | null>;
  /** SVG viewBox dimensions (default 800 × 660) */
  viewBox?: { w: number; h: number };
  /** Current canvas zoom level (CSS scale on parent) — used to compensate overlay positions */
  canvasZoom?: number;
  /** Current canvas rotation level (CSS rotate on parent) — used to compensate overlay positions */
  canvasRotation?: number;
  /** Design-area rectangle in SVG user space — used to mark the active "Align to page" option */
  designBounds?: { x: number; y: number; width: number; height: number };

  // ---- Callbacks (all optional so consumers only wire what they need) ----
  onStyleChange?: (layerIndex: number, updates: Partial<DesignLayer>) => void;
  onDelete?: (layerIndex: number) => void;
  onDuplicate?: (layerIndex: number) => void;
  onAlignToPage?: (
    layerIndex: number,
    align: "left" | "center" | "right" | "top" | "middle" | "bottom",
  ) => void;
  onLayerMove?: (
    layerIndex: number,
    direction: "front" | "forward" | "backward" | "back",
  ) => void;
  /** Called when the user starts dragging via the Move handle */
  onDragStart?: (
    e: React.MouseEvent,
    layerIndex: number,
    x: number,
    y: number,
  ) => void;
}

// ---------------------------------------------------------------------------
// Align items constant
// ---------------------------------------------------------------------------

const ALIGN_ITEMS = [
  { id: "left" as const, icon: AlignLeft, label: "Left" },
  { id: "center" as const, icon: AlignCenter, label: "Center" },
  { id: "right" as const, icon: AlignRight, label: "Right" },
  { id: "top" as const, icon: AlignVerticalJustifyStart, label: "Top" },
  { id: "middle" as const, icon: AlignVerticalJustifyCenter, label: "Middle" },
  { id: "bottom" as const, icon: AlignVerticalJustifyEnd, label: "Bottom" },
] as const;

const LAYER_ITEMS = [
  { id: "front" as const, label: "Bring to front" },
  { id: "forward" as const, label: "Bring forward" },
  { id: "backward" as const, label: "Send backward" },
  { id: "back" as const, label: "Send to back" },
] as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const FloatingToolbar: React.FC<FloatingToolbarProps> = ({
  designType,
  position,
  svgRef,
  viewBox = { w: 800, h: 660 },
  canvasZoom = 1,
  canvasRotation = 0,
  designBounds,
  onStyleChange,
  onDelete,
  onDuplicate,
  onAlignToPage,
  onLayerMove,
  onDragStart,
}) => {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [alignOpen, setAlignOpen] = useState(false);
  const [layerOpen, setLayerOpen] = useState(false);
  const [rotationDragDegrees, setRotationDragDegrees] = useState<number | null>(null);
  const zoomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [overlayPoints, setOverlayPoints] = useState<{
    top: { left: number; top: number };
    bottom: { left: number; top: number };
  } | null>(null);

  const { layer, layerIndex, x, y, boxH } = position;

  // Close sub-menus on outside click
  useEffect(() => {
    if (!moreOpen && !alignOpen && !layerOpen) return;
    const handler = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
        setAlignOpen(false);
        setLayerOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [moreOpen, alignOpen, layerOpen]);


  // ---- Helpers -----------------------------------------------------------

  const closeAll = useCallback(() => {
    setMoreOpen(false);
    setAlignOpen(false);
    setLayerOpen(false);
  }, []);

  const toggleMore = useCallback(() => {
    setMoreOpen((v) => !v);
    setAlignOpen(false);
    setLayerOpen(false);
  }, []);

  // An align option is "active" when the layer's center already sits at the position
  // that option would move it to (mirrors the math in Editor's alignTextToPage).
  const isAlignActive = useCallback(
    (align: (typeof ALIGN_ITEMS)[number]["id"]) => {
      if (!designBounds) return false;
      const { boxW, boxH } = position;
      const tol = 1.5;
      switch (align) {
        case "left":
          return Math.abs(x - (designBounds.x + boxW / 2)) <= tol;
        case "center":
          return Math.abs(x - (designBounds.x + designBounds.width / 2)) <= tol;
        case "right":
          return Math.abs(x - (designBounds.x + designBounds.width - boxW / 2)) <= tol;
        case "top":
          return Math.abs(y - (designBounds.y + boxH / 2)) <= tol;
        case "middle":
          return Math.abs(y - (designBounds.y + designBounds.height / 2)) <= tol;
        case "bottom":
          return Math.abs(y - (designBounds.y + designBounds.height - boxH / 2)) <= tol;
      }
    },
    [designBounds, position, x, y],
  );

  // ---- Positioning -------------------------------------------------------

  const getOverlayPoint = useCallback((svgX: number, svgY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;

    // getCTM() maps from user space (viewBox) to the SVG's local viewport (CSS layout size).
    // It ignores CSS transforms applied to the SVG or its parents, which is exactly
    // what we want for absolutely positioning an overlay inside the same transformed container.
    const matrix = svg.getCTM();
    if (!matrix) return null;

    const point = svg.createSVGPoint();
    point.x = svgX;
    point.y = svgY;
    const localPoint = point.matrixTransform(matrix);

    return {
      left: localPoint.x,
      top: localPoint.y,
    };
  }, [svgRef]);

  // Use layer rotation and canvas rotation to compute exact top/bottom anchors
  // The toolbar should float above/below the visual box regardless of its rotation.
  const computeRotatedAnchors = useCallback(() => {
    const { x, y, boxW, boxH, rotation } = position;
    
    // 1. Find 4 corners of the element in local SVG space
    const w2 = boxW / 2;
    const h2 = boxH / 2;
    const radInternal = (rotation * Math.PI) / 180;
    const cosI = Math.cos(radInternal);
    const sinI = Math.sin(radInternal);

    const cornersLocalSVG = [
      { dx: -w2, dy: -h2 },
      { dx: w2, dy: -h2 },
      { dx: -w2, dy: h2 },
      { dx: w2, dy: h2 },
    ].map(c => ({
      x: x + c.dx * cosI - c.dy * sinI,
      y: y + c.dx * sinI + c.dy * cosI
    }));

    // 2. Rotate to simulated screen space to find the "visual top"
    const radCanvas = (canvasRotation * Math.PI) / 180;
    const cosC = Math.cos(radCanvas);
    const sinC = Math.sin(radCanvas);

    const screenCorners = cornersLocalSVG.map(c => ({
      x: c.x * cosC - c.y * sinC,
      y: c.x * sinC + c.y * cosC
    }));

    // 3. Get bounding box in screen space
    const minScreenX = Math.min(...screenCorners.map(c => c.x));
    const maxScreenX = Math.max(...screenCorners.map(c => c.x));
    const minScreenY = Math.min(...screenCorners.map(c => c.y));
    const maxScreenY = Math.max(...screenCorners.map(c => c.y));

    const centerScreenX = (minScreenX + maxScreenX) / 2;

    // 4. Transform visual top/bottom back to local SVG space
    const cosInv = Math.cos(-radCanvas);
    const sinInv = Math.sin(-radCanvas);

    const localTopX = centerScreenX * cosInv - minScreenY * sinInv;
    const localTopY = centerScreenX * sinInv + minScreenY * cosInv;

    const localBottomX = centerScreenX * cosInv - maxScreenY * sinInv;
    const localBottomY = centerScreenX * sinInv + maxScreenY * cosInv;

    const topPt = getOverlayPoint(localTopX, localTopY);
    const bottomPt = getOverlayPoint(localBottomX, localBottomY);

    return topPt && bottomPt ? { top: topPt, bottom: bottomPt } : null;
  }, [position, canvasRotation, getOverlayPoint]);

  // Instantly hide toolbar on zoom/rotate, fade it back in once the CSS transition settles.
  // Guarded by prev-view tracking: position changes from style edits (bold, font size, …)
  // also change computeRotatedAnchors and must not blank the toolbar.
  const prevViewRef = useRef({ zoom: canvasZoom, rotation: canvasRotation });
  useEffect(() => {
    const viewChanged =
      prevViewRef.current.zoom !== canvasZoom ||
      prevViewRef.current.rotation !== canvasRotation;
    prevViewRef.current = { zoom: canvasZoom, rotation: canvasRotation };
    if (!viewChanged) return;

    const el = toolbarRef.current;
    if (el) {
      el.style.transition = "none";
      el.style.opacity = "0";
    }
    if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    zoomTimerRef.current = setTimeout(() => {
      setOverlayPoints(computeRotatedAnchors());
      if (el) {
        // Force a reflow so the browser registers opacity:0 before we transition back
        void el.offsetHeight;
        el.style.transition = "opacity 0.15s ease";
        el.style.opacity = "1";
      }
    }, 260);
    return () => { if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current); };
  }, [canvasZoom, canvasRotation, computeRotatedAnchors]);

  useEffect(() => {
    const updateOverlayPoints = () => {
      setOverlayPoints(computeRotatedAnchors());
    };

    updateOverlayPoints();

    window.addEventListener("resize", updateOverlayPoints);
    window.addEventListener("scroll", updateOverlayPoints, true);
    return () => {
      window.removeEventListener("resize", updateOverlayPoints);
      window.removeEventListener("scroll", updateOverlayPoints, true);
    };
  }, [computeRotatedAnchors]);

  const inverseTransform = `rotate(${-canvasRotation}deg) scale(${1 / canvasZoom})`;

  const topStyle: React.CSSProperties = overlayPoints
    ? {
        left: `${overlayPoints.top.left}px`,
        top: `${overlayPoints.top.top}px`,
        transformOrigin: "0 0",
        transform: `${inverseTransform} translate(-50%, calc(-100% - 12px))`,
      }
    : {
        left: `${(x / viewBox.w) * 100}%`,
        top: `${((y - boxH / 2) / viewBox.h) * 100}%`,
        transformOrigin: "0 0",
        transform: `${inverseTransform} translate(-50%, calc(-100% - 12px))`,
      };

  const bottomStyle: React.CSSProperties = overlayPoints
    ? {
        left: `${overlayPoints.bottom.left}px`,
        top: `${overlayPoints.bottom.top}px`,
        transformOrigin: "0 0",
        transform: `${inverseTransform} translate(-50%, 12px)`,
      }
    : {
        left: `${(x / viewBox.w) * 100}%`,
        top: `${((y + boxH / 2) / viewBox.h) * 100}%`,
        transformOrigin: "0 0",
        transform: `${inverseTransform} translate(-50%, 12px)`,
      };

  // ---- Shared button class helpers ---------------------------------------

  const btnCls = (active: boolean) =>
    [
      "rounded-lg p-1.5 transition-colors",
      active
        ? "bg-zinc-900 text-white"
        : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900",
    ].join(" ");

  // ---- Text-specific buttons ---------------------------------------------

  const renderTextActions = () => {
    if (designType !== "text") return null;
    return (
      <>
        {/* Font size */}
        <div className="flex items-center rounded-lg border border-zinc-200 bg-zinc-50">
          <button
            type="button"
            onClick={() =>
              onStyleChange?.(layerIndex, {
                fontSize: Math.max(8, layer.fontSize - 1),
              })
            }
            className="px-1.5 py-1 text-[11px] text-zinc-500 hover:text-zinc-900 transition-colors"
          >
            -
          </button>
          <span className="min-w-[22px] border-x border-zinc-200 px-1 py-1 text-center text-[11px] font-medium text-zinc-700">
            {layer.fontSize}
          </span>
          <button
            type="button"
            onClick={() =>
              onStyleChange?.(layerIndex, {
                fontSize: Math.min(120, layer.fontSize + 1),
              })
            }
            className="px-1.5 py-1 text-[11px] text-zinc-500 hover:text-zinc-900 transition-colors"
          >
            +
          </button>
        </div>

        <div className="mx-0.5 h-5 w-px bg-zinc-200" />

        {/* Bold */}
        <button
          type="button"
          onClick={() =>
            onStyleChange?.(layerIndex, {
              fontWeight: layer.fontWeight === "700" ? "400" : "700",
            })
          }
          className={btnCls(layer.fontWeight === "700")}
          title="Bold"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>

        {/* Italic */}
        <button
          type="button"
          onClick={() =>
            onStyleChange?.(layerIndex, {
              fontStyle: layer.fontStyle === "italic" ? "normal" : "italic",
            })
          }
          className={btnCls(layer.fontStyle === "italic")}
          title="Italic"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>

        {/* Underline */}
        <button
          type="button"
          onClick={() =>
            onStyleChange?.(layerIndex, {
              textDecoration:
                layer.textDecoration === "underline" ? "none" : "underline",
            })
          }
          className={btnCls(layer.textDecoration === "underline")}
          title="Underline"
        >
          <Underline className="h-3.5 w-3.5" />
        </button>

        <div className="mx-0.5 h-5 w-px bg-zinc-200" />
      </>
    );
  };

  // ---- Common buttons (all design types) ---------------------------------

  const renderCommonActions = () => (
    <>
      {layer.isLocked ? (
        <>
          <button
            type="button"
            onClick={() => onStyleChange?.(layerIndex, { isLocked: false })}
            className="flex items-center gap-1.5 rounded-lg bg-amber-100 px-2 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-200"
            title="Unlock to edit"
          >
            <Lock className="h-3.5 w-3.5" />
            Locked
          </button>
        </>
      ) : (
        <>
      {/* Lock / Unlock */}
      <button
        type="button"
        onClick={() => onStyleChange?.(layerIndex, { isLocked: !layer.isLocked })}
        className={[
          "rounded-lg p-1.5 transition-colors",
          layer.isLocked
            ? "bg-amber-100 text-amber-600"
            : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900",
        ].join(" ")}
        title={layer.isLocked ? "Unlock" : "Lock"}
      >
        {layer.isLocked ? (
          <Lock className="h-3.5 w-3.5" />
        ) : (
          <Unlock className="h-3.5 w-3.5" />
        )}
      </button>

      {/* Delete */}
      <button
        type="button"
        onClick={() => onDelete?.(layerIndex)}
        className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-red-50 hover:text-red-500"
        title="Delete"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>

      <div className="mx-0.5 h-5 w-px bg-zinc-200" />

      {/* More menu */}
      <div className="relative">
        <button
          type="button"
          onClick={toggleMore}
          className={[
            "rounded-lg p-1.5 transition-colors",
            moreOpen
              ? "bg-zinc-100 text-zinc-900"
              : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900",
          ].join(" ")}
          title="More options"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>

        {moreOpen && (
          <div className="absolute right-0 top-full z-50 mt-1 w-44 rounded-xl border border-zinc-200 bg-white py-1 shadow-xl">
            {/* Copy / Paste — text layers only */}
            {designType === "text" && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(layer.text);
                    closeAll();
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const text = await navigator.clipboard.readText();
                      if (text)
                        onStyleChange?.(layerIndex, {
                          text,
                        } as Partial<DesignLayer>);
                    } catch {
                      /* clipboard unavailable */
                    }
                    closeAll();
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50"
                >
                  <Clipboard className="h-3.5 w-3.5" />
                  Paste
                </button>
              </>
            )}

            {/* Duplicate */}
            <button
              type="button"
              onClick={() => {
                onDuplicate?.(layerIndex);
                closeAll();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </button>

            <div className="my-1 h-px bg-zinc-100" />

            {/* Align to page — flyout */}
            <div
              className="relative"
              onMouseEnter={() => setAlignOpen(true)}
              onMouseLeave={() => setAlignOpen(false)}
            >
              <button
                type="button"
                onClick={() => setAlignOpen((v) => !v)}
                className={[
                  "flex w-full items-center justify-between gap-2 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50",
                  alignOpen ? "bg-zinc-50" : "",
                ].join(" ")}
              >
                <span className="flex items-center gap-2">
                  <AlignCenter className="h-3.5 w-3.5" />
                  Align to page
                </span>
                <ChevronDown className="h-3 w-3 -rotate-90" />
              </button>
              {alignOpen && (
                <div className="absolute left-full top-0 z-50 pl-1">
                  <div className="w-36 rounded-xl border border-zinc-200 bg-white py-1 shadow-xl">
                    {ALIGN_ITEMS.map((a) => {
                      const active = isAlignActive(a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            onAlignToPage?.(layerIndex, a.id);
                            closeAll();
                          }}
                          className={[
                            "flex w-full items-center gap-2 px-3 py-1.5 text-xs hover:bg-zinc-50 hover:text-zinc-900",
                            active
                              ? "bg-zinc-50 font-medium text-zinc-900"
                              : "text-zinc-600",
                          ].join(" ")}
                        >
                          <a.icon className="h-3.5 w-3.5" />
                          {a.label}
                          {active && <Check className="ml-auto h-3 w-3 text-zinc-900" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Layer — flyout */}
            <div
              className="relative"
              onMouseEnter={() => setLayerOpen(true)}
              onMouseLeave={() => setLayerOpen(false)}
            >
              <button
                type="button"
                onClick={() => setLayerOpen((v) => !v)}
                className={[
                  "flex w-full items-center justify-between gap-2 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-50",
                  layerOpen ? "bg-zinc-50" : "",
                ].join(" ")}
              >
                <span className="flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5" />
                  Layer
                </span>
                <ChevronDown className="h-3 w-3 -rotate-90" />
              </button>
              {layerOpen && (
                <div className="absolute left-full top-0 z-50 pl-1">
                  <div className="w-40 rounded-xl border border-zinc-200 bg-white py-1 shadow-xl">
                    {LAYER_ITEMS.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          onLayerMove?.(layerIndex, a.id);
                          closeAll();
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
        </>
      )}
    </>
  );

  // ---- Bottom handles (Rotate + Move) ------------------------------------

  const renderBottomHandles = () => {
    if (moreOpen || layer.isLocked) return null;
    return (
      <div
        className="pointer-events-auto absolute flex items-center gap-6"
        style={bottomStyle}
      >
        {/* Rotate */}
        <div
          className={[
            "cursor-rotate flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-400 shadow-sm transition-colors hover:border-zinc-400 hover:text-zinc-700",
            rotationDragDegrees !== null ? "opacity-0 pointer-events-none" : "",
          ].join(" ")}
          title="Rotate"
          onMouseDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            if (!svgRef.current) return;
            const svgRect = svgRef.current.getBoundingClientRect();
            const scaleX = svgRect.width / viewBox.w;
            const scaleY = svgRect.height / viewBox.h;
            const centerScreenX = svgRect.left + x * scaleX;
            const centerScreenY = svgRect.top + y * scaleY;
            const startAngle = Math.atan2(
              e.clientY - centerScreenY,
              e.clientX - centerScreenX,
            );
            const origRotation =
              designType === "text"
                ? (layer.textRotation ?? 0)
                : (layer.designImageTransform?.rotation ?? 0);
            setRotationDragDegrees(Math.round(origRotation));
            document.body.classList.add("cursor-rotate-active");

            const onMove = (me: MouseEvent) => {
              const curAngle = Math.atan2(
                me.clientY - centerScreenY,
                me.clientX - centerScreenX,
              );
              const delta = ((curAngle - startAngle) * 180) / Math.PI;
              const newRot = Math.round(origRotation + delta);
              setRotationDragDegrees(newRot);
              if (designType === "text") {
                onStyleChange?.(layerIndex, {
                  textRotation: newRot,
                } as Partial<DesignLayer>);
              } else {
                onStyleChange?.(layerIndex, {
                  designImageTransform: layer.designImageTransform
                    ? { ...layer.designImageTransform, rotation: newRot }
                    : null,
                } as Partial<DesignLayer>);
              }
            };
            const onUp = () => {
              document.removeEventListener("mousemove", onMove);
              document.removeEventListener("mouseup", onUp);
              document.body.classList.remove("cursor-rotate-active");
              setRotationDragDegrees(null);
            };
            document.addEventListener("mousemove", onMove);
            document.addEventListener("mouseup", onUp);
          }}
        >
          <RefreshCcw className="h-4 w-4" />
        </div>
        {rotationDragDegrees !== null && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md bg-zinc-900 px-2 py-1 text-xs font-medium text-white shadow-lg">
            {rotationDragDegrees}°
          </div>
        )}

        {/* Move */}
        <div
          className={[
            "flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-400 shadow-sm transition-colors hover:border-zinc-400 hover:text-zinc-700",
            rotationDragDegrees !== null ? "opacity-0 pointer-events-none" : "",
          ].join(" ")}
          style={{ cursor: "move" }}
          title="Move"
          onMouseDown={(e) => {
            e.stopPropagation();
            document.body.classList.add("cursor-move-active");
            onDragStart?.(e, layerIndex, x, y);
          }}
        >
          <Move className="h-4 w-4" />
        </div>
      </div>
    );
  };

  // ---- Render ------------------------------------------------------------

  return (
    <div
      ref={toolbarRef}
      className="pointer-events-none absolute inset-0"
      style={{ zIndex: 30 }}
    >
      {/* Top toolbar bar — hidden while rotating */}
      {rotationDragDegrees === null && (
        <div
          className="pointer-events-auto absolute flex items-center gap-0.5 rounded-xl border border-zinc-200 bg-white px-1 py-0.5 shadow-lg"
          style={topStyle}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {!layer.isLocked && renderTextActions()}
          {renderCommonActions()}
        </div>
      )}

      {/* Bottom handles */}
      {renderBottomHandles()}
    </div>
  );
};

export default FloatingToolbar;
