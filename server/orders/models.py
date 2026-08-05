from django.db import models
from django.core.validators import MinValueValidator
from django.contrib.auth.models import User
from django.utils import timezone
from products.models import Product, ProductVariant
from users.models import UserAddress
from decimal import Decimal
import uuid



class Cart(models.Model):
    """Shopping cart for authenticated users"""
    
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='cart')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'products_cart'
        indexes = [
            models.Index(fields=['user']),
        ]
    
    def __str__(self):
        return f"Cart for {self.user.username}"
    
    @property
    def total_items(self):
        """Get total number of items in cart"""
        return sum(item.quantity for item in self.items.all())
    
    @property
    def subtotal(self):
        """Calculate cart subtotal"""
        return sum(item.line_total for item in self.items.all())


class CartItem(models.Model):
    """Individual items in a shopping cart"""
    
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    variant = models.ForeignKey(ProductVariant, on_delete=models.SET_NULL, null=True, blank=True)
    quantity = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    is_personalized = models.BooleanField(
        default=False,
        help_text="Whether the customer chose the personalized option for this item"
    )
    is_preorder = models.BooleanField(
        default=False,
        help_text="Whether this item is a pre-order"
    )
    design_name = models.CharField(
        max_length=255,
        blank=True,
        default='',
        help_text="Optional customer-provided design name"
    )
    design_preview_url = models.TextField(
        blank=True,
        default='',
        help_text="Optional preview image payload or URL for personalized design"
    )
    design_payload = models.JSONField(
        default=dict,
        blank=True,
        help_text="Serialized design configuration captured from the editor"
    )
    
    # Timestamps
    added_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'products_cartitem'
        ordering = ['-added_at']
        indexes = [
            models.Index(fields=['cart', 'product']),
        ]
    
    def __str__(self):
        variant_str = f" ({self.variant})" if self.variant else ""
        return f"{self.quantity}x {self.product.name}{variant_str}"
    
    @property
    def unit_price(self):
        """Get unit price (from variant if exists, else base price)"""
        return self.variant.price if self.variant else self.product.effective_price
    
    @property
    def line_total(self):
        """Calculate line total for this item"""
        return self.unit_price * self.quantity


