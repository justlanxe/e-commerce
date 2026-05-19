import type { ReadyMadeEditableField, ReadyMadeDesignPayload } from "../services/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ReadyMadeFieldValue {
  id: string;
  value: string;
}

export interface FontDataEntry {
  name: string;
  font_data: string;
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
  fontData?: FontDataEntry[],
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

  // Collect font names used by fields and build @font-face declarations
  const usedFontNames = new Set(
    editable_fields
      .map((f) => f.font_family)
      .filter((n) => n && n !== "Inter"),
  );

  let fontFaceBlock = "";
  if (fontData && usedFontNames.size > 0) {
    const declarations = fontData
      .filter((fd) => usedFontNames.has(fd.name) && fd.font_data)
      .map(
        (fd) =>
          `@font-face { font-family: '${fd.name}'; src: url('${fd.font_data}'); }`,
      );
    if (declarations.length > 0) {
      fontFaceBlock = `<defs><style>${declarations.join(" ")}</style></defs>`;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
  width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  ${fontFaceBlock}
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
  fontData?: FontDataEntry[],
): string {
  if (prevBlobUrl && prevBlobUrl.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(prevBlobUrl);
    } catch {
      // ignore
    }
  }

  const svgMarkup = buildReadyMadeSvgMarkup(payload, values, fontData);
  const blob = new Blob([svgMarkup], { type: "image/svg+xml" });
  return URL.createObjectURL(blob);
}
