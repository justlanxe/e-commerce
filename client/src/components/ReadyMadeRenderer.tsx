import React, { useCallback, useMemo, useRef, useState } from "react";
import type { ReadyMadeEditableField } from "../services/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ReadyMadeFieldValue {
  id: string;
  value: string;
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
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  // Drag state
  const [draggingFieldId, setDraggingFieldId] = useState<string | null>(null);
  const dragStartRef = useRef<{ fieldId: string; startX: number; startY: number; origXPct: number; origYPct: number } | null>(null);

  // Sorted fields by y_percent (top-to-bottom rendering order).
  const sortedFields = useMemo(
    () => [...fields].sort((a, b) => a.y_percent - b.y_percent),
    [fields],
  );

  // -- Click on empty canvas area to place selected field --
  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!interactive || !onCanvasClick || !svgRef.current) return;
      // Don't handle if we just finished dragging
      if (draggingFieldId) return;
      // Only handle clicks directly on the SVG or the background image
      const target = e.target as SVGElement;
      if (target.tagName !== "svg" && target.tagName !== "image") return;
      const pos = eventToSvgPercent(e, svgRef.current, width, height);
      if (pos) onCanvasClick(pos.xPercent, pos.yPercent);
    },
    [interactive, onCanvasClick, width, height, draggingFieldId],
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

  return (
    <div className={`relative ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full"
        style={{ display: "block", cursor: interactive ? "crosshair" : "default" }}
        onClick={handleCanvasClick}
      >
        {/* Background artwork */}
        {backgroundUrl && (
          <image
            href={backgroundUrl}
            x={0}
            y={0}
            width={width}
            height={height}
            preserveAspectRatio="xMidYMid meet"
            style={{ opacity: 1 }}
          />
        )}

        {/* Editable text fields */}
        {sortedFields.map((field) => {
          const text = resolveText(field, values, showPlaceholders);
          const isPlaceholder =
            !values.find((v) => v.id === field.id)?.value?.trim() && showPlaceholders;
          const isSelected = selectedFieldId === field.id;
          const isDragging = draggingFieldId === field.id;
          const x = (field.x_percent / 100) * width;
          const y = (field.y_percent / 100) * height;

          return (
            <g key={field.id}>
              {/* Interactive zone rectangle (admin builder only) */}
              {interactive && (
                <rect
                  x={x - 80}
                  y={y - field.font_size * 0.7}
                  width={160}
                  height={field.font_size * 1.6}
                  rx={4}
                  fill={isSelected ? "rgba(99,102,241,0.08)" : "transparent"}
                  stroke={
                    isDragging
                      ? "rgba(99,102,241,0.9)"
                      : isSelected
                        ? "rgba(99,102,241,0.7)"
                        : "rgba(161,161,170,0.35)"
                  }
                  strokeWidth={isSelected || isDragging ? 1.5 : 1}
                  strokeDasharray={isSelected || isDragging ? "none" : "4 3"}
                  style={{ cursor: interactive && onFieldDrag ? "grab" : "pointer" }}
                  onClick={(e) => { e.stopPropagation(); onFieldClick?.(field.id); }}
                  onMouseDown={(e) => handleDragStart(e, field.id)}
                />
              )}

              {text && (
                <text
                  x={x}
                  y={y}
                  textAnchor={field.text_anchor}
                  dominantBaseline="middle"
                  fontSize={field.font_size}
                  fontFamily={getFontStack(field.font_family)}
                  fontWeight={field.font_weight}
                  fontStyle={field.font_style || "normal"}
                  fill={isPlaceholder ? "rgba(161,161,170,0.55)" : (field.color || "#000000")}
                  letterSpacing={field.letter_spacing ? `${field.letter_spacing}px` : undefined}
                  style={{
                    cursor: interactive && onFieldDrag ? "grab" : interactive ? "pointer" : "default",
                    userSelect: "none",
                    pointerEvents: interactive ? "auto" : "none",
                  }}
                  onClick={interactive ? (e) => { e.stopPropagation(); onFieldClick?.(field.id); } : undefined}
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
