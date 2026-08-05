from django.shortcuts import render, redirect
from django.http import HttpResponse
from django.contrib.auth.models import Group, User
from django.db import IntegrityError
from django.db.models import Q
from django.conf import settings
from django.core.files.storage import default_storage
from django.core.files.base import ContentFile
from django.core import signing
import cloudinary
import cloudinary.uploader
from decouple import config
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated, AllowAny, IsAdminUser
from rest_framework.response import Response
from .throttling import PasswordResetRateThrottle
from .serializers import ProductSerializer, CategorySerializer, UserSerializer, UserAddressSerializer
from .emails import (
    send_welcome_email,
    send_login_notification_email,
    send_email_change_verification_email,
    send_password_reset_email,
)
from users.models import UserProfile, PasswordResetRequest
from orders.models import log_activity, notify_admins
from datetime import date, datetime, time, timedelta, timezone as dt_timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from decimal import Decimal, ROUND_HALF_UP
from django.db.models import Count, Sum, Q
from django.utils import timezone as django_tz
import calendar
import logging
import os
import re
import uuid

logger = logging.getLogger(__name__)

EMAIL_CHANGE_SALT = 'email-change-verification'
EMAIL_CHANGE_MAX_AGE_SECONDS = 60 * 60
from .roles import (
    WAREHOUSE_STAFF_GROUP_NAME,
    WAREHOUSE_MANAGER_GROUP_NAME,
    GRAPHIC_DESIGNER_GROUP_NAME,
    ROLE_GROUP_NAMES,
    get_role_for_user,
)
ANALYTICS_ALLOWED_GRANULARITIES = {'day', 'week', 'month', 'year'}
ANALYTICS_ALLOWED_WEEK_START = {'monday', 'sunday'}
ANALYTICS_MAX_SPAN_DAYS = {
    'day': 366,
    'week': 366 * 3,
    'month': 366 * 5,
    'year': 366 * 10,
}
ANALYTICS_DEFAULT_TIMEZONE = 'Asia/Manila'


def _parse_iso_date_query(value: str | None, field_name: str) -> tuple[date | None, str | None]:
    if not value:
        return None, f'{field_name} is required.'

    try:
        return date.fromisoformat(value), None
    except ValueError:
        return None, f'{field_name} must be a valid ISO date (YYYY-MM-DD).'


def _parse_compare_query(value: str | None) -> tuple[bool | None, str | None]:
    if value is None or value == '':
        return False, None

    normalized = str(value).strip().lower()
    if normalized == 'true':
        return True, None
    if normalized == 'false':
        return False, None
    return None, 'compare must be true or false.'


def _start_of_week(input_date: date, week_start: str) -> date:
    weekday = input_date.weekday()  # Monday=0
    if week_start == 'monday':
        offset = weekday
    else:
        # Sunday-start week: Sunday=0, Monday=1, ...
        offset = (weekday + 1) % 7
    return input_date - timedelta(days=offset)


def _end_of_month(input_date: date) -> date:
    if input_date.month == 12:
        return date(input_date.year, 12, 31)
    return date(input_date.year, input_date.month + 1, 1) - timedelta(days=1)


def _end_of_year(input_date: date) -> date:
    return date(input_date.year, 12, 31)


def _format_human_date(input_date: date) -> str:
    return f'{calendar.month_abbr[input_date.month]} {input_date.day}, {input_date.year}'


def _bucket_label(bucket_start: date, granularity: str) -> str:
    if granularity == 'day':
        return f'{calendar.month_abbr[bucket_start.month]} {bucket_start.day}'
    if granularity == 'week':
        return f'Week of {calendar.month_abbr[bucket_start.month]} {bucket_start.day}'
    if granularity == 'month':
        return f'{calendar.month_abbr[bucket_start.month]} {bucket_start.year}'
    return str(bucket_start.year)


def _build_zero_sales_series(start_date: date, end_date: date, granularity: str, week_start: str) -> list[dict]:
    series: list[dict] = []
    cursor = start_date

    while cursor <= end_date:
        bucket_start = cursor

        if granularity == 'day':
            bucket_end = cursor
        elif granularity == 'week':
            natural_week_end = _start_of_week(cursor, week_start) + timedelta(days=6)
            bucket_end = min(end_date, natural_week_end)
        elif granularity == 'month':
            bucket_end = min(end_date, _end_of_month(cursor))
        else:
            bucket_end = min(end_date, _end_of_year(cursor))

        series.append(
            {
                'period_start': bucket_start.isoformat(),
                'period_end': bucket_end.isoformat(),
                'label': _bucket_label(bucket_start, granularity),
                'orders': 0,
                'revenue': 0,
                'average_order_value': 0,
            }
        )

        cursor = bucket_end + timedelta(days=1)

    return series


def _build_compare_period(start_date: date, end_date: date) -> tuple[date, date]:
    period_days = (end_date - start_date).days + 1
    compare_end = start_date - timedelta(days=1)
    compare_start = compare_end - timedelta(days=period_days - 1)
    return compare_start, compare_end


def _to_money(value: Decimal) -> float:
    return float(value.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))


def _to_percentage(current: float, previous: float) -> float:
    if previous == 0:
        return 100.0 if current > 0 else 0.0
    return round(((current - previous) / previous) * 100, 1)


def _build_bucket_date_index(series: list[dict]) -> dict[date, int]:
    index: dict[date, int] = {}
    for bucket_idx, bucket in enumerate(series):
        bucket_start = date.fromisoformat(bucket['period_start'])
        bucket_end = date.fromisoformat(bucket['period_end'])
        cursor = bucket_start
        while cursor <= bucket_end:
            index[cursor] = bucket_idx
            cursor += timedelta(days=1)
    return index


def _order_business_date(order, business_tz: ZoneInfo) -> date | None:
    timestamp = order.delivered_at or order.created_at
    if not timestamp:
        return None

    if timezone.is_naive(timestamp):
        timestamp = timezone.make_aware(timestamp, dt_timezone.utc)

    return timestamp.astimezone(business_tz).date()


def _aggregate_sales_period(
    orders,
    period_start: date,
    period_end: date,
    granularity: str,
    week_start: str,
    business_tz: ZoneInfo,
) -> tuple[dict, list[dict]]:
    series = _build_zero_sales_series(period_start, period_end, granularity, week_start)
    date_to_bucket = _build_bucket_date_index(series)

    bucket_orders = [0 for _ in series]
    bucket_revenue = [Decimal('0.00') for _ in series]
    total_orders = 0
    total_revenue = Decimal('0.00')

    for order in orders:
        business_date = _order_business_date(order, business_tz)
        if not business_date or business_date < period_start or business_date > period_end:
            continue

        bucket_idx = date_to_bucket.get(business_date)
        if bucket_idx is None:
            continue

        order_total = order.total if isinstance(order.total, Decimal) else Decimal(str(order.total or 0))

        total_orders += 1
        total_revenue += order_total
        bucket_orders[bucket_idx] += 1
        bucket_revenue[bucket_idx] += order_total

    for idx, bucket in enumerate(series):
        orders_count = bucket_orders[idx]
        revenue_total = bucket_revenue[idx]
        bucket['orders'] = orders_count
        bucket['revenue'] = _to_money(revenue_total)
        bucket['average_order_value'] = _to_money(revenue_total / orders_count) if orders_count > 0 else 0.0

    summary = {
        'orders': total_orders,
        'revenue': _to_money(total_revenue),
        'average_order_value': _to_money(total_revenue / total_orders) if total_orders > 0 else 0.0,
    }

    return summary, series


def _set_role_group(user: User, target_group_name: str | None) -> None:
    """
    Ensure *user* belongs to exactly *target_group_name* among the role-specific
    Django groups, and is removed from every other role group.
    Pass ``None`` to remove the user from all role groups.
    """
    for gname in ROLE_GROUP_NAMES:
        group, _ = Group.objects.get_or_create(name=gname)
        if gname == target_group_name:
            user.groups.add(group)
        else:
            user.groups.remove(group)


