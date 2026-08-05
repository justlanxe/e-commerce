import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReadyMadeEditableField } from "../services/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ReadyMadeFieldValue {
  id: string;
  value: string;
  font_family_override?: string;
}

interface ReadyMadeRendererProps {
  /** URL of the background artwork (SVG or raster image). */
  backgroundUrl: string;
  /** Nominal canvas width in px. */
  width: number;
  /** Nominal canvas height in px. */
  height: number;
  /** Editable field definitions from the template payload. */
  fields: ReadyMadeEditableField[];
  /** Current text values keyed by field id. */
  values: ReadyMadeFieldValue[];
  /** Optional CSS class on the wrapper. */
  className?: string;
  /**
   * When true, renders each text zone with a subtle dashed outline and click
   * handler so admin can select a field for editing. Customer mode omits these.
   */
  interactive?: boolean;
  /** Callback when a field zone is clicked (admin builder). */
  onFieldClick?: (fieldId: string) => void;
  /** ID of the field that is currently selected (admin builder highlight). */
  selectedFieldId?: string | null;
  /** If true, shows placeholder text when a field has no user value. */
  showPlaceholders?: boolean;
  /** Callback when admin clicks empty canvas to place the selected field. */
  onCanvasClick?: (xPercent: number, yPercent: number) => void;
  /** Callback when admin drags a field to a new position. */
  onFieldDrag?: (fieldId: string, xPercent: number, yPercent: number) => void;
  /** Callback when admin resizes a field's text container. */
  onFieldResize?: (fieldId: string, widthPercent: number, heightPercent: number) => void;
  /** Image position in canvas (percentage). Defaults to center/90%. */
  imageX?: number;
  imageY?: number;
  imageWidth?: number;
  imageHeight?: number;
  /** Callback when admin resizes the artwork image. */
  onImageResize?: (x: number, y: number, w: number, h: number) => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const resolveText = (
  field: ReadyMadeEditableField,
  values: ReadyMadeFieldValue[],
  showPlaceholders: boolean,
): string => {
  const match = values.find((v) => v.id === field.id);
  if (match && match.value.trim()) return match.value;
  return showPlaceholders ? field.placeholder : "";
};

const resolveFont = (
  field: ReadyMadeEditableField,
  values: ReadyMadeFieldValue[],
): string => {
  const match = values.find((v) => v.id === field.id);
  return match?.font_family_override || field.font_family;
};

const autoShrinkFontSize = (
  text: string,
  baseFontSize: number,
  containerWidthPx: number,
  letterSpacing: number,
): number => {
  if (!text || containerWidthPx <= 0) return baseFontSize;
  const MIN_FONT_SIZE = 8;
  let fontSize = baseFontSize;
  while (fontSize > MIN_FONT_SIZE) {
    const charWidth = fontSize * 0.6;
    const totalWidth = text.length * charWidth + (text.length - 1) * Math.abs(letterSpacing);
    if (totalWidth <= containerWidthPx) break;
    fontSize -= 1;
  }
  return fontSize;
};

const getFontStack = (fontFamily: string): string => {
  if (!fontFamily) return "Inter, sans-serif";
  return `"${fontFamily}", Inter, sans-serif`;
};

/** Convert a mouse/pointer event to SVG-space coordinates as percentages. */
const eventToSvgPercent = (
  e: React.MouseEvent,
  svgEl: SVGSVGElement,
  canvasW: number,
  canvasH: number,
): { xPercent: number; yPercent: number } | null => {
  const ctm = svgEl.getScreenCTM();
  if (!ctm) return null;
  const pt = svgEl.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const svgPt = pt.matrixTransform(ctm.inverse());
  const xPercent = Math.min(100, Math.max(0, (svgPt.x / canvasW) * 100));
  const yPercent = Math.min(100, Math.max(0, (svgPt.y / canvasH) * 100));
  return { xPercent: Math.round(xPercent * 10) / 10, yPercent: Math.round(yPercent * 10) / 10 };
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const ReadyMadeRenderer: React.FC<ReadyMadeRendererProps> = ({
  backgroundUrl,
  width,
  height,
  fields,
  values,
  className = "",
  interactive = false,
  onFieldClick,
  selectedFieldId = null,
  showPlaceholders = true,
  onCanvasClick,
  onFieldDrag,
  onFieldResize,
  imageX: imgX = 50,
  imageY: imgY = 50,
  imageWidth: imgW = 90,
  imageHeight: imgH = 90,
  onImageResize,
}) => {
  const [selectedImage, setSelectedImage] = useState(false);

  // When a field is selected from outside (e.g. right panel), deselect the image
  useEffect(() => {
    if (selectedFieldId) setSelectedImage(false);
  }, [selectedFieldId]);

  const imgDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; origW: number; origH: number; handle: string } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Drag state
  const [draggingFieldId, setDraggingFieldId] = useState<string | null>(null);
  const dragStartRef = useRef<{ fieldId: string; startX: number; startY: number; origXPct: number; origYPct: number } | null>(null);

  // Resize state
  const [resizingFieldId, setResizingFieldId] = useState<string | null>(null);
  const resizeStartRef = useRef<{
    fieldId: string;
    startX: number;
    startY: number;
    origWPct: number;
    origHPct: number;
    handle: string;
  } | null>(null);

  // Sorted fields by y_percent (top-to-bottom rendering order).
  const sortedFields = useMemo(
    () => [...fields].sort((a, b) => a.y_percent - b.y_percent),
    [fields],
  );

  // -- Click on empty canvas: place the selected field, else deselect --
  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!interactive) return;
      const target = e.target as SVGElement;
      if (target.tagName !== "svg") return;