class Order(models.Model):
    """Customer orders"""
    
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('confirmed', 'Confirmed'),
        ('paid', 'Paid'),
        ('processing', 'Processing'),
        ('shipped', 'Shipped'),
        ('delivered', 'Delivered'),
        ('cancelled', 'Cancelled'),
        ('refunded', 'Refunded'),
    ]
    
    # Order identification
    order_number = models.CharField(max_length=32, unique=True, editable=False)
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='orders')
    
    # Order status
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='confirmed')
    
    # Pricing
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    # Always 0.00 under the current policy: delivery is booked with a third-party
    # courier by an admin and paid by the customer directly to the rider, so no
    # shipping is charged through us. Retained as a snapshot column so historical
    # orders keep whatever they were actually charged if that policy ever changes.
    shipping_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    # Coupon is snapshotted as plain text alongside the amount, following the
    # same rule as the address/price snapshots: editing or deleting a coupon
    # later must not change what a historical order says it charged.
    coupon_code = models.CharField(max_length=40, blank=True, default='')
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    total = models.DecimalField(max_digits=10, decimal_places=2)
    
    # Reference to saved address (nullable — address can be deleted later)
    shipping_address = models.ForeignKey(
        UserAddress, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='orders', help_text="Reference to saved address at time of order"
    )
    
    # Shipping address snapshot (PSGC-aligned, preserved even if saved address is deleted)
    shipping_recipient_name = models.CharField(max_length=200)
    shipping_phone = models.CharField(max_length=20, blank=True, default='')
    shipping_street_address = models.CharField(max_length=500)
    shipping_barangay = models.CharField(max_length=200)
    shipping_city = models.CharField(max_length=200)
    shipping_province = models.CharField(max_length=200, blank=True, default='')
    shipping_region = models.CharField(max_length=200)
    shipping_postal_code = models.CharField(max_length=20)
    shipping_country = models.CharField(max_length=100, default='Philippines')
    shipping_latitude = models.DecimalField(max_digits=10, decimal_places=6, null=True, blank=True)
    shipping_longitude = models.DecimalField(max_digits=10, decimal_places=6, null=True, blank=True)
    
    # Payment info
    payment_method = models.CharField(max_length=50, blank=True, default='')
    payment_id = models.CharField(max_length=255, blank=True, default='')
    
    # Notes
    customer_notes = models.TextField(blank=True, default='')
    admin_notes = models.TextField(blank=True, default='')
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    shipped_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    
    class Meta:
        db_table = 'orders_order'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['order_number']),
            models.Index(fields=['user', 'status']),
            models.Index(fields=['status']),
            models.Index(fields=['created_at']),
        ]
    
    def __str__(self):
        return f"Order {self.order_number}"
    
    def save(self, *args, **kwargs):
        """Auto-generate order number if not provided"""
        if not self.order_number:
            from django.utils import timezone
            date_str = timezone.now().strftime('%Y%m%d')
            unique_id = uuid.uuid4().hex[:8].upper()
            self.order_number = f"ORD-{date_str}-{unique_id}"
        super().save(*args, **kwargs)
    
    @property
    def shipping_full_address(self):
        """Return formatted full shipping address"""
        parts = [self.shipping_street_address, self.shipping_barangay, self.shipping_city]
        if self.shipping_province:
            parts.append(self.shipping_province)
        parts.extend([self.shipping_region, self.shipping_postal_code, self.shipping_country])
        return ', '.join(filter(None, parts))

    # These four are serialized on every order in every list response, so they
    # bucket `items.all()` in Python rather than issuing `items.filter(...)`.
    # Filtering a relation ignores any prefetch_related cache and re-queries —
    # with four properties reading it, that was ~5 extra queries per order.
    @property
    def preorder_items_count(self):
        return sum(item.quantity for item in self.items.all() if item.is_preorder)

    @property
    def in_stock_items_count(self):
        return sum(item.quantity for item in self.items.all() if not item.is_preorder)

    @property
    def has_preorder_items(self):
        # Deliberately quantity-weighted, not `any(item.is_preorder)`: a
        # zero-quantity preorder line must not count. `quantity` has no
        # MinValueValidator on OrderItem, so that row is representable.
        return self.preorder_items_count > 0

    @property
    def fulfillment_split(self):
        preorder_count = 0
        in_stock_count = 0
        for item in self.items.all():
            if item.is_preorder:
                preorder_count += item.quantity
            else:
                in_stock_count += item.quantity

        if preorder_count > 0 and in_stock_count > 0:
            return 'mixed'
        if preorder_count > 0:
            return 'preorder_only'
        return 'in_stock_only'


class OrderItem(models.Model):
    """Individual items in an order (snapshot of product at purchase time)"""
    
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True)
    variant = models.ForeignKey(ProductVariant, on_delete=models.SET_NULL, null=True, blank=True)
    
    # Snapshot of product info at time of purchase
    product_name = models.CharField(max_length=200)
    product_image = models.URLField(max_length=500, blank=True, default='')
    variant_info = models.CharField(max_length=100, blank=True, default='')
    sku = models.CharField(max_length=100, blank=True, default='')
    is_personalized = models.BooleanField(
        default=False,
        help_text="Whether the customer chose the personalized option for this item"
    )
    design_name = models.CharField(
        max_length=255,
        blank=True,
        default='',
        help_text="Optional customer-provided design name"
    )
    design_preview_url = models.TextField(
        blank=True,
        default='',
        help_text="Optional preview image payload or URL for personalized design"
    )
    design_payload = models.JSONField(
        default=dict,
        blank=True,
        help_text="Serialized design configuration captured at checkout"
    )
    is_preorder = models.BooleanField(
        default=False,
        help_text="True when this line is queued for future stock allocation"
    )
    preorder_message = models.CharField(
        max_length=255,
        blank=True,
        default='',
        help_text="Snapshot of preorder customer message at checkout"
    )
    preorder_queue_position = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="FCFS queue position for preorder allocation (1 = next in line)"
    )
    fulfilled_quantity = models.PositiveIntegerField(
        default=0,
        help_text="Quantity of this item that has already been fulfilled from restocks"
    )
    
    # Pricing snapshot
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveIntegerField(default=1)
    line_total = models.DecimalField(max_digits=10, decimal_places=2)
    cogs_unit_snapshot = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        help_text='Immutable unit cost captured when stock is issued for fulfillment.',
    )
    cogs_total_snapshot = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        help_text='Immutable total COGS captured when stock is issued for fulfillment.',
    )
    cogs_locked_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text='Timestamp when fulfillment COGS snapshot was locked.',
    )
    
    class Meta:
        db_table = 'orders_orderitem'
        ordering = ['id']
        indexes = [
            models.Index(fields=['product', 'order']),
            models.Index(fields=['order']),
        ]
    
    def save(self, *args, **kwargs):
        """Calculate line total before saving"""
        self.line_total = self.unit_price * self.quantity
        super().save(*args, **kwargs)


