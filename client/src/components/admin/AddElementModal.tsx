import { useEffect, useMemo, useState } from "react";
import { Shapes, X } from "lucide-react";
import { apiService } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { useAuth } from "../../context/AuthContext";
import type { DesignElementCategory } from "../../services/api";

interface AddElementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onElementSaved?: () => void;
}

const ELEMENT_CATEGORY_OPTIONS: Array<{ value: DesignElementCategory; label: string }> = [
  { value: "icons", label: "Icons" },
  { value: "badges", label: "Geo Badges" },
  { value: "graphics", label: "Graphics" },
];

const buildIconifySvgUrl = (iconifyIcon: string, colorHex: string): string => {
  const normalized = iconifyIcon.replace(":", "/");
  return `https://api.iconify.design/${normalized}.svg?width=512&height=512&color=${encodeURIComponent(colorHex)}`;
};

export function AddElementModal({
  isOpen,
  onClose,
  onElementSaved,
}: AddElementModalProps) {
  const { addToast } = useToast();
  const { user } = useAuth();

  const [name, setName] = useState("");
  const [category, setCategory] = useState<DesignElementCategory>("icons");
  const [iconifyIcon, setIconifyIcon] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const isAdmin = Boolean(user?.isAdmin);

  const previewUrl = useMemo(() => {
    const trimmed = iconifyIcon.trim();
    if (!trimmed) return "";
    return buildIconifySvgUrl(trimmed, "#d4d4d8");
  }, [iconifyIcon]);

  useEffect(() => {
    if (!isOpen) {
      setName("");
      setCategory("icons");
      setIconifyIcon("");
      setIsSaving(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = async () => {
    if (!isAdmin) {
      addToast("Only admin accounts can add elements.", "error");
      return;
    }

    const resolvedName = name.trim();
    if (!resolvedName) {
      addToast("Element name is required.", "warning");
      return;
    }

    const resolvedIcon = iconifyIcon.trim();
    if (!resolvedIcon) {
      addToast("Iconify icon is required (e.g., mdi:heart).", "warning");
      return;
    }

    setIsSaving(true);
    try {
      await apiService.designElements.create({
        name: resolvedName,
        category,
        iconify_icon: resolvedIcon,
        is_active: true,
      });

      addToast(`Saved element "${resolvedName}".`, "success");
      onElementSaved?.();
      onClose();
    } catch (error) {
      console.error("Failed to save element:", error);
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

      addToast(backendErrorMessage || "Failed to save element. Please try again.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-start justify-between border-b border-border px-6 py-5">
          <div>
            <h2 className="text-xl font-bold text-foreground">Add Element</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Add a new icon element to the Design Your Own element library.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Close add element modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium text-foreground">Element Name</span>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Heart Outline"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-foreground">Category</span>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as DesignElementCategory)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {ELEMENT_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="space-y-1 text-sm">
            <span className="font-medium text-foreground">Iconify Icon</span>
            <input
              type="text"
              value={iconifyIcon}
              onChange={(event) => setIconifyIcon(event.target.value)}
              placeholder="mdi:heart"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary"
            />
            <span className="text-xs text-muted-foreground">
              Use any Iconify icon name (e.g., mdi:heart, ic:round-star).
            </span>
          </label>

          <div className="rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-border bg-background">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Element preview"
                    className="h-9 w-9 object-contain"
                  />
                ) : (
                  <Shapes className="h-6 w-6 text-muted-foreground" />
                )}
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Preview</p>
                <p className="text-xs text-muted-foreground">
                  {previewUrl ? "Iconify preview loaded." : "Enter an icon to preview."}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isSaving}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
          >
            {isSaving ? "Saving..." : "Save Element"}
          </button>
        </div>
      </div>
    </div>
  );
}
