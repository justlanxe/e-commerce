import type { ReadyMadeEditableField, ReadyMadeDesignPayload } from "../services/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ReadyMadeFieldValue {
  id: string;
  value: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const escapeXml = (str: string): string =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const resolveText = (
  field: ReadyMadeEditableField,
  values: ReadyMadeFieldValue[],
): string => {
  const match = values.find((v) => v.id === field.id);
  if (match && match.value.trim()) return match.value;
  return field.placeholder;
};

const getFontStack = (fontFamily: string): string => {
  if (!fontFamily) return "Inter, sans-serif";
  return `'${fontFamily}', Inter, sans-serif`;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Build an SVG markup string from a ready-made template payload and the
 * customer's current text values.
 */
export function buildReadyMadeSvgMarkup(
  payload: ReadyMadeDesignPayload,
  values: ReadyMadeFieldValue[],
): string {
  const { background_url, width, height, editable_fields } = payload;

  const sortedFields = [...editable_fields].sort(
    (a, b) => a.y_percent - b.y_percent,
  );

  const textElements = sortedFields
    .map((field) => {
      const text = resolveText(field, values);
      if (!text) return "";
      const x = (field.x_percent / 100) * width;
      const y = (field.y_percent / 100) * height;
      const letterSpacingAttr = field.letter_spacing
        ? ` letter-spacing="${field.letter_spacing}px"`
        : "";

      return `<text
  x="${x}" y="${y}"
  text-anchor="${field.text_anchor}"
  dominant-baseline="middle"
  font-size="${field.font_size}"
  font-family="${getFontStack(field.font_family)}"
  font-weight="${field.font_weight}"
  font-style="${field.font_style || "normal"}"
  fill="${escapeXml(field.color || "#000000")}"${letterSpacingAttr}
>${escapeXml(text)}</text>`;
    })
    .filter(Boolean)
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
  width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <image href="${escapeXml(background_url)}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet"/>
  ${textElements}
</svg>`;
}

/**
 * Render a ready-made template + values into a Blob URL suitable for use
 * as a design layer's `designImagePreview`.
 *
 * Revokes the previous blob URL if provided to avoid memory leaks.
 */
export function renderReadyMadeBlobUrl(
  payload: ReadyMadeDesignPayload,
  values: ReadyMadeFieldValue[],
  prevBlobUrl?: string | null,
): string {
  if (prevBlobUrl && prevBlobUrl.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(prevBlobUrl);
    } catch {
      // ignore
    }
  }

  const svgMarkup = buildReadyMadeSvgMarkup(payload, values);
  const blob = new Blob([svgMarkup], { type: "image/svg+xml" });
  return URL.createObjectURL(blob);
}