class Delivery(models.Model):
    """Third-party courier booking made by an admin for an order.

    Fulfillment is not handled in-house: an admin books a courier (Lalamove,
    J&T, ...) after the goods are paid for, then records the booking here so
    the customer can track the parcel.

    The delivery fee is **not** part of ``Order.total`` — the customer settles
    it directly with the rider on arrival. ``fee_amount`` is recorded only so
    the customer can be told what to prepare, and is never charged by us.
    """

    COURIER_CHOICES = [
        ('lalamove', 'Lalamove'),
        ('grab_express', 'Grab Express'),
        ('jnt', 'J&T Express'),
        ('flash', 'Flash Express'),
        ('ninjavan', 'Ninja Van'),
        ('entrego', 'Entrego'),
        ('lbc', 'LBC'),
        ('other', 'Other'),
    ]

    order = models.OneToOneField(
        Order, on_delete=models.CASCADE, related_name='delivery',
    )
    courier = models.CharField(max_length=30, choices=COURIER_CHOICES)
    courier_other_name = models.CharField(
        max_length=100, blank=True, default='',
        help_text="Courier name when ``courier`` is 'other'.",
    )
    tracking_number = models.CharField(max_length=100, blank=True, default='')
    booking_reference = models.CharField(
        max_length=100, blank=True, default='',
        help_text="Courier-side booking/job ID, when it differs from the tracking number.",
    )
    tracking_url = models.URLField(max_length=500, blank=True, default='')
    fee_amount = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(Decimal('0.00'))],
        help_text="Fee the customer pays the rider on arrival. Not charged by us.",
    )
    estimated_delivery_date = models.DateField(null=True, blank=True)
    notes = models.TextField(
        blank=True, default='',
        help_text="Customer-visible delivery instructions or remarks.",
    )
    booked_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='deliveries_booked',
    )
    booked_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'orders_delivery'
        ordering = ['-booked_at']
        verbose_name_plural = 'deliveries'
        indexes = [
            models.Index(fields=['tracking_number']),
            models.Index(fields=['courier']),
            models.Index(fields=['booked_at']),
        ]

    def __str__(self):
        return f"{self.courier_display} for {self.order.order_number}"

    @property
    def courier_display(self):
        """Human-readable courier name, honouring the free-text 'other' case."""
        if self.courier == 'other':
            return self.courier_other_name or 'Other courier'
        return self.get_courier_display()


