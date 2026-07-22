"""Coupon resolution shared by the preview endpoint and checkout.

Both paths must agree on what a code is worth, so neither computes a discount
itself — they call resolve_coupon() and use what it returns. The client is
never trusted for the discount amount.
"""
from decimal import Decimal

from django.db.models import F

from .models import Coupon
from .paymongo import to_centavos


class CouponError(Exception):
    """A coupon was supplied but cannot be applied. Message is customer-facing."""


def normalize_code(code):
    return (code or '').strip().upper()


def resolve_coupon(code, subtotal, user, lock=False):
    """Return (coupon, discount) for a code, or raise CouponError.

    ``lock`` takes a row lock on the coupon — used at checkout so two
    concurrent redemptions of a last-use coupon cannot both succeed.
    """
    normalized = normalize_code(code)
    if not normalized:
        return None, Decimal('0.00')

    queryset = Coupon.objects.all()
    if lock:
        queryset = queryset.select_for_update()

    try:
        coupon = queryset.get(code=normalized)
    except Coupon.DoesNotExist:
        raise CouponError('That coupon code is not valid.')

    error = coupon.availability_error(subtotal, user=user)
    if error:
        raise CouponError(error)

    discount = coupon.discount_for(subtotal)
    if discount <= 0:
        raise CouponError('This coupon does not reduce your order total.')

    return coupon, discount


def build_paymongo_line_items(order):
    """PayMongo line items whose amounts sum to exactly ``order.total``.

    PayMongo has no notion of an order-level discount and rejects negative
    amounts, so a discount is prorated across the line items instead. Without
    this the gateway would charge the undiscounted sum of the items while the
    order record claimed the discounted total.
    """
    items = list(order.items.all())
    line_items = [
        {
            'currency': 'PHP',
            'amount': to_centavos(item.unit_price * item.quantity),
            'name': item.product_name[:256],
            'description': (item.variant_info or item.product_name)[:256],
            'quantity': 1,
        }
        for item in items
    ]

    if not line_items:
        return line_items

    target = to_centavos(order.total)
    gross = sum(entry['amount'] for entry in line_items)
    if gross == target:
        return line_items

    # Scale proportionally, then push the rounding remainder onto the largest
    # line so the total lands exactly on target.
    remaining = target
    for index, entry in enumerate(line_items[:-1]):
        scaled = entry['amount'] * target // gross if gross else 0
        entry['amount'] = max(scaled, 0)
        remaining -= entry['amount']
    line_items[-1]['amount'] = max(remaining, 0)

    return line_items


def advertisable_coupons(now=None):
    """Coupons the admin has opted into showing on product cards.

    Only currently-usable ones: an expired or used-up coupon must never
    produce an 'after voucher' price.
    """
    from django.utils import timezone
    from django.db.models import Q

    now = now or timezone.now()
    return list(
        Coupon.objects.filter(is_active=True, show_on_products=True)
        .filter(Q(starts_at__isnull=True) | Q(starts_at__lte=now))
        .filter(Q(expires_at__isnull=True) | Q(expires_at__gt=now))
        .filter(Q(max_uses__isnull=True) | Q(used_count__lt=F('max_uses')))
    )


def best_voucher_for_unit_price(unit_price, coupons):
    """Cheapest achievable price for buying ONE of this item, and the code.

    Returns ``(after_price, coupon)`` or ``(None, None)``.

    Coupons whose ``min_order_amount`` exceeds the item's own price are
    skipped: the claim has to be true for someone buying just this product,
    otherwise the card advertises a price the customer cannot actually get.
    """
    unit_price = Decimal(unit_price or 0)
    if unit_price <= 0:
        return None, None

    best_price = None
    best_coupon = None
    for coupon in coupons:
        if coupon.min_order_amount and coupon.min_order_amount > unit_price:
            continue
        discount = coupon.discount_for(unit_price)
        if discount <= 0:
            continue
        candidate = unit_price - discount
        if best_price is None or candidate < best_price:
            best_price = candidate
            best_coupon = coupon

    return best_price, best_coupon


def best_auto_coupon(subtotal, user, lock=False):
    """Best coupon to apply on the customer's behalf, or (None, 0).

    Only coupons flagged ``show_on_products`` qualify: if a coupon is
    advertised as part of the price on product cards, it has to be honoured
    without the shopper hunting for the code. Private codes still require
    typing.

    Eligibility is re-checked per coupon (minimum order, usage caps, and the
    caller's own redemption history), so this never returns something that
    would be rejected at checkout.
    """
    candidates = advertisable_coupons()
    if not candidates:
        return None, Decimal('0.00')

    if lock:
        # Re-read under a row lock so the usage-limit check is safe against a
        # concurrent redemption of the last remaining use.
        locked = {
            coupon.pk: coupon
            for coupon in Coupon.objects.select_for_update().filter(
                pk__in=[candidate.pk for candidate in candidates]
            )
        }
        candidates = [locked[c.pk] for c in candidates if c.pk in locked]

    best_coupon = None
    best_discount = Decimal('0.00')
    for coupon in candidates:
        if coupon.availability_error(subtotal, user=user):
            continue
        discount = coupon.discount_for(subtotal)
        if discount > best_discount:
            best_discount = discount
            best_coupon = coupon

    if best_coupon is None:
        return None, Decimal('0.00')
    return best_coupon, best_discount
