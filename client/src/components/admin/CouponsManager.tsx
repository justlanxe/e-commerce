import { useEffect, useState } from "react";
import { Loader2, Plus, Ticket, Trash2, X } from "lucide-react";
import { Button } from "../ui/button";
import { apiService } from "../../services/api";
import type { Coupon, CouponDiscountType, CouponInput } from "../../services/api";
import { useToast } from "../../context/ToastContext";

interface CouponForm {
  code: string;
  description: string;
  discount_type: CouponDiscountType;
  value: string;
  min_order_amount: string;
  max_discount_amount: string;
  max_uses: string;
  max_uses_per_customer: string;
  starts_at: string;
  expires_at: string;
  is_active: boolean;
  show_on_products: boolean;
}

const createEmptyForm = (): CouponForm => ({
  code: "",
  description: "",
  discount_type: "percentage",
  value: "",
  min_order_amount: "0",
  max_discount_amount: "",
  max_uses: "",
  max_uses_per_customer: "1",
  starts_at: "",
  expires_at: "",
  is_active: true,
  show_on_products: false,
});

const toLocalInputValue = (iso: string | null): string => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const toIsoOrNull = (local: string): string | null => {
  if (!local) return null;
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const formFromCoupon = (coupon: Coupon): CouponForm => ({
  code: coupon.code,
  description: coupon.description,
  discount_type: coupon.discount_type,
  value: String(coupon.value),
  min_order_amount: String(coupon.min_order_amount),
  max_discount_amount: coupon.max_discount_amount != null ? String(coupon.max_discount_amount) : "",
  max_uses: coupon.max_uses != null ? String(coupon.max_uses) : "",
  max_uses_per_customer:
    coupon.max_uses_per_customer != null ? String(coupon.max_uses_per_customer) : "",
  starts_at: toLocalInputValue(coupon.starts_at),
  expires_at: toLocalInputValue(coupon.expires_at),
  is_active: coupon.is_active,
  show_on_products: coupon.show_on_products,
});

const inputClass =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none";
const labelClass = "block text-xs font-medium text-muted-foreground mb-1.5";

const formatDiscount = (coupon: Coupon) =>
  coupon.discount_type === "percentage" ? `${coupon.value}% off` : `₱${coupon.value.toFixed(2)} off`;

function StatusBadge({ coupon }: { coupon: Coupon }) {
  if (!coupon.is_active) {
    return (
      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
        Off
      </span>
    );
  }
  if (coupon.is_expired) {
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
        Expired
      </span>
    );
  }
  if (coupon.remaining_uses === 0) {
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
        Used up
      </span>
    );
  }
  return (
    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/40 dark:text-green-300">
      Live
    </span>
  );
}