class Activity(models.Model):
    """System activity log for tracking all admin actions and system events"""
    
    ACTIVITY_TYPES = [
        ('order', 'Order'),
        ('product', 'Product'),
        ('user', 'User'),
        ('warehouse', 'Warehouse'),
        ('review', 'Review'),
        ('category', 'Category'),
        ('system', 'System'),
    ]
    
    STATUS_CHOICES = [
        ('success', 'Success'),
        ('warning', 'Warning'),
        ('error', 'Error'),
        ('info', 'Info'),
    ]
    
    # Activity identification
    type = models.CharField(max_length=20, choices=ACTIVITY_TYPES)
    action = models.CharField(max_length=100)  # e.g., 'created', 'updated', 'deleted', 'status_changed'
    message = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='info')
    
    # Who performed the action (nullable for system-generated activities)
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='activities')
    
    # What was affected
    target_type = models.CharField(max_length=50, blank=True, default='')  # e.g., 'Order', 'Product', 'User'
    target_id = models.CharField(max_length=100, blank=True, default='')  # ID of affected resource
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        db_table = 'orders_activity'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['type']),
            models.Index(fields=['status']),
            models.Index(fields=['created_at']),
            models.Index(fields=['user']),
        ]
        verbose_name_plural = 'Activities'
    
    def __str__(self):
        return f"{self.get_type_display()} - {self.action} - {self.created_at.strftime('%Y-%m-%d %H:%M')}"


def log_activity(
    activity_type: str,
    action: str,
    message: str,
    user=None,
    target_type: str = '',
    target_id: str = '',
    status: str = 'info',
) -> 'Activity':
    """Create an Activity record. Returns the created instance."""
    return Activity.objects.create(
        type=activity_type,
        action=action,
        message=message,
        status=status,
        user=user,
        target_type=target_type,
        target_id=target_id,
    )


class AdminNotification(models.Model):
    """Notifications surfaced in the admin panel header bell icon."""

    NOTIFICATION_TYPES = [
        ('order_new', 'New Order'),
        ('preorder_new', 'Pre-Order Placed'),
        ('order_status', 'Order Status Changed'),
        ('order_paid', 'Order Paid'),
        ('order_cancelled', 'Order Cancelled'),
        ('order_refunded', 'Order Refunded'),
        ('low_stock', 'Low Stock Alert'),
        ('out_of_stock', 'Out of Stock Alert'),
        ('new_user', 'New User Registered'),
        ('new_review', 'New Review'),
        ('password_reset_request', 'Password Reset Request'),
        ('system', 'System'),
    ]

    SEVERITY_CHOICES = [
        ('info', 'Info'),
        ('success', 'Success'),
        ('warning', 'Warning'),
        ('error', 'Error'),
    ]

    notification_type = models.CharField(max_length=30, choices=NOTIFICATION_TYPES)
    severity = models.CharField(max_length=10, choices=SEVERITY_CHOICES, default='info')
    title = models.CharField(max_length=200)
    message = models.TextField()
    # Deprecated: read state now lives per-recipient on AdminNotificationRecipient.
    is_read = models.BooleanField(default=False)

    # Optional link to the entity that triggered the notification
    target_type = models.CharField(max_length=50, blank=True, default='')
    target_id = models.CharField(max_length=100, blank=True, default='')

    # Optional link to activity log entry
    activity = models.ForeignKey(
        Activity, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='notifications',
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'orders_admin_notification'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['notification_type']),
            models.Index(fields=['is_read']),
            models.Index(fields=['created_at']),
        ]

    def __str__(self):
        return f"[{self.get_notification_type_display()}] {self.title}"


class AdminNotificationRecipient(models.Model):
    """
    Per-user delivery/read state for an AdminNotification.

    Which staff users receive a notification is decided at creation time by
    NOTIFICATION_ROUTING (fan-out on write) — staff added later do not
    retroactively receive old notifications.
    """

    notification = models.ForeignKey(
        AdminNotification, on_delete=models.CASCADE, related_name='recipients',
    )
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='admin_notification_receipts',
    )
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'orders_admin_notification_recipient'
        constraints = [
            models.UniqueConstraint(
                fields=['notification', 'user'],
                name='uniq_admin_notification_recipient',
            ),
        ]
        indexes = [
            models.Index(fields=['user', 'is_read']),
        ]

    def __str__(self):
        state = 'read' if self.is_read else 'unread'
        return f"{self.user_id} ← notification {self.notification_id} ({state})"


