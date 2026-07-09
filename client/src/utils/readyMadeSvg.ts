import type { ReadyMadeEditableField, ReadyMadeDesignPayload } from "../services/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ReadyMadeFieldValue {
  id: string;
  value: string;
  /** Customer font override — if set, overrides the field's default font_family. */
  font_family_override?: string;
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
  if (match) return match.value;
  return field.placeholder;
};

const resolveFont = (
  field: ReadyMadeEditableField,
  values: ReadyMadeFieldValue[],
): string => {
  const match = values.find((v) => v.id === field.id);
  return match?.font_family_override || field.font_family;
};

/**
 * Estimate text width using a simple per-character average and scale font
 * down until it fits within the container width. Returns the adjusted font size.
 */
const autoShrinkFontSize = (
  text: string,
  baseFontSize: number,
  containerWidthPx: number,
  letterSpacing: number,
): number => {
  if (!text || containerWidthPx <= 0) return baseFontSize;
  const MIN_FONT_SIZE = 8;
  let fontSize = baseFontSize;
  // Average character width ≈ 0.6 × fontSize (reasonable estimate for sans-serif)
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
  const {
    background_url,
    width,
    height,
    editable_fields,
    image_x: imgX = 50,
    image_y: imgY = 50,
    image_width: imgW = 90,
    image_height: imgH = 90,
  } = payload;

  const imgWPx = (imgW / 100) * width;
  const imgHPx = (imgH / 100) * height;
  const imgXPx = (imgX / 100) * width - imgWPx / 2;
  const imgYPx = (imgY / 100) * height - imgHPx / 2;

  const sortedFields = [...editable_fields].sort(
    (a, b) => a.y_percent - b.y_percent,
  );

  const textElements = sortedFields
    .map((field) => {
      const text = resolveText(field, values);
      if (!text) return "";
      const x = (field.x_percent / 100) * width;
      const y = (field.y_percent / 100) * height;
      const fontFamily = resolveFont(field, values);
      const containerW = field.text_container_width_percent
        ? (field.text_container_width_percent / 100) * width
        : 0;
      const fontSize = containerW > 0
        ? autoShrinkFontSize(text, field.font_size, containerW, field.letter_spacing)
        : field.font_size;
      const letterSpacingAttr = field.letter_spacing
        ? ` letter-spacing="${field.letter_spacing}px"`
        : "";

      return `<text
  x="${x}" y="${y}"
  text-anchor="${field.text_anchor}"
  dominant-baseline="middle"
  font-size="${fontSize}"
  font-family="${getFontStack(fontFamily)}"
  font-weight="${field.font_weight}"
  font-style="${field.font_style || "normal"}"
  fill="${escapeXml(field.color || "#000000")}"${letterSpacingAttr}
>${escapeXml(text)}</text>`;
    })
    .filter(Boolean)
    .join("\n");

  // Collect font names used by fields (including any customer font overrides)
  // and build @font-face declarations for them.
  const usedFontNames = new Set(
    editable_fields
      .map((f) => resolveFont(f, values))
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
  <image href="${escapeXml(background_url)}" x="${imgXPx}" y="${imgYPx}" width="${imgWPx}" height="${imgHPx}" preserveAspectRatio="xMidYMid meet"/>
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
