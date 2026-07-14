"""
Backfill AdminNotificationRecipient rows for pre-existing notifications.

Each existing notification is fanned out to the staff users whose role is
routed to its type (same NOTIFICATION_ROUTING used at runtime), carrying over
the old global is_read flag as each recipient's initial read state.
"""

from django.db import migrations
from django.db.models import Q

# Snapshot of the routing map at the time of this migration (data migrations
# must not import runtime code that may change later).
OPS = {'super-admin', 'admin', 'warehouse-manager', 'warehouse-staff'}
ORDER_MGMT = {'super-admin', 'admin', 'warehouse-manager'}
ROUTING = {
    'order_new': OPS,
    'preorder_new': OPS,
    'order_paid': ORDER_MGMT,
    'order_status': ORDER_MGMT,
    'order_cancelled': ORDER_MGMT,
    'order_refunded': {'super-admin', 'admin'},
    'low_stock': OPS,
    'out_of_stock': OPS,
    'new_user': {'super-admin'},
    'new_review': {'super-admin', 'admin'},
    'password_reset_request': {'super-admin'},
}
ALL_ROLES = OPS | {'graphic-designer'}
ROLE_GROUP_NAMES = {'warehouse-staff', 'warehouse-manager', 'graphic-designer'}


def _users_with_roles(User, roles):
    q = Q(pk__in=[])
    if 'super-admin' in roles:
        q |= Q(is_superuser=True)
    group_roles = ROLE_GROUP_NAMES & roles
    if group_roles:
        q |= Q(is_staff=True, is_superuser=False, groups__name__in=group_roles)
    if 'admin' in roles:
        q |= Q(is_staff=True, is_superuser=False) & ~Q(groups__name__in=ROLE_GROUP_NAMES)
    return User.objects.filter(q, is_active=True).distinct()


def backfill(apps, schema_editor):
    AdminNotification = apps.get_model('orders', 'AdminNotification')
    Recipient = apps.get_model('orders', 'AdminNotificationRecipient')
    User = apps.get_model('auth', 'User')

    # Resolve each role set once — staff lists are small.
    users_by_roles = {}

    def users_for(roles):
        key = frozenset(roles)
        if key not in users_by_roles:
            users_by_roles[key] = list(_users_with_roles(User, set(roles)))
        return users_by_roles[key]

    rows = []
    for notification in AdminNotification.objects.all().iterator():
        roles = ROUTING.get(notification.notification_type, ALL_ROLES)
        for user in users_for(roles):
            rows.append(Recipient(
                notification=notification,
                user=user,
                is_read=notification.is_read,
            ))
        if len(rows) >= 2000:
            Recipient.objects.bulk_create(rows, ignore_conflicts=True)
            rows = []
    if rows:
        Recipient.objects.bulk_create(rows, ignore_conflicts=True)


def unbackfill(apps, schema_editor):
    apps.get_model('orders', 'AdminNotificationRecipient').objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ('orders', '0019_adminnotificationrecipient'),
    ]

    operations = [
        migrations.RunPython(backfill, unbackfill),
    ]