# ---------------------------------------------------------------------------
# Role-based notification routing
# ---------------------------------------------------------------------------
# Which admin roles receive each notification type. Kept deliberately in sync
# with the client's per-role `allowedSections` (AdminLayout.tsx): a role only
# gets notifications whose target it can actually open and act on.

_OPS_ROLES = frozenset({'super-admin', 'admin', 'warehouse-manager', 'warehouse-staff'})
_ORDER_MGMT_ROLES = frozenset({'super-admin', 'admin', 'warehouse-manager'})

NOTIFICATION_ROUTING = {
    'order_new':              _OPS_ROLES,
    'preorder_new':           _OPS_ROLES,
    'order_paid':             _ORDER_MGMT_ROLES,
    'order_status':           _ORDER_MGMT_ROLES,
    'order_cancelled':        _ORDER_MGMT_ROLES,
    'order_refunded':         frozenset({'super-admin', 'admin'}),
    'low_stock':              _OPS_ROLES,
    'out_of_stock':           _OPS_ROLES,
    'new_user':               frozenset({'super-admin'}),
    'new_review':             frozenset({'super-admin', 'admin'}),
    'password_reset_request': frozenset({'super-admin'}),
    # 'system' resolves to all admin roles inside notify_admins.
}

# Types where repeated events about the same target should update the existing
# unread notification instead of stacking duplicates (e.g. every save of a
# low-stock variant).
COALESCED_NOTIFICATION_TYPES = {'low_stock', 'out_of_stock'}


def notify_admins(
    notification_type: str,
    title: str,
    message: str,
    severity: str = 'info',
    target_type: str = '',
    target_id: str = '',
    activity=None,
    roles=None,
) -> 'AdminNotification | None':
    """
    Create an AdminNotification and fan it out to staff users whose role is
    routed to *notification_type* (override with *roles*).

    For COALESCED_NOTIFICATION_TYPES, an existing notification of the same
    type/target that is still unread for at least one recipient is refreshed
    in place (message updated, bumped to the top, re-marked unread) rather
    than duplicated.
    """
    from django.utils import timezone
    from ecommerce.roles import ALL_ADMIN_ROLES, users_with_admin_roles

    if roles is None:
        roles = NOTIFICATION_ROUTING.get(notification_type, ALL_ADMIN_ROLES)

    if notification_type in COALESCED_NOTIFICATION_TYPES and target_id:
        # Coalesce across the whole group (low_stock ↔ out_of_stock) so a
        # product flipping between the two refreshes one alert, not two.
        existing = (
            AdminNotification.objects
            .filter(
                notification_type__in=COALESCED_NOTIFICATION_TYPES,
                target_type=target_type,
                target_id=target_id,
                recipients__is_read=False,
            )
            .order_by('-created_at')
            .first()
        )
        if existing is not None:
            AdminNotification.objects.filter(pk=existing.pk).update(
                notification_type=notification_type,
                title=title,
                message=message,
                severity=severity,
                created_at=timezone.now(),
            )
            existing.recipients.update(is_read=False, read_at=None)
            existing.refresh_from_db()
            return existing

    notification = AdminNotification.objects.create(
        notification_type=notification_type,
        severity=severity,
        title=title,
        message=message,
        target_type=target_type,
        target_id=target_id,
        activity=activity,
    )
    recipients = [
        AdminNotificationRecipient(notification=notification, user=user)
        for user in users_with_admin_roles(roles)
    ]
    AdminNotificationRecipient.objects.bulk_create(recipients, ignore_conflicts=True)
    return notification


