import { useEffect, useMemo, useState } from "react";
import JSZip from "jszip";
import {
  X,
  Download,
  Type as TypeIcon,
  Image as ImageIcon,
  LayoutTemplate,
  Sparkles,
  Eye,
  FolderDown,
  Loader2,
} from "lucide-react";
import type { OrderItemResponse, ReadyMadeDesignPayload, ReadyMadeEditableField } from "../../services/api";
import { buildReadyMadeSvgMarkup, type ReadyMadeFieldValue, type FontDataEntry } from "../../utils/readyMadeSvg";
import { useAdminUsers } from "../../hooks/useAdmin";
import { useSystemFonts } from "../../hooks/useSystemFonts";
import { useToast } from "../../context/ToastContext";

export interface UploadedFontRef {
  name: string;
  source: string;
}

interface ParsedDesignLayer {
  text?: string;
  font?: string;
  premadeFont?: string;
  fontSize?: number;
  fontStyle?: string;
  fontWeight?: string;
  textDecoration?: string;
  textColor?: string;
  designPosition?: string;
  designImage?: string | null;
  hasOwnDesign?: boolean;
  designImageSource?: string | null;
  elementPresetId?: string | null;
  readyMadeTemplateId?: number | null;
  readyMadePayload?: ReadyMadeDesignPayload | null;
  readyMadeValues?: ReadyMadeFieldValue[] | null;
}

/** Resolves the effective font for a ready-made field: customer override, else the field's default. */
function resolveReadyMadeFont(
  field: ReadyMadeFieldValue,
  fieldsMeta: ReadyMadeEditableField[],
): { fontName: string; isOverride: boolean; label: string } {
  const meta = fieldsMeta.find((f) => f.id === field.id);
  const defaultFont = meta?.font_family || "Inter";
  const fontName = field.font_family_override || defaultFont;
  return {
    fontName,
    isOverride: Boolean(field.font_family_override && field.font_family_override !== defaultFont),
    label: meta?.label || field.id,
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Rasterizes an SVG data URL onto a canvas and exports it as a PNG data URL. */
function rasterizeSvgToPng(svgDataUrl: string, width: number, height: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas 2D context unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      try {
        resolve(canvas.toDataURL("image/png"));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error("Failed to load composite SVG for rasterization"));
    img.src = svgDataUrl;
  });
}

/**
 * Orders save ready-made layers with only their live blob-URL preview, which
 * can't be persisted — so `designImage` is null for virtually every ready-made
 * order. Rebuild the engrave-ready composite (template art + baked-in text,
 * the same way the editor renders it live) and flatten it to a PNG so it can
 * be dropped straight into the engraving machine.
 */
async function buildReadyMadeCompositePng(
  payload: ReadyMadeDesignPayload,
  values: ReadyMadeFieldValue[],
  fontData: FontDataEntry[],
): Promise<string | null> {
  try {
    // The composite SVG embeds <image href="background_url">; if that URL is a
    // remote asset (not already a data: URI) the canvas export below would be
    // tainted, so inline it as a data URI first.
    let backgroundUrl = payload.background_url;
    if (backgroundUrl && !backgroundUrl.startsWith("data:")) {
      const res = await fetch(backgroundUrl, { mode: "cors" });
      backgroundUrl = await blobToDataUrl(await res.blob());
    }

    const svgMarkup = buildReadyMadeSvgMarkup({ ...payload, background_url: backgroundUrl }, values, fontData);
    const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
    return await rasterizeSvgToPng(svgDataUrl, payload.width, payload.height);
  } catch {
    return null;
  }
}

/** Resolves the best available PNG for a ready-made layer: saved composite, freshly rendered composite, or the bare template art as a last resort. */
async function resolveTemplateImagePng(
  layer: ParsedDesignLayer,
  fontData: FontDataEntry[],
): Promise<string | null> {
  if (layer.designImage) {
    return layer.designImage;
  }
  if (layer.readyMadePayload && layer.readyMadeValues) {
    const composite = await buildReadyMadeCompositePng(layer.readyMadePayload, layer.readyMadeValues, fontData);
    if (composite) return composite;
  }
  return layer.readyMadePayload?.background_url ?? null;
}

interface ParsedDesignTab {
  label?: string;
  id?: string;
  layers?: ParsedDesignLayer[];
}

