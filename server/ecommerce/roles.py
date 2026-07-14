"""
Shared admin-role definitions and helpers.

The admin panel has five staff roles. super-admin is Django's is_superuser,
plain admin is is_staff with no role group, and the remaining three are
represented as Django groups (see ecommerce/views.py staff management).

This module lives outside ecommerce/views.py so that model-layer code
(e.g. orders.models.notify_admins) can resolve roles without importing views.
"""

from django.contrib.auth.models import User
from django.db.models import Q

WAREHOUSE_STAFF_GROUP_NAME = 'warehouse-staff'
WAREHOUSE_MANAGER_GROUP_NAME = 'warehouse-manager'
GRAPHIC_DESIGNER_GROUP_NAME = 'graphic-designer'

# All role-specific Django groups (super-admin uses is_superuser, admin uses
# is_staff, customer has neither).
ROLE_GROUP_NAMES = {
    WAREHOUSE_STAFF_GROUP_NAME,
    WAREHOUSE_MANAGER_GROUP_NAME,
    GRAPHIC_DESIGNER_GROUP_NAME,
}

ALL_ADMIN_ROLES = frozenset({
    'super-admin',
    'admin',
    WAREHOUSE_MANAGER_GROUP_NAME,
    WAREHOUSE_STAFF_GROUP_NAME,
    GRAPHIC_DESIGNER_GROUP_NAME,
})


def get_role_for_user(user: User) -> str:
    """Resolve the effective admin role for a user (mirrors the client's AdminRole)."""
    if user.is_superuser:
        return 'super-admin'
    if user.is_staff and user.groups.filter(name=WAREHOUSE_MANAGER_GROUP_NAME).exists():
        return WAREHOUSE_MANAGER_GROUP_NAME
    if user.is_staff and user.groups.filter(name=WAREHOUSE_STAFF_GROUP_NAME).exists():
        return WAREHOUSE_STAFF_GROUP_NAME
    if user.is_staff and user.groups.filter(name=GRAPHIC_DESIGNER_GROUP_NAME).exists():
        return GRAPHIC_DESIGNER_GROUP_NAME
    if user.is_staff:
        return 'admin'
    return 'customer'


def users_with_admin_roles(roles) -> 'models.QuerySet[User]':
    """
    Return active staff users whose effective role is in *roles*.

    Role precedence matches get_role_for_user: superusers are always
    'super-admin' regardless of group membership, and 'admin' means is_staff
    with no role group.
    """
    roles = set(roles)
    q = Q(pk__in=[])  # always-false base
    if 'super-admin' in roles:
        q |= Q(is_superuser=True)
    group_roles = ROLE_GROUP_NAMES & roles
    if group_roles:
        q |= Q(is_staff=True, is_superuser=False, groups__name__in=group_roles)
    if 'admin' in roles:
        q |= (
            Q(is_staff=True, is_superuser=False)
            & ~Q(groups__name__in=ROLE_GROUP_NAMES)
        )
    return User.objects.filter(q, is_active=True).distinct()
