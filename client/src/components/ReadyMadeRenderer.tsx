import React, { useMemo, useRef } from "react";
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
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  // Sorted fields by y_percent (top-to-bottom rendering order).
  const sortedFields = useMemo(
    () => [...fields].sort((a, b) => a.y_percent - b.y_percent),
    [fields],
  );

  return (
    <div className={`relative ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full"
        style={{ display: "block" }}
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
                  stroke={isSelected ? "rgba(99,102,241,0.7)" : "rgba(161,161,170,0.35)"}
                  strokeWidth={isSelected ? 1.5 : 1}
                  strokeDasharray={isSelected ? "none" : "4 3"}
                  style={{ cursor: "pointer" }}
                  onClick={() => onFieldClick?.(field.id)}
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
                    cursor: interactive ? "pointer" : "default",
                    userSelect: "none",
                  }}
                  onClick={interactive ? () => onFieldClick?.(field.id) : undefined}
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
