import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "../ui/button";
import { apiService } from "../../services/api";
import type {
  AdminPromotion,
  Category as ApiCategory,
  Coupon,
  DiscountCodeStatus,
  PromotionInput,
  PromotionKind,
  PromotionPlacement,
  PromotionStyle,
} from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { PROMOTION_STYLE_OPTIONS, getPromotionColors } from "../../lib/promotionStyles";
import { NumberInput } from "../ui/number-input";

interface PromotionsManagerProps {
  categories: ApiCategory[];
}

interface PromotionForm {
  name: string;
  kind: PromotionKind;
  message: string;
  subtitle: string;
  discount_code: string;
  cta_label: string;
  cta_url: string;
  image_url: string;
  style: PromotionStyle;
  background_color: string;
  text_color: string;
  placement: PromotionPlacement;
  category_slugs: string[];
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  dismissible: boolean;
  priority: number;
}

const createEmptyForm = (): PromotionForm => ({
  name: "",
  kind: "announcement",
  message: "",
  subtitle: "",
  discount_code: "",
  cta_label: "",
  cta_url: "",
  image_url: "",
  style: "sale",
  background_color: "#7f1d1d",
  text_color: "#ffffff",
  placement: "global",
  category_slugs: [],
  starts_at: "",
  ends_at: "",
  is_active: true,
  dismissible: true,
  priority: 0,
});

