import { useEffect, useState } from "react";
import { Check, Loader2, Tag, X } from "lucide-react";
import { apiService } from "../services/api";
import type { CouponPreview, VoucherOption } from "../services/api";

interface VoucherPickerProps {
  cartItemIds: number[];
  applied: CouponPreview | null;
  onApplied: (preview: CouponPreview | null) => void;
  disabled?: boolean;
}

const formatPrice = (value: number) => `₱${Number(value || 0).toFixed(2)}`;

const describeVoucher = (voucher: VoucherOption) =>
  voucher.discount_type === "percentage"
    ? `${Number(voucher.value)}% off`
    : `${formatPrice(voucher.value)} off`;

/**
 * Applied-voucher row with a "Change" affordance, plus the panel it opens.
 *
 * The best voucher is already applied by the server; this exists so the
 * shopper can swap to another one, enter a private code, or opt out — without
 * having to know any code by heart.
 */
const VoucherPicker = ({
  cartItemIds,
  applied,
  onApplied,
  disabled = false,
}: VoucherPickerProps) => {
  const [open, setOpen] = useState(false);
  const [vouchers, setVouchers] = useState<VoucherOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [applyingCode, setApplyingCode] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    apiService
      .getAvailableVouchers(cartItemIds)
      .then((rows) => {
        if (!cancelled) setVouchers(rows);
      })
      .catch(() => {
        if (!cancelled) setVouchers([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch on open, keyed by the item list
  }, [open, cartItemIds.join(",")]);

  const applyCode = async (code: string) => {
    setApplyingCode(code);
    setError(null);
    try {
      const preview = await apiService.previewCoupon(code, cartItemIds);
      onApplied(preview);
      setManualCode("");
      setOpen(false);
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { error?: string } } })?.response?.data;
      setError(data?.error || "That voucher could not be applied.");
    } finally {
      setApplyingCode(null);
    }
  };

  const summaryRow = (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <Tag className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        {applied ? (
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {applied.code}
              <span className="ml-1.5 font-normal text-green-600 dark:text-green-400">
                −{formatPrice(applied.discount_amount)}
              </span>
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {applied.autoApplied ? "Best voucher, applied for you" : applied.description || "Applied"}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No voucher applied</p>
        )}
      </div>

      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="shrink-0 text-sm font-semibold text-primary underline-offset-2 hover:underline disabled:opacity-50"
      >
        {applied ? "Change" : "Select"}
      </button>
    </div>
  );

  if (!open) return summaryRow;

  return (
    <div className="space-y-3">
      {summaryRow}

      <div className="rounded-lg border border-border bg-muted/30 p-3">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-foreground">Select voucher</h4>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted"
            aria-label="Close voucher list"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
          </div>
        ) : (
          <div className="space-y-2">
            {vouchers.length === 0 && (
              <p className="py-2 text-xs text-muted-foreground">
                No vouchers available for this cart.
              </p>
            )}

            {vouchers.map((voucher) => {
              const isApplied = applied?.code === voucher.code;
              return (
                <button
                  key={voucher.code}
                  type="button"
                  disabled={!voucher.eligible || disabled || applyingCode != null}
                  onClick={() => void applyCode(voucher.code)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                    isApplied
                      ? "border-primary bg-primary/5"
                      : voucher.eligible
                        ? "border-border hover:border-primary/50 hover:bg-background"
                        : "border-border opacity-55"
                  } disabled:cursor-not-allowed`}
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-foreground">
                      <span className="font-mono">{voucher.code}</span>
                      {voucher.is_best && voucher.eligible && (
                        <span className="rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-bold uppercase text-destructive-foreground">
                          Best
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {voucher.description || describeVoucher(voucher)}
                    </p>
                    {!voucher.eligible && voucher.reason && (
                      <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">
                        {voucher.reason}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {voucher.eligible && (
                      <span className="text-sm font-semibold text-green-600 dark:text-green-400">
                        −{formatPrice(voucher.discount_amount)}
                      </span>
                    )}
                    {applyingCode === voucher.code ? (
                      <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
                    ) : (
                      isApplied && <Check className="size-4 text-primary" aria-hidden="true" />
                    )}
                  </div>
                </button>
              );
            })}

            {applied && (
              <button
                type="button"
                disabled={disabled || applyingCode != null}
                onClick={() => {
                  onApplied(null);
                  setOpen(false);
                }}
                className="w-full rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground transition-colors hover:border-destructive/50 hover:text-destructive"
              >
                Continue without a voucher
              </button>
            )}
          </div>
        )}

        {/* Private codes are not listed — they still have to be typed. */}
        <div className="mt-3 border-t border-border pt-3">
          <label className="mb-1.5 block text-xs font-medium text-muted-foreground" htmlFor="voucher-code">
            Have a code?
          </label>
          <div className="flex gap-2">
            <input
              id="voucher-code"
              type="text"
              value={manualCode}
              onChange={(e) => {
                setManualCode(e.target.value.toUpperCase());
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (manualCode.trim()) void applyCode(manualCode.trim());
                }
              }}
              placeholder="Enter voucher code"
              disabled={disabled || applyingCode != null}
              className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm uppercase text-foreground focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void applyCode(manualCode.trim())}
              disabled={disabled || !manualCode.trim() || applyingCode != null}
              className="rounded-lg border border-input px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              Apply
            </button>
          </div>
          {error && <p className="mt-1.5 text-xs text-destructive">{error}</p>}
        </div>
      </div>
    </div>
  );
};

export default VoucherPicker;