class Coupon(models.Model):
    """A discount code a customer can redeem at checkout.

    The redemption rules live here rather than in the view so that the
    checkout path and the "preview this code" endpoint cannot drift apart —
    both call availability_error()/discount_for().
    """

    TYPE_PERCENTAGE = 'percentage'
    TYPE_FIXED = 'fixed'
    TYPE_CHOICES = [
        (TYPE_PERCENTAGE, 'Percentage off'),
        (TYPE_FIXED, 'Fixed amount off'),
    ]

    code = models.CharField(
        max_length=40,
        unique=True,
        help_text="Case-insensitive; always stored uppercase.",
    )
    description = models.CharField(max_length=200, blank=True, default='')

    discount_type = models.CharField(max_length=20, choices=TYPE_CHOICES, default=TYPE_PERCENTAGE)
    value = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
        help_text="Percent (1-100) or peso amount, depending on discount_type.",
    )

    min_order_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        help_text="Cart subtotal required before this code applies.",
    )
    max_discount_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Optional cap. Mostly useful to bound a percentage discount.",
    )

    max_uses = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="Total redemptions allowed across all customers. Blank means unlimited.",
    )
    max_uses_per_customer = models.PositiveIntegerField(
        null=True,
        blank=True,
        default=1,
        help_text="Redemptions allowed per customer. Blank means unlimited.",
    )
    used_count = models.PositiveIntegerField(default=0, editable=False)

    starts_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    show_on_products = models.BooleanField(
        default=False,
        help_text=(
            "Advertise an 'after voucher' price on product cards. Off by default: "
            "showing a price commits you to honouring it."
        ),
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['code']),
            models.Index(fields=['is_active', 'expires_at']),
            models.Index(fields=['show_on_products', 'is_active']),
        ]

    def __str__(self):
        return self.code

    def save(self, *args, **kwargs):
        self.code = (self.code or '').strip().upper()
        super().save(*args, **kwargs)

    def clean(self):
        from django.core.exceptions import ValidationError

        if not (self.code or '').strip():
            raise ValidationError({'code': 'A coupon needs a code.'})
        if self.discount_type == self.TYPE_PERCENTAGE and self.value > Decimal('100'):
            raise ValidationError({'value': 'A percentage discount cannot exceed 100%.'})
        if self.starts_at and self.expires_at and self.expires_at <= self.starts_at:
            raise ValidationError({'expires_at': 'Expiry must be after the start date.'})

    def availability_error(self, subtotal, user=None, now=None):
        """Why this coupon can't be used, or None when it can.

        Returns a customer-facing string — these messages are shown verbatim
        at checkout.
        """
        now = now or timezone.now()

        if not self.is_active:
            return 'This coupon is no longer available.'
        if self.starts_at and now < self.starts_at:
            return 'This coupon is not active yet.'
        if self.expires_at and now >= self.expires_at:
            return 'This coupon has expired.'
        if self.max_uses is not None and self.used_count >= self.max_uses:
            return 'This coupon has reached its usage limit.'
        if subtotal < self.min_order_amount:
            return (
                f'Spend at least PHP {self.min_order_amount:.2f} to use this coupon.'
            )
        if user is not None and self.max_uses_per_customer is not None:
            used_by_customer = self.redemptions.filter(user=user).count()
            if used_by_customer >= self.max_uses_per_customer:
                return 'You have already used this coupon.'
        return None

    def discount_for(self, subtotal):
        """Discount amount for a subtotal, never exceeding the subtotal itself."""
        subtotal = Decimal(subtotal)
        if subtotal <= 0:
            return Decimal('0.00')

        if self.discount_type == self.TYPE_PERCENTAGE:
            discount = subtotal * (self.value / Decimal('100'))
        else:
            discount = self.value

        if self.max_discount_amount is not None:
            discount = min(discount, self.max_discount_amount)

        # An order can never go below zero, whatever the coupon says.
        discount = min(discount, subtotal)
        return discount.quantize(Decimal('0.01'))


class CouponRedemption(models.Model):
    """One redemption of a coupon, kept for per-customer limits and audit."""

    coupon = models.ForeignKey(Coupon, on_delete=models.CASCADE, related_name='redemptions')
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='coupon_redemptions')
    order = models.ForeignKey('Order', on_delete=models.CASCADE, related_name='coupon_redemptions')
    discount_amount = models.DecimalField(max_digits=10, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['coupon', 'user']),
        ]

    def __str__(self):
        return f'{self.coupon_id} by {self.user_id}'
