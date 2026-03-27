from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.contrib.auth.models import User
from .models import Order, Activity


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
    """Log order creation and status changes to Activity"""
    
    if created:
        # Log order creation
        user_display = 'Guest'
        if instance.user:
            user_display = instance.user.get_full_name().strip() or instance.user.username
        
        Activity.objects.create(
            type='order',
            action='created',
            message=f"New order #{instance.order_number} placed by {user_display}",
            status='success',
            user=instance.user if instance.user else None,
            target_type='Order',
            target_id=str(instance.id),
        )
    else:
        # Log status changes
        previous_status = getattr(instance, '_previous_status', None)
        if previous_status and previous_status != instance.status:
            status_display = instance.get_status_display()
            activity_user = getattr(instance, '_activity_user', None)
            Activity.objects.create(
                type='order',
                action='status_changed',
                message=f"Order #{instance.order_number} status changed to {status_display}",
                status='success' if instance.status == 'delivered' else 'info',
                user=activity_user,
                target_type='Order',
                target_id=str(instance.id),
            )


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