function parseDesignTabs(payload: Record<string, unknown> | undefined): ParsedDesignTab[] {
  if (!payload || typeof payload !== "object") return [];
  // Saved designs/templates store layers under `tabs`; orders placed through the
  // editor's add-to-cart flow historically stored them under `designs`.
  const { tabs, designs } = payload as { tabs?: unknown; designs?: unknown };
  if (Array.isArray(tabs)) return tabs as ParsedDesignTab[];
  return Array.isArray(designs) ? (designs as ParsedDesignTab[]) : [];
}

export function slugifyFilename(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "design";
}

function getFontFileExtension(dataUrl: string): string {
  const mime = (/^data:([^;]+);base64,/i.exec(dataUrl)?.[1] || "").toLowerCase();
  if (mime.includes("woff2")) return ".woff2";
  if (mime.includes("woff")) return ".woff";
  if (mime.includes("otf") || mime.includes("opentype")) return ".otf";
  return ".ttf";
}

export async function downloadDesignImage(url: string, filename: string) {
  try {
    const response = await fetch(url, { mode: "cors" });
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(blobUrl);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

// Preserves human-readable casing/spacing (unlike slugifyFilename) — only strips
// characters illegal in Windows filenames, since zip entries need to stay readable
// (e.g. "Element (element-16).png", not "element-element-16.png").
function sanitizeFilesystemName(value: string): string {
  const cleaned = value.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
  return cleaned || "design";
}

function getMeaningfulDesignTabs(
  item: OrderItemResponse,
): { tab: ParsedDesignTab; tabIndex: number; layers: ParsedDesignLayer[] }[] {
  return parseDesignTabs(item.design_payload)
    .map((tab, tabIndex) => ({
      tab,
      tabIndex,
      layers: (tab.layers || []).filter(
        (layer) => (layer.text && layer.text.trim()) || layer.hasOwnDesign,
      ),
    }))
    .filter(({ layers }) => layers.length > 0);
}

interface ResolvedLayerAsset {
  label: string;
  extension: string;
  resolveUrl: () => Promise<string | null>;
}

function resolveLayerAsset(
  layer: ParsedDesignLayer,
  fontData: FontDataEntry[],
): ResolvedLayerAsset | null {
  if (layer.text && layer.text.trim()) {
    const fontName = layer.font || layer.premadeFont || "Inter";
    const customFont = fontData.find((f) => f.name.toLowerCase() === fontName.toLowerCase());
    if (!customFont) return null;
    return {
      label: "Text",
      extension: getFontFileExtension(customFont.font_data),
      resolveUrl: async () => customFont.font_data,
    };
  }

  if (layer.hasOwnDesign && layer.readyMadeTemplateId) {
    if (!layer.designImage && !layer.readyMadePayload) return null;
    return {
      label: `Template #${layer.readyMadeTemplateId}`,
      extension: ".png",
      resolveUrl: () => resolveTemplateImagePng(layer, fontData),
    };
  }

  if (layer.hasOwnDesign && layer.designImageSource === "upload") {
    if (!layer.designImage) return null;
    return {
      label: "Uploaded Image",
      extension: ".png",
      resolveUrl: async () => layer.designImage ?? null,
    };
  }

  if (layer.hasOwnDesign) {
    if (!layer.designImage) return null;
    return {
      label: `Element${layer.elementPresetId ? ` (${layer.elementPresetId})` : ""}`,
      extension: ".png",
      resolveUrl: async () => layer.designImage ?? null,
    };
  }

  return null;
}

interface ZipAssetEntry {
  zipPath: string;
  resolveUrl: () => Promise<string | null>;
}

interface DesignZipManifest {
  rootFolderName: string;
  entries: ZipAssetEntry[];
}

function buildDesignZipManifest(
  item: OrderItemResponse,
  fontData: FontDataEntry[],
  orderNumber?: string,
): DesignZipManifest {
  const designLabel = item.design_name || item.product_name;
  const rootFolderName = sanitizeFilesystemName(orderNumber ? `${orderNumber} - ${designLabel}` : designLabel);
  const entries: ZipAssetEntry[] = [];
  const usedNamesByFolder = new Map<string, Set<string>>();

  const addEntry = (
    folder: string | null,
    baseName: string,
    extension: string,
    resolveUrl: () => Promise<string | null>,
  ) => {
    const folderKey = folder ?? "";
    let usedNames = usedNamesByFolder.get(folderKey);
    if (!usedNames) {
      usedNames = new Set<string>();
      usedNamesByFolder.set(folderKey, usedNames);
    }

    let candidate = `${baseName}${extension}`;
    let suffix = 2;
    while (usedNames.has(candidate)) {
      candidate = `${baseName} (${suffix})${extension}`;
      suffix += 1;
    }
    usedNames.add(candidate);

    entries.push({ zipPath: folder ? `${folder}/${candidate}` : candidate, resolveUrl });
  };

  if (item.design_preview_url) {
    const previewUrl = item.design_preview_url;
    addEntry(null, "Final preview", ".png", async () => previewUrl);
  }

  const meaningfulTabs = getMeaningfulDesignTabs(item);
  const multiTab = meaningfulTabs.length > 1;

  for (const { tab, tabIndex, layers } of meaningfulTabs) {
    const tabFolder = multiTab
      ? sanitizeFilesystemName(tab.label || tab.id || `Position ${tabIndex + 1}`)
      : null;

    for (const layer of layers) {
      const asset = resolveLayerAsset(layer, fontData);
      if (!asset) continue;

      addEntry(tabFolder, sanitizeFilesystemName(asset.label), asset.extension, asset.resolveUrl);
    }
  }

  return { rootFolderName, entries };
}

const ASSET_TONES = {
  text: {
    iconBg: "bg-blue-500/10",
    iconColor: "text-blue-600 dark:text-blue-400",
    border: "hover:border-blue-500/30",
  },
  image: {
    iconBg: "bg-violet-500/10",
    iconColor: "text-violet-600 dark:text-violet-400",
    border: "hover:border-violet-500/30",
  },
  element: {
    iconBg: "bg-amber-500/10",
    iconColor: "text-amber-600 dark:text-amber-400",
    border: "hover:border-amber-500/30",
  },
  template: {
    iconBg: "bg-emerald-500/10",
    iconColor: "text-emerald-600 dark:text-emerald-400",
    border: "hover:border-emerald-500/30",
  },
} as const;

type AssetTone = keyof typeof ASSET_TONES;

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
      {children}
    </span>
  );
}

