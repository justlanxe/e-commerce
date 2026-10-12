import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  GripVertical,
  HelpCircle,
  Image as ImageIcon,
  Italic,
  Loader2,
  Minus,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import ReadyMadeRenderer from "../ReadyMadeRenderer";
import SpotlightTour from "../tutorial/SpotlightTour";
import { useAdminToolTour } from "../tutorial/adminTour";
import { buildReadyMadeBuilderTourSteps } from "../tutorial/adminTourSteps";
import { apiService } from "../../services/api";
import type { ReadyMadeEditableField, ReadyMadeDesignPayload, SystemFontResponse } from "../../services/api";
import { useToast } from "../../context/ToastContext";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_CANVAS_W = 800;
const DEFAULT_CANVAS_H = 800;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const generateUUID = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
};

const createField = (index: number): ReadyMadeEditableField => ({
  id: generateUUID(),
  label: `Field ${index + 1}`,
  placeholder: `Text ${index + 1}`,
  font_family: "Inter",
  font_size: index === 0 ? 48 : 28,
  font_weight: index === 0 ? "700" : "400",
  font_style: "normal",
  color: "#000000",
  x_percent: 50,
  // Cycle through 4 rows (30/50/70/90%), nudging each pass down 5% so stacked
  // fields stay distinguishable; clamp so field 5+ never lands off-canvas.
  y_percent: Math.min(90, 30 + (index % 4) * 20 + Math.floor(index / 4) * 5),
  text_anchor: "middle" as const,
  letter_spacing: 0,
  max_chars: 30,
  required: index === 0,
  text_container_width_percent: 60,
  text_container_height_percent: 10,
  allow_font_change: true,
});

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ReadyMadeTemplateBuilderProps {
  onClose: () => void;
  onSaved?: () => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ReadyMadeTemplateBuilder({
  onClose,
  onSaved,
}: ReadyMadeTemplateBuilderProps) {
  const { addToast } = useToast();
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);

  // -- Template meta --
  const [name, setName] = useState("");

  // -- Background artwork --
  const [backgroundUrl, setBackgroundUrl] = useState("");
  const [artworkX, setArtworkX] = useState(50);
  const [artworkY, setArtworkY] = useState(50);
  const [artworkWidth, setArtworkWidth] = useState(90);
  const [artworkHeight, setArtworkHeight] = useState(90);

  // -- Editable fields --
  const [fields, setFields] = useState<ReadyMadeEditableField[]>([createField(0)]);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(fields[0]?.id ?? null);

  // -- System fonts --
  const [systemFonts, setSystemFonts] = useState<SystemFontResponse[]>([]);
  const [isUploadingFont, setIsUploadingFont] = useState(false);

  // -- Saving state --
  const [isSaving, setIsSaving] = useState(false);

  // -- Spotlight tour (auto-starts on first open, replayable via "?") --
  const {
    enabled: isTourEnabled,
    isTourOpen,
    openTour,
    closeTour,
  } = useAdminToolTour("ready-made-builder", true);

  // -- Undo/Redo history --
  type TemplateSnapshot = { fields: ReadyMadeEditableField[]; backgroundUrl: string; artworkX: number; artworkY: number; artworkWidth: number; artworkHeight: number };
  const [history, setHistory] = useState<TemplateSnapshot[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const isUndoRedoRef = useRef(false);
  const historyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushHistory = useCallback((snapshot: TemplateSnapshot) => {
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
    setFields(snapshot.fields.map((f) => ({ ...f })));
    setBackgroundUrl(snapshot.backgroundUrl);
    setArtworkX(snapshot.artworkX);
    setArtworkY(snapshot.artworkY);
    setArtworkWidth(snapshot.artworkWidth);
    setArtworkHeight(snapshot.artworkHeight);
    setHistoryIndex(prevIndex);
    setTimeout(() => { isUndoRedoRef.current = false; }, 0);
  }, [canUndo, historyIndex, history]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    const nextIndex = historyIndex + 1;
    const snapshot = history[nextIndex];
    isUndoRedoRef.current = true;
    setFields(snapshot.fields.map((f) => ({ ...f })));
    setBackgroundUrl(snapshot.backgroundUrl);
    setArtworkX(snapshot.artworkX);
    setArtworkY(snapshot.artworkY);
    setArtworkWidth(snapshot.artworkWidth);
    setArtworkHeight(snapshot.artworkHeight);
    setHistoryIndex(nextIndex);
    setTimeout(() => { isUndoRedoRef.current = false; }, 0);
  }, [canRedo, historyIndex, history]);

  // Seed history on mount
  useEffect(() => {
    setHistory([{ fields: fields.map((f) => ({ ...f })), backgroundUrl, artworkX, artworkY, artworkWidth, artworkHeight }]);
    setHistoryIndex(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced history push when fields or background changes
  useEffect(() => {
    if (isUndoRedoRef.current) return;
    if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    historyTimerRef.current = setTimeout(() => {
      pushHistory({
        fields: fields.map((f) => ({ ...f })),
        backgroundUrl,
        artworkX,
        artworkY,
        artworkWidth,
        artworkHeight,
      });
    }, 300);
    return () => {
      if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    };
  }, [fields, backgroundUrl, artworkX, artworkY, artworkWidth, artworkHeight, pushHistory]);

  // Ctrl+Z / Ctrl+Shift+Z
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) { handleRedo(); } else { handleUndo(); }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleUndo, handleRedo]);

  // Derived
  const selectedField = useMemo(
    () => fields.find((f) => f.id === selectedFieldId) ?? null,
    [fields, selectedFieldId],
  );

  // Keep the edit panel visible even when no field is selected
  const [lastSelectedField, setLastSelectedField] = useState<ReadyMadeEditableField | null>(null);
  useEffect(() => {
    if (selectedField) setLastSelectedField(selectedField);
  }, [selectedField]);
  const displayField = selectedField ?? lastSelectedField;

  // Fetch system fonts on mount and load them via FontFace API
  useEffect(() => {
    void (async () => {
      try {
        const fonts = await apiService.systemFonts.list({ include_inactive: 0, include_data: 1 });
        setSystemFonts(fonts);

        // Load custom fonts via FontFace API so they render in the preview
        for (const font of fonts) {
          if (font.font_data) {
            try {
              const fontFace = new FontFace(font.name, `url(${font.font_data})`);
              await fontFace.load();
              document.fonts.add(fontFace);
            } catch {
              // silent — font fails to load, will fall back to default
            }
          }
        }
      } catch {
        // silent — fallback to Inter
      }
    })();
  }, []);

  // ------------------------------------------------------------------
  // Background upload
  // ------------------------------------------------------------------

  const handleBgUpload = useCallback(
    async (file: File | null) => {
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        addToast("Please upload an image file.", "warning");
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        addToast("Image must be 10 MB or smaller.", "warning");
        return;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        setBackgroundUrl(dataUrl);
      } catch {
        addToast("Failed to read image.", "error");
      }
    },
    [addToast],
  );

  // ------------------------------------------------------------------
  // Field CRUD
  // ------------------------------------------------------------------

  const addField = useCallback(() => {
    const newField = createField(fields.length);
    setFields((prev) => [...prev, newField]);
    setSelectedFieldId(newField.id);
  }, [fields.length]);

  const removeField = useCallback(
    (id: string) => {
      setFields((prev) => prev.filter((f) => f.id !== id));
      if (selectedFieldId === id) {
        setSelectedFieldId(fields[0]?.id !== id ? fields[0]?.id ?? null : fields[1]?.id ?? null);
      }
    },
    [fields, selectedFieldId],
  );

  const updateField = useCallback(
    (id: string, patch: Partial<ReadyMadeEditableField>) => {
      setFields((prev) =>
        prev.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      );
    },
    [],
  );

  // ------------------------------------------------------------------
  // Inline font upload
  // ------------------------------------------------------------------

  const handleFontUpload = useCallback(
    async (file: File | null) => {
      if (!file || !selectedFieldId) return;
      const ext = file.name.split(".").pop()?.toLowerCase();
      if (!["ttf", "otf", "woff", "woff2"].includes(ext || "")) {
        addToast("Please upload a .ttf, .otf, .woff, or .woff2 font file.", "warning");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        addToast("Font file must be 5 MB or smaller.", "warning");
        return;
      }

      setIsUploadingFont(true);
      try {
        const fontData = await readFileAsDataUrl(file);
        const fontName = file.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");

        const created = await apiService.systemFonts.create({
          name: fontName,
          font_data: fontData,
          is_active: true,
        });

        // Load the newly uploaded font via FontFace API so it renders immediately
        if (created.font_data) {
          try {
            const fontFace = new FontFace(created.name, `url(${created.font_data})`);
            await fontFace.load();
            document.fonts.add(fontFace);
          } catch {
            // silent — font fails to load, will fall back to default
          }
        }

        setSystemFonts((prev) => [...prev, created]);
        updateField(selectedFieldId, { font_family: created.name });
        addToast(`Font "${created.name}" uploaded and applied.`, "success");
      } catch {
        addToast("Failed to upload font.", "error");
      } finally {
        setIsUploadingFont(false);
        if (fontInputRef.current) fontInputRef.current.value = "";
      }
    },
    [addToast, selectedFieldId, updateField],
  );

  // ------------------------------------------------------------------
  // Click-to-place: clicking empty canvas area moves the selected field
  // ------------------------------------------------------------------

  const handleCanvasClick = useCallback(
    (xPercent: number, yPercent: number) => {
      if (!selectedFieldId) return;
      updateField(selectedFieldId, { x_percent: xPercent, y_percent: yPercent });
    },
    [selectedFieldId, updateField],
  );

  // ------------------------------------------------------------------
  // Drag to reposition field
  // ------------------------------------------------------------------

  const handleFieldDrag = useCallback(
    (fieldId: string, xPercent: number, yPercent: number) => {
      updateField(fieldId, { x_percent: xPercent, y_percent: yPercent });
    },
    [updateField],
  );

  // ------------------------------------------------------------------
  // Resize text container on canvas
  // ------------------------------------------------------------------

  const handleFieldResize = useCallback(
    (fieldId: string, widthPercent: number, heightPercent: number) => {
      updateField(fieldId, {
        text_container_width_percent: widthPercent,
        text_container_height_percent: heightPercent,
      });
    },
    [updateField],
  );

  const handleImageResize = useCallback(
    (x: number, y: number, w: number, h: number) => {
      setArtworkX(x);
      setArtworkY(y);
      setArtworkWidth(w);
      setArtworkHeight(h);
    },
    [],
  );

  // ------------------------------------------------------------------
  // Save
  // ------------------------------------------------------------------

  const handleSave = useCallback(async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      addToast("Template name is required.", "warning");
      return;
    }
    if (!backgroundUrl) {
      addToast("Please upload a background artwork image.", "warning");
      return;
    }
    if (fields.length === 0) {
      addToast("Add at least one editable text field.", "warning");
      return;
    }

    const payload: ReadyMadeDesignPayload = {
      background_url: backgroundUrl,
      width: DEFAULT_CANVAS_W,
      height: DEFAULT_CANVAS_H,
      editable_fields: fields,
      image_x: artworkX,
      image_y: artworkY,
      image_width: artworkWidth,
      image_height: artworkHeight,
    };

    setIsSaving(true);
    try {
      await apiService.designTemplates.create({
        name: trimmedName,
        template_kind: "kst-ready-made",
        design_payload: payload as unknown as Record<string, unknown>,
        preview_url: backgroundUrl,
        thumbnail_url: backgroundUrl,
        is_active: false,
      });

      addToast(`Saved ready-made template "${trimmedName}".`, "success");
      onSaved?.();
      onClose();
    } catch (error) {
      console.error("Failed to save ready-made template:", error);
      const msg = (() => {
        if (!error || typeof error !== "object") return null;
        const resp = (error as { response?: { data?: unknown } }).response;
        const data = resp?.data;
        if (!data || typeof data !== "object") return null;
        const d = data as Record<string, unknown>;
        if (typeof d.detail === "string") return d.detail;
        for (const v of Object.values(d)) {
          if (typeof v === "string") return v;
          if (Array.isArray(v) && typeof v[0] === "string") return v[0];
        }
        return null;
      })();
      addToast(msg || "Failed to save template.", "error");
    } finally {
      setIsSaving(false);
    }
  }, [addToast, artworkHeight, artworkWidth, artworkX, artworkY, backgroundUrl, fields, name, onClose, onSaved]);

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Elements
        </button>

        <div className="flex items-center gap-2">
          {isTourEnabled && (
            <button
              type="button"
              onClick={openTour}
              className="inline-flex items-center justify-center rounded-lg border border-border bg-background p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title="Tool tutorial"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            data-tour="rmb-history"
            onClick={handleUndo}
            disabled={!canUndo}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-4 w-4" />
            Undo
          </button>
          <button
            type="button"
            data-tour="rmb-history"
            onClick={handleRedo}
            disabled={!canRedo}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="h-4 w-4" />
            Redo
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-input px-3 py-1.5 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            data-tour="rmb-save"
            onClick={() => void handleSave()}
            disabled={isSaving}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isSaving ? "Saving..." : "Save Template"}
          </button>
        </div>
      </div>

      <div className="flex flex-col rounded-xl border border-border bg-background p-4 flex-1 min-h-0">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Ready-Made Template Builder</h2>
            <p className="text-sm text-muted-foreground">
              Upload artwork &amp; define editable text zones — click the canvas to place, drag to reposition
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[2fr_1fr] flex-1 min-h-0">
          {/* Left — live preview */}
          <div data-tour="rmb-canvas" className="flex items-center justify-center rounded-xl bg-muted/20 p-4 min-h-0 overflow-auto">
            <div className="w-full max-w-[560px]">
              {backgroundUrl ? (
                <>
                  <div className="rounded-2xl border border-border bg-white shadow-lg">
                    <ReadyMadeRenderer
                      backgroundUrl={backgroundUrl}
                      width={DEFAULT_CANVAS_W}
                      height={DEFAULT_CANVAS_H}
                      fields={fields}
                      values={[]}
                      interactive
                      onFieldClick={setSelectedFieldId}
                      selectedFieldId={selectedFieldId}
                      showPlaceholders
                      onCanvasClick={handleCanvasClick}
                      onFieldDrag={handleFieldDrag}
                      onFieldResize={handleFieldResize}
                      imageX={artworkX}
                      imageY={artworkY}
                      imageWidth={artworkWidth}
                      imageHeight={artworkHeight}
                      onImageResize={handleImageResize}
                      className="rounded-2xl overflow-hidden"
                    />
                  </div>
                  <p className="text-center text-[10px] text-muted-foreground mt-2">
                    Click to place &middot; Drag to move &middot; Resize handles to adjust container
                  </p>
                </>
              ) : (
                <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-background text-muted-foreground">
                  <ImageIcon className="mb-3 h-10 w-10 opacity-40" />
                  <p className="text-sm font-medium">Upload artwork to preview</p>
                  <p className="mt-1 text-xs">The text zones will appear here</p>
                </div>
              )}
            </div>
          </div>

          {/* Right — settings panel */}
          <div className="space-y-4 rounded-xl border border-border bg-background p-4 overflow-y-auto min-h-0">
            {/* Template meta */}
            <section data-tour="rmb-name" className="space-y-3">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Template Info</h3>
              <label className="block space-y-1 text-sm">
                <span className="text-xs font-medium text-foreground">Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Family Wreath Design"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
            </section>

            {/* Background artwork */}
            <section data-tour="rmb-artwork" className="space-y-3">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Background Artwork</h3>
              <p className="text-xs text-muted-foreground">
                Upload the decorative design image (SVG or PNG). This should contain only the artwork — no text.
              </p>
              <button
                type="button"
                onClick={() => bgInputRef.current?.click()}
                className="w-full rounded-lg border border-dashed border-input bg-background px-4 py-3 text-center text-sm text-muted-foreground transition hover:border-primary hover:text-foreground"
              >
                {backgroundUrl ? "Change artwork image" : "Click to upload artwork"}
              </button>
              <input
                ref={bgInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleBgUpload(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              {backgroundUrl && (
                <div className="relative rounded-lg border border-border bg-muted/30 p-2">
                  <img
                    src={backgroundUrl}
                    alt="Background artwork"
                    className="max-h-28 w-full rounded object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setBackgroundUrl("")}
                    className="absolute right-1 top-1 rounded-full bg-background/80 p-1 text-muted-foreground transition hover:text-destructive"
                    aria-label="Remove artwork"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              {!backgroundUrl && (
                <div className="flex h-20 items-center justify-center rounded-lg border border-dashed border-input bg-background text-muted-foreground">
                  <ImageIcon className="mr-2 h-4 w-4" />
                  <span className="text-xs">No artwork uploaded</span>
                </div>
              )}
            </section>

            {/* Text fields */}
            <section className="space-y-3">
              <div data-tour="rmb-fields" className="flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Text Fields</h3>
                <button
                  type="button"
                  onClick={addField}
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-900 px-2 py-1 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
                >
                  <Plus className="h-3 w-3" /> Add Field
                </button>
              </div>

              {/* Field list */}
              <div data-tour="rmb-fields" className="space-y-1.5">
                {fields.map((field) => (
                  <div
                    key={field.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedFieldId(field.id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedFieldId(field.id); } }}
                    className={[
                      "flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition cursor-pointer",
                      selectedFieldId === field.id
                        ? "border-zinc-900 bg-zinc-900/5 dark:border-white dark:bg-white/5"
                        : "border-border hover:bg-muted/40",
                    ].join(" ")}
                  >
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="flex-1 truncate font-medium">{field.label || field.placeholder}</span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {field.font_size}px
                    </span>
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); removeField(field.id); }}
                        className="rounded p-0.5 text-muted-foreground transition hover:text-destructive"
                        aria-label="Remove field"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Selected field editor */}
              {displayField && (
                <div data-tour="rmb-field-editor" className="space-y-3 rounded-xl border border-border bg-muted/20 p-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Edit Field
                  </h3>

                  <label className="block space-y-1 text-sm">
                    <span className="text-xs font-medium text-foreground">Label</span>
                    <input
                      type="text"
                      value={displayField.label}
                      onChange={(e) => updateField(displayField.id, { label: e.target.value })}
                      className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span className="text-xs font-medium text-foreground">Placeholder</span>
                    <input
                      type="text"
                      value={displayField.placeholder}
                      onChange={(e) => updateField(displayField.id, { placeholder: e.target.value })}
                      className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </label>

                  <div className="space-y-1 text-sm">
                    <span className="text-xs font-medium text-foreground">Font</span>
                    <div className="flex gap-1.5">
                      <select
                        value={displayField.font_family}
                        onChange={(e) => updateField(displayField.id, { font_family: e.target.value })}
                        className="flex-1 min-w-0 rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      >
                        <option value="Inter">Inter (Default)</option>
                        {systemFonts.map((f) => (
                          <option key={f.id} value={f.name}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => fontInputRef.current?.click()}
                        disabled={isUploadingFont}
                        className="shrink-0 inline-flex items-center justify-center rounded-lg border border-input px-2 py-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50"
                        title="Upload font file (.ttf, .otf, .woff, .woff2)"
                      >
                        {isUploadingFont ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                      </button>
                      <input
                        ref={fontInputRef}
                        type="file"
                        accept=".ttf,.otf,.woff,.woff2"
                        onChange={(e) => void handleFontUpload(e.target.files?.[0] ?? null)}
                        className="hidden"
                      />
                      <label className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="checkbox"
                          checked={displayField.allow_font_change ?? true}
                          onChange={(e) => updateField(displayField.id, { allow_font_change: e.target.checked })}
                          className="h-4 w-4 rounded border-input"
                        />
                        <span className="text-xs font-medium text-foreground whitespace-nowrap">Allow change</span>
                      </label>
                    </div>
                  </div>

                  {/* Size / Style / Align / Spacing — responsive: 4-col on md, 2-col otherwise */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-foreground">Size</span>
                      <div className="flex items-center rounded-lg border border-input bg-background">
                        <button
                          type="button"
                          onClick={() => updateField(displayField.id, { font_size: Math.max(8, displayField.font_size - 1) })}
                          className="flex h-8 w-7 shrink-0 items-center justify-center text-muted-foreground transition hover:text-foreground"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min={8}
                          max={200}
                          value={displayField.font_size}
                          onChange={(e) => updateField(displayField.id, { font_size: Math.max(8, Number(e.target.value) || 16) })}
                          className="h-8 w-full min-w-0 flex-1 border-x border-input bg-transparent text-center text-sm outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [&::-moz-appearance]:textfield"
                        />
                        <button
                          type="button"
                          onClick={() => updateField(displayField.id, { font_size: Math.min(200, displayField.font_size + 1) })}
                          className="flex h-8 w-7 shrink-0 items-center justify-center text-muted-foreground transition hover:text-foreground"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-foreground">Style</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateField(displayField.id, { font_weight: displayField.font_weight === "700" ? "400" : "700" })}
                          className={[
                            "flex h-8 w-8 items-center justify-center rounded-lg border text-sm transition",
                            displayField.font_weight === "700"
                              ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                              : "border-input text-muted-foreground hover:bg-muted hover:text-foreground",
                          ].join(" ")}
                          title={displayField.font_weight === "700" ? "Remove bold" : "Bold"}
                        >
                          <span className="text-xs font-bold">B</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => updateField(displayField.id, { font_style: displayField.font_style === "italic" ? "normal" : "italic" })}
                          className={[
                            "flex h-8 w-8 items-center justify-center rounded-lg border text-sm transition",
                            displayField.font_style === "italic"
                              ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                              : "border-input text-muted-foreground hover:bg-muted hover:text-foreground",
                          ].join(" ")}
                          title={displayField.font_style === "italic" ? "Remove italic" : "Italic"}
                        >
                          <Italic className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-foreground">Align</span>
                      <div className="flex h-8 items-stretch rounded-lg border border-input bg-background p-0.5">
                        {([
                          { value: "end" as const, Icon: AlignLeft },
                          { value: "middle" as const, Icon: AlignCenter },
                          { value: "start" as const, Icon: AlignRight },
                        ]).map((o) => (
                          <button
                            key={o.value}
                            type="button"
                            onClick={() => updateField(displayField.id, { text_anchor: o.value })}
                            className={[
                              "flex-1 inline-flex items-center justify-center rounded-md transition",
                              displayField.text_anchor === o.value
                                ? "bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-900"
                                : "text-muted-foreground hover:text-foreground",
                            ].join(" ")}
                          >
                            <o.Icon className="h-4 w-4" />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-foreground">Spacing</span>
                      <div className="flex items-center rounded-lg border border-input bg-background">
                        <button
                          type="button"
                          onClick={() => updateField(displayField.id, { letter_spacing: Math.max(-10, (displayField.letter_spacing ?? 0) - 0.5) })}
                          className="flex h-8 w-7 shrink-0 items-center justify-center text-muted-foreground transition hover:text-foreground"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min={-10}
                          max={50}
                          step={0.5}
                          value={displayField.letter_spacing}
                          onChange={(e) => updateField(displayField.id, { letter_spacing: Number(e.target.value) || 0 })}
                          className="h-8 w-full min-w-0 flex-1 border-x border-input bg-transparent text-center text-sm outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [&::-moz-appearance]:textfield"
                        />
                        <button
                          type="button"
                          onClick={() => updateField(displayField.id, { letter_spacing: Math.min(50, (displayField.letter_spacing ?? 0) + 0.5) })}
                          className="flex h-8 w-7 shrink-0 items-center justify-center text-muted-foreground transition hover:text-foreground"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Maximum Characters</span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        disabled={!displayField.required}
                        value={displayField.max_chars}
                        onChange={(e) => updateField(displayField.id, { max_chars: Math.max(1, Number(e.target.value) || 30) })}
                        className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </label>
                    <label className="flex items-end gap-2 pb-1 text-sm">
                      <input
                        type="checkbox"
                        checked={displayField.required}
                        onChange={(e) => updateField(displayField.id, { required: e.target.checked })}
                        className="h-4 w-4 rounded border-input"
                      />
                      <span className="font-medium text-foreground">Required</span>
                    </label>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {isTourOpen && (
        <SpotlightTour
          steps={buildReadyMadeBuilderTourSteps({
            selectFirstField: () => {
              setSelectedFieldId((current) => current ?? fields[0]?.id ?? null);
            },
          })}
          onClose={closeTour}
        />
      )}
    </div>
  );
}
