import { useState, useRef } from "react";
import { X, Upload, Image as ImageIcon, Loader2 } from "lucide-react";
import type { Design, DesignFormData } from "../../types/admin";

interface DesignModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (designData: DesignFormData) => void;
  design?: Design;
  mode: "add" | "edit" | "view";
}

const defaultFormData: DesignFormData = {
  name: "",
  description: "",
  image: "",
  status: "active",
};

export function DesignModal({
  isOpen,
  onClose,
  onSave,
  design,
  mode,
}: DesignModalProps) {
  const [formData, setFormData] = useState<DesignFormData>(defaultFormData);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [prevSyncKey, setPrevSyncKey] = useState("");

  const isReadOnly = mode === "view";

  // Sync form data from props when modal opens or design/mode changes
  const syncKey = isOpen ? `${design?.name ?? ""}|${mode}` : "";
  if (syncKey && syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    if (design && (mode === "edit" || mode === "view")) {
      setFormData({
        name: design.name,
        description: design.description,
        image: design.image,
        status: design.status,
      });
      setImagePreview(design.image || null);
    } else if (mode === "add") {
      setFormData(defaultFormData);
      setImagePreview(null);
    }
  }
  if (!isOpen && prevSyncKey) {
    setPrevSyncKey("");
  }

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === "view") return;

    if (!formData.name.trim()) {
      setError("Design name is required");
      return;
    }

    setSaving(true);
    try {
      await onSave(formData);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message :
        (err as Record<string, unknown>)?.message ? String((err as Record<string, unknown>).message) :
        "Failed to save design";
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        setImagePreview(result);
        setFormData((prev) => ({ ...prev, image: result }));
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-3xl max-h-[95vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between p-8 border-b border-border bg-gradient-to-r from-primary/5 to-transparent">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-foreground">
              {mode === "add" && "Add New Design"}
              {mode === "edit" && "Edit Design"}
              {mode === "view" && "Design Details"}
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {mode === "add" &&
                "Create a universal pre-made design template for your products"}
              {mode === "edit" && "Update design template information"}
              {mode === "view" && "Review design template details"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-3 hover:bg-muted/80 rounded-xl transition-all duration-200 hover:scale-105 text-muted-foreground hover:text-foreground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-destructive text-sm">
              {error}
            </div>
          ) : null}
          {/* Design Name */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Design Name *
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, name: e.target.value }))
              }
              placeholder="e.g. Floral Pattern, Corporate Logo Template"
              className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              required
              readOnly={isReadOnly}
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Description
            </label>
            <textarea
              value={formData.description}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              rows={3}
              placeholder="Describe this design template..."
              className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              readOnly={isReadOnly}
            />
          </div>

          {/* Status */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Status *
            </label>
            <select
              value={formData.status}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  status: e.target.value as "active" | "inactive",
                }))
              }
              className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
              disabled={isReadOnly}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {/* Design Image Upload */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-2">
              Design Image *
            </label>
            {!isReadOnly ? (
              <div className="space-y-3">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-input rounded-xl p-6 text-center cursor-pointer hover:border-primary/50 hover:bg-muted/30 transition-all duration-200"
                >
                  {imagePreview ? (
                    <div className="space-y-3">
                      <img
                        src={imagePreview}
                        alt="Design preview"
                        className="max-h-48 mx-auto rounded-lg object-contain"
                      />
                      <p className="text-sm text-muted-foreground">
                        Click to change image
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Upload className="w-10 h-10 mx-auto text-muted-foreground" />
                      <p className="text-sm font-medium text-foreground">
                        Click to upload design image
                      </p>
                      <p className="text-xs text-muted-foreground">
                        PNG, JPG, SVG up to 10MB
                      </p>
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    Or enter image URL:
                  </span>
                </div>
                <input
                  type="text"
                  value={formData.image}
                  onChange={(e) => {
                    setFormData((prev) => ({ ...prev, image: e.target.value }));
                    setImagePreview(e.target.value || null);
                  }}
                  placeholder="https://example.com/design.png"
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring text-sm"
                />
              </div>
            ) : (
              <div className="border border-border rounded-xl p-4">
                {formData.image ? (
                  <img
                    src={formData.image}
                    alt={formData.name}
                    className="max-h-48 mx-auto rounded-lg object-contain"
                  />
                ) : (
                  <div className="flex items-center justify-center h-32 text-muted-foreground">
                    <ImageIcon className="w-8 h-8 mr-2" />
                    <span>No image available</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* View Mode Details */}
          {mode === "view" && design && (
            <div className="space-y-4 border-t border-border pt-4">
              <h3 className="text-lg font-semibold text-foreground">
                Additional Info
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Created
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    {new Date(design.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Last Updated
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    {new Date(design.updatedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-foreground border border-input rounded-lg hover:bg-muted transition-colors"
            >
              {mode === "view" ? "Close" : "Cancel"}
            </button>
            {mode !== "view" && (
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 inline-flex items-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === "add" ? "Add Design" : "Save Changes"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
