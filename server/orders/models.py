from django.db import models
from django.core.validators import MinValueValidator
from django.contrib.auth.models import User
from products.models import Product, ProductVariant
from users.models import UserAddress
from decimal import Decimal
import uuid


from decimal import Decimal

def calculate_design_price(payload):
    if not payload or not isinstance(payload, dict):
        return Decimal('0.00')

    surcharge = Decimal('0.00')
    
    # Check if payload contains pre-calculated surcharges (Editor checkout)
    if any(k in payload for k in ['oversizeSurcharges', 'multiElementSurcharge', 'elementTextComboSurcharge', 'largeFontSurcharge']):
        oversize = payload.get('oversizeSurcharges', {})
        if isinstance(oversize, dict):
            for v in oversize.values():
                if isinstance(v, dict):
                    surcharge += Decimal(str(v.get('amount', 0)))
                
        multi = payload.get('multiElementSurcharge')
        if multi and isinstance(multi, dict):
            surcharge += Decimal(str(multi.get('amount', 0)))
            
        combo = payload.get('elementTextComboSurcharge')
        if combo and isinstance(combo, dict):
            surcharge += Decimal(str(combo.get('amount', 0)))
            
        large_font = payload.get('largeFontSurcharge')
        if large_font and isinstance(large_font, dict):
            surcharge += Decimal(str(large_font.get('amount', 0)))
            
        return surcharge

    # Fallback to computing from tabs (Saved Design checkout)
    tabs = payload.get('tabs', [])
    if not isinstance(tabs, list) or not tabs:
        return Decimal('0.00')
        
    first_tab = tabs[0]
    if not isinstance(first_tab, dict):
        return Decimal('0.00')
        
    layers = first_tab.get('layers', [])
    if not isinstance(layers, list):
        return Decimal('0.00')
        
    oversize_amount = 0
    for layer in layers:
        if not isinstance(layer, dict):
            continue
        transform = layer.get('designImageTransform', {})
        if isinstance(transform, dict) and transform.get('width'):
            cm_w = float(transform.get('width', 0)) * 2.54 / 96
            if cm_w >= 2.5:
                if cm_w < 3.5:
                    oversize_amount += 50
                elif cm_w < 4.0:
                    oversize_amount += 70
                else:
                    oversize_amount += 100

    element_count = sum(
        1 for l in layers 
        if isinstance(l, dict) and l.get('hasOwnDesign') and (
            l.get('designImageFile') is not None or 
            bool(l.get('designImagePreview')) or 
            bool(l.get('elementPresetId'))
        )
    )
    
    multi_amount = 0
    if element_count >= 2:
        if element_count == 2:
            multi_amount = 50
        elif element_count == 3:
            multi_amount = 70
        else:
            multi_amount = 100
            
    has_element = element_count > 0
    has_text = any(
        isinstance(l, dict) and not l.get('hasOwnDesign') and isinstance(l.get('text'), str) and l.get('text').strip()
        for l in layers
    )
    combo_amount = 50 if (has_element and has_text) else 0
    
    max_font_size = 0
    for l in layers:
        if isinstance(l, dict) and not l.get('hasOwnDesign'):
            try:
                fs = float(l.get('fontSize', 0))
                if fs > max_font_size:
                    max_font_size = fs
            except (ValueError, TypeError):
                pass
                
    large_font_amount = 0
    if max_font_size > 20:
        if max_font_size <= 30:
            large_font_amount = 50
        else:
            large_font_amount = 70
            
    return Decimal(str(oversize_amount + multi_amount + combo_amount + large_font_amount))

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
        base_price = self.variant.price if self.variant else self.product.base_price
        
        if self.is_personalized and self.design_payload:
            base_price += calculate_design_price(self.design_payload)
            
        return base_price
    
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
    shipping_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0)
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

    @property
    def preorder_items_count(self):
        return sum(item.quantity for item in self.items.filter(is_preorder=True))

    @property
    def in_stock_items_count(self):
        return sum(item.quantity for item in self.items.filter(is_preorder=False))

    @property
    def has_preorder_items(self):
        return self.preorder_items_count > 0

    @property
    def fulfillment_split(self):
        preorder_count = self.preorder_items_count
        in_stock_count = self.in_stock_items_count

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