      // With a field selected, an empty-canvas click moves it to the cursor.
      // This is the "Click to place" affordance the template builder advertises;
      // it previously did nothing because onCanvasClick was accepted as a prop
      // but never invoked. With nothing selected there is nothing to place, so
      // the click keeps its original meaning and deselects.
      if (onCanvasClick && selectedFieldId && svgRef.current) {
        const point = eventToSvgPercent(e, svgRef.current, width, height);
        if (point) {
          onCanvasClick(point.xPercent, point.yPercent);
          return;
        }
      }

      onFieldClick?.("");
      setSelectedImage(false);
    },
    [interactive, onFieldClick, onCanvasClick, selectedFieldId, width, height],
  );

  // -- Drag handlers --
  const handleDragStart = useCallback(
    (e: React.MouseEvent, fieldId: string) => {
      if (!interactive || !onFieldDrag) return;
      e.stopPropagation();
      e.preventDefault();
      const field = fields.find((f) => f.id === fieldId);
      if (!field) return;
      setDraggingFieldId(fieldId);
      dragStartRef.current = {
        fieldId,
        startX: e.clientX,
        startY: e.clientY,
        origXPct: field.x_percent,
        origYPct: field.y_percent,
      };

      const handleMouseMove = (me: MouseEvent) => {
        if (!dragStartRef.current || !svgRef.current) return;
        const ctm = svgRef.current.getScreenCTM();
        if (!ctm) return;
        const dx = me.clientX - dragStartRef.current.startX;
        const dy = me.clientY - dragStartRef.current.startY;
        // Convert pixel delta to percent delta using the SVG scale
        const scale = ctm.a; // assumes uniform scale
        const dxPct = (dx / scale / width) * 100;
        const dyPct = (dy / scale / height) * 100;
        const newX = Math.min(100, Math.max(0, dragStartRef.current.origXPct + dxPct));
        const newY = Math.min(100, Math.max(0, dragStartRef.current.origYPct + dyPct));
        onFieldDrag(
          dragStartRef.current.fieldId,
          Math.round(newX * 10) / 10,
          Math.round(newY * 10) / 10,
        );
      };

      const handleMouseUp = () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
        dragStartRef.current = null;
        // Delay clearing drag id so canvas click doesn't fire
        requestAnimationFrame(() => setDraggingFieldId(null));
      };

      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    },
    [interactive, onFieldDrag, fields, width, height],
  );

  // -- Resize handlers --
  const handleResizeStart = useCallback(
    (e: React.MouseEvent, fieldId: string, handle: string) => {
      if (!interactive || !onFieldResize) return;
      e.stopPropagation();
      e.preventDefault();
      const field = fields.find((f) => f.id === fieldId);
      if (!field) return;
      setResizingFieldId(fieldId);
      resizeStartRef.current = {
        fieldId,
        startX: e.clientX,
        startY: e.clientY,
        origWPct: field.text_container_width_percent ?? 60,
        origHPct: field.text_container_height_percent ?? 10,
        handle,
      };

      const handleMouseMove = (me: MouseEvent) => {
        if (!resizeStartRef.current || !svgRef.current) return;
        const ctm = svgRef.current.getScreenCTM();
        if (!ctm) return;
        const scale = ctm.a;
        const dx = me.clientX - resizeStartRef.current.startX;
        const dy = me.clientY - resizeStartRef.current.startY;
        const dxPct = (dx / scale / width) * 100;
        const dyPct = (dy / scale / height) * 100;
        const h = resizeStartRef.current.handle;

        let newW = resizeStartRef.current.origWPct;
        let newH = resizeStartRef.current.origHPct;

        // Horizontal resize (right edge or corners)
        if (h === "e" || h === "se" || h === "ne") {
          newW = resizeStartRef.current.origWPct + dxPct * 2; // *2 because container is centered
        }
        if (h === "w" || h === "sw" || h === "nw") {
          newW = resizeStartRef.current.origWPct - dxPct * 2;
        }
        // Vertical resize (bottom edge or corners)
        if (h === "s" || h === "se" || h === "sw") {
          newH = resizeStartRef.current.origHPct + dyPct * 2;
        }
        if (h === "n" || h === "ne" || h === "nw") {
          newH = resizeStartRef.current.origHPct - dyPct * 2;
        }

        newW = Math.min(100, Math.max(5, Math.round(newW * 10) / 10));
        newH = Math.min(100, Math.max(3, Math.round(newH * 10) / 10));
        onFieldResize(resizeStartRef.current.fieldId, newW, newH);
      };

      const handleMouseUp = () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
        resizeStartRef.current = null;
        requestAnimationFrame(() => setResizingFieldId(null));
      };

      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    },
    [interactive, onFieldResize, fields, width, height],
  );

  return (
    <div className={`relative ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full"
        style={{ display: "block", cursor: "default" }}
        onClick={handleCanvasClick}
      >
        {/* Background artwork */}
        {backgroundUrl && (() => {
          const imgXPx = (imgX / 100) * width;
          const imgYPx = (imgY / 100) * height;
          const imgWPx = (imgW / 100) * width;
          const imgHPx = (imgH / 100) * height;
          const hw = imgWPx / 2;
          const hh = imgHPx / 2;
          const hs = 10;

          return (
            <g>
              <image
                href={backgroundUrl}
                x={imgXPx - imgWPx / 2}
                y={imgYPx - imgHPx / 2}
                width={imgWPx}
                height={imgHPx}
                preserveAspectRatio="xMidYMid meet"
                style={{ opacity: 1, cursor: interactive ? (selectedImage ? "grab" : "pointer") : "default" }}
                onClick={interactive ? (e) => { e.stopPropagation(); onFieldClick?.(""); setSelectedImage(true); } : undefined}
                onMouseDown={interactive && onImageResize ? (e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  imgDragRef.current = { startX: e.clientX, startY: e.clientY, origX: imgX, origY: imgY, origW: imgW, origH: imgH, handle: "move" };
                  const onMove = (me: MouseEvent) => {
                    if (!imgDragRef.current || !svgRef.current) return;
                    const ctm = svgRef.current.getScreenCTM();
                    if (!ctm) return;
                    const scale = ctm.a;
                    const dx = ((me.clientX - imgDragRef.current.startX) / scale / width) * 100;
                    const dy = ((me.clientY - imgDragRef.current.startY) / scale / height) * 100;
                    onImageResize(
                      Math.round((imgDragRef.current.origX + dx) * 10) / 10,
                      Math.round((imgDragRef.current.origY + dy) * 10) / 10,
                      imgDragRef.current.origW,
                      imgDragRef.current.origH,
                    );
                  };
                  const onUp = () => {
                    document.removeEventListener("mousemove", onMove);
                    document.removeEventListener("mouseup", onUp);
                    imgDragRef.current = null;
                  };
                  document.addEventListener("mousemove", onMove);
                  document.addEventListener("mouseup", onUp);
                } : undefined}
              />
              {interactive && selectedImage && onImageResize && (
                <>
                  {/* Selection outline */}
                  <rect
                    x={imgXPx - imgWPx / 2}
                    y={imgYPx - imgHPx / 2}
                    width={imgWPx}
                    height={imgHPx}
                    rx={4}
                    fill="rgba(99,102,241,0.06)"
                    stroke="rgba(99,102,241,0.7)"
                    strokeWidth={1.5}
                    pointerEvents="none"
                  />
                  {/* Resize handles */}
                  {[
                    { handle: "nw", cx: imgXPx - hw, cy: imgYPx - hh, cursor: "nwse-resize" },
                    { handle: "ne", cx: imgXPx + hw, cy: imgYPx - hh, cursor: "nesw-resize" },
                    { handle: "sw", cx: imgXPx - hw, cy: imgYPx + hh, cursor: "nesw-resize" },
                    { handle: "se", cx: imgXPx + hw, cy: imgYPx + hh, cursor: "nwse-resize" },
                  ].map((h) => (
                    <rect
                      key={h.handle}
                      x={h.cx - hs / 2}
                      y={h.cy - hs / 2}
                      width={hs}
                      height={hs}
                      rx={2}
                      fill="white"
                      stroke="rgba(99,102,241,0.9)"
                      strokeWidth={1.5}
                      style={{ cursor: h.cursor }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        imgDragRef.current = { startX: e.clientX, startY: e.clientY, origX: imgX, origY: imgY, origW: imgW, origH: imgH, handle: h.handle };
                        const onMove = (me: MouseEvent) => {
                          if (!imgDragRef.current || !svgRef.current) return;
                          const ctm = svgRef.current.getScreenCTM();
                          if (!ctm) return;
                          const scale = ctm.a;
                          const dx = ((me.clientX - imgDragRef.current.startX) / scale / width) * 100;
                          const dy = ((me.clientY - imgDragRef.current.startY) / scale / height) * 100;
                          let nx = imgDragRef.current.origX;
                          let ny = imgDragRef.current.origY;
                          let nw = imgDragRef.current.origW;
                          let nh = imgDragRef.current.origH;
                          const hnd = imgDragRef.current.handle;
                          if (hnd.includes("e")) { nw = Math.max(10, imgDragRef.current.origW + dx * 2); nx = imgDragRef.current.origX + dx; }
                          if (hnd.includes("w")) { nw = Math.max(10, imgDragRef.current.origW - dx * 2); nx = imgDragRef.current.origX - dx; }
                          if (hnd.includes("s")) { nh = Math.max(10, imgDragRef.current.origH + dy * 2); ny = imgDragRef.current.origY + dy; }
                          if (hnd.includes("n")) { nh = Math.max(10, imgDragRef.current.origH - dy * 2); ny = imgDragRef.current.origY - dy; }
                          onImageResize(Math.round(nx * 10) / 10, Math.round(ny * 10) / 10, Math.round(nw * 10) / 10, Math.round(nh * 10) / 10);
                        };
                        const onUp = () => {
                          document.removeEventListener("mousemove", onMove);
                          document.removeEventListener("mouseup", onUp);
                          imgDragRef.current = null;
                        };
                        document.addEventListener("mousemove", onMove);
                        document.addEventListener("mouseup", onUp);
                      }}
                    />
                  ))}
                </>
              )}
            </g>
          );
        })()}

        {/* Editable text fields */}
        {sortedFields.map((field) => {
          const text = resolveText(field, values, showPlaceholders);
          const isPlaceholder =
            !values.find((v) => v.id === field.id)?.value?.trim() && showPlaceholders;
          const isSelected = selectedFieldId === field.id;
          const isDragging = draggingFieldId === field.id;
          const x = (field.x_percent / 100) * width;
          const y = (field.y_percent / 100) * height;
          const fontFamily = resolveFont(field, values);
          const containerW = field.text_container_width_percent
            ? (field.text_container_width_percent / 100) * width
            : 0;
          const containerH = field.text_container_height_percent
            ? (field.text_container_height_percent / 100) * height
            : 0;
          const fontSize = containerW > 0
            ? autoShrinkFontSize(text, field.font_size, containerW, field.letter_spacing)
            : field.font_size;

          // Compute container rect position based on text_anchor
          const containerRectX =
            field.text_anchor === "middle"
              ? x - containerW / 2
              : field.text_anchor === "end"
                ? x - containerW
                : x;
          const containerRectY = containerH > 0
            ? y - containerH / 2
            : y - fontSize * 0.7;

          return (
            <g key={field.id}>
              {/* Text container bounding box (admin builder only) */}
              {interactive && (() => {
                const hasContainer = containerW > 0;
                const rectX = hasContainer ? containerRectX : x - 80;
                const rectY = hasContainer ? containerRectY : y - field.font_size * 0.7;
                const rectW = hasContainer ? containerW : 160;
                const rectH = hasContainer ? (containerH > 0 ? containerH : fontSize * 1.6) : field.font_size * 1.6;
                const isResizing = resizingFieldId === field.id;
                const HANDLE_SIZE = 8;

                return (
                  <>
                    <rect
                      x={rectX}
                      y={rectY}
                      width={rectW}
                      height={rectH}
                      rx={4}
                      fill={isSelected ? "rgba(99,102,241,0.08)" : "transparent"}
                      stroke={
                        isDragging || isResizing
                          ? "rgba(99,102,241,0.9)"
                          : isSelected
                            ? "rgba(99,102,241,0.7)"
                            : "rgba(161,161,170,0.35)"
                      }
                      strokeWidth={isSelected || isDragging || isResizing ? 1.5 : 1}
                      strokeDasharray={isSelected || isDragging || isResizing ? "none" : "4 3"}
                      style={{ cursor: isSelected && onFieldDrag ? "grab" : "pointer" }}
                      onClick={(e) => { e.stopPropagation(); onFieldClick?.(field.id); setSelectedImage(false); }}
                      onMouseDown={(e) => handleDragStart(e, field.id)}
                    />

                    {/* Resize handles — only on selected field */}
                    {isSelected && onFieldResize && ([
                      { handle: "nw", cx: rectX, cy: rectY, cursor: "nwse-resize" },
                      { handle: "ne", cx: rectX + rectW, cy: rectY, cursor: "nesw-resize" },
                      { handle: "sw", cx: rectX, cy: rectY + rectH, cursor: "nesw-resize" },
                      { handle: "se", cx: rectX + rectW, cy: rectY + rectH, cursor: "nwse-resize" },
                      { handle: "n", cx: rectX + rectW / 2, cy: rectY, cursor: "ns-resize" },
                      { handle: "s", cx: rectX + rectW / 2, cy: rectY + rectH, cursor: "ns-resize" },
                      { handle: "w", cx: rectX, cy: rectY + rectH / 2, cursor: "ew-resize" },
                      { handle: "e", cx: rectX + rectW, cy: rectY + rectH / 2, cursor: "ew-resize" },
                    ].map((h) => (
                      <rect
                        key={h.handle}
                        x={h.cx - HANDLE_SIZE / 2}
                        y={h.cy - HANDLE_SIZE / 2}
                        width={HANDLE_SIZE}
                        height={HANDLE_SIZE}
                        rx={2}
                        fill="white"
                        stroke="rgba(99,102,241,0.9)"
                        strokeWidth={1.5}
                        style={{ cursor: h.cursor }}
                        onMouseDown={(e) => handleResizeStart(e, field.id, h.handle)}
                      />
                    )))}
                  </>
                );
              })()}

              {text && (
                <text
                  x={x}
                  y={y}
                  textAnchor={field.text_anchor}
                  dominantBaseline="middle"
                  fontSize={fontSize}
                  fontFamily={getFontStack(fontFamily)}
                  fontWeight={field.font_weight}
                  fontStyle={field.font_style || "normal"}
                  fill={isPlaceholder ? "#000000" : (field.color || "#000000")}
                  letterSpacing={field.letter_spacing ? `${field.letter_spacing}px` : undefined}
                  style={{
                    cursor: interactive && isSelected && onFieldDrag ? "grab" : interactive ? "pointer" : "default",
                    userSelect: "none",
                    pointerEvents: interactive ? "auto" : "none",
                  }}
                  onClick={interactive ? (e) => { e.stopPropagation(); onFieldClick?.(field.id); setSelectedImage(false); } : undefined}
                  onMouseDown={interactive ? (e) => handleDragStart(e, field.id) : undefined}
                >
                  {text}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export default ReadyMadeRenderer;
