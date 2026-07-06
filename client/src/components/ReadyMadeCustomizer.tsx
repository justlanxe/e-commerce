import { useCallback, useMemo, useState } from "react";
import { ArrowLeft, Download, RotateCcw, ShoppingCart } from "lucide-react";
import ReadyMadeRenderer from "./ReadyMadeRenderer";
import type { ReadyMadeFieldValue } from "./ReadyMadeRenderer";
import type {
  ReadyMadeEditableField,
  ReadyMadeDesignPayload,
  DesignTemplateResponse,
} from "../services/api";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ReadyMadeCustomizerProps {
  /** The full template record from the API. */
  template: DesignTemplateResponse;
  /** Called when the customer wants to go back to the template gallery. */
  onBack: () => void;
  /** Called when the customer wants to add this customized design to their cart / proceed. */
  onAddToCart?: (values: ReadyMadeFieldValue[], templateId: number) => void;
  /** Called when the customer wants to download/export the final SVG. */
  onExport?: (values: ReadyMadeFieldValue[], templateId: number) => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const parsePayload = (
  raw: Record<string, unknown>,
): ReadyMadeDesignPayload | null => {
  if (!raw || typeof raw !== "object") return null;
  const bgUrl = raw.background_url;
  const w = raw.width;
  const h = raw.height;
  const fields = raw.editable_fields;
  if (
    typeof bgUrl !== "string" ||
    typeof w !== "number" ||
    typeof h !== "number" ||
    !Array.isArray(fields)
  ) {
    return null;
  }
  const imgX = raw.image_x;
  const imgY = raw.image_y;
  const imgW = raw.image_width;
  const imgH = raw.image_height;
  return {
    background_url: bgUrl,
    width: w,
    height: h,
    editable_fields: fields as ReadyMadeEditableField[],
    image_x: typeof imgX === "number" ? imgX : undefined,
    image_y: typeof imgY === "number" ? imgY : undefined,
    image_width: typeof imgW === "number" ? imgW : undefined,
    image_height: typeof imgH === "number" ? imgH : undefined,
  };
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ReadyMadeCustomizer({
  template,
  onBack,
  onAddToCart,
  onExport,
}: ReadyMadeCustomizerProps) {
  const payload = useMemo(
    () => parsePayload(template.design_payload),
    [template.design_payload],
  );

  const [values, setValues] = useState<ReadyMadeFieldValue[]>(() =>
    (payload?.editable_fields ?? []).map((f) => ({
      id: f.id,
      value: "",
    })),
  );

  const setValue = useCallback((fieldId: string, text: string) => {
    setValues((prev) =>
      prev.map((v) => (v.id === fieldId ? { ...v, value: text } : v)),
    );
  }, []);

  const handleReset = useCallback(() => {
    setValues((prev) => prev.map((v) => ({ ...v, value: "" })));
  }, []);

  const allRequiredFilled = useMemo(() => {
    if (!payload) return false;
    return payload.editable_fields
      .filter((f) => f.required)
      .every((f) => {
        const v = values.find((val) => val.id === f.id);
        return v && v.value.trim().length > 0;
      });
  }, [payload, values]);

  if (!payload) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20 text-muted-foreground">
        <p className="text-sm font-medium">This template has invalid data.</p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-input px-3 py-1.5 text-sm font-medium text-foreground transition hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Back to templates
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Live preview */}
      <div className="flex flex-1 items-center justify-center bg-muted/20 p-6 lg:p-10">
        <div className="w-full max-w-[560px]">
          <div className="rounded-2xl border border-border bg-white shadow-xl">
            <ReadyMadeRenderer
              backgroundUrl={payload.background_url}
              width={payload.width}
              height={payload.height}
              fields={payload.editable_fields}
              values={values}
              showPlaceholders
              imageX={payload.image_x}
              imageY={payload.image_y}
              imageWidth={payload.image_width}
              imageHeight={payload.image_height}
              className="rounded-2xl overflow-hidden"
            />
          </div>
        </div>
      </div>

      {/* Right panel — text input form */}
      <div className="w-full shrink-0 border-t border-border bg-card lg:w-[380px] lg:border-l lg:border-t-0">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex-1 min-w-0">
            <h2 className="truncate text-base font-bold text-foreground">
              {template.name}
            </h2>
            {template.description && (
              <p className="truncate text-xs text-muted-foreground">
                {template.description}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-4 px-5 py-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Customize your text
          </p>

          {payload.editable_fields.map((field) => {
            const current = values.find((v) => v.id === field.id);
            const charCount = current?.value?.length ?? 0;

            return (
              <label key={field.id} className="block space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium text-foreground">
                    {field.label}
                    {field.required && (
                      <span className="ml-1 text-destructive">*</span>
                    )}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {charCount}/{field.max_chars}
                  </span>
                </div>
                <input
                  type="text"
                  value={current?.value ?? ""}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw.length <= field.max_chars) {
                      setValue(field.id, raw);
                    }
                  }}
                  placeholder={field.placeholder}
                  maxLength={field.max_chars}
                  className="w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
                  style={{
                    fontFamily: `"${field.font_family}", Inter, sans-serif`,
                  }}
                />
              </label>
            );
          })}

          {/* Actions */}
          <div className="flex flex-col gap-2 pt-2">
            {onAddToCart && (
              <button
                type="button"
                onClick={() => onAddToCart(values, template.id)}
                disabled={!allRequiredFilled}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
              >
                <ShoppingCart className="h-4 w-4" />
                Add to Cart
              </button>
            )}

            {onExport && (
              <button
                type="button"
                onClick={() => onExport(values, template.id)}
                disabled={!allRequiredFilled}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-input px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                Export Design
              </button>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm text-muted-foreground transition hover:text-foreground"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Text
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