export default function CouponsManager() {
  const { addToast } = useToast();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [form, setForm] = useState<CouponForm>(createEmptyForm());
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = async () => {
    try {
      setCoupons(await apiService.admin.coupons.list());
    } catch {
      addToast("Failed to load coupons", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  const updateForm = <K extends keyof CouponForm>(key: K, value: CouponForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const cancelEdit = () => {
    setEditingId(null);
    setForm(createEmptyForm());
  };

  const optionalNumber = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const buildPayload = (): CouponInput => ({
    code: form.code.trim().toUpperCase(),
    description: form.description.trim(),
    discount_type: form.discount_type,
    value: Number(form.value) || 0,
    min_order_amount: Number(form.min_order_amount) || 0,
    max_discount_amount: optionalNumber(form.max_discount_amount),
    max_uses: optionalNumber(form.max_uses),
    max_uses_per_customer: optionalNumber(form.max_uses_per_customer),
    starts_at: toIsoOrNull(form.starts_at),
    expires_at: toIsoOrNull(form.expires_at),
    is_active: form.is_active,
    show_on_products: form.show_on_products,
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editingId === "new") {
        await apiService.admin.coupons.create(buildPayload());
        addToast("Coupon created", "success");
      } else if (typeof editingId === "number") {
        await apiService.admin.coupons.update(editingId, buildPayload());
        addToast("Coupon updated", "success");
      }
      await load();
      cancelEdit();
    } catch (error: unknown) {
      const data = (error as { response?: { data?: unknown } })?.response?.data;
      const firstError =
        data && typeof data === "object"
          ? Object.values(data)
              .flat()
              .find((value): value is string => typeof value === "string")
          : null;
      addToast(firstError || "Failed to save coupon", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (coupon: Coupon) => {
    if (!confirm(`Delete coupon "${coupon.code}"? This cannot be undone.`)) return;
    setDeletingId(coupon.id);
    try {
      await apiService.admin.coupons.remove(coupon.id);
      setCoupons((prev) => prev.filter((item) => item.id !== coupon.id));
      if (editingId === coupon.id) cancelEdit();
      addToast("Coupon deleted", "success");
    } catch {
      addToast("Failed to delete coupon", "error");
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-teal-200 bg-teal-50 p-4 dark:border-teal-800 dark:bg-teal-900/20">
        <p className="text-sm text-teal-900 dark:text-teal-100">
          Codes customers enter at checkout. The discount is calculated and enforced on the
          server, so these are live the moment you save them.
        </p>
      </div>

      {coupons.length === 0 && editingId === null && (
        <div className="rounded-xl border border-dashed border-input px-6 py-10 text-center">
          <Ticket className="mx-auto mb-3 size-10 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No coupons yet</p>
        </div>
      )}

      {coupons.map((coupon) => (
        <div
          key={coupon.id}
          className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-4"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-dashed border-input px-2 py-0.5 font-mono text-sm font-bold text-foreground">
                {coupon.code}
              </span>
              <StatusBadge coupon={coupon} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatDiscount(coupon)}
              {coupon.min_order_amount > 0 && ` · min ₱${coupon.min_order_amount.toFixed(2)}`}
              {` · used ${coupon.used_count}`}
              {coupon.max_uses != null && `/${coupon.max_uses}`}
              {coupon.expires_at && ` · expires ${new Date(coupon.expires_at).toLocaleDateString()}`}
              {coupon.show_on_products && " · shown on products"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setForm(formFromCoupon(coupon));
                setEditingId(coupon.id);
              }}
            >
              Edit
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => void handleDelete(coupon)}
              disabled={deletingId === coupon.id}
            >
              {deletingId === coupon.id ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
            </Button>
          </div>
        </div>
      ))}

      {editingId === null ? (
        <Button
          type="button"
          onClick={() => {
            setForm(createEmptyForm());
            setEditingId("new");
          }}
        >
          <Plus className="size-4" />
          New coupon
        </Button>
      ) : (
        <div className="space-y-4 rounded-xl border border-border bg-muted/30 p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-foreground">
              {editingId === "new" ? "New coupon" : "Edit coupon"}
            </h3>
            <Button type="button" variant="ghost" size="sm" onClick={cancelEdit}>
              <X className="size-4" />
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="coupon-code">
                Code *
              </label>
              <input
                id="coupon-code"
                className={`${inputClass} font-mono uppercase`}
                value={form.code}
                onChange={(e) => updateForm("code", e.target.value.toUpperCase())}
                placeholder="SAVE20"
                maxLength={40}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="coupon-description">
                Description
              </label>
              <input
                id="coupon-description"
                className={inputClass}
                value={form.description}
                onChange={(e) => updateForm("description", e.target.value)}
                placeholder="20% off for the mid-year sale"
                maxLength={200}
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className={labelClass} htmlFor="coupon-type">
                Discount type *
              </label>
              <select
                id="coupon-type"
                className={inputClass}
                value={form.discount_type}
                onChange={(e) => updateForm("discount_type", e.target.value as CouponDiscountType)}
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed amount (₱)</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="coupon-value">
                Value *
              </label>
              <input
                id="coupon-value"
                type="number"
                min="0"
                step={form.discount_type === "percentage" ? "1" : "0.01"}
                className={inputClass}
                value={form.value}
                onChange={(e) => updateForm("value", e.target.value)}
                placeholder={form.discount_type === "percentage" ? "20" : "100.00"}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="coupon-min">
                Min. order (₱)
              </label>
              <input
                id="coupon-min"
                type="number"
                min="0"
                step="0.01"
                className={inputClass}
                value={form.min_order_amount}
                onChange={(e) => updateForm("min_order_amount", e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {form.discount_type === "percentage" && (
              <div>
                <label className={labelClass} htmlFor="coupon-cap">
                  Max discount (₱)
                </label>
                <input
                  id="coupon-cap"
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputClass}
                  value={form.max_discount_amount}
                  onChange={(e) => updateForm("max_discount_amount", e.target.value)}
                  placeholder="No cap"
                />
              </div>
            )}
            <div>
              <label className={labelClass} htmlFor="coupon-max-uses">
                Total uses
              </label>
              <input
                id="coupon-max-uses"
                type="number"
                min="0"
                className={inputClass}
                value={form.max_uses}
                onChange={(e) => updateForm("max_uses", e.target.value)}
                placeholder="Unlimited"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="coupon-per-customer">
                Uses per customer
              </label>
              <input
                id="coupon-per-customer"
                type="number"
                min="0"
                className={inputClass}
                value={form.max_uses_per_customer}
                onChange={(e) => updateForm("max_uses_per_customer", e.target.value)}
                placeholder="Unlimited"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="coupon-starts">
                Starts (optional)
              </label>
              <input
                id="coupon-starts"
                type="datetime-local"
                className={inputClass}
                value={form.starts_at}
                onChange={(e) => updateForm("starts_at", e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="coupon-expires">
                Expires (optional)
              </label>
              <input
                id="coupon-expires"
                type="datetime-local"
                className={inputClass}
                value={form.expires_at}
                onChange={(e) => updateForm("expires_at", e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => updateForm("is_active", e.target.checked)}
                className="size-4 rounded border-input"
              />
              Active
            </label>

            <label className="flex items-start gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={form.show_on_products}
                onChange={(e) => updateForm("show_on_products", e.target.checked)}
                className="mt-0.5 size-4 rounded border-input"
              />
              <span>
                Show an &ldquo;after voucher&rdquo; price on product cards
                <span className="block text-xs text-muted-foreground">
                  Advertises the discounted price across the storefront. Only shown on
                  products a shopper could actually buy at that price on its own
                  {form.min_order_amount && Number(form.min_order_amount) > 0
                    ? ` (items priced ₱${Number(form.min_order_amount).toFixed(2)} or more, given the minimum order).`
                    : "."}
                </span>
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="ghost" onClick={cancelEdit} disabled={saving}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleSave()} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {editingId === "new" ? "Create coupon" : "Save changes"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
