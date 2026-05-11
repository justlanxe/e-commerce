from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.contrib.auth.models import User
from .models import Order, Activity, AdminNotification


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _create_admin_notification(
    notification_type: str,
    title: str,
    message: str,
    severity: str = 'info',
    target_type: str = '',
    target_id: str = '',
    activity=None,
):
    """Create an AdminNotification row."""
    AdminNotification.objects.create(
        notification_type=notification_type,
        severity=severity,
        title=title,
        message=message,
        target_type=target_type,
        target_id=target_id,
        activity=activity,
    )


# Map order status → (notification_type, severity, title_template)
_ORDER_STATUS_NOTIF_MAP = {
    'paid':       ('order_paid',      'success', 'Order Paid'),
    'cancelled':  ('order_cancelled', 'warning', 'Order Cancelled'),
    'refunded':   ('order_refunded',  'warning', 'Order Refunded'),
    'shipped':    ('order_status',    'info',    'Order Shipped'),
    'delivered':  ('order_status',    'success', 'Order Delivered'),
    'confirmed':  ('order_status',    'info',    'Order Confirmed'),
    'processing': ('order_status',    'info',    'Order Processing'),
}


# ---------------------------------------------------------------------------
# Order signals
# ---------------------------------------------------------------------------

@receiver(pre_save, sender=Order)
def capture_order_status_change(sender, instance, **kwargs):
    """Capture previous status to detect changes"""
    try:
        previous = Order.objects.get(pk=instance.pk)
        instance._previous_status = previous.status
    except Order.DoesNotExist:
        instance._previous_status = None


@receiver(post_save, sender=Order)
def log_order_activity(sender, instance, created, **kwargs):
    """Log order creation and status changes to Activity + AdminNotification"""
    
    if created:
        # Log order creation
        user_display = 'Guest'
        if instance.user:
            user_display = instance.user.get_full_name().strip() or instance.user.username
        
        activity = Activity.objects.create(
            type='order',
            action='created',
            message=f"New order #{instance.order_number} placed by {user_display}",
            status='success',
            user=instance.user if instance.user else None,
            target_type='Order',
            target_id=str(instance.id),
        )

        # Admin notification for new order
        total_display = f"₱{instance.total:,.2f}" if instance.total else ""
        _create_admin_notification(
            notification_type='order_new',
            title='New Order Received',
            message=f"Order #{instance.order_number} placed by {user_display} — {total_display}",
            severity='success',
            target_type='Order',
            target_id=str(instance.id),
            activity=activity,
        )
    else:
        # Log status changes
        previous_status = getattr(instance, '_previous_status', None)
        if previous_status and previous_status != instance.status:
            status_display = instance.get_status_display()
            activity_user = getattr(instance, '_activity_user', None)
            activity = Activity.objects.create(
                type='order',
                action='status_changed',
                message=f"Order #{instance.order_number} status changed to {status_display}",
                status='success' if instance.status == 'delivered' else 'info',
                user=activity_user,
                target_type='Order',
                target_id=str(instance.id),
            )

            # Admin notification for status change
            mapping = _ORDER_STATUS_NOTIF_MAP.get(instance.status)
            if mapping:
                notif_type, severity, title = mapping
                _create_admin_notification(
                    notification_type=notif_type,
                    title=title,
                    message=f"Order #{instance.order_number} is now {status_display}",
                    severity=severity,
                    target_type='Order',
                    target_id=str(instance.id),
                    activity=activity,
                )


# ---------------------------------------------------------------------------
# User registration signal
# ---------------------------------------------------------------------------

@receiver(post_save, sender=User)
def notify_admin_new_user(sender, instance, created, **kwargs):
    """Create an admin notification when a new user signs up."""
    if not created:
        return

    # Skip superusers / staff being created via management commands
    if instance.is_superuser:
        return

    display = instance.get_full_name().strip() or instance.username or instance.email
    _create_admin_notification(
        notification_type='new_user',
        title='New User Registered',
        message=f"{display} just signed up",
        severity='info',
        target_type='User',
        target_id=str(instance.id),
    )


# ---------------------------------------------------------------------------
# Review signal (connected in apps.py ready())
# ---------------------------------------------------------------------------

def _on_review_created(sender, instance, created, **kwargs):
    """Create admin notification when a new review is submitted."""
    if not created:
        return

    reviewer = 'A customer'
    if instance.user:
        reviewer = instance.user.get_full_name().strip() or instance.user.username

    product_name = ''
    if instance.product:
        product_name = instance.product.name

    _create_admin_notification(
        notification_type='new_review',
        title='New Review Submitted',
        message=f"{reviewer} left a {instance.rating}-star review on {product_name}",
        severity='info',
        target_type='Review',
        target_id=str(instance.id),
    )


# ---------------------------------------------------------------------------
# Low stock signal (connected in apps.py ready())
# ---------------------------------------------------------------------------

def _on_variant_saved(sender, instance, **kwargs):
    """Create admin notification when a variant goes low-stock or out-of-stock."""
    if instance.stock_quantity <= 0:
        _create_admin_notification(
            notification_type='out_of_stock',
            title='Out of Stock',
            message=f"{instance.product.name} ({instance.sku or 'no SKU'}) is out of stock",
            severity='error',
            target_type='Product',
            target_id=str(instance.product_id),
        )
    elif instance.stock_quantity <= 5:
        _create_admin_notification(
            notification_type='low_stock',
            title='Low Stock Alert',
            message=f"{instance.product.name} ({instance.sku or 'no SKU'}) has only {instance.stock_quantity} unit(s) left",
            severity='warning',
            target_type='Product',
            target_id=str(instance.product_id),
        )


# ---------------------------------------------------------------------------
# Utility (unchanged)
# ---------------------------------------------------------------------------

def log_activity(
    activity_type: str,
    action: str,
    message: str,
    user=None,
    target_type: str = '',
    target_id: str = '',
    status: str = 'info'
):
    """
    Utility function to log activities manually.
    
    Args:
        activity_type: 'order', 'product', 'user', or 'system'
        action: 'created', 'updated', 'deleted', etc.
        message: Human-readable description
        user: Django User object (optional, for system actions use None)
        target_type: Model name (e.g., 'Order', 'Product')
        target_id: ID of affected resource
        status: 'success', 'warning', 'error', or 'info'
    """
    Activity.objects.create(
        type=activity_type,
        action=action,
        message=message,
        status=status,
        user=user,
        target_type=target_type,
        target_id=target_id,
    )
