import logging
from rest_framework import viewsets, status, filters
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser

logger = logging.getLogger(__name__)
from rest_framework.pagination import PageNumberPagination
from rest_framework.views import APIView
from django.shortcuts import get_object_or_404
from django.db import transaction
from django.db.models import (
    Avg, Count, DecimalField, F, IntegerField, OuterRef, Q, Subquery, Sum,
)
from django.db.models.functions import Coalesce
from django.utils import timezone
import uuid
import cloudinary
import cloudinary.uploader
from decouple import config
from django.core.files.storage import default_storage
from django.utils.text import slugify
from datetime import date
from decimal import Decimal
from .models import (
    Category,
    Product,
    ProductImage,
    ProductVariant,
    Promotion,
    StorefrontSettings,
    StorefrontSettingsRevision,
    Wishlist,
    WishlistItem,
    Warehouse,
    WarehouseInventory,
    WarehouseInventoryMovement,
)
from .promotion_serializers import (
    PromotionSerializer,
    PublicPromotionSerializer,
)
from .warehouse_serializers import (
    WarehouseSerializer,
    WarehouseCreateUpdateSerializer,
    WarehouseInventorySerializer,
    WarehouseInventoryCreateUpdateSerializer,
    WarehouseInventoryMovementSerializer,
)
from users.models import UserAddress
from orders.models import log_activity
from django.contrib.auth.models import User
from reviews.models import Review
from ecommerce.serializers import (
    CategorySerializer,
    CategoryCreateUpdateSerializer,
    ProductListSerializer,
    ProductDetailSerializer,
    ProductCreateSerializer,
    ProductVariantSerializer,
    WishlistSerializer,
    UserAddressSerializer,
    UserAddressCreateUpdateSerializer,
    WishlistItemSerializer,
    WishlistItemCreateSerializer,
    WishlistMergeSerializer,
)
from ecommerce.views import _get_role_from_user

# Fields the graphic-designer role may edit on a product — 3D Preview and
# Customizable Pictures only. Everything else (pricing, stock, status, etc.)
# must be rejected even if a request smuggles it in directly, since the
# client only disables those fields visually.
GRAPHIC_DESIGNER_EDITABLE_PRODUCT_FIELDS = {
    'customization_available_images',
    'customization_supports_3d',
    'customization_3d_model_url',
    'is_customizable',
}


def _upload_to_cloudinary(file_obj, public_id, resource_type="image"):
    """Upload a file to Cloudinary. Returns the secure URL or None on failure."""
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
            return None

        result = cloudinary.uploader.upload(file_obj, public_id=public_id, overwrite=True, resource_type=resource_type)
        return result.get("secure_url", "") or None
    except Exception:
        return None


class ProductPagination(PageNumberPagination):
    page_size = 12
    page_size_query_param = 'page_size'
    max_page_size = 100


# Storefront revision history: light-weight fields snapshotted before every
# admin save so a bad edit can be rolled back. The custom_background_image
# base64 blob is deliberately excluded to keep revision rows small — restores
# never touch it.
STOREFRONT_REVISION_LIMIT = 20
STOREFRONT_REVISION_DATE_FIELDS = {
    'christmas_theme_date',
    'new_year_theme_date',
    'anniversary_theme_date',
    'custom_theme_date',
}
STOREFRONT_REVISION_FIELDS = [
    'hero_category_slugs',
    'trust_stats_overrides',
    'landing_theme',
    'christmas_theme_date',
    'new_year_theme_date',
    'anniversary_theme_date',
    'custom_theme_date',
    'site_name',
    'site_logo_url',
    'hero_headline',
    'hero_subtitle',
    'hero_image_url',
    'sample_designs',
]


def _snapshot_storefront_settings(settings_obj, section, user):
    data = {}
    for field in STOREFRONT_REVISION_FIELDS:
        value = getattr(settings_obj, field)
        if field in STOREFRONT_REVISION_DATE_FIELDS and value is not None:
            value = value.isoformat()
        data[field] = value

    StorefrontSettingsRevision.objects.create(
        section=section,
        data=data,
        saved_by_email=(getattr(user, 'email', '') or '')[:254],
    )

    stale_ids = list(
        StorefrontSettingsRevision.objects
        .order_by('-created_at', '-id')
        .values_list('id', flat=True)[STOREFRONT_REVISION_LIMIT:]
    )
    if stale_ids:
        StorefrontSettingsRevision.objects.filter(id__in=stale_ids).delete()


