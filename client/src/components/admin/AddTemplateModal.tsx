import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Image as ImageIcon, Layers, PenLine, Upload, X } from "lucide-react";
import { ReadyMadeTemplateBuilder } from "./ReadyMadeTemplateBuilder";
import { apiService } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import type { DesignTemplateKind } from "../../services/api";

interface AddTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTemplateSaved?: () => void;
}

const PRODUCT_TYPE_OPTIONS: Array<{
  value: "chopping-board" | "knife-handle" | "mug-lid";
  label: string;
}> = [
  { value: "chopping-board", label: "Chopping Board" },
  { value: "knife-handle", label: "Knife Handle" },
  { value: "mug-lid", label: "Mug Lid" },
];

const PRODUCT_TYPE_TO_CATEGORY: Record<string, string> = {
  "chopping-board": "chopping-boards",
  "knife-handle": "kitchen-knives",
  "mug-lid": "mugs",
};

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read selected image"));
    reader.readAsDataURL(file);
  });

export function AddTemplateModal({
  isOpen,
  onClose,
  onTemplateSaved,
}: AddTemplateModalProps) {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { user } = useAuth();

  const [templateKind, setTemplateKind] =
    useState<DesignTemplateKind>("kst-pre-design");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [productType, setProductType] = useState<
    "chopping-board" | "knife-handle" | "mug-lid"
  >("chopping-board");
  const [previewImage, setPreviewImage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = Boolean(user?.isAdmin);

  const [showReadyMadeBuilder, setShowReadyMadeBuilder] = useState(false);

  const modeLabel = useMemo(
    () =>
      templateKind === "kst-pre-design"
        ? "KST Pre-Design"
        : templateKind === "kst-ready-made"
          ? "KST Ready-Made"
          : "KST Design",
    [templateKind],
  );

  useEffect(() => {
    if (!isOpen) {
      setTemplateKind("kst-pre-design");
      setName("");
      setDescription("");
      setProductType("chopping-board");
      setPreviewImage("");
      setIsSaving(false);
      setShowReadyMadeBuilder(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  if (showReadyMadeBuilder) {
    return (
      <ReadyMadeTemplateBuilder
        onClose={() => setShowReadyMadeBuilder(false)}
        onSaved={() => {
          onTemplateSaved?.();
          onClose();
        }}
      />
    );
  }

  const handleImageUpload = async (file: File | null) => {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      addToast("Please upload an image file.", "warning");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      addToast("Image size must be 10MB or less.", "warning");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPreviewImage(dataUrl);
    } catch (error) {
      console.error("Failed to load template image:", error);
      addToast("Failed to read image file.", "error");
    }
  };

  const handleSavePreDesignTemplate = async () => {
    if (!isAdmin) {
      addToast("Only admin accounts can add templates.", "error");
      return;
    }

    const resolvedName = name.trim();
    if (!resolvedName) {
      addToast("Template name is required.", "warning");
      return;
    }

    if (!previewImage.trim()) {
      addToast("Please upload a template image.", "warning");
      return;
    }

    setIsSaving(true);
    try {
      await apiService.designTemplates.create({
        name: resolvedName,
        description: description.trim(),
        product_type: productType,
        template_kind: "kst-pre-design",
        preview_url: previewImage.trim(),
        thumbnail_url: previewImage.trim(),
        design_payload: {},
        is_active: false,
      });

      addToast(
        `Saved ${modeLabel} template "${resolvedName}" (admin-only).`,
        "success",
      );
      onTemplateSaved?.();
      onClose();
    } catch (error) {
      console.error("Failed to save pre-design template:", error);
      const backendErrorMessage = (() => {
        if (!error || typeof error !== "object") return null;
        const response = (error as { response?: { data?: unknown } }).response;
        const data = response?.data;
        if (!data || typeof data !== "object") return null;

        if (
          "detail" in (data as Record<string, unknown>) &&
          typeof (data as { detail?: unknown }).detail === "string"
        ) {
          return (data as { detail: string }).detail;
        }

        const entries = Object.entries(data as Record<string, unknown>);
        for (const [, value] of entries) {
          if (typeof value === "string") return value;
          if (Array.isArray(value) && value.length > 0 && typeof value[0] === "string") {
            return value[0];
          }
        }

        return null;
      })();

      addToast(
        backendErrorMessage || "Failed to save template. Please try again.",
        "error",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenTemplateBuilder = () => {
    if (!isAdmin) {
      addToast("Only admin accounts can add templates.", "error");
      return;
    }

    const params = new URLSearchParams();
    params.set("templateMode", "1");
    params.set("templateKind", "kst-design");
    params.set("templateProductType", productType);
    params.set("category", PRODUCT_TYPE_TO_CATEGORY[productType] || "");

    const resolvedName = name.trim();
    if (resolvedName) {
      params.set("templateName", resolvedName);
    }

    onClose();
    navigate(`/design?${params.toString()}`);
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-start justify-between border-b border-border px-6 py-5">
          <div>
            <h2 className="text-xl font-bold text-foreground">Add Template</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Create a reusable template for the Design Your Own templates tab.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Close add template modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid gap-3 md:grid-cols-3">
            <button
              type="button"
              onClick={() => setTemplateKind("kst-pre-design")}
              className={[
                "rounded-xl border px-4 py-4 text-left transition-all",
                templateKind === "kst-pre-design"
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                  : "border-border bg-background text-foreground hover:border-zinc-400",
              ].join(" ")}
            >
              <div className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                <p className="text-sm font-semibold">Upload Image</p>
              </div>
              <p className="mt-1 text-xs opacity-80">
                Non-editable. Customers can preview this template only.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTemplateKind("kst-design")}
              className={[
                "rounded-xl border px-4 py-4 text-left transition-all",
                templateKind === "kst-design"
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                  : "border-border bg-background text-foreground hover:border-zinc-400",
              ].join(" ")}
            >
              <div className="flex items-center gap-2">
                <PenLine className="h-4 w-4" />
                <p className="text-sm font-semibold">Create Template</p>
              </div>
              <p className="mt-1 text-xs opacity-80">
                Editable. Build in Design Your Own and save for all users.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTemplateKind("kst-ready-made")}
              className={[
                "rounded-xl border px-4 py-4 text-left transition-all",
                templateKind === "kst-ready-made"
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                  : "border-border bg-background text-foreground hover:border-zinc-400",
              ].join(" ")}
            >
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4" />
                <p className="text-sm font-semibold">Ready-Made Design</p>
              </div>
              <p className="mt-1 text-xs opacity-80">
                Upload artwork + define editable text zones for customers.
              </p>
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium text-foreground">Template Name</span>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. KST Wedding Collection"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>

            <label className="space-y-1 text-sm">
              <span className="font-medium text-foreground">Product Type</span>
              <select
                value={productType}
                onChange={(event) =>
                  setProductType(
                    event.target.value as
                      | "chopping-board"
                      | "knife-handle"
                      | "mug-lid",
                  )
                }
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {PRODUCT_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-foreground">Description</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              placeholder="Optional internal note for this template"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </label>

          {templateKind === "kst-pre-design" && (
            <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-sm font-semibold text-foreground">
                Upload Preview Image
              </p>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="w-full rounded-lg border border-dashed border-input bg-background px-4 py-5 text-center text-sm text-muted-foreground transition hover:border-primary hover:text-foreground"
              >
                {previewImage ? "Change uploaded image" : "Click to upload image"}
              </button>
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.target.files?.[0] || null;
                  void handleImageUpload(file);
                }}
                className="hidden"
              />

              {previewImage ? (
                <div className="rounded-lg border border-border bg-background p-2">
                  <img
                    src={previewImage}
                    alt="Template preview"
                    className="max-h-48 w-full rounded object-contain"
                  />
                </div>
              ) : (
                <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-input bg-background text-muted-foreground">
                  <ImageIcon className="mr-2 h-4 w-4" />
                  <span className="text-sm">No image selected</span>
                </div>
              )}
            </div>
          )}

          {templateKind === "kst-design" && (
            <div className="rounded-xl border border-border bg-muted/20 p-4 text-sm">
              <p className="font-semibold text-foreground">Template Builder</p>
              <p className="mt-1 text-muted-foreground">
                This opens Design Your Own page in template mode. After building,
                click Save Template to publish it for all users.
              </p>
            </div>
          )}

          {templateKind === "kst-ready-made" && (
            <div className="rounded-xl border border-border bg-muted/20 p-4 text-sm">
              <p className="font-semibold text-foreground">Ready-Made Design Builder</p>
              <p className="mt-1 text-muted-foreground">
                Opens a visual editor where you upload artwork and position
                editable text zones that customers can customize.
              </p>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-border px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            Cancel
          </button>

          {templateKind === "kst-pre-design" && (
            <button
              type="button"
              onClick={() => void handleSavePreDesignTemplate()}
              disabled={isSaving}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
            >
              {isSaving ? "Saving..." : "Save KST Pre-Design"}
            </button>
          )}

          {templateKind === "kst-design" && (
            <button
              type="button"
              onClick={handleOpenTemplateBuilder}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
            >
              Open Design Your Own
            </button>
          )}

          {templateKind === "kst-ready-made" && (
            <button
              type="button"
              onClick={() => setShowReadyMadeBuilder(true)}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
            >
              Open Ready-Made Builder
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default AddTemplateModal;