function AssetThumb({ src, name }: { src: string; name: string }) {
  return (
    <img
      src={src}
      alt={name}
      className="w-16 h-16 rounded-xl object-contain border border-border bg-muted-foreground/15 flex-shrink-0"
    />
  );
}

function AssetCard({
  tone,
  icon,
  label,
  onDownload,
  children,
}: {
  tone: AssetTone;
  icon: React.ReactNode;
  label: React.ReactNode;
  onDownload?: () => void;
  children: React.ReactNode;
}) {
  const { iconBg, iconColor, border } = ASSET_TONES[tone];
  return (
    <div
      className={`rounded-xl border border-border bg-card shadow-sm transition-colors p-4 space-y-3 ${border}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`flex items-center justify-center w-7 h-7 rounded-lg flex-shrink-0 ${iconBg} ${iconColor}`}
          >
            {icon}
          </span>
          <span className="text-sm font-semibold text-foreground truncate">{label}</span>
        </div>
        {onDownload && (
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex items-center justify-center rounded-lg border border-border p-1.5 hover:bg-muted transition-colors flex-shrink-0"
            aria-label={`Download ${typeof label === "string" ? label : "asset"}`}
            title="Download"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function TemplateAssetCard({
  layer,
  layerName,
  fontData,
}: {
  layer: ParsedDesignLayer;
  layerName: string;
  fontData: FontDataEntry[];
}) {
  // Tagging the result with the `layer` it was resolved for (rather than
  // resetting to a "loading" state at the top of the effect) lets the effect
  // only call setState from the async continuation, never synchronously.
  const [resolved, setResolved] = useState<{ forLayer: ParsedDesignLayer; url: string | null } | null>(null);
  const fieldsMeta = layer.readyMadePayload?.editable_fields || [];

  useEffect(() => {
    let cancelled = false;
    resolveTemplateImagePng(layer, fontData).then((url) => {
      if (!cancelled) setResolved({ forLayer: layer, url });
    });
    return () => {
      cancelled = true;
    };
  }, [layer, fontData]);

  const isLoading = resolved?.forLayer !== layer;
  const pngUrl = isLoading ? null : resolved?.url ?? null;

  return (
    <AssetCard
      tone="template"
      icon={<LayoutTemplate className="w-4 h-4" />}
      label={`Template #${layer.readyMadeTemplateId}`}
      onDownload={
        pngUrl ? () => downloadDesignImage(pngUrl, `${slugifyFilename(layerName)}.png`) : undefined
      }
    >
      {pngUrl ? (
        <AssetThumb src={pngUrl} name={layerName} />
      ) : isLoading ? (
        <p className="text-xs text-muted-foreground">Rendering engrave-ready preview…</p>
      ) : (
        <p className="text-xs text-muted-foreground">Template image unavailable.</p>
      )}
      {Array.isArray(layer.readyMadeValues) && layer.readyMadeValues.length > 0 && (
        <div className="space-y-2.5 pt-1">
          {layer.readyMadeValues.map((field, fieldIndex) => {
            const { fontName, isOverride, label } = resolveReadyMadeFont(field, fieldsMeta);
            return (
              <div key={fieldIndex} className="space-y-1">
                <p className="text-xs text-muted-foreground">
                  <span className="text-foreground font-medium">{label}:</span>{" "}
                  <span style={{ fontFamily: `"${fontName}", sans-serif` }}>{field.value}</span>
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chip>Font: {fontName}</Chip>
                  {isOverride && <Chip>Customer override</Chip>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AssetCard>
  );
}

function DesignDetailsPanel({
  item,
  customerFonts,
  systemFonts,
  fontData,
}: {
  item: OrderItemResponse;
  customerFonts: UploadedFontRef[];
  systemFonts: UploadedFontRef[];
  fontData: FontDataEntry[];
}) {
  useEffect(() => {
    if (typeof FontFace === "undefined") return;

    const allFonts = [...systemFonts, ...customerFonts];
    const sourceByName = new Map<string, UploadedFontRef>();
    for (const font of allFonts) {
      sourceByName.set(font.name.toLowerCase(), font);
    }

    const usedNames = new Set<string>();
    for (const tab of parseDesignTabs(item.design_payload)) {
      for (const layer of tab.layers || []) {
        if (layer.text && layer.text.trim()) {
          usedNames.add((layer.font || layer.premadeFont || "Inter").toLowerCase());
        }
        if (layer.hasOwnDesign && layer.readyMadeTemplateId && Array.isArray(layer.readyMadeValues)) {
          const fieldsMeta = layer.readyMadePayload?.editable_fields || [];
          for (const field of layer.readyMadeValues) {
            usedNames.add(resolveReadyMadeFont(field, fieldsMeta).fontName.toLowerCase());
          }
        }
      }
    }

    usedNames.forEach((lowerName) => {
      const font = sourceByName.get(lowerName);
      if (!font) return;

      let alreadyRegistered = false;
      document.fonts.forEach((face) => {
        if (face.family.replace(/^"|"$/g, "").toLowerCase() === lowerName) {
          alreadyRegistered = true;
        }
      });
      if (alreadyRegistered) return;

      const fontFace = new FontFace(font.name, `url(${font.source})`);
      fontFace
        .load()
        .then((loaded) => {
          document.fonts.add(loaded);
        })
        .catch(() => {});
    });
  }, [item, systemFonts, customerFonts]);

  const meaningfulTabs = getMeaningfulDesignTabs(item);

  if (meaningfulTabs.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center">
        <Eye className="w-5 h-5 text-muted-foreground mx-auto mb-2" />
        <p className="text-sm text-muted-foreground">
          No detailed design breakdown available for this item — only the composite preview
          image could be found.
        </p>
      </div>
    );
  }

  const totalLayers = meaningfulTabs.reduce((sum, { layers }) => sum + layers.length, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Customizations</h3>
        <span className="text-xs font-medium text-muted-foreground">
          {totalLayers} {totalLayers === 1 ? "item" : "items"} used
        </span>
      </div>
      {meaningfulTabs.map(({ tab, tabIndex, layers }) => (
        <div key={tab.id || tabIndex}>
          {meaningfulTabs.length > 1 && (
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
              {tab.label || tab.id || `Position ${tabIndex + 1}`}
            </h4>
          )}
          <div className="space-y-3">
            {layers.map((layer, layerIndex) => {
              const layerName = `${item.design_name || item.product_name} - layer ${layerIndex + 1}`;

              if (layer.text && layer.text.trim()) {
                const fontName = layer.font || layer.premadeFont || "Inter";
                const customFont = customerFonts.find(
                  (f) => f.name.toLowerCase() === fontName.toLowerCase(),
                );

                return (
                  <AssetCard
                    key={layerIndex}
                    tone="text"
                    icon={<TypeIcon className="w-4 h-4" />}
                    label="Text"
                    onDownload={
                      customFont
                        ? () =>
                            downloadDesignImage(
                              customFont.source,
                              `${slugifyFilename(customFont.name)}${getFontFileExtension(customFont.source)}`,
                            )
                        : undefined
                    }
                  >
                    <div className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-5 flex items-center justify-center text-center">
                      <p
                        className="text-xl text-foreground break-words leading-snug"
                        style={{
                          fontFamily: `"${fontName}", sans-serif`,
                          fontWeight: layer.fontWeight === "700" ? 700 : 400,
                          fontStyle: layer.fontStyle === "italic" ? "italic" : "normal",
                          textDecoration: layer.textDecoration === "underline" ? "underline" : "none",
                          color: layer.textColor || undefined,
                        }}
                      >
                        "{layer.text}"
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Chip>Font: {fontName}</Chip>
                      {customFont && <Chip>Custom upload</Chip>}
                      {layer.fontSize != null && <Chip>{layer.fontSize}px</Chip>}
                      {layer.fontWeight === "700" && <Chip>Bold</Chip>}
                      {layer.fontStyle === "italic" && <Chip>Italic</Chip>}
                      {layer.textDecoration === "underline" && <Chip>Underline</Chip>}
                      {layer.textColor && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-border/60"
                            style={{ backgroundColor: layer.textColor }}
                          />
                          {layer.textColor}
                        </span>
                      )}
                    </div>
                  </AssetCard>
                );
              }

              if (layer.hasOwnDesign && layer.readyMadeTemplateId) {
                return (
                  <TemplateAssetCard
                    key={layerIndex}
                    layer={layer}
                    layerName={layerName}
                    fontData={fontData}
                  />
                );
              }

              if (layer.hasOwnDesign && layer.designImageSource === "upload") {
                return (
                  <AssetCard
                    key={layerIndex}
                    tone="image"
                    icon={<ImageIcon className="w-4 h-4" />}
                    label="Uploaded Image"
                    onDownload={
                      layer.designImage
                        ? () => downloadDesignImage(layer.designImage as string, `${slugifyFilename(layerName)}.png`)
                        : undefined
                    }
                  >
                    {layer.designImage ? (
                      <AssetThumb src={layer.designImage} name={layerName} />
                    ) : (
                      <p className="text-xs text-muted-foreground">Image unavailable.</p>
                    )}
                  </AssetCard>
                );
              }

              if (layer.hasOwnDesign) {
                return (
                  <AssetCard
                    key={layerIndex}
                    tone="element"
                    icon={<Sparkles className="w-4 h-4" />}
                    label={`Element${layer.elementPresetId ? ` (${layer.elementPresetId})` : ""}`}
                    onDownload={
                      layer.designImage
                        ? () => downloadDesignImage(layer.designImage as string, `${slugifyFilename(layerName)}.png`)
                        : undefined
                    }
                  >
                    {layer.designImage ? (
                      <AssetThumb src={layer.designImage} name={layerName} />
                    ) : (
                      <p className="text-xs text-muted-foreground">Image unavailable.</p>
                    )}
                  </AssetCard>
                );
              }

              return null;
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

interface AdminDesignPreviewModalProps {
  item: OrderItemResponse | null;
  customerUserId: number | null;
  orderNumber?: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function AdminDesignPreviewModal({
  item,
  customerUserId,
  orderNumber,
  isOpen,
  onClose,
}: AdminDesignPreviewModalProps) {
  const { data: adminUsers = [] } = useAdminUsers({ enabled: isOpen });
  const { data: systemFontsRaw = [] } = useSystemFonts({ include_data: 1, enabled: isOpen });
  const { addToast } = useToast();
  const [isZipping, setIsZipping] = useState(false);

  const customerFonts = useMemo<UploadedFontRef[]>(() => {
    if (!customerUserId) return [];
    const match = adminUsers.find((u) => String(u.id) === String(customerUserId));
    return match?.uploaded_fonts ?? [];
  }, [adminUsers, customerUserId]);

  const systemFonts = useMemo<UploadedFontRef[]>(
    () =>
      systemFontsRaw
        .filter((f): f is typeof f & { font_data: string } => !!f.font_data)
        .map((f) => ({ name: f.name, source: f.font_data })),
    [systemFontsRaw],
  );

  const fontData = useMemo<FontDataEntry[]>(
    () => [...systemFonts, ...customerFonts].map((f) => ({ name: f.name, font_data: f.source })),
    [systemFonts, customerFonts],
  );

  const manifest = useMemo(
    () => (item ? buildDesignZipManifest(item, fontData, orderNumber) : null),
    [item, fontData, orderNumber],
  );

  const handleDownloadAll = async () => {
    if (!item || !manifest || manifest.entries.length === 0 || isZipping) return;

    setIsZipping(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder(manifest.rootFolderName);
      if (!folder) return;

      const failed: string[] = [];
      let succeeded = 0;

      await Promise.all(
        manifest.entries.map(async (entry) => {
          try {
            const url = await entry.resolveUrl();
            if (!url) throw new Error("No source URL resolved");
            const res = await fetch(url, { mode: "cors" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            folder.file(entry.zipPath, await res.blob());
            succeeded += 1;
          } catch (err) {
            failed.push(entry.zipPath);
            console.warn(`[DownloadAll] Failed to fetch "${entry.zipPath}"`, err);
          }
        }),
      );

      if (succeeded === 0) {
        addToast("Could not download any assets for this design.", "error");
        return;
      }

      const zipBlob = await zip.generateAsync({
        type: "blob",
        compression: "DEFLATE",
        compressionOptions: { level: 6 },
      });
      const blobUrl = URL.createObjectURL(zipBlob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `${manifest.rootFolderName}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);

      if (failed.length > 0) {
        addToast(
          `Downloaded with ${failed.length} asset(s) skipped.`,
          "warning",
          4000,
          failed.join(", "),
        );
      }
    } finally {
      setIsZipping(false);
    }
  };

  if (!isOpen || !item) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 !m-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="max-w-6xl w-full h-[85vh] bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-primary/10 text-primary flex-shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">
                {item.design_name || item.product_name}
              </p>
              {orderNumber && (
                <p className="text-xs text-muted-foreground truncate">{orderNumber}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={handleDownloadAll}
              disabled={isZipping || !manifest || manifest.entries.length === 0}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Download all design assets"
              title={
                !manifest || manifest.entries.length === 0
                  ? "Nothing to download"
                  : "Download all as ZIP"
              }
            >
              {isZipping ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Zipping...
                </>
              ) : (
                <>
                  <FolderDown className="w-4 h-4" />
                  Download All
                </>
              )}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-muted transition-colors"
              aria-label="Close design preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row min-h-0">
          <div className="relative md:w-1/2 flex items-center justify-center p-6 overflow-auto">
            <span className="absolute top-3 left-3 inline-flex items-center rounded-full bg-card border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow-sm">
              Final preview
            </span>
            <button
              type="button"
              onClick={() =>
                downloadDesignImage(
                  item.design_preview_url,
                  `${slugifyFilename(item.design_name || item.product_name)}.png`,
                )
              }
              className="absolute top-3 right-3 inline-flex items-center justify-center rounded-lg border border-border bg-card p-2 shadow-md hover:bg-muted transition-colors"
              aria-label="Download design"
              title="Download design"
            >
              <Download className="w-4 h-4" />
            </button>
            <img
              src={item.design_preview_url}
              alt={item.design_name || item.product_name}
              className="max-w-full max-h-full object-contain rounded-xl shadow-lg"
            />
          </div>
          <div className="md:w-1/2 border-t md:border-t-0 md:border-l border-border overflow-y-auto p-5 bg-muted/10">
            <DesignDetailsPanel
              item={item}
              customerFonts={customerFonts}
              systemFonts={systemFonts}
              fontData={fontData}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