class StorefrontSettingsView(APIView):
    """Public read/admin write endpoint for storefront display settings."""

    HERO_CATEGORY_LIMIT = StorefrontSettings.HERO_CATEGORY_LIMIT
    SAMPLE_DESIGN_LIMIT = 12

    def get_permissions(self):
        if self.request.method == 'GET':
            permission_classes = [AllowAny]
        else:
            permission_classes = [IsAdminUser]
        return [permission() for permission in permission_classes]

    def _resolve_categories(self, slugs):
        categories = Category.objects.filter(
            is_active=True,
            slug__in=slugs,
        ).order_by('display_order', 'name')
        by_slug = {category.slug: category for category in categories}
        return [by_slug[slug] for slug in slugs if slug in by_slug]

    @staticmethod
    def _compute_total_customers():
        """Count active non-staff registered users as a proxy for happy customers."""
        return User.objects.filter(is_active=True, is_staff=False, is_superuser=False).count()

    @staticmethod
    def _compute_total_products():
        """Count all active products in the catalog."""
        return Product.objects.filter(status='active').count()

    @staticmethod
    def _compute_average_rating():
        """Average rating across all approved reviews, rounded to 1 decimal."""
        result = Review.objects.filter(is_approved=True).aggregate(avg=Avg('rating'))
        return round(result['avg'] or 0, 1)

    def _serialize(self, settings_obj):
        configured_slugs = [
            slug.strip()
            for slug in (settings_obj.hero_category_slugs or [])
            if isinstance(slug, str) and slug.strip()
        ]

        selected_categories = self._resolve_categories(configured_slugs)

        if selected_categories:
            active_slugs = [category.slug for category in selected_categories]
            source = 'custom'
        else:
            selected_categories = list(
                Category.objects.filter(is_active=True)
                .order_by('display_order', 'name')[: self.HERO_CATEGORY_LIMIT]
            )
            active_slugs = [category.slug for category in selected_categories]
            source = 'fallback'

        overrides = settings_obj.trust_stats_overrides or {}

        return {
            'hero_category_limit': self.HERO_CATEGORY_LIMIT,
            'hero_category_slugs': active_slugs,
            'hero_categories': CategorySerializer(selected_categories, many=True).data,
            'source': source,
            'updated_at': settings_obj.updated_at,
            'total_customers': self._compute_total_customers(),
            'total_products': self._compute_total_products(),
            'average_rating': self._compute_average_rating(),
            'trust_stats_overrides': {
                'happy_customers': overrides.get('happy_customers', None),
                'show_happy_customers': overrides.get('show_happy_customers', True),
                'show_average_rating': overrides.get('show_average_rating', True),
                'show_products_created': overrides.get('show_products_created', True),
            },
            'landing_theme': settings_obj.get_active_theme(),
            'custom_background_image': settings_obj.custom_background_image,
            'site_name': settings_obj.site_name,
            'site_logo_url': settings_obj.site_logo_url,
            'hero_headline': settings_obj.hero_headline,
            'hero_subtitle': settings_obj.hero_subtitle,
            'hero_image_url': settings_obj.hero_image_url,
            'sample_designs': settings_obj.sample_designs or [],
            'christmas_theme_date': settings_obj.christmas_theme_date,
            'new_year_theme_date': settings_obj.new_year_theme_date,
            'anniversary_theme_date': settings_obj.anniversary_theme_date,
            'custom_theme_date': settings_obj.custom_theme_date,
        }

    def get(self, request):
        settings_obj = StorefrontSettings.get_solo()
        return Response(self._serialize(settings_obj))

    def patch(self, request):
        raw_trust = request.data.get('trust_stats_overrides')
        if raw_trust is not None:
            if not isinstance(raw_trust, dict):
                return Response(
                    {'trust_stats_overrides': 'Expected an object.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            allowed_keys = {'happy_customers', 'show_happy_customers', 'show_average_rating', 'show_products_created'}
            happy = raw_trust.get('happy_customers')
            if happy is not None and (not isinstance(happy, int) or happy < 0):
                return Response(
                    {'trust_stats_overrides': 'happy_customers must be a non-negative integer or null.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            cleaned_trust = {k: v for k, v in raw_trust.items() if k in allowed_keys}
            settings_obj = StorefrontSettings.get_solo()
            _snapshot_storefront_settings(settings_obj, 'homepage-stats', request.user)
            settings_obj.trust_stats_overrides = cleaned_trust
            settings_obj.save(update_fields=['trust_stats_overrides', 'updated_at'])
            return Response(self._serialize(settings_obj))

        raw_slugs = request.data.get('hero_category_slugs')
        if raw_slugs is not None:
            if not isinstance(raw_slugs, list):
                return Response(
                    {'hero_category_slugs': 'Expected an array of category slugs.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            cleaned_slugs = []
            seen = set()

            for raw_slug in raw_slugs:
                if not isinstance(raw_slug, str):
                    return Response(
                        {'hero_category_slugs': 'Every slug must be a string.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                slug = raw_slug.strip()
                if not slug or slug in seen:
                    continue

                seen.add(slug)
                cleaned_slugs.append(slug)

            if len(cleaned_slugs) > self.HERO_CATEGORY_LIMIT:
                return Response(
                    {
                        'hero_category_slugs': (
                            f'Choose at most {self.HERO_CATEGORY_LIMIT} categories.'
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if cleaned_slugs:
                valid_slugs = set(
                    Category.objects.filter(
                        is_active=True,
                        slug__in=cleaned_slugs,
                    ).values_list('slug', flat=True)
                )
                invalid_slugs = [slug for slug in cleaned_slugs if slug not in valid_slugs]

                if invalid_slugs:
                    return Response(
                        {
                            'hero_category_slugs': (
                                'Some categories are missing or inactive: '
                                + ', '.join(invalid_slugs)
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            settings_obj = StorefrontSettings.get_solo()
            _snapshot_storefront_settings(settings_obj, 'hero-categories', request.user)
            settings_obj.hero_category_slugs = cleaned_slugs
            settings_obj.save(update_fields=['hero_category_slugs', 'updated_at'])
            return Response(self._serialize(settings_obj))

        # Handle landing_theme and custom_background_image
        landing_theme = request.data.get('landing_theme')
        custom_background_image = request.data.get('custom_background_image')
        
        if landing_theme is not None or custom_background_image is not None:
            settings_obj = StorefrontSettings.get_solo()
            _snapshot_storefront_settings(settings_obj, 'theme', request.user)

            if landing_theme is not None:
                if not isinstance(landing_theme, str):
                    return Response(
                        {'landing_theme': 'Expected a string.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                settings_obj.landing_theme = landing_theme if landing_theme else None
            
            if custom_background_image is not None:
                if not isinstance(custom_background_image, str):
                    return Response(
                        {'custom_background_image': 'Expected a string.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                settings_obj.custom_background_image = custom_background_image if custom_background_image else None
            
            update_fields = ['updated_at']
            if landing_theme is not None:
                update_fields.append('landing_theme')
            if custom_background_image is not None:
                update_fields.append('custom_background_image')
            
            settings_obj.save(update_fields=update_fields)
            return Response(self._serialize(settings_obj))

        # Handle site branding / hero copy
        branding_fields = {
            'site_name': 120,
            'site_logo_url': 500,
            'hero_headline': 200,
            'hero_subtitle': 300,
            'hero_image_url': 500,
        }
        provided_branding = {
            field: request.data.get(field)
            for field in branding_fields
            if request.data.get(field) is not None
        }
        if provided_branding:
            settings_obj = StorefrontSettings.get_solo()
            _snapshot_storefront_settings(settings_obj, 'branding', request.user)
            update_fields = ['updated_at']

            for field, value in provided_branding.items():
                if not isinstance(value, str):
                    return Response(
                        {field: 'Expected a string.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                cleaned = value.strip()
                if len(cleaned) > branding_fields[field]:
                    return Response(
                        {field: f'Must be at most {branding_fields[field]} characters.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                setattr(settings_obj, field, cleaned)
                update_fields.append(field)

            settings_obj.save(update_fields=update_fields)
            return Response(self._serialize(settings_obj))

        # Handle sample designs showcase
        raw_samples = request.data.get('sample_designs')
        if raw_samples is not None:
            if not isinstance(raw_samples, list):
                return Response(
                    {'sample_designs': 'Expected an array of sample design objects.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if len(raw_samples) > self.SAMPLE_DESIGN_LIMIT:
                return Response(
                    {'sample_designs': f'Add at most {self.SAMPLE_DESIGN_LIMIT} sample designs.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            cleaned_samples = []
            for index, entry in enumerate(raw_samples):
                if not isinstance(entry, dict):
                    return Response(
                        {'sample_designs': f'Entry {index + 1} must be an object.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                title = entry.get('title')
                image_url = entry.get('image_url')
                if not isinstance(title, str) or not title.strip():
                    return Response(
                        {'sample_designs': f'Entry {index + 1} is missing a title.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if not isinstance(image_url, str) or not image_url.strip():
                    return Response(
                        {'sample_designs': f'Entry {index + 1} is missing an image.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                description = entry.get('description') or ''
                product_slug = entry.get('product_slug') or ''
                if not isinstance(description, str) or not isinstance(product_slug, str):
                    return Response(
                        {'sample_designs': f'Entry {index + 1} has invalid fields.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                entry_id = entry.get('id')
                cleaned_samples.append({
                    'id': str(entry_id) if entry_id else f'sample-{index + 1}',
                    'title': title.strip()[:120],
                    'description': description.strip()[:300],
                    'image_url': image_url.strip()[:1000],
                    'product_slug': product_slug.strip()[:250],
                })

            product_slugs = [s['product_slug'] for s in cleaned_samples if s['product_slug']]
            if product_slugs:
                valid_slugs = set(
                    Product.objects.filter(
                        status='active',
                        slug__in=product_slugs,
                    ).values_list('slug', flat=True)
                )
                invalid = sorted({slug for slug in product_slugs if slug not in valid_slugs})
                if invalid:
                    return Response(
                        {
                            'sample_designs': (
                                'Some linked products are missing or inactive: '
                                + ', '.join(invalid)
                            )
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            settings_obj = StorefrontSettings.get_solo()
            _snapshot_storefront_settings(settings_obj, 'sample-designs', request.user)
            settings_obj.sample_designs = cleaned_samples
            settings_obj.save(update_fields=['sample_designs', 'updated_at'])
            return Response(self._serialize(settings_obj))

        # Handle theme date fields
        theme_dates = {
            'christmas_theme_date': request.data.get('christmas_theme_date'),
            'new_year_theme_date': request.data.get('new_year_theme_date'),
            'anniversary_theme_date': request.data.get('anniversary_theme_date'),
            'custom_theme_date': request.data.get('custom_theme_date'),
        }
        
        if any(value is not None for value in theme_dates.values()):
            settings_obj = StorefrontSettings.get_solo()
            _snapshot_storefront_settings(settings_obj, 'theme-schedule', request.user)
            update_fields = ['updated_at']

            for field_name, value in theme_dates.items():
                if value is not None:
                    if value == '':
                        setattr(settings_obj, field_name, None)
                        update_fields.append(field_name)
                    else:
                        try:
                            from datetime import datetime
                            parsed_date = datetime.strptime(value, '%Y-%m-%d').date()
                            setattr(settings_obj, field_name, parsed_date)
                            update_fields.append(field_name)
                        except ValueError:
                            return Response(
                                {field_name: 'Expected a date in YYYY-MM-DD format.'},
                                status=status.HTTP_400_BAD_REQUEST,
                            )
            
            settings_obj.save(update_fields=update_fields)
            return Response(self._serialize(settings_obj))

        return Response(
            {'error': 'No valid fields provided for update.'},
            status=status.HTTP_400_BAD_REQUEST,
        )


@api_view(['GET'])
@permission_classes([IsAuthenticated, IsAdminUser])
def storefront_settings_revisions(request):
    """List recent storefront settings snapshots (newest first)."""
    revisions = StorefrontSettingsRevision.objects.order_by('-created_at', '-id')[
        :STOREFRONT_REVISION_LIMIT
    ]
    return Response({
        'results': [
            {
                'id': revision.id,
                'section': revision.section,
                'saved_by_email': revision.saved_by_email,
                'created_at': revision.created_at,
            }
            for revision in revisions
        ],
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated, IsAdminUser])
def restore_storefront_settings_revision(request, revision_id):
    """Restore storefront settings to a snapshot. The pre-restore state is
    snapshotted first, so a restore is itself restorable."""
    try:
        revision = StorefrontSettingsRevision.objects.get(id=revision_id)
    except StorefrontSettingsRevision.DoesNotExist:
        return Response({'error': 'Revision not found.'}, status=status.HTTP_404_NOT_FOUND)

    settings_obj = StorefrontSettings.get_solo()
    _snapshot_storefront_settings(settings_obj, 'restore', request.user)

    update_fields = ['updated_at']
    for field in STOREFRONT_REVISION_FIELDS:
        if field not in revision.data:
            continue
        value = revision.data[field]
        if field in STOREFRONT_REVISION_DATE_FIELDS and value:
            try:
                value = date.fromisoformat(value)
            except (TypeError, ValueError):
                logger.warning(
                    'Skipping malformed date %r for %s in storefront revision %s',
                    value, field, revision_id,
                )
                continue
        setattr(settings_obj, field, value)
        update_fields.append(field)

    settings_obj.save(update_fields=update_fields)
    return Response(StorefrontSettingsView()._serialize(settings_obj))


class CategoryViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing product categories.
    List and retrieve are public, but create/update/delete require admin permissions.
    """
    queryset = Category.objects.all()
    lookup_field = 'slug'
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'display_order', 'created_at']
    ordering = ['display_order', 'name']
    
    def get_queryset(self):
        """Filter to active categories for non-admin users.

        Annotates product_count at the DB level so the serializer never
        has to execute a per-category query.
        """
        queryset = Category.objects.all()
        if not (self.request.user and self.request.user.is_staff):
            queryset = queryset.filter(is_active=True)
        queryset = queryset.annotate(
            _product_count=Count(
                'products',
                filter=Q(products__status='active'),
            ),
            # Categories without their own image fall back to the primary photo
            # of their first active product. Resolving that in the serializer
            # cost 2-3 queries per category; this folds it into the list query.
            _fallback_image_url=Subquery(
                ProductImage.objects.filter(
                    product=Subquery(
                        Product.objects.filter(
                            category=OuterRef(OuterRef('pk')),
                            is_active=True,
                        ).order_by('id').values('pk')[:1]
                    )
                )
                # is_primary first, then the serializer's original tie-break.
                .order_by('-is_primary', 'display_order', 'id')
                .values('url')[:1]
            ),
        )
        return queryset
    
    def get_permissions(self):
        """
        Allow anyone to list/retrieve categories.
        Require admin permissions for create/update/delete.
        """
        if self.action in ['list', 'retrieve']:
            permission_classes = [AllowAny]
        else:
            permission_classes = [IsAdminUser]
        return [permission() for permission in permission_classes]
    
    def get_serializer_class(self):
        """Use appropriate serializer based on action"""
        if self.action in ['create', 'update', 'partial_update']:
            return CategoryCreateUpdateSerializer
        return CategorySerializer

    @action(detail=False, methods=['post'], url_path='upload-image')
    def upload_image(self, request):
        """Upload a category image and return a public URL."""
        image = request.FILES.get('image')
        if not image:
            return Response(
                {'error': 'No image file uploaded.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        content_type = getattr(image, 'content_type', '') or ''
        if not content_type.startswith('image/'):
            return Response(
                {'error': 'Only image uploads are allowed.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        max_size = 25 * 1024 * 1024
        if image.size > max_size:
            return Response(
                {'error': 'Image must be 25MB or smaller.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Configure Cloudinary
        cloud_name = config("CLOUDINARY_CLOUD_NAME", default="").strip()
        api_key = config("CLOUDINARY_API_KEY", default="").strip()
        api_secret = config("CLOUDINARY_API_SECRET", default="").strip()

        has_url = bool(config("CLOUDINARY_URL", default="").strip())
        if has_url:
            cloudinary.config(secure=True)
        elif cloud_name and api_key and api_secret:
            cloudinary.config(
                cloud_name=cloud_name,
                api_key=api_key,
                api_secret=api_secret,
                secure=True,
            )
        else:
            return Response(
                {'error': 'Cloudinary credentials not configured.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        # Upload to Cloudinary
        original_name = getattr(image, 'name', 'category-image')
        safe_name = slugify(original_name.rsplit('.', 1)[0]) or 'category-image'
        public_id = f"categories/{uuid.uuid4().hex}-{safe_name}"

        try:
            result = cloudinary.uploader.upload(
                image,
                public_id=public_id,
                overwrite=True,
                resource_type="image",
            )
            image_url = result.get("secure_url", "")
            
            if not image_url:
                return Response(
                    {'error': 'Upload succeeded but no image URL was returned.'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )

            return Response({'image_url': image_url}, status=status.HTTP_201_CREATED)
        except Exception as e:
            return Response(
                {'error': f'Failed to upload image: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
    
    def perform_create(self, serializer):
        category = serializer.save()
        log_activity(
            activity_type='category',
            action='created',
            message=f"Category \"{category.name}\" created",
            user=self.request.user,
            status='success',
            target_type='Category',
            target_id=str(category.id),
        )

    def perform_update(self, serializer):
        category = serializer.save()
        log_activity(
            activity_type='category',
            action='updated',
            message=f"Category \"{category.name}\" updated",
            user=self.request.user,
            status='info',
            target_type='Category',
            target_id=str(category.id),
        )

    def destroy(self, request, *args, **kwargs):
        """
        Prevent deletion of categories that have products.
        """
        category = self.get_object()
        
        if category.products.exists():
            return Response(
                {
                    'error': 'Cannot delete category with existing products',
                    'product_count': category.products.count()
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        log_activity(
            activity_type='category',
            action='deleted',
            message=f"Category \"{category.name}\" deleted",
            user=request.user,
            status='warning',
            target_type='Category',
            target_id=str(category.id),
        )
        return super().destroy(request, *args, **kwargs)
    
    @action(detail=True, methods=['get'], url_path='products', permission_classes=[AllowAny])
    def products(self, request, slug=None):
        """Get all products in this category (with prefetch + annotations)."""
        category = self.get_object()
        products = category.products.select_related('category').prefetch_related('variants', 'images')
        if not (request.user and request.user.is_staff):
            products = products.filter(status='active')

        paginator = ProductPagination()
        page = paginator.paginate_queryset(products, request)

        if page is not None:
            serializer = ProductListSerializer(page, many=True)
            return paginator.get_paginated_response(serializer.data)

        serializer = ProductListSerializer(products, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['post'], url_path='manage-products', permission_classes=[IsAdminUser])
    def manage_products(self, request, slug=None):
        """Bulk assign / remove products for this category.

        Body:
            add_product_ids: list[int]   – move these products INTO this category
            remove_product_ids: list[int] – move these products OUT
            target_category_id: int       – required when remove_product_ids is given
        """
        category = self.get_object()
        add_ids = request.data.get('add_product_ids', [])
        remove_ids = request.data.get('remove_product_ids', [])
        target_category_id = request.data.get('target_category_id')

        if not add_ids and not remove_ids:
            return Response({'error': 'Provide add_product_ids or remove_product_ids.'}, status=status.HTTP_400_BAD_REQUEST)

        moved_in = 0
        moved_out = 0

        with transaction.atomic():
            if add_ids:
                moved_in = Product.objects.filter(id__in=add_ids).exclude(category=category).update(category=category)

            if remove_ids:
                if not target_category_id:
                    return Response({'error': 'target_category_id is required when removing products.'}, status=status.HTTP_400_BAD_REQUEST)
                try:
                    target = Category.objects.get(pk=target_category_id, is_active=True)
                except Category.DoesNotExist:
                    return Response({'error': 'Target category not found or inactive.'}, status=status.HTTP_400_BAD_REQUEST)
                if target.pk == category.pk:
                    return Response({'error': 'Target category must differ from current category.'}, status=status.HTTP_400_BAD_REQUEST)
                moved_out = Product.objects.filter(id__in=remove_ids, category=category).update(category=target)

        if moved_in or moved_out:
            parts = []
            if moved_in:
                parts.append(f"{moved_in} product(s) added")
            if moved_out:
                parts.append(f"{moved_out} product(s) removed")
            log_activity(
                activity_type='category',
                action='updated',
                message=f'Category "{category.name}": {", ".join(parts)}',
                user=request.user,
                status='info',
                target_type='Category',
                target_id=str(category.id),
            )

        return Response({'moved_in': moved_in, 'moved_out': moved_out})


class ProductViewSet(viewsets.ModelViewSet):
    """
    ViewSet for viewing and editing products.
    Supports lookup by both slug and pk.
    List and retrieve are public, but create/update/delete require admin permissions.
    """
    queryset = Product.objects.all()
    lookup_field = 'pk'
    pagination_class = ProductPagination
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'description', 'category__name']
    ordering_fields = ['base_price', 'created_at', 'rating', 'name', 'total_sold']
    ordering = ['-created_at']  # Default ordering by newest

    
    def get_permissions(self):
        """
        Allow anyone to list/retrieve products.
        Require admin permissions for create/update/delete.
        """
        if self.action in ['list', 'retrieve', 'customizable', 'batch']:
            permission_classes = [AllowAny]
        else:
            permission_classes = [IsAdminUser]
        return [permission() for permission in permission_classes]
    
    def get_object(self):
        """Get product by slug or pk.
        
        Write operations (update, destroy) bypass the status filter
        so deleted/inactive products can still be modified.
        """
        lookup_value = self.kwargs.get(self.lookup_field)
        if self.action in ('update', 'partial_update', 'destroy'):
            queryset = Product.objects.all()
        else:
            queryset = self.filter_queryset(self.get_queryset())
        
        try:
            obj = get_object_or_404(queryset, slug=lookup_value)
            self.check_object_permissions(self.request, obj)
            return obj
        except:
            try:
                obj = get_object_or_404(queryset, pk=lookup_value)
                self.check_object_permissions(self.request, obj)
                return obj
            except:
                return super().get_object()
    
    def get_serializer_class(self):
        """Use appropriate serializer based on action"""
        if self.action == 'retrieve':
            return ProductDetailSerializer
        elif self.action in ['create', 'update', 'partial_update']:
            return ProductCreateSerializer
        return ProductListSerializer
    
    def get_queryset(self):
        """Filter products by category if specified.

        Applies prefetch_related for variants/images and DB-level annotations
        for variant_count, total_stock, has_stock, and total_sold so the
        serializer layer never issues per-object queries (eliminates N+1).
        """
        from orders.models import OrderItem

        queryset = (
            Product.objects
            .select_related('category')
            .prefetch_related(
                'variants',
                'images',
            )
        )

        show_inactive = (
            self.request.user
            and self.request.user.is_staff
            and self.request.query_params.get('include_inactive') in ('1', 'true')
        )
        if show_inactive:
            queryset = queryset.filter(status__in=['active', 'inactive'])
        else:
            queryset = queryset.filter(status='active')

        status_filter = self.request.query_params.get('status')
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        category = self.request.query_params.get('category', None)
        if category:
            queryset = queryset.filter(category__slug=category)

        is_customizable = self.request.query_params.get('is_customizable', None)
        if is_customizable is not None:
            value = str(is_customizable).lower() in ['1', 'true', 'yes']
            queryset = queryset.filter(is_customizable=value)

        # ── DB-level annotations (computed in SQL, not Python) ──
        checkout_statuses = [
            'pending', 'confirmed', 'paid',
            'processing', 'shipped', 'delivered',
        ]
        total_sold_subquery = Subquery(
            OrderItem.objects.filter(
                product_id=OuterRef('pk'),
                order__status__in=checkout_statuses,
            )
            .values('product_id')
            .annotate(_sum=Sum('quantity'))
            .values('_sum')[:1],
            output_field=IntegerField(),
        )

        queryset = queryset.annotate(
            _variant_count=Count('variants', distinct=True),
            _total_stock=Coalesce(
                Sum('variants__stock_quantity'), 0,
                output_field=IntegerField(),
            ),
            _has_stock=Count(
                'variants',
                filter=Q(
                    variants__is_available=True,
                    variants__stock_quantity__gt=0,
                ),
            ),
            total_sold=Coalesce(total_sold_subquery, 0, output_field=IntegerField()),
        )

        return queryset

    @action(detail=False, methods=['get'], url_path='batch')
    def batch(self, request):
        """Return multiple products by IDs (comma-separated). Avoids N+1 queries for cart/wishlist."""
        ids_param = request.query_params.get('ids', '')
        if not ids_param:
            return Response({'error': 'ids parameter is required'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            ids = [int(x.strip()) for x in ids_param.split(',') if x.strip()]
        except ValueError:
            return Response({'error': 'ids must be comma-separated integers'}, status=status.HTTP_400_BAD_REQUEST)
        if not ids:
            return Response({'error': 'ids parameter is required'}, status=status.HTTP_400_BAD_REQUEST)
        queryset = self.filter_queryset(self.get_queryset()).filter(pk__in=ids)
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['post'], url_path='upload-image')
    def upload_image(self, request):
        """Upload a product image and return a public URL."""
        image = request.FILES.get('image')
        if not image:
            return Response(
                {'error': 'No image file uploaded.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        content_type = getattr(image, 'content_type', '') or ''
        if not content_type.startswith('image/'):
            return Response(
                {'error': 'Only image uploads are allowed.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        max_size = 25 * 1024 * 1024
        if image.size > max_size:
            return Response(
                {'error': 'Image must be 25MB or smaller.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        original_name = getattr(image, 'name', 'product-image')
        safe_name = slugify(original_name.rsplit('.', 1)[0]) or 'product-image'
        extension = original_name.rsplit('.', 1)[-1].lower() if '.' in original_name else 'jpg'
        public_id = f"products/{uuid.uuid4().hex}-{safe_name}"

        image_url = _upload_to_cloudinary(image, public_id)
        if not image_url:
            filename = f"{public_id}.{extension}"
            saved_path = default_storage.save(filename, image)
            image_url = request.build_absolute_uri(default_storage.url(saved_path))

        return Response({'image_url': image_url}, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='customizable', permission_classes=[AllowAny])
    def customizable(self, request):
        """Return active products enabled for customization editor."""
        queryset = (
            Product.objects
            .filter(status='active', is_customizable=True)
            .select_related('category')
            .prefetch_related('variants', 'images')
        )

        category = request.query_params.get('category')
        if category:
            queryset = queryset.filter(category__slug=category)

        supports_3d = request.query_params.get('supports_3d')
        if supports_3d is not None:
            value = str(supports_3d).lower() in ['1', 'true', 'yes']
            queryset = queryset.filter(customization_supports_3d=value)

        # Pagination
        from django.core.paginator import Paginator
        page = int(request.query_params.get('page', 1))
        page_size = int(request.query_params.get('page_size', 8))
        
        paginator = Paginator(queryset.order_by('name'), page_size)
        page_obj = paginator.get_page(page)
        
        serializer = ProductListSerializer(page_obj.object_list, many=True)
        return Response({
            'results': serializer.data,
            'count': paginator.count,
            'next': page_obj.has_next() and page + 1 or None,
            'previous': page_obj.has_previous() and page - 1 or None,
        })

    @action(detail=False, methods=['post'], url_path='upload-asset')
    def upload_asset(self, request):
        """Upload product assets (images or 3D models) and return a public URL."""
        uploaded_file = (
            request.FILES.get('file')
            or request.FILES.get('image')
            or request.FILES.get('model')
        )
        if not uploaded_file:
            return Response(
                {'error': 'No file uploaded.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        asset_type = str(request.data.get('asset_type', 'image')).strip().lower()
        if asset_type not in ['image', 'model']:
            return Response(
                {'error': "asset_type must be either 'image' or 'model'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        content_type = str(getattr(uploaded_file, 'content_type', '') or '').lower()
        original_name = str(getattr(uploaded_file, 'name', 'product-asset') or 'product-asset')
        extension = original_name.rsplit('.', 1)[-1].lower() if '.' in original_name else ''

        if asset_type == 'image':
            if not content_type.startswith('image/'):
                return Response(
                    {'error': 'Only image uploads are allowed for image assets.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            max_size = 10 * 1024 * 1024
            folder = 'products/images'
            fallback_extension = 'jpg'
        else:
            allowed_model_extensions = {'glb', 'gltf'}
            allowed_model_content_types = {
                'model/gltf-binary',
                'model/gltf+json',
                'application/octet-stream',
            }

            if extension not in allowed_model_extensions and content_type not in allowed_model_content_types:
                return Response(
                    {'error': 'Only .glb or .gltf model files are allowed for model assets.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            max_size = 25 * 1024 * 1024
            folder = 'products/models'
            fallback_extension = 'glb'

        if uploaded_file.size > max_size:
            limit_mb = 10 if asset_type == 'image' else 25
            return Response(
                {'error': f'File must be {limit_mb}MB or smaller.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        safe_name = slugify(original_name.rsplit('.', 1)[0]) or f'product-{asset_type}'
        public_id = f"{folder}/{uuid.uuid4().hex}-{safe_name}"

        if asset_type == 'image':
            asset_url = _upload_to_cloudinary(uploaded_file, public_id)
            if not asset_url:
                filename = f"{public_id}.{extension or fallback_extension}"
                saved_path = default_storage.save(filename, uploaded_file)
                asset_url = request.build_absolute_uri(default_storage.url(saved_path))
        else:
            filename = f"{public_id}.{extension or fallback_extension}"
            saved_path = default_storage.save(filename, uploaded_file)
            asset_url = request.build_absolute_uri(default_storage.url(saved_path))

        response_data = {
            'asset_url': asset_url,
            'asset_type': asset_type,
        }
        if asset_type == 'image':
            response_data['image_url'] = asset_url
        else:
            response_data['model_url'] = asset_url

        return Response(response_data, status=status.HTTP_201_CREATED)
    
    def update(self, request, *args, **kwargs):
        """Override to return ProductListSerializer response with all fields"""
        partial = kwargs.pop('partial', False)
        instance = self.get_object()

        data = request.data
        if _get_role_from_user(request.user) == 'graphic-designer':
            disallowed = set(data.keys()) - GRAPHIC_DESIGNER_EDITABLE_PRODUCT_FIELDS
            if disallowed:
                return Response(
                    {'error': f"Your role can only update: {', '.join(sorted(GRAPHIC_DESIGNER_EDITABLE_PRODUCT_FIELDS))}."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            partial = True

        serializer = self.get_serializer(instance, data=data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        log_activity(
            activity_type='product',
            action='updated',
            message=f"Product \"{instance.name}\" updated",
            user=request.user,
            status='info',
            target_type='Product',
            target_id=str(instance.id),
        )
        # Return full product data using ProductListSerializer
        response_serializer = ProductListSerializer(instance)
        return Response(response_serializer.data)
    
    def partial_update(self, request, *args, **kwargs):
        """Override to use update method with partial=True"""
        kwargs['partial'] = True
        return self.update(request, *args, **kwargs)

    def perform_create(self, serializer):
        product = serializer.save()
        log_activity(
            activity_type='product',
            action='created',
            message=f"Product \"{product.name}\" created",
            user=self.request.user,
            status='success',
            target_type='Product',
            target_id=str(product.id),
        )

    def destroy(self, request, *args, **kwargs):
        product = self.get_object()
        product_name = product.name
        product_id = str(product.id)
        product.status = 'permanently_deleted'
        product.save(update_fields=['status', 'is_active', 'updated_at'])
        log_activity(
            activity_type='product',
            action='deleted',
            message=f"Product \"{product_name}\" permanently deleted",
            user=request.user,
            status='warning',
            target_type='Product',
            target_id=product_id,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['get'], url_path='pricing-history')
    def pricing_history(self, request, pk=None):
        """Return pricing history for a product (stub — no model yet)."""
        return Response([])


class ProductVariantViewSet(viewsets.ModelViewSet):
    """
    ViewSet for viewing and editing product variants.
    List and retrieve are public, but create/update/delete require admin permissions.
    """
    queryset = ProductVariant.objects.all()
    serializer_class = ProductVariantSerializer
    
    def get_permissions(self):
        """
        Allow anyone to list/retrieve variants.
        Require admin permissions for create/update/delete.
        """
        if self.action in ['list', 'retrieve']:
            permission_classes = [AllowAny]
        else:
            permission_classes = [IsAdminUser]
        return [permission() for permission in permission_classes]
    
    def get_queryset(self):
        """Filter variants by product if specified.

        `select_related('product')` because the serializer reads product fields
        per row — without it a variant list is one extra query per variant.
        """
        queryset = ProductVariant.objects.select_related('product')
        product_id = self.request.query_params.get('product', None)
        if product_id:
            queryset = queryset.filter(product_id=product_id)
        return queryset

    def perform_update(self, serializer):
        old_reserved = serializer.instance.reserved_stock
        instance = serializer.save()
        # total available = admin-set stock + previously reserved units (already "held" in stock)
        total_available = instance.stock_quantity + old_reserved
        self._fulfill_preorders_fcfs(instance, total_available)
        instance.refresh_from_db()

    def _fulfill_preorders_fcfs(self, variant, total_available):
        """Fulfill pending pre-orders FCFS. Reserve leftover stock for the next order in queue."""
        from orders.models import OrderItem, Order
        from django.db.models import Q
        import logging
        logger = logging.getLogger(__name__)

        pending_preorders = list(
            OrderItem.objects.select_related('order')
            .filter(
                Q(variant=variant) | Q(variant__isnull=True, product=variant.product),
                is_preorder=True,
            )
            .exclude(order__status__in=['cancelled', 'refunded', 'delivered', 'paid', 'processing', 'shipped'])
            .order_by('preorder_queue_position', 'order__created_at')
        )

        if not pending_preorders:
            # No pending pre-orders — release any reservation, make all stock available
            ProductVariant.objects.filter(id=variant.id).update(
                stock_quantity=total_available,
                reserved_stock=0,
            )
            logger.info(f"FCFS: No pending pre-orders. Restored {total_available} unit(s) to variant {variant.id}.")
            return

        available = total_available
        orders_to_fulfill = set()
        new_reserved = 0

        for item in pending_preorders:
            if available <= 0:
                break
            if item.quantity <= available:
                available -= item.quantity
                orders_to_fulfill.add(item.order_id)
                # Fully fulfilled - mark all quantity as fulfilled
                OrderItem.objects.filter(id=item.id).update(fulfilled_quantity=item.quantity)
                logger.info(
                    f"FCFS: OrderItem {item.id} (order {item.order.order_number}) "
                    f"queue #{item.preorder_queue_position} — fulfilled ({item.quantity} units)"
                )
            else:
                # Can't fully fulfill next order — reserve remaining stock for it
                new_reserved = available
                available = 0
                # Partial fulfillment - mark reserved amount as fulfilled
                OrderItem.objects.filter(id=item.id).update(fulfilled_quantity=new_reserved)
                logger.info(
                    f"FCFS: OrderItem {item.id} (order {item.order.order_number}) "
                    f"queue #{item.preorder_queue_position} — reserving {new_reserved}/{item.quantity} units"
                )
                break

        if orders_to_fulfill:
            Order.objects.filter(id__in=orders_to_fulfill).update(status='paid')
            logger.info(f"FCFS: Fulfilled {len(orders_to_fulfill)} order(s).")

        # stock_quantity = what's left for normal sale (available after fulfillments and reservation)
        # reserved_stock = units locked for the next queued order
        update_kwargs = {
            'stock_quantity': available,
            'reserved_stock': new_reserved,
        }
        if available <= 0:
            update_kwargs['is_available'] = False
            
        ProductVariant.objects.filter(id=variant.id).update(**update_kwargs)
        logger.info(
            f"FCFS: variant {variant.id} → stock_quantity={available}, reserved_stock={new_reserved}"
        )

    @action(detail=False, methods=['post'], url_path='upload-image')
    def upload_image(self, request):
        """Upload a variant image and return a public URL."""
        image = request.FILES.get('image')
        if not image:
            return Response(
                {'error': 'No image file uploaded.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        content_type = getattr(image, 'content_type', '') or ''
        if not content_type.startswith('image/'):
            return Response(
                {'error': 'Only image uploads are allowed.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        original_name = getattr(image, 'name', 'variant-image')
        safe_name = slugify(original_name.rsplit('.', 1)[0]) or 'variant-image'
        extension = original_name.rsplit('.', 1)[-1].lower() if '.' in original_name else 'jpg'
        public_id = f"variants/{uuid.uuid4().hex}-{safe_name}"

        image_url = _upload_to_cloudinary(image, public_id)
        if not image_url:
            filename = f"{public_id}.{extension}"
            saved_path = default_storage.save(filename, image)
            image_url = request.build_absolute_uri(default_storage.url(saved_path))

        return Response({'image_url': image_url}, status=status.HTTP_201_CREATED)


class WarehouseViewSet(viewsets.ModelViewSet):
    """Admin-only CRUD for warehouses."""

    permission_classes = [IsAdminUser]
    queryset = Warehouse.objects.all().order_by('flow_position', 'name')
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'manager', 'city', 'state']
    ordering_fields = ['flow_position', 'name', 'capacity', 'status', 'created_at', 'updated_at']
    ordering = ['flow_position', 'name']

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return WarehouseCreateUpdateSerializer
        return WarehouseSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()

        ordered_ids = list(
            Warehouse.objects.order_by('flow_position', 'name').values_list('id', flat=True)
        )
        flow_roles_map = {}

        if ordered_ids:
            if len(ordered_ids) == 1:
                flow_roles_map[ordered_ids[0]] = 'source'
            else:
                flow_roles_map[ordered_ids[0]] = 'source'
                flow_roles_map[ordered_ids[-1]] = 'destination'
                for warehouse_id in ordered_ids[1:-1]:
                    flow_roles_map[warehouse_id] = 'node'

        context['flow_roles_map'] = flow_roles_map
        return context

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        warehouse = serializer.save()
        log_activity(
            activity_type='warehouse',
            action='created',
            message=f"Warehouse \"{warehouse.name}\" created",
            user=request.user,
            status='success',
            target_type='Warehouse',
            target_id=str(warehouse.id),
        )
        return Response(
            WarehouseSerializer(warehouse, context=self.get_serializer_context()).data,
            status=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        warehouse = serializer.save()
        log_activity(
            activity_type='warehouse',
            action='updated',
            message=f"Warehouse \"{warehouse.name}\" updated",
            user=request.user,
            status='info',
            target_type='Warehouse',
            target_id=str(warehouse.id),
        )
        return Response(WarehouseSerializer(warehouse, context=self.get_serializer_context()).data)

    def partial_update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        warehouse = self.get_object()
        if warehouse.inventory_items.exists():
            return Response(
                {
                    'error': 'Cannot delete warehouse with existing inventory items.',
                    'inventory_count': warehouse.inventory_items.count(),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        warehouse_name = warehouse.name
        warehouse_id = str(warehouse.id)
        response = super().destroy(request, *args, **kwargs)
        log_activity(
            activity_type='warehouse',
            action='deleted',
            message=f"Warehouse \"{warehouse_name}\" deleted",
            user=request.user,
            status='warning',
            target_type='Warehouse',
            target_id=warehouse_id,
        )
        return response

    @action(detail=True, methods=['post'], url_path='retire')
    def retire(self, request, pk=None):
        warehouse = self.get_object()
        reason = (request.data.get('reason') or '').strip()
        mode = (request.data.get('mode') or 'deactivate').strip().lower()

        if not reason:
            return Response(
                {'error': 'A reason is required to delete or deactivate a warehouse.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if mode not in {'delete', 'deactivate'}:
            return Response(
                {'error': "mode must be either 'delete' or 'deactivate'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if mode == 'delete':
            if warehouse.inventory_items.exists():
                return Response(
                    {
                        'error': 'Cannot delete warehouse with existing inventory items. Deactivate it instead.',
                        'inventory_count': warehouse.inventory_items.count(),
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            warehouse_name = warehouse.name
            warehouse_id = str(warehouse.id)
            warehouse.delete()
            log_activity(
                activity_type='warehouse',
                action='deleted',
                message=f"Warehouse \"{warehouse_name}\" retired (deleted). Reason: {reason}",
                user=request.user,
                status='warning',
                target_type='Warehouse',
                target_id=warehouse_id,
            )
            return Response(
                {
                    'status': 'deleted',
                    'message': f'Warehouse "{warehouse_name}" deleted.',
                    'reason': reason,
                },
                status=status.HTTP_200_OK,
            )

        actor = (
            request.user.get_full_name().strip()
            or getattr(request.user, 'email', '')
            or getattr(request.user, 'username', '')
            or 'Admin'
        )
        timestamp = timezone.now().strftime('%Y-%m-%d %H:%M:%S')
        reason_note = f'[{timestamp}] Warehouse deactivated by {actor}. Reason: {reason}'

        warehouse.status = 'inactive'
        warehouse.description = (
            f"{warehouse.description}\n\n{reason_note}".strip()
            if warehouse.description
            else reason_note
        )
        warehouse.save(update_fields=['status', 'description', 'updated_at'])
        log_activity(
            activity_type='warehouse',
            action='deactivated',
            message=f"Warehouse \"{warehouse.name}\" deactivated. Reason: {reason}",
            user=request.user,
            status='warning',
            target_type='Warehouse',
            target_id=str(warehouse.id),
        )

        return Response(
            {
                'status': 'deactivated',
                'message': f'Warehouse "{warehouse.name}" marked as inactive.',
                'reason': reason,
                'warehouse': WarehouseSerializer(
                    warehouse,
                    context=self.get_serializer_context(),
                ).data,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=['post'], url_path='reorder-flow')
    def reorder_flow(self, request):
        items = request.data.get('items', [])
        if not isinstance(items, list) or len(items) == 0:
            return Response(
                {'error': 'items must be a non-empty list of {id, flow_position}.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        updates = []
        for item in items:
            if not isinstance(item, dict):
                return Response(
                    {'error': 'Each item must be an object with id and flow_position.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            warehouse_id = item.get('id')
            flow_position = item.get('flow_position')
            if warehouse_id in [None, ''] or flow_position is None:
                return Response(
                    {'error': 'Each item requires id and flow_position.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            try:
                flow_position = int(flow_position)
            except (TypeError, ValueError):
                return Response(
                    {'error': 'flow_position must be an integer.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if flow_position < 0:
                return Response(
                    {'error': 'flow_position cannot be negative.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            updates.append((warehouse_id, flow_position))

        with transaction.atomic():
            for warehouse_id, flow_position in updates:
                Warehouse.objects.filter(pk=warehouse_id).update(flow_position=flow_position)

        ordered = Warehouse.objects.all().order_by('flow_position', 'name')
        return Response(
            WarehouseSerializer(
                ordered,
                many=True,
                context=self.get_serializer_context(),
            ).data,
            status=status.HTTP_200_OK,
        )


class WarehouseInventoryViewSet(viewsets.ModelViewSet):
    """Admin-only CRUD for warehouse inventory records."""

    permission_classes = [IsAdminUser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['product_name', 'sku', 'category', 'supplier', 'warehouse__name']
    ordering_fields = ['product_name', 'quantity', 'unit_cost', 'last_restocked', 'updated_at']
    ordering = ['-updated_at']

    def get_queryset(self):
        queryset = WarehouseInventory.objects.select_related('warehouse', 'product').all()

        warehouse_id = self.request.query_params.get('warehouse')
        if warehouse_id:
            queryset = queryset.filter(warehouse_id=warehouse_id)

        status_filter = self.request.query_params.get('status')
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        category = self.request.query_params.get('category')
        if category:
            queryset = queryset.filter(category__iexact=category)

        return queryset

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return WarehouseInventoryCreateUpdateSerializer
        return WarehouseInventorySerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        inventory_item = serializer.save()
        log_activity(
            activity_type='warehouse',
            action='inventory_added',
            message=f"Inventory \"{inventory_item.product_name}\" added to {inventory_item.warehouse.name}",
            user=request.user,
            status='info',
            target_type='WarehouseInventory',
            target_id=str(inventory_item.id),
        )
        return Response(WarehouseInventorySerializer(inventory_item).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        inventory_item = serializer.save()
        log_activity(
            activity_type='warehouse',
            action='inventory_updated',
            message=f"Inventory \"{inventory_item.product_name}\" updated in {inventory_item.warehouse.name}",
            user=request.user,
            status='info',
            target_type='WarehouseInventory',
            target_id=str(inventory_item.id),
        )
        return Response(WarehouseInventorySerializer(inventory_item).data)

    def partial_update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        return self.update(request, *args, **kwargs)

    @action(detail=False, methods=['get'], url_path='movements')
    def movements(self, request):
        queryset = WarehouseInventoryMovement.objects.select_related('warehouse', 'product', 'performed_by')

        warehouse_id = request.query_params.get('warehouse')
        if warehouse_id:
            queryset = queryset.filter(warehouse_id=warehouse_id)

        sku = (request.query_params.get('sku') or '').strip()
        if sku:
            queryset = queryset.filter(sku__iexact=sku)

        movement_type = (request.query_params.get('movement_type') or '').strip()
        if movement_type:
            queryset = queryset.filter(movement_type=movement_type)

        serializer = WarehouseInventoryMovementSerializer(queryset[:500], many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        from orders.models import Order, OrderItem

        delivered_orders = Order.objects.filter(status='delivered')

        delivered_sales = delivered_orders.aggregate(
            total=Sum('total', output_field=DecimalField(max_digits=14, decimal_places=2))
        ).get('total') or Decimal('0.00')

        current_inventory_value = WarehouseInventory.objects.exclude(status='discontinued').aggregate(
            total=Sum(
                F('quantity') * F('unit_cost'),
                output_field=DecimalField(max_digits=14, decimal_places=2),
            )
        ).get('total') or Decimal('0.00')

        delivered_items = OrderItem.objects.filter(order__in=delivered_orders)
        realized_cogs = delivered_items.aggregate(
            total=Sum('cogs_total_snapshot', output_field=DecimalField(max_digits=14, decimal_places=2))
        ).get('total') or Decimal('0.00')
        delivered_items_without_cogs = delivered_items.filter(cogs_total_snapshot__isnull=True).count()

        gross_income = delivered_sales - realized_cogs

        return Response(
            {
                'sales_delivered': float(delivered_sales),
                'cogs_delivered': float(realized_cogs),
                'gross_income_delivered': float(gross_income),
                'current_inventory_value': float(current_inventory_value),
                'delivered_items_without_cogs': delivered_items_without_cogs,
                # Backward-compatible aliases for existing dashboards.
                'estimated_cogs_delivered': float(realized_cogs),
                'estimated_gross_income': float(gross_income),
            }
        )

    @action(detail=True, methods=['post'], url_path='receive')
    def receive(self, request, pk=None):
        inventory_item = self.get_object()

        if inventory_item.warehouse.warehouse_role != 'supply':
            return Response(
                {'error': 'Receipts can only be posted to the Supply Hub warehouse.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        quantity = request.data.get('quantity')
        unit_cost = request.data.get('unit_cost')
        notes = request.data.get('notes', '')

        try:
            receipt_qty = int(quantity)
        except (TypeError, ValueError):
            return Response({'error': 'A valid receipt quantity is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if receipt_qty <= 0:
            return Response({'error': 'Receipt quantity must be greater than zero.'}, status=status.HTTP_400_BAD_REQUEST)

        parsed_unit_cost = None
        if unit_cost is not None and str(unit_cost).strip() != '':
            try:
                parsed_unit_cost = Decimal(str(unit_cost))
            except Exception:
                return Response({'error': 'unit_cost must be a valid decimal value.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            locked_item = WarehouseInventory.objects.select_for_update().get(pk=inventory_item.pk)
            movement = locked_item.apply_receipt(
                quantity=receipt_qty,
                unit_cost=parsed_unit_cost,
                notes=notes,
                performed_by=request.user if request.user.is_authenticated else None,
            )

        return Response(
            {
                'inventory_item': WarehouseInventorySerializer(locked_item).data,
                'movement': WarehouseInventoryMovementSerializer(movement).data,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=['post'], url_path='adjust')
    def adjust(self, request, pk=None):
        inventory_item = self.get_object()
        quantity = request.data.get('quantity')
        notes = request.data.get('notes', '')

        try:
            adjusted_quantity = int(quantity)
        except (TypeError, ValueError):
            return Response({'error': 'A valid target quantity is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if adjusted_quantity < 0:
            return Response({'error': 'Target quantity cannot be negative.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            locked_item = WarehouseInventory.objects.select_for_update().get(pk=inventory_item.pk)
            movement = locked_item.apply_adjustment(
                target_quantity=adjusted_quantity,
                notes=notes,
                performed_by=request.user if request.user.is_authenticated else None,
            )

        return Response(
            {
                'inventory_item': WarehouseInventorySerializer(locked_item).data,
                'movement': WarehouseInventoryMovementSerializer(movement).data,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=['post'], url_path='transfer')
    def transfer(self, request, pk=None):
        """Transfer inventory quantity from the Supply Hub to a fulfillment warehouse."""
        source_item = self.get_object()

        if source_item.warehouse.warehouse_role != 'supply':
            return Response(
                {'error': 'Transfers can only originate from the Supply Hub warehouse.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target_warehouse_id = request.data.get('target_warehouse_id')
        quantity = request.data.get('quantity')

        try:
            transfer_quantity = int(quantity)
        except (TypeError, ValueError):
            return Response({'error': 'A valid transfer quantity is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if transfer_quantity <= 0:
            return Response({'error': 'Transfer quantity must be greater than zero.'}, status=status.HTTP_400_BAD_REQUEST)

        if not target_warehouse_id:
            return Response({'error': 'target_warehouse_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if str(source_item.warehouse_id) == str(target_warehouse_id):
            return Response({'error': 'Source and target warehouses must be different.'}, status=status.HTTP_400_BAD_REQUEST)

        if transfer_quantity > source_item.available_quantity:
            return Response(
                {
                    'error': 'Transfer quantity exceeds available stock.',
                    'available_quantity': source_item.available_quantity,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            target_warehouse = Warehouse.objects.get(id=target_warehouse_id)
        except Warehouse.DoesNotExist:
            return Response({'error': 'Target warehouse not found.'}, status=status.HTTP_404_NOT_FOUND)

        with transaction.atomic():
            locked_source = WarehouseInventory.objects.select_for_update().get(id=source_item.id)
            if transfer_quantity > locked_source.available_quantity:
                return Response(
                    {
                        'error': 'Transfer quantity exceeds available stock.',
                        'available_quantity': locked_source.available_quantity,
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            locked_source.quantity -= transfer_quantity
            locked_source.last_restocked = timezone.now()
            locked_source.save()

            movement_notes = f"Transfer to warehouse #{target_warehouse.id}"
            source_movement = WarehouseInventoryMovement.objects.create(
                inventory_item=locked_source,
                warehouse=locked_source.warehouse,
                product=locked_source.product,
                sku=locked_source.sku,
                product_name=locked_source.product_name,
                movement_type='transfer_out',
                quantity_delta=-transfer_quantity,
                quantity_after=locked_source.quantity,
                unit_cost_applied=locked_source.unit_cost,
                reference_type='warehouse_transfer',
                reference_id=str(target_warehouse.id),
                notes=movement_notes,
                performed_by=request.user if request.user.is_authenticated else None,
            )

            target_item = WarehouseInventory.objects.select_for_update().filter(
                warehouse=target_warehouse,
                sku=locked_source.sku,
            ).first()

            if target_item:
                target_item.quantity += transfer_quantity
                target_item.last_restocked = timezone.now()
                target_item.save()
            else:
                target_item = WarehouseInventory.objects.create(
                    warehouse=target_warehouse,
                    product=locked_source.product,
                    external_product_id=locked_source.external_product_id,
                    product_name=locked_source.product_name,
                    sku=locked_source.sku,
                    category=locked_source.category,
                    supplier=locked_source.supplier,
                    quantity=transfer_quantity,
                    reserved_quantity=0,
                    reorder_point=locked_source.reorder_point,
                    max_stock=locked_source.max_stock,
                    unit_cost=locked_source.unit_cost,
                    status='in-stock',
                    last_restocked=timezone.now(),
                )

            target_movement = WarehouseInventoryMovement.objects.create(
                inventory_item=target_item,
                warehouse=target_item.warehouse,
                product=target_item.product,
                sku=target_item.sku,
                product_name=target_item.product_name,
                movement_type='transfer_in',
                quantity_delta=transfer_quantity,
                quantity_after=target_item.quantity,
                unit_cost_applied=target_item.unit_cost,
                reference_type='warehouse_transfer',
                reference_id=str(locked_source.warehouse_id),
                notes=f"Transfer from warehouse #{locked_source.warehouse_id}",
                performed_by=request.user if request.user.is_authenticated else None,
            )

        return Response(
            {
                'source_item': WarehouseInventorySerializer(locked_source).data,
                'target_item': WarehouseInventorySerializer(target_item).data,
                'transferred_quantity': transfer_quantity,
                'source_movement': WarehouseInventoryMovementSerializer(source_movement).data,
                'target_movement': WarehouseInventoryMovementSerializer(target_movement).data,
            },
            status=status.HTTP_200_OK,
        )


class WishlistViewSet(viewsets.GenericViewSet):
    """
    ViewSet for managing user wishlist.
    Requires authentication.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = WishlistSerializer
    
    def get_wishlist(self, user, prefetch_items=False):
        """Get or create wishlist for user"""
        if prefetch_items:
            wishlist = (
                Wishlist.objects.filter(user=user)
                .prefetch_related('items__product__variants', 'items__product__category')
                .first()
            )
            if wishlist:
                return wishlist

        wishlist, _ = Wishlist.objects.get_or_create(user=user)
        return wishlist
    
    def list(self, request):
        """Get the user's wishlist with all items"""
        wishlist = self.get_wishlist(request.user, prefetch_items=True)
        serializer = WishlistSerializer(wishlist)
        return Response(serializer.data)
    
    @action(detail=False, methods=['post'], url_path='items')
    def add_item(self, request):
        """Add an item to the wishlist"""
        wishlist = self.get_wishlist(request.user)
        serializer = WishlistItemCreateSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        product = serializer.validated_data['product']
        
        # Check if item already exists in wishlist
        existing_item = WishlistItem.objects.filter(
            wishlist=wishlist,
            product=product
        ).first()
        
        if existing_item:
            # Already in wishlist, just return it
            item_serializer = WishlistItemSerializer(existing_item)
            return Response(item_serializer.data, status=status.HTTP_200_OK)
        
        # Create new wishlist item
        wishlist_item = WishlistItem.objects.create(
            wishlist=wishlist,
            product=product
        )
        item_serializer = WishlistItemSerializer(wishlist_item)
        return Response(item_serializer.data, status=status.HTTP_201_CREATED)
    
    @action(detail=False, methods=['delete'], url_path='items/(?P<item_id>[^/.]+)/remove')
    def remove_item(self, request, item_id=None):
        """Remove an item from the wishlist"""
        wishlist = self.get_wishlist(request.user)
        
        try:
            wishlist_item = WishlistItem.objects.get(id=item_id, wishlist=wishlist)
        except WishlistItem.DoesNotExist:
            return Response(
                {'error': 'Wishlist item not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        wishlist_item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    
    @action(detail=False, methods=['delete'], url_path='items/by-product/(?P<product_id>[^/.]+)/remove')
    def remove_by_product(self, request, product_id=None):
        """Remove an item from the wishlist by product ID"""
        wishlist = self.get_wishlist(request.user)
        
        try:
            wishlist_item = WishlistItem.objects.get(product_id=product_id, wishlist=wishlist)
        except WishlistItem.DoesNotExist:
            return Response(
                {'error': 'Product not in wishlist'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        wishlist_item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    
    @action(detail=False, methods=['delete'], url_path='clear')
    def clear_wishlist(self, request):
        """Remove all items from the wishlist"""
        wishlist = self.get_wishlist(request.user)
        wishlist.items.all().delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    
    @action(detail=False, methods=['post'], url_path='merge')
    def merge_wishlist(self, request):
        """Merge localStorage wishlist items after login"""
        try:
            wishlist = self.get_wishlist(request.user)
            serializer = WishlistMergeSerializer(data=request.data)

            if not serializer.is_valid():
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

            items = serializer.validated_data.get('items', [])

            with transaction.atomic():
                for item_data in items:
                    product_id = item_data.get('product_id') or item_data.get('productId') or item_data.get('id')

                    if not product_id:
                        continue

                    try:
                        product_id = int(product_id)
                    except (ValueError, TypeError):
                        continue

                    try:
                        product = Product.objects.get(id=product_id, status='active')
                    except Product.DoesNotExist:
                        continue

                    WishlistItem.objects.get_or_create(
                        wishlist=wishlist,
                        product=product
                    )

            wishlist_serializer = WishlistSerializer(wishlist)
            return Response(wishlist_serializer.data)
        except Exception as exc:
            logger.exception("Wishlist merge failed: %s", exc)
            return Response({'error': 'Failed to merge wishlist'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class UserAddressViewSet(viewsets.GenericViewSet):
    """
    ViewSet for managing user addresses.
    Requires authentication.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = UserAddressSerializer
    
    def get_queryset(self):
        """Return addresses for the authenticated user only"""
        return UserAddress.objects.filter(user=self.request.user)
    
    def list(self, request):
        """Get all addresses for the authenticated user"""
        queryset = self.get_queryset()
        serializer = UserAddressSerializer(queryset, many=True)
        return Response(serializer.data)
    
    def retrieve(self, request, pk=None):
        """Get a specific address"""
        try:
            address = self.get_queryset().get(pk=pk)
            serializer = UserAddressSerializer(address)
            return Response(serializer.data)
        except UserAddress.DoesNotExist:
            return Response(
                {"error": "Address not found"},
                status=status.HTTP_404_NOT_FOUND
            )
    
    def create(self, request):
        """Create a new address for the authenticated user"""
        serializer = UserAddressCreateUpdateSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        # Save with the authenticated user
        address = serializer.save(user=request.user)
        
        # Return the created address
        response_serializer = UserAddressSerializer(address)
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)
    
    def update(self, request, pk=None):
        """Update an existing address"""
        try:
            address = self.get_queryset().get(pk=pk)
        except UserAddress.DoesNotExist:
            return Response(
                {"error": "Address not found"},
                status=status.HTTP_404_NOT_FOUND
            )
        
        serializer = UserAddressCreateUpdateSerializer(address, data=request.data, partial=True)
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        address = serializer.save()
        response_serializer = UserAddressSerializer(address)
        return Response(response_serializer.data)

    def partial_update(self, request, pk=None):
        """Allow PATCH updates from the frontend address editor."""
        return self.update(request, pk=pk)
    
    def destroy(self, request, pk=None):
        """Delete an address"""
        try:
            address = self.get_queryset().get(pk=pk)
            address.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        except UserAddress.DoesNotExist:
            return Response(
                {"error": "Address not found"},
                status=status.HTTP_404_NOT_FOUND
            )
    
    @action(detail=True, methods=['post'], url_path='set-default')
    def set_default(self, request, pk=None):
        """Set an address as the default address"""
        try:
            address = self.get_queryset().get(pk=pk)
            
            # The model's save method handles unsetting other defaults
            address.is_default = True
            address.save()
            
            serializer = UserAddressSerializer(address)
            return Response(serializer.data)
        except UserAddress.DoesNotExist:
            return Response(
                {"error": "Address not found"},
                status=status.HTTP_404_NOT_FOUND
            )


class WarehouseProductMovementViewSet(viewsets.ViewSet):
    """
    Stub ViewSet for warehouse product movements (transfer orders).
    No underlying model yet — returns empty lists / dummy success responses
    so the frontend console stays clean.
    """
    permission_classes = [IsAdminUser]

    def list(self, request):
        return Response({"count": 0, "results": []})

    def create(self, request):
        return Response({"id": 0, "status": "draft", "lines": []}, status=status.HTTP_201_CREATED)

    def retrieve(self, request, pk=None):
        return Response({"id": pk, "status": "draft", "lines": []})

    def partial_update(self, request, pk=None):
        return Response({"id": pk, "status": "draft", "lines": []})

    @action(detail=True, methods=['post'], url_path='submit')
    def submit(self, request, pk=None):
        return Response({"id": pk, "status": "submitted"})

    @action(detail=True, methods=['post'], url_path='approve')
    def approve(self, request, pk=None):
        return Response({"id": pk, "status": "approved"})

    @action(detail=True, methods=['post'], url_path='reject')
    def reject(self, request, pk=None):
        return Response({"id": pk, "status": "rejected"})

    @action(detail=True, methods=['post'], url_path='ship')
    def ship(self, request, pk=None):
        return Response({"id": pk, "status": "shipped"})

    @action(detail=True, methods=['post'], url_path='receive')
    def receive(self, request, pk=None):
        return Response({"id": pk, "status": "received"})

    @action(detail=True, methods=['post'], url_path='complete')
    def complete(self, request, pk=None):
        return Response({"id": pk, "status": "completed"})

    @action(detail=True, methods=['post'], url_path='cancel')
    def cancel(self, request, pk=None):
        return Response({"id": pk, "status": "cancelled"})


class PromotionViewSet(viewsets.ModelViewSet):
    """Admin CRUD for promotions, plus a public feed of what is live right now."""

    queryset = Promotion.objects.all()
    serializer_class = PromotionSerializer
    pagination_class = None

    def get_permissions(self):
        if self.action == 'active':
            permission_classes = [AllowAny]
        else:
            permission_classes = [IsAdminUser]
        return [permission() for permission in permission_classes]

    @action(detail=False, methods=['get'], url_path='active', permission_classes=[AllowAny])
    def active(self, request):
        """Promotions visible for a placement.

        Query params: ``placement`` (global|home|category), ``category`` (slug),
        ``kind`` (announcement|banner). Schedule and targeting are resolved
        server-side so the storefront never receives promos it must hide.
        """
        placement = request.query_params.get('placement') or None
        category_slug = request.query_params.get('category') or None
        kind = request.query_params.get('kind') or None

        valid_placements = {choice[0] for choice in Promotion.PLACEMENT_CHOICES}
        if placement and placement not in valid_placements:
            return Response(
                {'placement': 'Expected one of: ' + ', '.join(sorted(valid_placements))},
                status=status.HTTP_400_BAD_REQUEST,
            )

        valid_kinds = {choice[0] for choice in Promotion.KIND_CHOICES}
        if kind and kind not in valid_kinds:
            return Response(
                {'kind': 'Expected one of: ' + ', '.join(sorted(valid_kinds))},
                status=status.HTTP_400_BAD_REQUEST,
            )

        promotions = Promotion.live(
            placement=placement,
            category_slug=category_slug,
            kind=kind,
        )
        return Response(PublicPromotionSerializer(promotions, many=True).data)

    @action(detail=False, methods=['post'], url_path='upload-image')
    def upload_image(self, request):
        """Upload a banner image and return a public URL."""
        image = request.FILES.get('image')
        if not image:
            return Response(
                {'error': 'No image file uploaded.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        content_type = getattr(image, 'content_type', '') or ''
        if not content_type.startswith('image/'):
            return Response(
                {'error': 'Only image uploads are allowed.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        max_size = 10 * 1024 * 1024
        if image.size > max_size:
            return Response(
                {'error': 'Image must be 10MB or smaller.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        original_name = getattr(image, 'name', 'promotion')
        safe_name = slugify(original_name.rsplit('.', 1)[0]) or 'promotion'
        extension = original_name.rsplit('.', 1)[-1].lower() if '.' in original_name else 'jpg'
        public_id = f"promotions/{uuid.uuid4().hex}-{safe_name}"

        image_url = _upload_to_cloudinary(image, public_id)
        if not image_url:
            filename = f"{public_id}.{extension}"
            saved_path = default_storage.save(filename, image)
            image_url = request.build_absolute_uri(default_storage.url(saved_path))

        return Response({'image_url': image_url}, status=status.HTTP_201_CREATED)

    def perform_create(self, serializer):
        promotion = serializer.save()
        log_activity(
            activity_type='system',
            action='created',
            message=f'Promotion "{promotion.name}" created',
            user=self.request.user,
            status='success',
            target_type='Promotion',
            target_id=str(promotion.id),
        )

    def perform_update(self, serializer):
        promotion = serializer.save()
        log_activity(
            activity_type='system',
            action='updated',
            message=f'Promotion "{promotion.name}" updated',
            user=self.request.user,
            status='info',
            target_type='Promotion',
            target_id=str(promotion.id),
        )

    def perform_destroy(self, instance):
        name = instance.name
        promotion_id = instance.id
        instance.delete()
        log_activity(
            activity_type='system',
            action='deleted',
            message=f'Promotion "{name}" deleted',
            user=self.request.user,
            status='warning',
            target_type='Promotion',
            target_id=str(promotion_id),
        )
