interface ProductPriceProps {
  /** Price after any sale, before a coupon is applied. */
  price: number;
  /** Pre-sale price. Null/undefined, or not above `price`, means no sale. */
  originalPrice?: number | null;
  size?: "sm" | "md" | "lg";
  /** Hide the SALE pill where space is tight (compact cards, cart rows). */
  showBadge?: boolean;
  /**
   * Price with the best available coupon applied on top of the sale price.
   * Becomes the headline figure when present.
   */
  afterVoucherPrice?: number | null;
  /**
   * The coupon's own type and value. Used to confirm a real coupon discount
   * exists; the visible badge shows the combined reduction instead.
   */
  voucherDiscountType?: "percentage" | "fixed" | null;
  voucherValue?: number | null;
  className?: string;
}

const formatPrice = (value: number) => `₱${Number(value || 0).toFixed(2)}`;

const SIZES = {
  sm: {
    current: "text-sm font-bold",
    original: "text-xs",
    badge: "text-[10px] px-1.5 py-0.5",
    voucher: "text-[11px]",
  },
  md: {
    current: "text-base md:text-xl font-bold",
    original: "text-xs sm:text-sm",
    badge: "text-[10px] px-2 py-0.5",
    voucher: "text-xs",
  },
  lg: {
    current: "text-xl md:text-3xl font-bold",
    original: "text-sm md:text-base",
    badge: "text-xs px-2 py-1",
    voucher: "text-sm",
  },
} as const;

/**
 * The single place product pricing is rendered.
 *
 * Reductions stack in the order the customer experiences them: the sale price
 * replaces the regular price, then the auto-applied coupon comes off that.
 * The headline is the fully-reduced price against the struck-through original,
 * with one badge for the combined saving — the per-discount breakdown belongs
 * on the product page and in the cart, where there is room to explain it.
 */
const ProductPrice = ({
  price,
  originalPrice,
  size = "md",
  showBadge = true,
  afterVoucherPrice,
  voucherDiscountType,
  voucherValue,
  className = "",
}: ProductPriceProps) => {
  const styles = SIZES[size];

  const onSale = originalPrice != null && originalPrice > price;
  const hasVoucher =
    afterVoucherPrice != null &&
    afterVoucherPrice < price &&
    voucherDiscountType != null &&
    voucherValue != null &&
    voucherValue > 0;

  // Sale first, then the coupon on top of it.
  const finalPrice = hasVoucher ? afterVoucherPrice : price;
  // Always compare against the true pre-discount price, so a product that is
  // only coupon-discounted still shows what it would otherwise cost.
  const compareAtPrice = onSale ? originalPrice : hasVoucher ? price : null;
  const salePercentOff = onSale
    ? Math.round(((originalPrice - price) / originalPrice) * 100)
    : 0;

  const isReduced = compareAtPrice != null;
  // A single badge for the whole reduction, however many discounts produced
  // it — keeps every card one line tall and survives adding a third type.
  const totalPercentOff = isReduced
    ? Math.round(((compareAtPrice - finalPrice) / compareAtPrice) * 100)
    : 0;

  return (
    <div className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 ${className}`}>
      <p className={`${styles.current} ${isReduced ? "text-destructive" : "text-foreground"}`}>
        {formatPrice(finalPrice)}
      </p>

      {compareAtPrice != null && (
        <p className={`${styles.original} text-muted-foreground line-through`}>
          {formatPrice(compareAtPrice)}
        </p>
      )}

      {isReduced && showBadge && totalPercentOff > 0 && (
        <span
          className={`${styles.badge} rounded-full bg-destructive font-bold uppercase tracking-wide text-destructive-foreground`}
        >
          −{totalPercentOff}%
        </span>
      )}

      {/* Strike-through and colour alone do not convey the comparison, and the
          badge alone does not say where the reduction came from. */}
      {isReduced && (
        <span className="sr-only">
          Reduced from {formatPrice(compareAtPrice)} to {formatPrice(finalPrice)}
          {onSale && hasVoucher
            ? `, ${salePercentOff}% off plus a coupon discount applied automatically`
            : hasVoucher
              ? ", a coupon discount applied automatically"
              : ""}
        </span>
      )}
    </div>
  );
};

export default ProductPrice;