def _apply_assigned_warehouses(user: User, role: str, raw_ids) -> Response | None:
    """
    Apply a list of warehouse IDs to the user's UserProfile.assigned_warehouses.
    Returns a Response (error) if validation fails, else None.

    Rules:
      - Must be a list of IDs (strings or ints).
      - Super-admins: empty list (they don't need scoping); rejected if non-empty to avoid confusion.
      - Warehouse-staff: exactly one warehouse required.
      - Warehouse-manager / Admin / others: any count (empty = no scoping).
      - Unknown warehouse IDs are rejected.
    """
    from products.models import Warehouse
    from users.models import UserProfile

    if raw_ids is None:
        raw_ids = []
    if not isinstance(raw_ids, (list, tuple)):
        return Response(
            {'error': 'assignedWarehouseIds must be a list of warehouse IDs.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    cleaned_ids: list[int] = []
    for value in raw_ids:
        try:
            cleaned_ids.append(int(str(value).strip()))
        except (TypeError, ValueError):
            return Response(
                {'error': f'Invalid warehouse id: {value!r}.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
    cleaned_ids = list(dict.fromkeys(cleaned_ids))  # de-dupe, preserve order

    if role == 'super-admin' and cleaned_ids:
        return Response(
            {'error': 'Super admins should not have warehouse assignments. Leave the list empty.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if role == 'warehouse-staff' and len(cleaned_ids) != 1:
        return Response(
            {'error': 'Warehouse staff must be assigned to exactly one warehouse.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if cleaned_ids:
        found = list(Warehouse.objects.filter(pk__in=cleaned_ids).values_list('pk', flat=True))
        missing = [i for i in cleaned_ids if i not in found]
        if missing:
            return Response(
                {'error': f'Warehouse(s) not found: {missing}.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

    profile, _created = UserProfile.objects.get_or_create(
        user=user,
        defaults={'firebase_uid': f'pending-{user.pk}'},
    )
    profile.assigned_warehouses.set(cleaned_ids)
    return None


def _resolve_email_action_base_url(request) -> str:
    """
    Resolve public base URL for links sent by email.
    Priority:
    1) EMAIL_ACTION_BASE_URL setting
    2) Backend request host fallback
    """
    configured_base = getattr(settings, 'EMAIL_ACTION_BASE_URL', '').strip().rstrip('/')
    if configured_base:
        return configured_base

    return request.build_absolute_uri('/').rstrip('/')


def _resolve_frontend_base_url() -> str:
    configured_frontend = getattr(settings, 'FRONTEND_BASE_URL', '').strip().rstrip('/')
    if configured_frontend:
        return configured_frontend
    return 'http://localhost:5173'


def _resolve_firebase_uid_for_user(user: User, profile: UserProfile | None) -> str:
    """
    Best-effort resolver for the user's Firebase UID.
    """
    if profile and profile.firebase_uid:
        return profile.firebase_uid

    try:
        from firebase_admin import auth as firebase_auth

        candidate_email = (user.email or '').strip().lower()
        if candidate_email:
            try:
                record = firebase_auth.get_user_by_email(candidate_email)
                return record.uid
            except firebase_auth.UserNotFoundError:
                pass

        username_email = (user.username or '').strip().lower()
        if username_email and '@' in username_email:
            try:
                record = firebase_auth.get_user_by_email(username_email)
                return record.uid
            except firebase_auth.UserNotFoundError:
                pass
    except Exception as exc:
        logger.warning("Failed to resolve Firebase UID for user %s: %s", user.id, exc)

    return ''


def _get_role_from_user(user: User) -> str:
    return get_role_for_user(user)


def _get_status_from_user(user: User) -> str:
    return 'active' if user.is_active else 'inactive'


def _split_full_name(full_name: str) -> tuple[str, str]:
    parts = (full_name or '').strip().split(' ', 1)
    first_name = parts[0] if parts and parts[0] else ''
    last_name = parts[1] if len(parts) > 1 else ''
    return first_name, last_name


def _normalize_uploaded_fonts(raw_fonts) -> list[dict]:
    if not isinstance(raw_fonts, list):
        return []

    normalized = []
    seen = set()

    for item in raw_fonts:
        if not isinstance(item, dict):
            continue

        name = item.get('name')
        source = item.get('source')
        if not isinstance(name, str) or not isinstance(source, str):
            continue

        name = name.strip()[:64]
        source = source.strip()
        if not name or not source:
            continue

        if len(source) > 3_000_000:
            continue

        key = (name.lower(), source)
        if key in seen:
            continue

        normalized.append({'name': name, 'source': source})
        seen.add(key)

        if len(normalized) >= 20:
            break

    return normalized


def _normalize_uploaded_images(raw_images) -> list[dict]:
    if not isinstance(raw_images, list):
        return []

    normalized = []
    seen = set()

    for item in raw_images:
        if not isinstance(item, dict):
            continue

        image_id = item.get('id')
        name = item.get('name')
        source = item.get('source')
        if not isinstance(name, str) or not isinstance(source, str):
            continue

        name = name.strip()[:128]
        source = source.strip()
        if not name or not source:
            continue

        if not source.startswith('data:image/'):
            continue

        if len(source) > 3_000_000:
            continue

        key = source
        if key in seen:
            continue

        normalized.append({
            'id': str(image_id) if image_id else '',
            'name': name,
            'source': source,
        })
        seen.add(key)

        if len(normalized) >= 30:
            break

    return normalized


def _serialize_admin_user(user: User) -> dict:
    profile = getattr(user, 'profile', None)
    phone_number = getattr(profile, 'phone_number', '') or ''
    photo_url = getattr(profile, 'photo_url', '') or ''
    uploaded_fonts = getattr(profile, 'uploaded_fonts', []) or []
    raw_uploaded_images = getattr(profile, 'uploaded_images', []) or []
    uploaded_images = [
        img for img in raw_uploaded_images
        if isinstance(img, dict) and isinstance(img.get('source'), str) and img['source'].startswith('data:image/')
    ]

    # Bucket in Python rather than with .filter()/.count(). The caller
    # prefetches `orders` and `addresses`, but filtering or counting a
    # prefetched relation ignores that cache and re-queries — which turned one
    # list request into roughly five queries per user.
    all_orders = list(user.orders.all())
    completed_orders_list = [o for o in all_orders if o.status == 'delivered']
    cancelled_orders_list = [o for o in all_orders if o.status in ('cancelled', 'refunded')]

    total_orders = len(all_orders)
    completed_orders = len(completed_orders_list)
    cancelled_orders = len(cancelled_orders_list)
    total_spent = float(sum((order.total for order in completed_orders_list), 0))

    addresses = list(user.addresses.all())
    address_obj = next((a for a in addresses if a.is_default), None) or (addresses[0] if addresses else None)
    address = {
        'street': '',
        'city': '',
        'state': '',
        'zipCode': '',
        'country': '',
    }
    if address_obj:
        address = {
            'street': address_obj.street_address,
            'city': address_obj.city,
            'state': address_obj.province,
            'zipCode': address_obj.postal_code,
            'country': address_obj.country,
        }

    full_name = f"{user.first_name} {user.last_name}".strip() or user.username
    updated_at = user.last_login or user.date_joined

    assigned_warehouse_ids: list[str] = []
    if profile is not None:
        try:
            assigned_warehouse_ids = [
                str(pk) for pk in profile.assigned_warehouses.values_list('pk', flat=True)
            ]
        except Exception:
            assigned_warehouse_ids = []

    # Staff activity stats (only computed for staff users)
    orders_processed = 0
    total_actions = 0
    if user.is_staff:
        from orders.models import Activity
        staff_activities = Activity.objects.filter(user=user)
        total_actions = staff_activities.count()
        orders_processed = staff_activities.filter(type='order').count()

    return {
        'id': str(user.id),
        'name': full_name,
        'email': user.email,
        'avatar': photo_url,
        'status': _get_status_from_user(user),
        'role': _get_role_from_user(user),
        'createdAt': user.date_joined.isoformat(),
        'updatedAt': updated_at.isoformat() if updated_at else user.date_joined.isoformat(),
        'lastLogin': user.last_login.isoformat() if user.last_login else None,
        'totalOrders': total_orders,
        'completedOrders': completed_orders,
        'cancelledOrders': cancelled_orders,
        'totalSpent': total_spent,
        'phoneNumber': phone_number,
        'address': address,
        'assignedWarehouseIds': assigned_warehouse_ids,
        'uploaded_fonts': uploaded_fonts,
        'uploaded_images': uploaded_images,
        'jobTitle': getattr(profile, 'job_title', '') or '',
        'department': getattr(profile, 'department', '') or '',
        'employeeId': getattr(profile, 'employee_id', '') or '',
        'internalNotes': getattr(profile, 'internal_notes', '') or '',
        # Staff-specific activity stats
        'ordersProcessed': orders_processed,
        'totalActions': total_actions,
    }


def check_and_update_admin_status(user, email):
    """
    Check if user's email matches ADMIN_EMAIL and update admin privileges accordingly.
    Only grants admin if email matches. Does not revoke if it doesn't match (preserves manual grants).
    """
    admin_email = getattr(settings, 'ADMIN_EMAIL', '').lower()
    
    if not admin_email:
        # No admin email configured, skip check
        return
    
    if email and email.lower() == admin_email:
        # Grant admin privileges if email matches
        if not user.is_staff or not user.is_superuser:
            user.is_staff = True
            user.is_superuser = True
            user.save()
            logger.info(f"Admin privileges granted to {email}")
            print(f"[ADMIN] Admin privileges automatically granted to {email}")
    # Note: We don't revoke admin status if email doesn't match
    # This allows manual admin designation via Django admin or management command


# API Views
# HEAD is allowed so uptime monitors (which default to HEAD) get 200 instead of 405.
@api_view(['GET', 'HEAD'])
def api_health(request):
    """Health check endpoint"""
    return Response({
        'status': 'ok',
        'message': 'API is running'
    })


@api_view(['GET'])
def api_products(request):
    """Get all products"""
    # Mock data - replace with actual database queries
    products = [
        {
            'id': i,
            'name': f'Custom Product {i}',
            'description': 'High-quality customizable product',
            'price': 29.99 + (i * 5),
            'category': 'tote-bags' if i % 3 == 0 else 'mugs' if i % 3 == 1 else 'shirts',
            'image_url': '',
            'in_stock': True
        }
        for i in range(1, 13)
    ]
    
    serializer = ProductSerializer(products, many=True)
    return Response(serializer.data)


@api_view(['GET'])
def api_product_detail(request, product_id):
    """Get product by ID"""
    # Mock data - replace with actual database query
    product = {
        'id': product_id,
        'name': f'Custom Product {product_id}',
        'description': 'Create your own unique design with our high-quality customizable products.',
        'price': 29.99 + (product_id * 5),
        'category': 'tote-bags',
        'image_url': '',
        'in_stock': True
    }
    
    serializer = ProductSerializer(product)
    return Response(serializer.data)


@api_view(['GET'])
def api_categories(request):
    """Get all categories (backward compatibility - prefer using /api/categories/)"""
    from products.models import Category
    categories = Category.objects.filter(is_active=True)
    serializer = CategorySerializer(categories, many=True)
    return Response(serializer.data)


@api_view(['GET'])
def api_category_products(request, category_slug):
    """Get products by category (backward compatibility - prefer using /api/categories/{slug}/products/)"""
    from products.models import Category
    try:
        category = Category.objects.get(slug=category_slug, is_active=True)
        products = category.products.filter(is_active=True)
        serializer = ProductSerializer(products, many=True)
        return Response(serializer.data)
    except Category.DoesNotExist:
        return Response(
            {'error': 'Category not found'},
            status=status.HTTP_404_NOT_FOUND
        )


# Auth Views
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def sync_user_profile(request):
    """
    Sync Firebase user with Django User model and UserProfile.
    Called after successful Firebase authentication.
    Creates a new user + profile if one doesn't exist, or updates existing user info.
    """
    firebase_user = getattr(request, 'firebase_user', None)
    
    if not firebase_user:
        return Response(
            {'error': 'Firebase user data not found'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    uid = firebase_user.get('uid')
    primary_email = firebase_user.get('email', '')
    # If the Firebase token includes a linked Google provider, prefer that email
    # so that manually-created accounts that later add Google receive emails there.
    # Note: identities['google.com'] holds Google's numeric provider UID, not an
    # email address — the linked email lives under identities['email'].
    identities = firebase_user.get('firebase', {}).get('identities', {})
    identity_emails = identities.get('email', [])
    email = identity_emails[0] if identity_emails else primary_email
    phone_number = firebase_user.get('phone_number', '')
    name = firebase_user.get('name', '')
    picture = firebase_user.get('picture', '')
    
    # Try to get UserProfile first (most reliable method)
    user_created = False
    profile_created = False
    
    try:
        profile = UserProfile.objects.select_related('user').get(firebase_uid=uid)
        user = profile.user
        print(f"[sync_user_profile] Existing user found via UserProfile: {user.username}")
        
        # Update user info if changed
        user_updated = False
        if email and user.email != email:
            user.email = email
            user_updated = True
        
        name_parts = name.split(' ', 1) if name else ['', '']
        first_name = name_parts[0]
        last_name = name_parts[1] if len(name_parts) > 1 else ''
        
        if first_name and user.first_name != first_name:
            user.first_name = first_name
            user_updated = True
        if last_name and user.last_name != last_name:
            user.last_name = last_name
            user_updated = True
        
        if user_updated:
            user.save()
            print(f"[sync_user_profile] User info updated for {user.username}")
        
        # Update profile info from Firebase
        profile_updated = False
        if phone_number and profile.phone_number != phone_number:
            profile.phone_number = phone_number
            profile_updated = True
        if picture and profile.photo_url != picture:
            profile.photo_url = picture
            profile_updated = True
        
        if profile_updated:
            profile.save()
            print(f"[sync_user_profile] UserProfile updated for {user.username}")
            
    except UserProfile.DoesNotExist:
        # UserProfile doesn't exist - check if User exists (legacy migration path)
        # Determine username
        if email:
            username = email
        elif phone_number:
            username = phone_number
        else:
            username = uid
        
        name_parts = name.split(' ', 1) if name else ['', '']
        first_name = name_parts[0]
        last_name = name_parts[1] if len(name_parts) > 1 else ''
        
        try:
            user = User.objects.get(username=username)
            print(f"[sync_user_profile] Found legacy user without profile: {username}")
            
            # Create UserProfile for existing user
            try:
                profile = UserProfile.objects.create(
                    user=user,
                    firebase_uid=uid,
                    phone_number=phone_number,
                    photo_url=picture
                )
                profile_created = True
                print(f"[sync_user_profile] Created UserProfile for existing user: {username}")
            except IntegrityError:
                # Either created concurrently, or user already has a profile with an older UID.
                profile = UserProfile.objects.filter(firebase_uid=uid).first()
                if profile:
                    user = profile.user
                else:
                    profile = UserProfile.objects.filter(user=user).first()
                    if profile:
                        profile.firebase_uid = uid
                        if phone_number:
                            profile.phone_number = phone_number
                        if picture:
                            profile.photo_url = picture
                        profile.save()
                    else:
                        profile = UserProfile.objects.create(
                            user=user,
                            firebase_uid=uid,
                            phone_number=phone_number,
                            photo_url=picture
                        )
                        profile_created = True
                
        except User.DoesNotExist:
            # Create new user and profile
            print(f"[sync_user_profile] Creating NEW user and profile: {username}")
            
            try:
                user = User.objects.create_user(
                    username=username,
                    email=email or '',
                    first_name=first_name,
                    last_name=last_name,
                )
                user.set_unusable_password()
                user.save()
                user_created = True
                
                # Create UserProfile
                profile = UserProfile.objects.create(
                    user=user,
                    firebase_uid=uid,
                    phone_number=phone_number,
                    photo_url=picture
                )
                profile_created = True
                
                print(f"[sync_user_profile] New user and profile created: {username}")
                
                # Send welcome email to new users
                if email:
                    print(f"[Email] Attempting to send welcome email to NEW user: {email}")
                    try:
                        result = send_welcome_email(user)
                        print(f"[Email] Welcome email sent - Result: {result}")
                    except Exception as e:
                        print(f"[Email] FAILED to send welcome email: {str(e)}")
                        import traceback
                        traceback.print_exc()
                        logger.error(f"Failed to send welcome email to {email}: {str(e)}")
                else:
                    print(f"[Email] No email address for new user {username}, skipping welcome email")
                    
            except IntegrityError:
                # Handle concurrent creation - try to get by firebase_uid
                try:
                    profile = UserProfile.objects.select_related('user').get(firebase_uid=uid)
                    user = profile.user
                except UserProfile.DoesNotExist:
                    # Last resort fallback
                    user = User.objects.get(username=username)
                    profile, _ = UserProfile.objects.get_or_create(
                        user=user,
                        defaults={
                            'firebase_uid': uid,
                            'phone_number': phone_number,
                            'photo_url': picture
                        }
                    )
                    if profile.firebase_uid != uid:
                        profile.firebase_uid = uid
                        if phone_number:
                            profile.phone_number = phone_number
                        if picture:
                            profile.photo_url = picture
                        profile.save()
    
    # Check and update admin status based on ADMIN_EMAIL setting
    check_and_update_admin_status(user, email)
    
    serializer = UserSerializer(user)

    # Check if user must change password
    must_change_password = False
    try:
        must_change_password = user.profile.must_change_password
    except UserProfile.DoesNotExist:
        pass

    return Response({
        'user': serializer.data,
        'created': user_created,
        'firebase_uid': uid,
        'phone_number': phone_number,
        'photo_url': picture,
        'is_admin': user.is_staff,
        'must_change_password': must_change_password,
    })




@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def get_user_profile(request):
    """
    GET: Get the current authenticated user's profile with complete information.
    PATCH: Update user profile (first_name, last_name, photo_url).
    Includes UserProfile data and addresses.
    """
    user = request.user
    firebase_user = getattr(request, 'firebase_user', {})
    
    if request.method == 'PATCH':
        profile, _ = UserProfile.objects.get_or_create(
            user=user,
            defaults={
                'firebase_uid': firebase_user.get('uid') or f"legacy-{user.id}",
            },
        )

        user_updates = {
            field: request.data.get(field)
            for field in ['first_name', 'last_name']
            if field in request.data
        }

        serializer = UserSerializer(user, data=user_updates, partial=True)
        if serializer.is_valid():
            serializer.save()

            photo_url = request.data.get('photo_url', request.data.get('avatar_url'))
            if photo_url is not None and profile.photo_url != str(photo_url):
                profile.photo_url = str(photo_url)
                profile.save(update_fields=['photo_url', 'updated_at'])

            phone_number = request.data.get('phone_number', request.data.get('phoneNumber'))
            if phone_number is not None:
                normalized_phone = str(phone_number).strip()
                if normalized_phone and not re.match(r'^\+63\d{10}$', normalized_phone):
                    return Response(
                        {
                            'phone_number': [
                                'Enter a valid PH phone number in +63 format (e.g., +639171234567).'
                            ]
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if profile.phone_number != normalized_phone:
                    profile.phone_number = normalized_phone
                    profile.save(update_fields=['phone_number', 'updated_at'])

            if 'uploaded_fonts' in request.data:
                normalized_fonts = _normalize_uploaded_fonts(request.data.get('uploaded_fonts'))
                profile.uploaded_fonts = normalized_fonts
                profile.save(update_fields=['uploaded_fonts', 'updated_at'])

            if 'uploaded_images' in request.data:
                normalized_images = _normalize_uploaded_images(request.data.get('uploaded_images'))
                profile.uploaded_images = normalized_images
                profile.save(update_fields=['uploaded_images', 'updated_at'])

            # Check admin status after potential changes
            check_and_update_admin_status(user, user.email)
            return Response({
                'message': 'Profile updated successfully',
                'user': serializer.data,
                'phone_number': profile.phone_number,
                'photo_url': profile.photo_url,
                'avatar_url': profile.photo_url,
                'uploaded_fonts': profile.uploaded_fonts,
                'uploaded_images': profile.uploaded_images,
            })
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    # GET request
    # Get UserProfile if exists
    try:
        profile = user.profile
        phone_number = profile.phone_number
        photo_url = profile.photo_url
        uploaded_fonts = profile.uploaded_fonts
        uploaded_images = profile.uploaded_images
    except UserProfile.DoesNotExist:
        phone_number = ''
        photo_url = ''
        uploaded_fonts = []
        uploaded_images = []
    
    # Get user addresses
    addresses = user.addresses.all()
    addresses_data = UserAddressSerializer(addresses, many=True).data
    
    # Check admin status after potential changes
    check_and_update_admin_status(user, user.email)
    
    serializer = UserSerializer(user)
    return Response({
        'user': serializer.data,
        'firebase_uid': firebase_user.get('uid'),
        'email_verified': firebase_user.get('email_verified', False),
        'provider': firebase_user.get('firebase', {}).get('sign_in_provider', 'unknown'),
        'phone_number': phone_number,
        'photo_url': photo_url,
        'avatar_url': photo_url,
        'uploaded_fonts': uploaded_fonts,
        'uploaded_images': uploaded_images,
        'addresses': addresses_data,
        'is_admin': user.is_staff,
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def check_email_availability(request):
    """
    Check whether an email is already used by another account.
    """
    email = str(request.data.get('email', '')).strip().lower()
    if not email:
        return Response({'error': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)

    exists = (
        User.objects.exclude(pk=request.user.pk)
        .filter(email__iexact=email)
        .exists()
        or User.objects.exclude(pk=request.user.pk)
        .filter(username__iexact=email)
        .exists()
    )

    if exists:
        return Response({
            'available': False,
            'exists': True,
            'message': 'This email is already registered.',
        })

    return Response({'available': True, 'exists': False})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def upload_profile_avatar(request):
    """
    Upload a profile avatar to local media storage and update the user's profile photo URL.
    """
    user = request.user
    firebase_user = getattr(request, 'firebase_user', {})
    avatar = request.FILES.get('avatar')

    if not avatar:
      return Response({'error': 'No avatar file uploaded.'}, status=status.HTTP_400_BAD_REQUEST)

    if not getattr(avatar, 'content_type', '').startswith('image/'):
        return Response({'error': 'Only image uploads are allowed.'}, status=status.HTTP_400_BAD_REQUEST)

    max_size = 5 * 1024 * 1024
    if avatar.size > max_size:
        return Response({'error': 'Image must be 5MB or smaller.'}, status=status.HTTP_400_BAD_REQUEST)

    profile, _ = UserProfile.objects.get_or_create(
        user=user,
        defaults={
            'firebase_uid': firebase_user.get('uid') or f"legacy-{user.id}",
        },
    )

    file_ext = (os.path.splitext(avatar.name)[1].lower() or '.jpg').lstrip('.')
    public_id = f"avatars/{user.id}_{uuid.uuid4().hex}"

    avatar_url = None
    try:
        cloud_name = config("CLOUDINARY_CLOUD_NAME", default="").strip()
        api_key = config("CLOUDINARY_API_KEY", default="").strip()
        api_secret = config("CLOUDINARY_API_SECRET", default="").strip()
        has_url = bool(config("CLOUDINARY_URL", default="").strip())
        if has_url:
            cloudinary.config(secure=True)
        elif cloud_name and api_key and api_secret:
            cloudinary.config(cloud_name=cloud_name, api_key=api_key, api_secret=api_secret, secure=True)
        else:
            raise RuntimeError("Cloudinary not configured")

        result = cloudinary.uploader.upload(avatar, public_id=public_id, overwrite=True, resource_type="image")
        avatar_url = result.get("secure_url", "")
    except Exception:
        pass

    if not avatar_url:
        avatar.seek(0)
        file_name = f"{public_id}.{file_ext}"
        saved_path = default_storage.save(file_name, ContentFile(avatar.read()))
        avatar_url = request.build_absolute_uri(f"{settings.MEDIA_URL}{saved_path}")

    profile.photo_url = avatar_url
    profile.save(update_fields=['photo_url', 'updated_at'])

    return Response({
        'message': 'Avatar uploaded successfully.',
        'photo_url': avatar_url,
        'avatar_url': avatar_url,
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def send_verification_email(request):
    """
    Send Firebase email verification email to the authenticated user.
    Accepts optional 'target_email' in request body to send to a specific email.
    """
    from .firebase import get_firebase_app
    from firebase_admin import auth
    from .emails import send_verification_email_firebase

    firebase_user = getattr(request, 'firebase_user', None)
    if not firebase_user or not firebase_user.get('email'):
        return Response({'error': 'No email address found for this account'}, status=status.HTTP_400_BAD_REQUEST)

    target_email = request.data.get('target_email') or firebase_user['email']

    try:
        get_firebase_app()
        verification_link = auth.generate_email_verification_link(target_email)
        success = send_verification_email_firebase(target_email, verification_link)

        if success:
            return Response({'message': f'Verification email sent to {target_email}.'})
        else:
            return Response({'error': 'Failed to send verification email. Please try again.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    except Exception as e:
        return Response({'error': f'Failed to generate verification link: {str(e)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([PasswordResetRateThrottle])
def send_password_reset_link(request):
    """
    Generate a Firebase password reset link and send it via a branded email.
    Public endpoint — does not require authentication, so it is rate-limited
    by IP: every call sends real mail to an address the caller supplies.
    """
    from .firebase import get_firebase_app
    from firebase_admin import auth as firebase_auth

    email = str(request.data.get('email', '')).strip().lower()
    if not email:
        return Response({'error': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        get_firebase_app()
        reset_link = firebase_auth.generate_password_reset_link(email)
    except firebase_auth.EmailNotFoundError:
        # Don't reveal whether the email exists
        return Response({'message': 'If that email is registered, a reset link has been sent.'})
    except Exception as e:
        err_str = str(e)
        logger.error(f"Firebase reset link error for {email}: {e}")
        if 'RESET_PASSWORD_EXCEED_LIMIT' in err_str:
            return Response(
                {'error': 'Too many reset attempts. Please wait a few minutes and try again.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        return Response(
            {'error': 'Could not generate reset link. Please try again later.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    success = send_password_reset_email(email, reset_link)
    if success:
        return Response({'message': 'Password reset email sent.'})
    return Response(
        {'error': 'Failed to send email. Please check your inbox or try again later.'},
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def update_linked_provider_email(request):
    """
    Update the Django user's email to a linked Google provider email.
    Called after a successful linkWithPopup on the client side.
    """
    new_email = str(request.data.get('email', '')).strip().lower()
    if not new_email:
        return Response({'error': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)

    user = request.user
    user.email = new_email
    user.username = new_email
    user.save(update_fields=['email', 'username'])

    return Response({'message': f'Email updated to {new_email}.'})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def acknowledge_password_change(request):
    """Clear the must_change_password flag after user changes or skips password reset."""
    try:
        profile = request.user.profile
        if profile.must_change_password:
            profile.must_change_password = False
            profile.save(update_fields=['must_change_password', 'updated_at'])
        return Response({'message': 'Password change acknowledged.'})
    except UserProfile.DoesNotExist:
        return Response({'message': 'No action needed.'})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def request_email_change_verification(request):
    """
    Send a verification link to the new email address before applying email change.
    """
    user = request.user
    new_email = str(request.data.get('email', '')).strip().lower()

    if not new_email:
        return Response({'error': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)

    if new_email == (user.email or '').strip().lower():
        return Response(
            {'error': 'New email must be different from your current email.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    email_in_use = (
        User.objects.exclude(pk=user.pk).filter(email__iexact=new_email).exists()
        or User.objects.exclude(pk=user.pk).filter(username__iexact=new_email).exists()
    )
    if email_in_use:
        return Response(
            {'error': 'This email is already registered.', 'exists': True},
            status=status.HTTP_400_BAD_REQUEST,
        )

    # Also guard against addresses that already exist in Firebase auth but may not
    # yet be present in the local Django database.
    try:
        profile = UserProfile.objects.filter(user=user).first()
        current_uid = _resolve_firebase_uid_for_user(user, profile)

        from firebase_admin import auth as firebase_auth
        try:
            firebase_record = firebase_auth.get_user_by_email(new_email)
            if not current_uid or firebase_record.uid != current_uid:
                return Response(
                    {'error': 'This email is already registered.', 'exists': True},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        except firebase_auth.UserNotFoundError:
            pass
    except Exception as exc:
        logger.warning("Firebase duplicate-email check skipped for %s: %s", new_email, exc)

    token = signing.dumps(
        {'user_id': user.id, 'new_email': new_email},
        salt=EMAIL_CHANGE_SALT,
    )
    confirmation_path = f"/api/auth/email-change/confirm/?token={token}"
    email_base_url = _resolve_email_action_base_url(request)
    verification_link = f"{email_base_url}{confirmation_path}"

    sent = send_email_change_verification_email(user, new_email, verification_link)
    if not sent:
        return Response(
            {'error': 'Failed to send verification email. Please try again.'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    return Response({
        'message': 'Verification email sent successfully.',
        'email': new_email,
    })


@api_view(['GET'])
@permission_classes([AllowAny])
def confirm_email_change(request):
    """
    Confirm email change from signed link, then update Django + Firebase user emails.
    """
    token = request.query_params.get('token', '')
    if not token:
        return HttpResponse('Invalid or missing token.', status=400)

    try:
        payload = signing.loads(
            token,
            salt=EMAIL_CHANGE_SALT,
            max_age=EMAIL_CHANGE_MAX_AGE_SECONDS,
        )
    except signing.SignatureExpired:
        return HttpResponse('This verification link has expired. Please request a new one.', status=400)
    except signing.BadSignature:
        return HttpResponse('Invalid verification link.', status=400)

    user_id = payload.get('user_id')
    new_email = str(payload.get('new_email', '')).strip().lower()
    if not user_id or not new_email:
        return HttpResponse('Invalid verification payload.', status=400)

    try:
        user = User.objects.get(pk=user_id)
    except User.DoesNotExist:
        return HttpResponse('User account no longer exists.', status=404)

    email_in_use = (
        User.objects.exclude(pk=user.pk).filter(email__iexact=new_email).exists()
        or User.objects.exclude(pk=user.pk).filter(username__iexact=new_email).exists()
    )
    if email_in_use:
        return HttpResponse('This email is already in use by another account.', status=400)

    profile = UserProfile.objects.filter(user=user).first()
    firebase_uid = _resolve_firebase_uid_for_user(user, profile)

    if not firebase_uid:
        logger.error("No linked Firebase UID found for Django user %s during email change", user.id)
        return HttpResponse(
            'Could not find linked authentication account. Please log in again and retry.',
            status=500,
        )

    try:
        from firebase_admin import auth as firebase_auth
        firebase_auth.update_user(firebase_uid, email=new_email, email_verified=True)
    except Exception as e:
        logger.error(f"Failed to update Firebase email for user {user.id}: {str(e)}")
        return HttpResponse('Could not update email in authentication provider. Please try again later.', status=500)

    # Ensure UserProfile stores resolved UID for legacy accounts missing profile link.
    if not profile:
        try:
            UserProfile.objects.create(
                user=user,
                firebase_uid=firebase_uid,
            )
        except IntegrityError:
            pass
    elif not profile.firebase_uid:
        profile.firebase_uid = firebase_uid
        profile.save(update_fields=['firebase_uid'])

    user.email = new_email
    user.username = new_email
    user.save(update_fields=['email', 'username'])
    check_and_update_admin_status(user, new_email)

    frontend_base = _resolve_frontend_base_url()
    return redirect(f"{frontend_base}/dashboard?emailChanged=success&email={new_email}")


@api_view(['GET'])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_me(request):
    """Lightweight endpoint returning the current admin's role and warehouse assignments."""
    user = request.user
    profile = getattr(user, 'profile', None)
    assigned_warehouse_ids: list[str] = []
    if profile is not None:
        try:
            assigned_warehouse_ids = [
                str(pk) for pk in profile.assigned_warehouses.values_list('pk', flat=True)
            ]
        except Exception:
            assigned_warehouse_ids = []
    return Response({
        'role': _get_role_from_user(user),
        'assignedWarehouseIds': assigned_warehouse_ids,
    })


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_users(request):

    """Admin endpoint for listing and creating users."""
    if request.method == 'GET':
        queryset = (
            User.objects.all()
            .select_related('profile')
            .prefetch_related('addresses', 'orders')
            .order_by('-date_joined')
        )
        return Response([_serialize_admin_user(user) for user in queryset])

    payload = request.data if isinstance(request.data, dict) else {}
    name = (payload.get('name') or '').strip()
    email = (payload.get('email') or '').strip().lower()
    role = (payload.get('role') or 'admin').strip()
    status_value = (payload.get('status') or 'active').strip()
    password = (payload.get('temporaryPassword') or '').strip() or 'OPC1985!'

    if not email:
        return Response({'error': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)

    username = email
    if User.objects.filter(username=username).exists():
        return Response({'error': 'A user with this email already exists.'}, status=status.HTTP_400_BAD_REQUEST)

    # --- Create Firebase user with default password ---
    firebase_uid = ''
    try:
        from firebase_admin import auth as fb_auth

        fb_user = fb_auth.create_user(
            email=email,
            password=password,
            display_name=name or email,
            email_verified=True,
        )
        firebase_uid = fb_user.uid

    except Exception as fb_exc:
        error_msg = str(fb_exc)
        if 'EMAIL_EXISTS' in error_msg.upper():
            return Response(
                {'error': 'A Firebase account with this email already exists.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        logger.error("Firebase user creation failed for %s: %s", email, fb_exc)
        # Continue anyway — account will work once Firebase is set up
        firebase_uid = f'pending-admin-{uuid.uuid4().hex[:12]}'

    first_name, last_name = _split_full_name(name)
    user = User.objects.create_user(
        username=username,
        email=email,
        first_name=first_name,
        last_name=last_name,
        is_active=(status_value == 'active'),
    )
    user.set_unusable_password()

    # Map role string → Django flags + group
    ROLE_TO_GROUP = {
        'warehouse-staff': WAREHOUSE_STAFF_GROUP_NAME,
        'warehouse-manager': WAREHOUSE_MANAGER_GROUP_NAME,
        'graphic-designer': GRAPHIC_DESIGNER_GROUP_NAME,
    }
    if role == 'super-admin':
        user.is_staff = True
        user.is_superuser = True
    elif role in ('admin', 'warehouse-manager', 'warehouse-staff', 'graphic-designer'):
        user.is_staff = True
        user.is_superuser = False
    else:
        user.is_staff = False
        user.is_superuser = False

    user.save()
    _set_role_group(user, ROLE_TO_GROUP.get(role))

    # Create UserProfile with Firebase UID + staff fields
    profile, _profile_created = UserProfile.objects.get_or_create(
        user=user,
        defaults={'firebase_uid': firebase_uid},
    )
    if not _profile_created and firebase_uid and not profile.firebase_uid.startswith('pending'):
        profile.firebase_uid = firebase_uid

    # Staff accounts must change password on first login
    profile.must_change_password = True

    # Staff / organisational fields
    job_title = (payload.get('jobTitle') or '').strip()
    department = (payload.get('department') or '').strip()
    employee_id = (payload.get('employeeId') or '').strip()
    internal_notes = (payload.get('internalNotes') or '').strip()
    if job_title:
        profile.job_title = job_title
    if department:
        profile.department = department
    if employee_id:
        profile.employee_id = employee_id
    if internal_notes:
        profile.internal_notes = internal_notes
    profile.save()

    log_activity(
        activity_type='user',
        action='created',
        message=f"Admin created staff user: {email} (role: {role})",
        user=request.user,
        status='info',
        target_type='User',
        target_id=str(user.id),
    )

    # Apply warehouse assignments if provided
    assigned_warehouse_ids_raw = payload.get('assignedWarehouseIds')
    if assigned_warehouse_ids_raw is not None:
        error = _apply_assigned_warehouses(user, role, assigned_warehouse_ids_raw)
        if error is not None:
            return error

    return Response(_serialize_admin_user(user), status=status.HTTP_201_CREATED)


@api_view(['PATCH', 'DELETE'])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_user_detail(request, user_id):
    """Admin endpoint for updating and deleting a specific user."""
    try:
        target = (
            User.objects
            .select_related('profile')
            .prefetch_related('addresses', 'orders')
            .get(pk=user_id)
        )
    except User.DoesNotExist:
        return Response({'error': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'DELETE':
        if request.user.id == target.id:
            return Response({'error': 'You cannot delete your own account.'}, status=status.HTTP_400_BAD_REQUEST)
        log_activity(
            activity_type='user',
            action='deleted',
            message=f"Admin deleted user: {target.email or target.username}",
            user=request.user,
            status='warning',
            target_type='User',
            target_id=str(target.id),
        )
        target.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    payload = request.data if isinstance(request.data, dict) else {}

    if 'name' in payload:
        first_name, last_name = _split_full_name(payload.get('name') or '')
        target.first_name = first_name
        target.last_name = last_name

    if 'email' in payload:
        email = (payload.get('email') or '').strip().lower()
        if not email:
            return Response({'error': 'Email cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)
        username_taken = User.objects.exclude(pk=target.pk).filter(username=email).exists()
        if username_taken:
            return Response({'error': 'A user with this email already exists.'}, status=status.HTTP_400_BAD_REQUEST)
        target.email = email
        target.username = email

    if 'status' in payload:
        target.is_active = str(payload.get('status')).strip() == 'active'

    if 'role' in payload:
        role = str(payload.get('role')).strip()
        ROLE_TO_GROUP = {
            'warehouse-staff': WAREHOUSE_STAFF_GROUP_NAME,
            'warehouse-manager': WAREHOUSE_MANAGER_GROUP_NAME,
            'graphic-designer': GRAPHIC_DESIGNER_GROUP_NAME,
        }
        if role == 'super-admin':
            target.is_staff = True
            target.is_superuser = True
        elif role in ('admin', 'warehouse-manager', 'warehouse-staff', 'graphic-designer'):
            target.is_staff = True
            target.is_superuser = False
        else:
            target.is_staff = False
            target.is_superuser = False
        _set_role_group(target, ROLE_TO_GROUP.get(role))

    target.save()

    profile = getattr(target, 'profile', None)
    if profile:
        phone_number = payload.get('phoneNumber')
        avatar = payload.get('avatar')
        profile_updated = False
        if phone_number is not None:
            normalized_phone = str(phone_number).strip()
            if normalized_phone and not re.match(r'^\+63\d{10}$', normalized_phone):
                return Response(
                    {'error': 'Phone number must be in PH +63 format (e.g., +639171234567).'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if profile.phone_number != normalized_phone:
                profile.phone_number = normalized_phone
                profile_updated = True
        if avatar is not None and profile.photo_url != str(avatar):
            profile.photo_url = str(avatar)
            profile_updated = True
        if 'uploaded_fonts' in payload:
            profile.uploaded_fonts = _normalize_uploaded_fonts(payload.get('uploaded_fonts'))
            profile_updated = True
        if 'uploaded_images' in payload:
            profile.uploaded_images = _normalize_uploaded_images(payload.get('uploaded_images'))
            profile_updated = True
        # Staff / organisational fields
        for api_key, model_field in (
            ('jobTitle', 'job_title'),
            ('department', 'department'),
            ('employeeId', 'employee_id'),
            ('internalNotes', 'internal_notes'),
        ):
            if api_key in payload:
                new_val = (str(payload[api_key]) if payload[api_key] is not None else '').strip()
                if getattr(profile, model_field, '') != new_val:
                    setattr(profile, model_field, new_val)
                    profile_updated = True
        if profile_updated:
            profile.save()

    # Apply warehouse assignments if provided
    if 'assignedWarehouseIds' in payload:
        current_role = _get_role_from_user(target)
        error = _apply_assigned_warehouses(
            target,
            current_role,
            payload.get('assignedWarehouseIds'),
        )
        if error is not None:
            return error

    log_activity(
        activity_type='user',
        action='updated',
        message=f"Admin updated user: {target.email or target.username}",
        user=request.user,
        status='info',
        target_type='User',
        target_id=str(target.id),
    )
    return Response(_serialize_admin_user(target))


@api_view(['GET'])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_dashboard_stats(request):
    """Aggregated dashboard statistics computed in the database."""
    from orders.models import Order
    from products.models import Product

    now = django_tz.now()
    current_month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    prev_month_start = (current_month_start - timedelta(days=1)).replace(day=1)
    next_month_start = (current_month_start.replace(month=current_month_start.month % 12 + 1) if current_month_start.month < 12 else current_month_start.replace(year=current_month_start.year + 1, month=1))

    delivered_statuses = ['delivered']
    completed_q = Q(status__in=delivered_statuses)

    total_products = Product.objects.exclude(status__in=['deleted', 'permanently_deleted']).count()
    total_products_current = Product.objects.exclude(status__in=['deleted', 'permanently_deleted']).filter(created_at__gte=current_month_start, created_at__lt=next_month_start).count()
    total_products_prev = Product.objects.exclude(status__in=['deleted', 'permanently_deleted']).filter(created_at__gte=prev_month_start, created_at__lt=current_month_start).count()

    total_orders = Order.objects.filter(completed_q).count()
    total_orders_current = Order.objects.filter(completed_q, created_at__gte=current_month_start, created_at__lt=next_month_start).count()
    total_orders_prev = Order.objects.filter(completed_q, created_at__gte=prev_month_start, created_at__lt=current_month_start).count()

    revenue_data = Order.objects.filter(completed_q).aggregate(total=Sum('total'))
    total_revenue = float(revenue_data['total'] or 0)
    revenue_current = Order.objects.filter(completed_q, created_at__gte=current_month_start, created_at__lt=next_month_start).aggregate(total=Sum('total'))
    revenue_prev = Order.objects.filter(completed_q, created_at__gte=prev_month_start, created_at__lt=current_month_start).aggregate(total=Sum('total'))
    current_revenue = float(revenue_current['total'] or 0)
    prev_revenue = float(revenue_prev['total'] or 0)

    active_users = User.objects.filter(is_active=True).count()
    total_users_current = User.objects.filter(date_joined__gte=current_month_start, date_joined__lt=next_month_start).count()
    total_users_prev = User.objects.filter(date_joined__gte=prev_month_start, date_joined__lt=current_month_start).count()

    def growth(current, previous):
        if previous <= 0:
            return 100.0 if current > 0 else 0.0
        return round((current - previous) / previous * 100, 1)

    return Response({
        'totalProducts': total_products,
        'totalSales': total_orders,
        'revenue': round(total_revenue, 2),
        'activeUsers': active_users,
        'salesGrowth': growth(total_orders_current, total_orders_prev),
        'revenueGrowth': growth(current_revenue, prev_revenue),
        'productsGrowth': growth(total_products_current, total_products_prev),
        'usersGrowth': growth(total_users_current, total_users_prev),
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_sales_analytics(request):
    """Revenue/order time series for the admin analytics dashboard."""
    from orders.models import Order

    start_date_raw = request.query_params.get('start_date')
    end_date_raw = request.query_params.get('end_date')
    granularity = (request.query_params.get('granularity') or '').strip().lower()
    week_start = (request.query_params.get('week_start') or 'monday').strip().lower()
    timezone_name = (request.query_params.get('timezone') or ANALYTICS_DEFAULT_TIMEZONE).strip()

    start_date, start_error = _parse_iso_date_query(start_date_raw, 'start_date')
    if start_error:
        return Response({'error': start_error}, status=status.HTTP_400_BAD_REQUEST)

    end_date, end_error = _parse_iso_date_query(end_date_raw, 'end_date')
    if end_error:
        return Response({'error': end_error}, status=status.HTTP_400_BAD_REQUEST)

    compare, compare_error = _parse_compare_query(request.query_params.get('compare'))
    if compare_error:
        return Response({'error': compare_error}, status=status.HTTP_400_BAD_REQUEST)

    if start_date > end_date:
        return Response(
            {'error': 'start_date must be less than or equal to end_date.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if granularity not in ANALYTICS_ALLOWED_GRANULARITIES:
        return Response(
            {'error': 'granularity must be one of day, week, month, or year.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    if week_start not in ANALYTICS_ALLOWED_WEEK_START:
        return Response(
            {'error': 'week_start must be one of monday or sunday.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        business_tz = ZoneInfo(timezone_name)
    except ZoneInfoNotFoundError:
        return Response(
            {'error': 'timezone must be a valid IANA timezone.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    period_days = (end_date - start_date).days + 1
    max_span_days = ANALYTICS_MAX_SPAN_DAYS.get(granularity, 366)
    if period_days > max_span_days:
        return Response(
            {'error': f'Date range too large for granularity={granularity}. Maximum supported span is {max_span_days} days.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    compare_start = compare_end = None
    if compare:
        compare_start, compare_end = _build_compare_period(start_date, end_date)

    query_start = min(start_date, compare_start) if compare_start else start_date
    query_end = max(end_date, compare_end) if compare_end else end_date

    query_start_dt = datetime.combine(query_start, time.min, tzinfo=business_tz)
    query_end_exclusive_dt = datetime.combine(query_end + timedelta(days=1), time.min, tzinfo=business_tz)
    query_start_utc = query_start_dt.astimezone(dt_timezone.utc)
    query_end_exclusive_utc = query_end_exclusive_dt.astimezone(dt_timezone.utc)

    delivered_orders = Order.objects.filter(status='delivered').filter(
        Q(delivered_at__gte=query_start_utc, delivered_at__lt=query_end_exclusive_utc)
        | Q(delivered_at__isnull=True, created_at__gte=query_start_utc, created_at__lt=query_end_exclusive_utc)
    ).only('id', 'total', 'created_at', 'delivered_at')

    summary, series = _aggregate_sales_period(
        delivered_orders,
        start_date,
        end_date,
        granularity,
        week_start,
        business_tz,
    )

    compare_payload = None

    if compare:
        compare_summary, compare_series = _aggregate_sales_period(
            delivered_orders,
            compare_start,
            compare_end,
            granularity,
            week_start,
            business_tz,
        )
        compare_payload = {
            'meta': {
                'start_date': compare_start.isoformat(),
                'end_date': compare_end.isoformat(),
                'label': 'Previous period',
            },
            'summary': compare_summary,
            'series': compare_series,
            'deltas': {
                'orders_pct': _to_percentage(summary['orders'], compare_summary['orders']),
                'revenue_pct': _to_percentage(summary['revenue'], compare_summary['revenue']),
                'average_order_value_pct': _to_percentage(
                    summary['average_order_value'],
                    compare_summary['average_order_value'],
                ),
            },
        }

    response = {
        'meta': {
            'request': {
                'start_date': start_date.isoformat(),
                'end_date': end_date.isoformat(),
                'granularity': granularity,
                'compare': compare,
                'timezone': timezone_name,
                'week_start': week_start,
            },
            'period': {
                'label': f'{_format_human_date(start_date)} - {_format_human_date(end_date)}',
                'bucket_count': len(series),
            },
            'last_updated': timezone.now().astimezone(dt_timezone.utc).isoformat().replace('+00:00', 'Z'),
        },
        'summary': summary,
        'series': series,
        'compare': compare_payload,
    }

    return Response(response, status=status.HTTP_200_OK)





# ── Staff Password-Reset Request Endpoints ──────────────────────────

DEFAULT_STAFF_PASSWORD = 'OPC1985!'


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([PasswordResetRateThrottle])
def staff_request_password_reset(request):
    """
    Unauthenticated endpoint for staff to request a password reset.
    Only staff users (is_staff=True) may submit requests.
    Prevents duplicate pending requests. Rate-limited by IP — it is
    unauthenticated and notifies admins on every accepted call.
    """
    email = (request.data.get('email') or '').strip().lower()
    reason = (request.data.get('reason') or '').strip()

    if not email:
        return Response({'error': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        user = User.objects.get(username=email)
    except User.DoesNotExist:
        # Don't reveal whether the email exists
        return Response({'message': 'If this email belongs to a staff account, your request has been submitted.'})

    if not user.is_staff:
        return Response({'message': 'If this email belongs to a staff account, your request has been submitted.'})

    # Prevent duplicate pending requests
    if PasswordResetRequest.objects.filter(user=user, status='pending').exists():
        return Response({'message': 'You already have a pending reset request. Please wait for admin approval.'})

    PasswordResetRequest.objects.create(user=user, reason=reason)

    full_name = f"{user.first_name} {user.last_name}".strip() or user.username
    notify_admins(
        notification_type='password_reset_request',
        severity='warning',
        title='Password Reset Request',
        message=f"{full_name} ({email}) has requested a password reset.{' Reason: ' + reason if reason else ''}",
        target_type='User',
        target_id=str(user.id),
    )

    log_activity(
        activity_type='user',
        action='updated',
        message=f"Staff password-reset requested by: {email}",
        user=user,
        status='info',
        target_type='User',
        target_id=str(user.id),
    )

    return Response({'message': 'If this email belongs to a staff account, your request has been submitted.'})


def _reset_firebase_password(email: str, new_password: str):
    """Reset a Firebase user's password by email."""
    from firebase_admin import auth as fb_auth
    try:
        fb_user = fb_auth.get_user_by_email(email)
        fb_auth.update_user(fb_user.uid, password=new_password)
        return True
    except Exception as exc:
        logger.error("Failed to reset Firebase password for %s: %s", email, exc)
        return False


@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_password_reset_requests(request):
    """
    GET  — list all password-reset requests (newest first).
           Optional ?status=pending to filter.
    PATCH — approve or deny a specific request.
    """
    if request.method == 'GET':
        qs = PasswordResetRequest.objects.select_related('user', 'reviewed_by').all()
        status_filter = request.query_params.get('status')
        if status_filter in ('pending', 'approved', 'denied'):
            qs = qs.filter(status=status_filter)

        data = []
        for req in qs[:100]:
            data.append({
                'id': req.id,
                'userId': req.user.id,
                'email': req.user.email or req.user.username,
                'name': f"{req.user.first_name} {req.user.last_name}".strip() or req.user.username,
                'reason': req.reason,
                'status': req.status,
                'adminNote': req.admin_note,
                'reviewedBy': (req.reviewed_by.email or req.reviewed_by.username) if req.reviewed_by else None,
                'reviewedAt': req.reviewed_at.isoformat() if req.reviewed_at else None,
                'createdAt': req.created_at.isoformat(),
            })
        return Response(data)

    # PATCH — approve or deny
    payload = request.data if isinstance(request.data, dict) else {}
    req_id = payload.get('id')
    action = (payload.get('action') or '').strip().lower()  # "approve" or "deny"
    admin_note = (payload.get('adminNote') or '').strip()

    if not req_id or action not in ('approve', 'deny'):
        return Response({'error': 'id and action (approve/deny) are required.'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        reset_req = PasswordResetRequest.objects.select_related('user').get(pk=req_id, status='pending')
    except PasswordResetRequest.DoesNotExist:
        return Response({'error': 'Pending request not found.'}, status=status.HTTP_404_NOT_FOUND)

    reset_req.reviewed_by = request.user
    reset_req.reviewed_at = timezone.now()
    reset_req.admin_note = admin_note

    if action == 'approve':
        email = reset_req.user.email or reset_req.user.username
        success = _reset_firebase_password(email, DEFAULT_STAFF_PASSWORD)
        if not success:
            return Response({'error': 'Failed to reset Firebase password.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        # Set must_change_password flag
        try:
            profile = reset_req.user.profile
            profile.must_change_password = True
            profile.save(update_fields=['must_change_password', 'updated_at'])
        except UserProfile.DoesNotExist:
            pass

        reset_req.status = 'approved'
        reset_req.save()

        log_activity(
            activity_type='user',
            action='updated',
            message=f"Admin approved password reset for: {email}",
            user=request.user,
            status='info',
            target_type='User',
            target_id=str(reset_req.user.id),
        )
    else:
        reset_req.status = 'denied'
        reset_req.save()

        log_activity(
            activity_type='user',
            action='updated',
            message=f"Admin denied password reset for: {reset_req.user.email or reset_req.user.username}",
            user=request.user,
            status='info',
            target_type='User',
            target_id=str(reset_req.user.id),
        )

    return Response({
        'id': reset_req.id,
        'status': reset_req.status,
        'reviewedBy': request.user.email or request.user.username,
        'reviewedAt': reset_req.reviewed_at.isoformat(),
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated, IsAdminUser])
def admin_reset_user_password(request, user_id):
    """Admin directly resets a staff user's password to the default OPC1985!."""
    try:
        target = User.objects.select_related('profile').get(pk=user_id)
    except User.DoesNotExist:
        return Response({'error': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

    if not target.is_staff:
        return Response({'error': 'Password reset is only available for staff accounts.'}, status=status.HTTP_400_BAD_REQUEST)

    email = target.email or target.username
    success = _reset_firebase_password(email, DEFAULT_STAFF_PASSWORD)
    if not success:
        return Response({'error': 'Failed to reset Firebase password.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    # Set must_change_password flag
    try:
        profile = target.profile
        profile.must_change_password = True
        profile.save(update_fields=['must_change_password', 'updated_at'])
    except UserProfile.DoesNotExist:
        pass

    # Cancel any pending requests for this user
    PasswordResetRequest.objects.filter(user=target, status='pending').update(
        status='approved',
        reviewed_by=request.user,
        reviewed_at=timezone.now(),
        admin_note='Password reset directly by admin.',
    )

    log_activity(
        activity_type='user',
        action='updated',
        message=f"Admin directly reset password for: {email}",
        user=request.user,
        status='info',
        target_type='User',
        target_id=str(target.id),
    )

    return Response({'message': f"Password for {email} has been reset to the default."})


# Template Views (for backward compatibility)
def home(request):
    """View function for the home page"""
    return render(request, 'home.html')


def login(request):
    """View function for the login page"""
    return render(request, 'login.html')


def category(request):
    """View function for the category page"""
    return render(request, 'category.html')


def product(request):
    """View function for the product page"""
    return render(request, 'product.html')