/** ISO timestamp -> value for <input type="datetime-local"> (local time). */
const toLocalInputValue = (iso: string | null): string => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const toIsoOrNull = (localValue: string): string | null => {
  if (!localValue) return null;
  const date = new Date(localValue);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const formFromPromotion = (promotion: AdminPromotion): PromotionForm => ({
  name: promotion.name,
  kind: promotion.kind,
  message: promotion.message,
  subtitle: promotion.subtitle,
  discount_code: promotion.discount_code,
  cta_label: promotion.cta_label,
  cta_url: promotion.cta_url,
  image_url: promotion.image_url,
  style: promotion.style,
  background_color: promotion.background_color || "#7f1d1d",
  text_color: promotion.text_color || "#ffffff",
  placement: promotion.placement,
  category_slugs: promotion.category_slugs,
  starts_at: toLocalInputValue(promotion.starts_at),
  ends_at: toLocalInputValue(promotion.ends_at),
  is_active: promotion.is_active,
  dismissible: promotion.dismissible,
  priority: promotion.priority,
});

const PLACEMENT_LABELS: Record<PromotionPlacement, string> = {
  global: "Every page",
  home: "Home page",
  category: "Category pages",
};

const KIND_LABELS: Record<PromotionKind, string> = {
  announcement: "Announcement bar",
  banner: "Image banner",
};

const formatCouponValue = (coupon: Coupon) =>
  coupon.discount_type === "percentage"
    ? `${coupon.value}% off`
    : `₱${coupon.value.toFixed(2)} off`;

/** Why a promo's advertised code will not work for a customer. */
const DISCOUNT_CODE_WARNINGS: Partial<Record<DiscountCodeStatus, string>> = {
  missing: "This coupon no longer exists — customers will get an error at checkout.",
  inactive: "This coupon is switched off — customers will get an error at checkout.",
  expired: "This coupon has expired — customers will get an error at checkout.",
  used_up: "This coupon has reached its usage limit.",
};

const inputClass =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none";
const labelClass = "block text-xs font-medium text-muted-foreground mb-1.5";

/** Status pill reflecting whether the promo is actually visible right now. */
function StatusBadge({ promotion }: { promotion: AdminPromotion }) {
  if (!promotion.is_active) {
    return (
      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
        Off
      </span>
    );
  }
  if (promotion.is_live) {
    return (
      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/40 dark:text-green-300">
        Live
      </span>
    );
  }
  const startsInFuture = promotion.starts_at && new Date(promotion.starts_at) > new Date();
  return (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
      {startsInFuture ? "Scheduled" : "Expired"}
    </span>
  );
}

/** What a shopper will actually see, rendered from the same colour helper. */
function PromotionPreview({ form }: { form: PromotionForm }) {
  const colors = getPromotionColors(form);

  if (form.kind === "banner") {
    return (
      <div
        className="relative h-28 w-full overflow-hidden rounded-lg border border-border"
        style={form.image_url ? undefined : { backgroundColor: colors.background }}
      >
        {form.image_url && (
          <img src={form.image_url} alt="" className="h-full w-full object-cover" />
        )}
        {(form.message || form.subtitle || form.cta_label) && (
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center gap-1 px-4 text-center ${
              form.image_url ? "bg-black/35" : ""
            }`}
            style={{ color: form.image_url ? "#ffffff" : colors.text }}
          >
            {form.message && <p className="text-lg font-bold">{form.message}</p>}
            {form.subtitle && <p className="text-xs opacity-90">{form.subtitle}</p>}
            {form.cta_label && (
              <span className="mt-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-gray-900">
                {form.cta_label}
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="flex flex-wrap items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm"
      style={{ backgroundColor: colors.background, color: colors.text }}
    >
      <span className="font-medium">{form.message || "Your announcement text"}</span>
      {form.discount_code && (
        <span
          className="rounded-full border border-dashed px-2 py-0.5 text-xs font-bold tracking-wider"
          style={{ borderColor: colors.text }}
        >
          {form.discount_code}
        </span>
      )}
      {form.cta_label && (
        <span className="font-semibold underline underline-offset-2">{form.cta_label}</span>
      )}
      {form.dismissible && <X className="size-4 opacity-70" aria-hidden="true" />}
    </div>
  );
}

export default function PromotionsManager({ categories }: PromotionsManagerProps) {
  const { addToast } = useToast();
  const [promotions, setPromotions] = useState<AdminPromotion[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<PromotionForm>(createEmptyForm());
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const loadPromotions = async () => {
    try {
      // Coupons load with the promotions so the code picker only ever offers
      // codes that actually exist.
      const [promotionList, couponList] = await Promise.all([
        apiService.admin.promotions.list(),
        apiService.admin.coupons.list().catch(() => [] as Coupon[]),
      ]);
      setPromotions(promotionList);
      setCoupons(couponList);
    } catch {
      addToast("Failed to load promotions", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPromotions();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  const updateForm = <K extends keyof PromotionForm>(key: K, value: PromotionForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const startCreate = () => {
    setForm(createEmptyForm());
    setEditingId("new");
  };

  const startEdit = (promotion: AdminPromotion) => {
    setForm(formFromPromotion(promotion));
    setEditingId(promotion.id);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(createEmptyForm());
  };

  const buildPayload = (): PromotionInput => ({
    name: form.name.trim() || form.message.trim().slice(0, 60) || "Untitled promotion",
    kind: form.kind,
    message: form.message.trim(),
    subtitle: form.kind === "banner" ? form.subtitle.trim() : "",
    discount_code: form.discount_code.trim(),
    cta_label: form.cta_label.trim(),
    cta_url: form.cta_url.trim(),
    image_url: form.kind === "banner" ? form.image_url.trim() : "",
    style: form.style,
    background_color: form.style === "custom" ? form.background_color : "",
    text_color: form.style === "custom" ? form.text_color : "",
    placement: form.placement,
    category_slugs: form.placement === "category" ? form.category_slugs : [],
    starts_at: toIsoOrNull(form.starts_at),
    ends_at: toIsoOrNull(form.ends_at),
    is_active: form.is_active,
    dismissible: form.dismissible,
    priority: Number(form.priority) || 0,
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = buildPayload();
      if (editingId === "new") {
        await apiService.admin.promotions.create(payload);
        addToast("Promotion created", "success");
      } else if (typeof editingId === "number") {
        await apiService.admin.promotions.update(editingId, payload);
        addToast("Promotion updated", "success");
      }
      await loadPromotions();
      cancelEdit();
    } catch (error: unknown) {
      // Surface the server's field-level validation message rather than a
      // generic failure — the rules live in the model.
      const data = (error as { response?: { data?: unknown } })?.response?.data;
      const firstError =
        data && typeof data === "object"
          ? Object.values(data)
              .flat()
              .find((value): value is string => typeof value === "string")
          : null;
      addToast(firstError || "Failed to save promotion", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (promotion: AdminPromotion) => {
    if (!confirm(`Delete "${promotion.name}"? This cannot be undone.`)) return;
    setDeletingId(promotion.id);
    try {
      await apiService.admin.promotions.remove(promotion.id);
      setPromotions((prev) => prev.filter((item) => item.id !== promotion.id));
      if (editingId === promotion.id) cancelEdit();
      addToast("Promotion deleted", "success");
    } catch {
      addToast("Failed to delete promotion", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleActive = async (promotion: AdminPromotion) => {
    try {
      const updated = await apiService.admin.promotions.update(promotion.id, {
        is_active: !promotion.is_active,
      });
      setPromotions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch {
      addToast("Failed to update promotion", "error");
    }
  };

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await apiService.admin.promotions.uploadImage(file);
      updateForm("image_url", url);
      addToast("Image uploaded", "success");
    } catch {
      addToast("Failed to upload image", "error");
    } finally {
      setUploading(false);
    }
  };

  const toggleCategorySlug = (slug: string) =>
    setForm((prev) => ({
      ...prev,
      category_slugs: prev.category_slugs.includes(slug)
        ? prev.category_slugs.filter((item) => item !== slug)
        : [...prev.category_slugs, slug],
    }));

  const sortedPromotions = useMemo(
    () => [...promotions].sort((a, b) => b.priority - a.priority),
    [promotions],
  );

  // Derived from the coupon list rather than the saved status, so the warning
  // updates as soon as a different code is picked.
  const couponWarning = useMemo(() => {
    if (!form.discount_code) return null;
    const coupon = coupons.find((item) => item.code === form.discount_code);
    if (!coupon) return DISCOUNT_CODE_WARNINGS.missing;
    if (!coupon.is_active) return DISCOUNT_CODE_WARNINGS.inactive;
    if (coupon.is_expired) return DISCOUNT_CODE_WARNINGS.expired;
    if (coupon.remaining_uses === 0) return DISCOUNT_CODE_WARNINGS.used_up;
    return null;
  }, [form.discount_code, coupons]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {sortedPromotions.length === 0 && editingId === null && (
        <div className="rounded-xl border border-dashed border-input px-6 py-10 text-center">
          <Megaphone className="mx-auto mb-3 size-10 text-muted-foreground" />
          <p className="mb-1 text-sm font-medium text-foreground">No promotions yet</p>
          <p className="text-xs text-muted-foreground">
            Storefront pages show no promo area at all until you add one.
          </p>
        </div>
      )}

      {sortedPromotions.length > 0 && (
        <div className="space-y-3">
          {sortedPromotions.map((promotion) => (
            <div
              key={promotion.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-4"
            >
              <div className="text-muted-foreground">
                {promotion.kind === "banner" ? (
                  <ImageIcon className="size-5" />
                ) : (
                  <Megaphone className="size-5" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-medium text-foreground">{promotion.name}</p>
                  <StatusBadge promotion={promotion} />
                  {promotion.discount_code && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                        promotion.discount_code_status === "live"
                          ? "bg-muted text-muted-foreground"
                          : "bg-destructive/10 text-destructive"
                      }`}
                      title={
                        DISCOUNT_CODE_WARNINGS[promotion.discount_code_status] ??
                        "This coupon is usable."
                      }
                    >
                      {promotion.discount_code_status !== "live" && (
                        <AlertTriangle className="size-3" aria-hidden="true" />
                      )}
                      {promotion.discount_code}
                    </span>
                  )}
                </div>
                <p className="truncate text-sm text-muted-foreground">
                  {promotion.message || "(image only)"}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {KIND_LABELS[promotion.kind]} · {PLACEMENT_LABELS[promotion.placement]}
                  {promotion.category_slugs.length > 0 &&
                    ` (${promotion.category_slugs.join(", ")})`}
                  {promotion.ends_at &&
                    ` · ends ${new Date(promotion.ends_at).toLocaleDateString()}`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleToggleActive(promotion)}
                >
                  {promotion.is_active ? "Turn off" : "Turn on"}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => startEdit(promotion)}>
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => void handleDelete(promotion)}
                  disabled={deletingId === promotion.id}
                >
                  {deletingId === promotion.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Trash2 className="size-4" />
                  )}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editingId === null ? (
        <Button type="button" onClick={startCreate}>
          <Plus className="size-4" />
          New promotion
        </Button>
      ) : (
        <div className="space-y-5 rounded-xl border border-border bg-muted/30 p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-foreground">
              {editingId === "new" ? "New promotion" : "Edit promotion"}
            </h3>
            <Button type="button" variant="ghost" size="sm" onClick={cancelEdit}>
              <X className="size-4" />
            </Button>
          </div>

          <div>
            <span className={labelClass}>Preview</span>
            <PromotionPreview form={form} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="promo-name">
                Internal name
              </label>
              <input
                id="promo-name"
                className={inputClass}
                value={form.name}
                onChange={(e) => updateForm("name", e.target.value)}
                placeholder="Holiday sale 2026"
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="promo-kind">
                Type
              </label>
              <select
                id="promo-kind"
                className={inputClass}
                value={form.kind}
                onChange={(e) => updateForm("kind", e.target.value as PromotionKind)}
              >
                <option value="announcement">Announcement bar (slim, under header)</option>
                <option value="banner">Image banner (full width)</option>
              </select>
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="promo-message">
              Message
            </label>
            <input
              id="promo-message"
              className={inputClass}
              value={form.message}
              onChange={(e) => updateForm("message", e.target.value)}
              placeholder="Free shipping on orders over PHP 2,000"
              maxLength={300}
            />
          </div>

          {form.kind === "banner" && (
            <>
              <div>
                <label className={labelClass} htmlFor="promo-subtitle">
                  Subtitle
                </label>
                <input
                  id="promo-subtitle"
                  className={inputClass}
                  value={form.subtitle}
                  onChange={(e) => updateForm("subtitle", e.target.value)}
                  placeholder="Ends Sunday"
                  maxLength={300}
                />
              </div>

              <div>
                <span className={labelClass}>Background image</span>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleImageUpload(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                {form.image_url ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={form.image_url}
                      alt=""
                      className="h-16 w-32 rounded-lg border border-border object-cover"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => updateForm("image_url", "")}
                    >
                      Remove
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={uploading}
                    className="w-full rounded-lg border-2 border-dashed border-input px-4 py-6 text-center transition-all hover:border-primary/50 hover:bg-primary/5"
                  >
                    {uploading ? (
                      <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
                    ) : (
                      <>
                        <Upload className="mx-auto mb-2 size-6 text-muted-foreground" />
                        <p className="text-sm text-foreground">Click to upload</p>
                        <p className="text-xs text-muted-foreground">
                          Wide images work best — the text sits on top, so no need to bake it in.
                        </p>
                      </>
                    )}
                  </button>
                )}
              </div>
            </>
          )}

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className={labelClass} htmlFor="promo-code">
                Discount code
              </label>
              <select
                id="promo-code"
                className={inputClass}
                value={form.discount_code}
                onChange={(e) => updateForm("discount_code", e.target.value)}
              >
                <option value="">No code</option>
                {coupons.map((coupon) => (
                  <option key={coupon.id} value={coupon.code}>
                    {coupon.code} — {formatCouponValue(coupon)}
                  </option>
                ))}
                {/* A promo can outlive its coupon; keep the stored code
                    selectable so editing something else does not silently
                    drop it. */}
                {form.discount_code &&
                  !coupons.some((coupon) => coupon.code === form.discount_code) && (
                    <option value={form.discount_code}>
                      {form.discount_code} (missing)
                    </option>
                  )}
              </select>
              {couponWarning ? (
                <p className="mt-1 flex items-start gap-1 text-xs text-destructive">
                  <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                  {couponWarning}
                </p>
              ) : coupons.length === 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  No coupons yet — create one under Settings → Coupons first.
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">
                  Only real coupons appear here.
                </p>
              )}
            </div>
            <div>
              <label className={labelClass} htmlFor="promo-cta-label">
                Button label
              </label>
              <input
                id="promo-cta-label"
                className={inputClass}
                value={form.cta_label}
                onChange={(e) => updateForm("cta_label", e.target.value)}
                placeholder="Shop now"
                maxLength={60}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="promo-cta-url">
                Button link
              </label>
              <input
                id="promo-cta-url"
                className={inputClass}
                value={form.cta_url}
                onChange={(e) => updateForm("cta_url", e.target.value)}
                placeholder="/category/all"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="promo-style">
                Colour preset
              </label>
              <select
                id="promo-style"
                className={inputClass}
                value={form.style}
                onChange={(e) => updateForm("style", e.target.value as PromotionStyle)}
              >
                {PROMOTION_STYLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            {form.style === "custom" && (
              <div className="flex items-end gap-4">
                <div>
                  <label className={labelClass} htmlFor="promo-bg">
                    Background
                  </label>
                  <input
                    id="promo-bg"
                    type="color"
                    className="h-10 w-16 cursor-pointer rounded border border-input bg-background"
                    value={form.background_color}
                    onChange={(e) => updateForm("background_color", e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="promo-text">
                    Text
                  </label>
                  <input
                    id="promo-text"
                    type="color"
                    className="h-10 w-16 cursor-pointer rounded border border-input bg-background"
                    value={form.text_color}
                    onChange={(e) => updateForm("text_color", e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="promo-placement">
                Show on
              </label>
              <select
                id="promo-placement"
                className={inputClass}
                value={form.placement}
                onChange={(e) => updateForm("placement", e.target.value as PromotionPlacement)}
              >
                <option value="global">Every page</option>
                <option value="home">Home page only</option>
                <option value="category">Category pages</option>
              </select>
            </div>

            <div>
              <label className={labelClass} htmlFor="promo-priority">
                Priority
              </label>
              <NumberInput
                integer
                fallback={0}
                id="promo-priority"
                className={inputClass}
                value={form.priority}
                onValueChange={(v) => updateForm("priority", v)}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Higher wins when several promos qualify.
              </p>
            </div>
          </div>

          {form.placement === "category" && (
            <div>
              <span className={labelClass}>
                Limit to categories (leave empty for all categories)
              </span>
              <div className="flex flex-wrap gap-2">
                {categories.map((category) => {
                  const selected = form.category_slugs.includes(category.slug);
                  return (
                    <button
                      key={category.slug}
                      type="button"
                      onClick={() => toggleCategorySlug(category.slug)}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input text-muted-foreground hover:border-primary/50"
                      }`}
                    >
                      {category.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="promo-starts">
                <Calendar className="mr-1 inline size-3" />
                Starts (optional)
              </label>
              <input
                id="promo-starts"
                type="datetime-local"
                className={inputClass}
                value={form.starts_at}
                onChange={(e) => updateForm("starts_at", e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="promo-ends">
                <Calendar className="mr-1 inline size-3" />
                Ends (optional)
              </label>
              <input
                id="promo-ends"
                type="datetime-local"
                className={inputClass}
                value={form.ends_at}
                onChange={(e) => updateForm("ends_at", e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => updateForm("is_active", e.target.checked)}
                className="size-4 rounded border-input"
              />
              Active
            </label>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={form.dismissible}
                onChange={(e) => updateForm("dismissible", e.target.checked)}
                className="size-4 rounded border-input"
              />
              Shoppers can dismiss it
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={cancelEdit} disabled={saving}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleSave()} disabled={saving || uploading}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {editingId === "new" ? "Create promotion" : "Save changes"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
