import { useCallback, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  GripVertical,
  Image as ImageIcon,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import ReadyMadeRenderer from "../ReadyMadeRenderer";
import type { ReadyMadeFieldValue } from "../ReadyMadeRenderer";
import { apiService } from "../../services/api";
import type { ReadyMadeEditableField, ReadyMadeDesignPayload } from "../../services/api";
import { useToast } from "../../context/ToastContext";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_CANVAS_W = 800;
const DEFAULT_CANVAS_H = 800;

const TEXT_ANCHOR_OPTIONS: Array<{ value: "start" | "middle" | "end"; label: string }> = [
  { value: "start", label: "Left" },
  { value: "middle", label: "Center" },
  { value: "end", label: "Right" },
];

const FONT_WEIGHT_OPTIONS = [
  { value: "300", label: "Light" },
  { value: "400", label: "Regular" },
  { value: "500", label: "Medium" },
  { value: "600", label: "Semibold" },
  { value: "700", label: "Bold" },
  { value: "800", label: "Extra Bold" },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const createField = (index: number): ReadyMadeEditableField => ({
  id: crypto.randomUUID(),
  label: `Field ${index + 1}`,
  placeholder: `Text ${index + 1}`,
  font_family: "Inter",
  font_size: index === 0 ? 48 : 28,
  font_weight: index === 0 ? "700" : "400",
  font_style: "normal",
  color: "#000000",
  x_percent: 50,
  y_percent: 30 + index * 20,
  text_anchor: "middle" as const,
  letter_spacing: 0,
  max_chars: 30,
  required: index === 0,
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

  // -- Template meta --
  const [name, setName] = useState("");

  // -- Background artwork --
  const [backgroundUrl, setBackgroundUrl] = useState("");

  // -- Editable fields --
  const [fields, setFields] = useState<ReadyMadeEditableField[]>([createField(0)]);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(fields[0]?.id ?? null);

  // -- Preview values (admin types sample text to see how it looks) --
  const [previewValues, setPreviewValues] = useState<ReadyMadeFieldValue[]>([]);

  // -- Saving state --
  const [isSaving, setIsSaving] = useState(false);

  // Derived
  const selectedField = useMemo(
    () => fields.find((f) => f.id === selectedFieldId) ?? null,
    [fields, selectedFieldId],
  );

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
  // Preview values
  // ------------------------------------------------------------------

  const setPreviewText = useCallback(
    (fieldId: string, value: string) => {
      setPreviewValues((prev) => {
        const next = prev.filter((v) => v.id !== fieldId);
        next.push({ id: fieldId, value });
        return next;
      });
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
    };

    setIsSaving(true);
    try {
      await apiService.designTemplates.create({
        name: trimmedName,
        product_type: "chopping-board",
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
  }, [addToast, backgroundUrl, fields, name, onClose, onSaved]);

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------

  return (
    <div className="fixed inset-0 !m-0 z-50 flex flex-col bg-background">
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-border bg-card px-4 py-3 shadow-sm sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-foreground">Ready-Made Template Builder</h1>
            <p className="text-xs text-muted-foreground">
              Upload artwork &amp; define editable text zones
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-input px-3 py-1.5 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isSaving}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isSaving ? "Saving..." : "Save Template"}
          </button>
        </div>
      </div>

      {/* Main content: left panel + preview */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left panel — settings */}
        <div className="w-[400px] shrink-0 overflow-y-auto border-r border-border bg-card px-5 py-5">
          <div className="space-y-5">
            {/* Template meta */}
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">Template Info</h2>
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-foreground">Name</span>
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
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">Background Artwork</h2>
              <p className="text-xs text-muted-foreground">
                Upload the decorative design image (SVG or PNG). This should contain only the artwork — no text.
              </p>
              <button
                type="button"
                onClick={() => bgInputRef.current?.click()}
                className="w-full rounded-lg border border-dashed border-input bg-background px-4 py-4 text-center text-sm text-muted-foreground transition hover:border-primary hover:text-foreground"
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
                    className="max-h-32 w-full rounded object-contain"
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
                <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-input bg-background text-muted-foreground">
                  <ImageIcon className="mr-2 h-4 w-4" />
                  <span className="text-sm">No artwork uploaded</span>
                </div>
              )}
            </section>

            {/* Editable fields */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Text Fields</h2>
                <button
                  type="button"
                  onClick={addField}
                  className="inline-flex items-center gap-1 rounded-lg border border-input px-2 py-1 text-xs font-medium text-foreground transition hover:bg-muted"
                >
                  <Plus className="h-3 w-3" /> Add Field
                </button>
              </div>

              {/* Field list */}
              <div className="space-y-1.5">
                {fields.map((field) => (
                  <button
                    key={field.id}
                    type="button"
                    onClick={() => setSelectedFieldId(field.id)}
                    className={[
                      "flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition",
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
                  </button>
                ))}
              </div>

              {/* Selected field editor */}
              {selectedField && (
                <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Edit Field
                  </h3>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Label</span>
                      <input
                        type="text"
                        value={selectedField.label}
                        onChange={(e) => updateField(selectedField.id, { label: e.target.value })}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Placeholder</span>
                      <input
                        type="text"
                        value={selectedField.placeholder}
                        onChange={(e) => updateField(selectedField.id, { placeholder: e.target.value })}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Font Family</span>
                      <input
                        type="text"
                        value={selectedField.font_family}
                        onChange={(e) => updateField(selectedField.id, { font_family: e.target.value })}
                        placeholder="Inter"
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Font Size</span>
                      <input
                        type="number"
                        min={8}
                        max={200}
                        value={selectedField.font_size}
                        onChange={(e) => updateField(selectedField.id, { font_size: Math.max(8, Number(e.target.value) || 16) })}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Font Weight</span>
                      <select
                        value={selectedField.font_weight}
                        onChange={(e) => updateField(selectedField.id, { font_weight: e.target.value })}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      >
                        {FONT_WEIGHT_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Font Style</span>
                      <select
                        value={selectedField.font_style}
                        onChange={(e) => updateField(selectedField.id, { font_style: e.target.value })}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      >
                        <option value="normal">Normal</option>
                        <option value="italic">Italic</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Color</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={selectedField.color}
                          onChange={(e) => updateField(selectedField.id, { color: e.target.value })}
                          className="h-8 w-8 cursor-pointer rounded border border-input"
                        />
                        <input
                          type="text"
                          value={selectedField.color}
                          onChange={(e) => updateField(selectedField.id, { color: e.target.value })}
                          className="flex-1 rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                        />
                      </div>
                    </label>
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Text Align</span>
                      <select
                        value={selectedField.text_anchor}
                        onChange={(e) => updateField(selectedField.id, { text_anchor: e.target.value as "start" | "middle" | "end" })}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      >
                        {TEXT_ANCHOR_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">X %</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={selectedField.x_percent}
                        onChange={(e) => updateField(selectedField.id, { x_percent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Y %</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={selectedField.y_percent}
                        onChange={(e) => updateField(selectedField.id, { y_percent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Spacing</span>
                      <input
                        type="number"
                        min={-10}
                        max={50}
                        step={0.5}
                        value={selectedField.letter_spacing}
                        onChange={(e) => updateField(selectedField.id, { letter_spacing: Number(e.target.value) || 0 })}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-sm">
                      <span className="text-xs font-medium text-foreground">Max Chars</span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={selectedField.max_chars}
                        onChange={(e) => updateField(selectedField.id, { max_chars: Math.max(1, Number(e.target.value) || 30) })}
                        className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                    <label className="flex items-end gap-2 pb-1 text-sm">
                      <input
                        type="checkbox"
                        checked={selectedField.required}
                        onChange={(e) => updateField(selectedField.id, { required: e.target.checked })}
                        className="h-4 w-4 rounded border-input"
                      />
                      <span className="font-medium text-foreground">Required</span>
                    </label>
                  </div>

                  {/* Sample text input for this field's live preview */}
                  <label className="block space-y-1 text-sm">
                    <span className="text-xs font-medium text-muted-foreground">
                      Preview Text (for testing)
                    </span>
                    <input
                      type="text"
                      value={previewValues.find((v) => v.id === selectedField.id)?.value ?? ""}
                      onChange={(e) => setPreviewText(selectedField.id, e.target.value)}
                      placeholder={selectedField.placeholder}
                      className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </label>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Right panel — live preview */}
        <div className="flex flex-1 items-center justify-center overflow-auto bg-muted/20 p-8">
          <div className="w-full max-w-[600px]">
            {backgroundUrl ? (
              <div className="rounded-2xl border border-border bg-white shadow-lg">
                <ReadyMadeRenderer
                  backgroundUrl={backgroundUrl}
                  width={DEFAULT_CANVAS_W}
                  height={DEFAULT_CANVAS_H}
                  fields={fields}
                  values={previewValues}
                  interactive
                  onFieldClick={setSelectedFieldId}
                  selectedFieldId={selectedFieldId}
                  showPlaceholders
                  className="rounded-2xl overflow-hidden"
                />
              </div>
            ) : (
              <div className="flex aspect-square w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-background text-muted-foreground">
                <ImageIcon className="mb-3 h-10 w-10 opacity-40" />
                <p className="text-sm font-medium">Upload artwork to preview</p>
                <p className="mt-1 text-xs">The text zones will appear here</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
