from decimal import Decimal

from rest_framework import serializers
from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Count, OuterRef, Q, Subquery
from django.utils import timezone
from products.models import (
    Category,
    Product,
    ProductVariant,
    ProductImage,
    Warehouse,
    WarehouseInventory,
    Wishlist,
    WishlistItem,
)
from orders.models import Cart, CartItem, Order, OrderItem
from users.models import UserAddress


class InitialInventorySerializer(serializers.Serializer):
    """Nested payload for seeding a product's initial stock in a specific warehouse."""

    warehouse = serializers.PrimaryKeyRelatedField(queryset=Warehouse.objects.all())
    sku = serializers.CharField(max_length=100)
    quantity = serializers.IntegerField(min_value=0)
    unit_cost = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)
    reorder_point = serializers.IntegerField(min_value=0, required=False, default=10)
    max_stock = serializers.IntegerField(min_value=0, required=False, default=100)
    supplier = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    category = serializers.CharField(max_length=120, required=False, allow_blank=True, default='')

    def validate(self, attrs):
        from products.warehouse_serializers import ensure_user_can_write_warehouse

        if attrs.get('reorder_point', 0) > attrs.get('max_stock', 0):
            raise serializers.ValidationError(
                {'reorder_point': 'Reorder point cannot exceed max stock.'}
            )

        # Role-based warehouse scoping for initial inventory allocation.
        warehouse = attrs.get('warehouse')
        request = self.context.get('request') if hasattr(self, 'context') else None
        if warehouse is not None and request is not None:
            ensure_user_can_write_warehouse(getattr(request, 'user', None), warehouse)

        return attrs


class UserSerializer(serializers.ModelSerializer):
    is_admin = serializers.BooleanField(source='is_staff', read_only=True)
    
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'date_joined', 'is_admin']
        read_only_fields = ['id', 'date_joined', 'is_admin']


def annotate_category_display(queryset):
    """Fold `CategorySerializer`'s two derived fields into the list query.

    Without this the serializer resolves `product_count` and the
    fallback image per category, which costs 2-3 extra queries each. Any
    caller that serializes more than one Category should run its queryset
    through here — `CategoryViewSet` and `StorefrontSettingsView` both do.
    """
    return queryset.annotate(
        _product_count=Count(
            'products',
            filter=Q(products__status='active'),
        ),
        # Categories without their own image fall back to the primary photo
        # of their first active product.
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


class CategorySerializer(serializers.ModelSerializer):
    """Serializer for product categories"""
    product_count = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()

    def get_product_count(self, obj):
        """Use DB annotation when available, fall back to model property."""
        if hasattr(obj, '_product_count'):
            return obj._product_count
        return obj.product_count

    def get_image_url(self, obj):
        """Own image, else the primary photo of the first active product.

        Uses the `_fallback_image_url` annotation when present (see
        CategoryViewSet.get_queryset) and only falls back to querying when this
        serializer is used outside that queryset — same arrangement as
        `_product_count` above, which exists for the same reason.
        """
        if obj.image_url:
            return obj.image_url

        if hasattr(obj, '_fallback_image_url'):
            url = obj._fallback_image_url
        else:
            url = self._query_fallback_image_url(obj)

        if not url:
            return ''
        request = self.context.get('request')
        return request.build_absolute_uri(url) if request else url

    @staticmethod
    def _query_fallback_image_url(obj):
        product = Product.objects.filter(category=obj, is_active=True).order_by('id').first()
        if not product:
            return ''
        primary = ProductImage.objects.filter(product=product, is_primary=True).first()
        if not primary:
            primary = ProductImage.objects.filter(product=product).order_by('display_order', 'id').first()
        return primary.url if primary else ''
    
    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'description', 'image_url', 'is_active', 'display_order', 'product_count', 'created_at', 'updated_at']
        read_only_fields = ['id', 'slug', 'product_count', 'created_at', 'updated_at']


class CategoryCreateUpdateSerializer(serializers.ModelSerializer):
    """Serializer for creating and updating categories"""
    image_url = serializers.CharField(max_length=500, required=False, allow_blank=True, default='')

    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'description', 'image_url', 'is_active', 'display_order']
        read_only_fields = ['id', 'slug']
    
    def validate_name(self, value):
        """Ensure unique category name"""
        category_id = self.instance.id if self.instance else None
        if Category.objects.exclude(pk=category_id).filter(name__iexact=value).exists():
            raise serializers.ValidationError("A category with this name already exists.")
        return value


class VoucherPriceMixin:
    """Adds the Shopee-style "after voucher" price to a product serializer.

    The advertisable coupon list is fetched once per serializer instance and
    reused for every product, so rendering a page of cards costs one query
    rather than one per card.
    """

    def _advertisable_coupons(self):
        cached = getattr(self, '_voucher_coupon_cache', None)
        if cached is None:
            from orders.coupons import advertisable_coupons

            cached = advertisable_coupons()
            self._voucher_coupon_cache = cached
        return cached

    def _best_voucher(self, obj):
        from orders.coupons import best_voucher_for_unit_price

        coupons = self._advertisable_coupons()
        if not coupons:
            return None, None
        return best_voucher_for_unit_price(obj.effective_price, coupons)

    def get_after_voucher_price(self, obj):
        price, _ = self._best_voucher(obj)
        return price

    def get_voucher_code(self, obj):
        _, coupon = self._best_voucher(obj)
        return coupon.code if coupon else None

    def get_voucher_discount_type(self, obj):
        """'percentage' or 'fixed'.

        Reported from the coupon itself rather than inferred from the price
        difference, so a fixed-amount voucher is never shown as a percentage.
        """
        price, coupon = self._best_voucher(obj)
        if coupon is None:
            return None
        # When a percentage coupon hits its max_discount_amount cap, its
        # headline percentage overstates the real saving — report the capped
        # amount instead so the label stays true.
        if coupon.discount_type == 'percentage' and coupon.max_discount_amount is not None:
            uncapped = obj.effective_price * (coupon.value / Decimal('100'))
            if uncapped > coupon.max_discount_amount:
                return 'fixed'
        return coupon.discount_type

    def get_voucher_value(self, obj):
        """The number shown in the label: percent off, or pesos off."""
        price, coupon = self._best_voucher(obj)
        if coupon is None or price is None:
            return None
        if self.get_voucher_discount_type(obj) == 'percentage':
            return coupon.value
        return obj.effective_price - price


class ProductVariantSerializer(serializers.ModelSerializer):
    """Serializer for product variants"""
    price = serializers.SerializerMethodField()
    # Pre-sale price for struck-through display; null when not on sale.
    original_price = serializers.SerializerMethodField()
    is_personalized = serializers.BooleanField(read_only=True)
    image_urls = serializers.ListField(
        child=serializers.URLField(max_length=500),
        required=False,
        allow_empty=True,
    )
    
    class Meta:
        model = ProductVariant
        fields = ['id', 'product', 'sku', 'attributes', 'image_url', 'price', 'original_price',
                  'image_urls', 'price_adjustment', 'stock_quantity', 'reserved_stock', 'is_available', 'is_personalized']
        read_only_fields = ['id', 'sku', 'is_personalized', 'original_price', 'reserved_stock']

    def get_price(self, obj):
        return obj.price

    def get_original_price(self, obj):
        return obj.original_price

    def validate_attributes(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Attributes must be an object.")
        return ProductVariant.normalize_attributes(value)

    def validate_stock_quantity(self, value):
        if value < 0:
            raise serializers.ValidationError("Stock quantity cannot be negative.")
        return value

    def validate_image_urls(self, value):
        return [url.strip() for url in value if isinstance(url, str) and url.strip()]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        stock = attrs.get('stock_quantity')
        if stock is not None and stock <= 0:
            attrs['is_available'] = False

        product = attrs.get('product') or getattr(self.instance, 'product', None)
        attributes = attrs.get('attributes')

        if attributes is None and self.instance is not None:
            attributes = self.instance.attributes

        if product is not None and isinstance(attributes, dict):
            normalized_attributes = ProductVariant.normalize_attributes(attributes)
            attrs['attributes'] = normalized_attributes

            required_attribute_names = []
            allowed_values_map = {}
            for definition in (product.variant_attributes or []):
                name = str(definition.get('name') or '').strip()
                if not name or name in required_attribute_names:
                    continue

                required_attribute_names.append(name)
                allowed_values_map[name] = {
                    str(value).strip().lower()
                    for value in (definition.get('values') or [])
                    if str(value).strip()
                }

            missing_required = [
                name
                for name in required_attribute_names
                if not str(normalized_attributes.get(name) or '').strip()
            ]
            if missing_required:
                raise serializers.ValidationError(
                    {
                        'attributes': (
                            'Please select a value for: '
                            f"{', '.join(missing_required)}."
                        )
                    }
                )

            unexpected_attributes = [
                name
                for name in normalized_attributes.keys()
                if name not in required_attribute_names
            ]
            if unexpected_attributes:
                raise serializers.ValidationError(
                    {
                        'attributes': (
                            'Unexpected attribute(s): '
                            f"{', '.join(unexpected_attributes)}."
                        )
                    }
                )

            invalid_values = []
            for name in required_attribute_names:
                selected = str(normalized_attributes.get(name) or '').strip()
                allowed_values = allowed_values_map.get(name, set())
                if not selected or not allowed_values:
                    continue
                if selected.lower() not in allowed_values:
                    invalid_values.append(f"{name} ({selected})")

            if invalid_values:
                raise serializers.ValidationError(
                    {
                        'attributes': (
                            'Invalid selection for: '
                            f"{', '.join(invalid_values)}."
                        )
                    }
                )

            duplicate_qs = ProductVariant.objects.filter(
                product=product,
                attributes=normalized_attributes,
            )

            if self.instance is not None:
                duplicate_qs = duplicate_qs.exclude(pk=self.instance.pk)

            if duplicate_qs.exists():
                raise serializers.ValidationError(
                    {'attributes': 'A variant with this combination already exists.'}
                )

        if 'price' in attrs and attrs.get('price') is not None and product is not None:
            attrs['price_adjustment'] = attrs['price'] - product.base_price
            attrs.pop('price', None)

        if 'price_adjustment' not in attrs and self.instance is not None:
            attrs['price_adjustment'] = self.instance.price_adjustment

        image_urls = attrs.get('image_urls')
        if image_urls is not None:
            attrs['image_url'] = image_urls[0] if image_urls else ''

        return attrs

    def create(self, validated_data):
        validated_data.pop('price', None)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        validated_data.pop('price', None)
        return super().update(instance, validated_data)


class ProductImageSerializer(serializers.ModelSerializer):
    """Serializer for product images"""
    
    class Meta:
        model = ProductImage
        fields = ['id', 'url', 'alt_text', 'is_primary', 'display_order']
        read_only_fields = ['id']


class ProductListSerializer(VoucherPriceMixin, serializers.ModelSerializer):
    """Serializer for product list view with aggregated variant data.

    Designed to work with DB-level annotations (_variant_count, _total_stock,
    _has_stock, total_sold) and prefetch_related('variants', 'images') so
    that zero per-object queries are needed during serialization.
    """
    price = serializers.DecimalField(source='base_price', max_digits=10, decimal_places=2)
    sale_price = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, allow_null=True)
    effective_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    is_on_sale = serializers.BooleanField(read_only=True)
    after_voucher_price = serializers.SerializerMethodField()
    voucher_code = serializers.SerializerMethodField()
    voucher_discount_type = serializers.SerializerMethodField()
    voucher_value = serializers.SerializerMethodField()
    variant_attributes = serializers.SerializerMethodField()
    available_attribute_values = serializers.SerializerMethodField()
    in_stock = serializers.SerializerMethodField()
    images = ProductImageSerializer(many=True, read_only=True)
    variants = ProductVariantSerializer(many=True, read_only=True)
    variant_count = serializers.SerializerMethodField()
    total_stock = serializers.SerializerMethodField()
    total_sold = serializers.SerializerMethodField()
    category_id = serializers.IntegerField(source='category.id', read_only=True)
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_slug = serializers.CharField(source='category.slug', read_only=True)

    # ── annotation-aware getters ──

    def get_in_stock(self, obj):
        if hasattr(obj, '_has_stock'):
            return obj._has_stock > 0
        return obj.in_stock

    def get_variant_count(self, obj):
        if hasattr(obj, '_variant_count'):
            return obj._variant_count
        return obj.variants.count()

    def get_total_stock(self, obj):
        if hasattr(obj, '_total_stock'):
            return obj._total_stock or 0
        return sum(v.stock_quantity for v in obj.variants.all())

    def get_total_sold(self, obj):
        if hasattr(obj, 'total_sold'):
            return obj.total_sold or 0
        from orders.models import OrderItem
        from django.db.models import Sum
        checkout_statuses = [
            'pending', 'confirmed', 'paid',
            'processing', 'shipped', 'delivered',
        ]
        total = OrderItem.objects.filter(
            product=obj,
            order__status__in=checkout_statuses,
        ).aggregate(total=Sum('quantity'))['total']
        return total or 0

    def get_variant_attributes(self, obj):
        if obj.variant_attributes:
            return obj.variant_attributes

        inferred = {}
        for variant in obj.variants.all():
            for key, value in (variant.attributes or {}).items():
                if not key:
                    continue
                inferred.setdefault(key, set())
                if value:
                    inferred[key].add(str(value))

        return [
            {'name': name, 'values': sorted(values)}
            for name, values in sorted(inferred.items())
        ]

    def get_available_attribute_values(self, obj):
        """Filter from prefetched variants in Python instead of hitting the DB."""
        result = {}
        for variant in obj.variants.all():
            if not variant.is_available:
                continue
            for key, value in (variant.attributes or {}).items():
                if value:
                    result.setdefault(key, set()).add(value)

        attr_defs = {d['name']: d.get('values', []) for d in (obj.variant_attributes or [])}
        ordered = {}
        for attr_name, values in result.items():
            defined_order = attr_defs.get(attr_name, [])
            ordered[attr_name] = sorted(
                values,
                key=lambda v: defined_order.index(v) if v in defined_order else 999
            )
        return ordered

    class Meta:
        model = Product
        fields = ['id', 'name', 'slug', 'description', 'price', 'sale_price', 'effective_price', 'is_on_sale', 'after_voucher_price', 'voucher_code', 'voucher_discount_type', 'voucher_value', 'sale_starts_at', 'sale_ends_at', 'category_id', 'category_name',
                  'category_slug', 'image_url', 'images', 'in_stock', 'variant_attributes',
                  'available_attribute_values', 'variants', 'rating', 'review_count',
                  'status', 'is_active', 'is_personalized', 'variant_count',
                  'allow_preorder', 'preorder_message',
                  'total_stock', 'total_sold', 'is_customizable',
                  'material',
                  'customization_display_name', 'customization_preview_image_url',
                  'customization_supports_3d', 'customization_3d_model_url',
                  'customization_placements', 'customization_image_rotations',
                  'customization_image_scale', 'customization_available_images',
                  'created_at', 'updated_at']
        read_only_fields = ['id', 'slug', 'in_stock', 'variant_attributes',
                           'available_attribute_values', 'images', 'variants', 'variant_count',
                           'total_stock', 'total_sold', 'category_id', 'category_name',
                           'category_slug', 'created_at', 'updated_at']


class ProductCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating/updating products"""
    image_urls = serializers.ListField(
        child=serializers.URLField(max_length=500),
        write_only=True,
        required=False,
        default=list
    )
    category_id = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.filter(is_active=True),
        source='category',
        write_only=True,
        required=False,
        allow_null=True,
    )
    category_slug = serializers.SlugField(write_only=True, required=False)
    variant_attributes = serializers.JSONField(required=False)
    initial_inventory = InitialInventorySerializer(write_only=True, required=False, allow_null=True)

    class Meta:
        model = Product
        fields = ['id', 'name', 'slug', 'description', 'base_price', 'sale_price', 'sale_starts_at', 'sale_ends_at', 'category_id',
                  'category_slug', 'image_url', 'image_urls', 'rating', 'review_count', 'is_personalized',
                  'allow_preorder', 'preorder_message',
                  'status', 'is_active', 'variant_attributes',
                  'is_customizable', 'material',
                  'customization_display_name',
                  'customization_preview_image_url', 'customization_supports_3d',
                  'customization_3d_model_url', 'customization_placements',
                  'customization_image_rotations', 'customization_image_scale',
                  'customization_available_images', 'initial_inventory']
        read_only_fields = ['id', 'slug']
    
    def validate_category_id(self, value):
        """Ensure category exists and is active"""
        if not value.is_active:
            raise serializers.ValidationError("Cannot assign product to inactive category.")
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)

        instance = getattr(self, 'instance', None)

        if not attrs.get('category'):
            category_slug = attrs.get('category_slug')
            if category_slug:
                try:
                    attrs['category'] = Category.objects.get(
                        slug=category_slug,
                        is_active=True,
                    )
                except Category.DoesNotExist:
                    raise serializers.ValidationError({
                        'category_slug': 'Category not found or inactive.'
                    })

        # Category is mandatory on create, but optional on partial update.
        if not attrs.get('category') and instance is None:
            raise serializers.ValidationError({
                'category': 'Provide either category_id or category_slug.'
            })

        is_personalized = attrs.get('is_personalized')
        if is_personalized is None and instance is not None:
            is_personalized = instance.is_personalized
        if is_personalized is None:
            is_personalized = False

        is_customizable_provided = 'is_customizable' in attrs
        is_customizable = attrs.get('is_customizable')
        if is_customizable is None and instance is not None:
            is_customizable = instance.is_customizable

        if not is_customizable_provided and 'is_personalized' in attrs:
            is_customizable = bool(is_personalized)
            attrs['is_customizable'] = is_customizable
        elif is_customizable is None:
            is_customizable = bool(is_personalized)
            attrs['is_customizable'] = is_customizable

        preview_image_url = attrs.get('customization_preview_image_url')
        if preview_image_url is None and instance is not None:
            preview_image_url = instance.customization_preview_image_url

        image_url = attrs.get('image_url')
        if image_url is None and instance is not None:
            image_url = instance.image_url

        if is_customizable and not (preview_image_url or image_url):
            raise serializers.ValidationError({
                'customization_preview_image_url': (
                    'Provide customization_preview_image_url or image_url '
                    'for customizable products.'
                )
            })

        supports_3d = attrs.get('customization_supports_3d')
        if supports_3d is None and instance is not None:
            supports_3d = instance.customization_supports_3d
        if supports_3d is None:
            supports_3d = False

        model_url = attrs.get('customization_3d_model_url')
        if model_url is None and instance is not None:
            model_url = instance.customization_3d_model_url

        if supports_3d and not model_url:
            raise serializers.ValidationError({
                'customization_3d_model_url': 'Provide a model URL when 3D support is enabled.'
            })

        allow_preorder = attrs.get('allow_preorder')
        if allow_preorder is None and instance is not None:
            allow_preorder = instance.allow_preorder
        if allow_preorder is None:
            allow_preorder = False

        if not allow_preorder:
            attrs['preorder_message'] = ''

        # Mirror Product.clean() — DRF does not call model clean() itself, and
        # a sale price at or above the regular price would render as a
        # struck-through "discount" that costs the customer more.
        sale_price = attrs.get('sale_price', getattr(instance, 'sale_price', None))
        base_price = attrs.get('base_price', getattr(instance, 'base_price', None))
        if sale_price is not None and base_price is not None and sale_price >= base_price:
            raise serializers.ValidationError(
                {'sale_price': 'Sale price must be lower than the regular price.'}
            )

        sale_starts_at = attrs.get('sale_starts_at', getattr(instance, 'sale_starts_at', None))
        sale_ends_at = attrs.get('sale_ends_at', getattr(instance, 'sale_ends_at', None))
        if sale_starts_at and sale_ends_at and sale_ends_at <= sale_starts_at:
            raise serializers.ValidationError(
                {'sale_ends_at': 'Sale end must be after the sale start.'}
            )

        return attrs
    
    def create(self, validated_data):
        validated_data.pop('category_slug', None)
        image_urls = validated_data.pop('image_urls', [])
        initial_inventory = validated_data.pop('initial_inventory', None)

        with transaction.atomic():
            product = super().create(validated_data)

            # Create ProductImage records
            for i, url in enumerate(image_urls):
                ProductImage.objects.create(
                    product=product,
                    url=url,
                    is_primary=(i == 0),  # First image is primary
                    display_order=i
                )

            # If image_urls provided but no image_url, set first as main image_url
            if image_urls and not product.image_url:
                product.image_url = image_urls[0]
                product.save()

            # Seed initial warehouse stock atomically, if provided
            if initial_inventory:
                category_name = (
                    initial_inventory.get('category')
                    or (product.category.name if product.category_id else '')
                    or ''
                )
                WarehouseInventory.objects.create(
                    warehouse=initial_inventory['warehouse'],
                    product=product,
                    external_product_id='',
                    product_name=product.name,
                    sku=initial_inventory['sku'],
                    quantity=initial_inventory['quantity'],
                    reserved_quantity=0,
                    reorder_point=initial_inventory.get('reorder_point', 10),
                    max_stock=initial_inventory.get('max_stock', 100),
                    unit_cost=initial_inventory['unit_cost'],
                    supplier=initial_inventory.get('supplier', ''),
                    category=category_name,
                    last_restocked=timezone.now(),
                )


        return product
    
    def update(self, instance, validated_data):
        validated_data.pop('category_slug', None)
        image_urls = validated_data.pop('image_urls', None)
        variant_attributes_payload = validated_data.get('variant_attributes')
        variant_attributes_provided = 'variant_attributes' in validated_data
        
        # Update product fields
        product = super().update(instance, validated_data)

        if variant_attributes_provided:
            allowed_definitions = []
            seen_names = set()

            for definition in (variant_attributes_payload or []):
                name = str(definition.get('name') or '').strip()
                if not name or name in seen_names:
                    continue

                seen_names.add(name)
                allowed_values = {
                    str(value).strip().lower()
                    for value in (definition.get('values') or [])
                    if str(value).strip()
                }
                allowed_definitions.append((name, allowed_values))

            for variant in product.variants.all():
                normalized = ProductVariant.normalize_attributes(variant.attributes)
                pruned = {}

                for name, allowed_values in allowed_definitions:
                    selected = str(normalized.get(name) or '').strip()
                    if not selected:
                        continue
                    if allowed_values and selected.lower() not in allowed_values:
                        continue
                    pruned[name] = selected

                if pruned != normalized:
                    ProductVariant.objects.filter(pk=variant.pk).update(attributes=pruned)
        
        # Handle image updates if provided
        if image_urls is not None:
            # Delete existing images
            product.images.all().delete()
            
            # Create new ProductImage records
            for i, url in enumerate(image_urls):
                ProductImage.objects.create(
                    product=product,
                    url=url,
                    is_primary=(i == 0),
                    display_order=i
                )
            
            # Update main image_url if not explicitly set
            if image_urls and 'image_url' not in validated_data:
                product.image_url = image_urls[0]
                product.save()
        
        return product


class ProductDetailSerializer(VoucherPriceMixin, serializers.ModelSerializer):
    """Detailed serializer with all variants and images.

    Re-uses the same annotation-aware pattern as ProductListSerializer.
    """
    price = serializers.DecimalField(source='base_price', max_digits=10, decimal_places=2)
    sale_price = serializers.DecimalField(max_digits=10, decimal_places=2, required=False, allow_null=True)
    effective_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    is_on_sale = serializers.BooleanField(read_only=True)
    after_voucher_price = serializers.SerializerMethodField()
    voucher_code = serializers.SerializerMethodField()
    voucher_discount_type = serializers.SerializerMethodField()
    voucher_value = serializers.SerializerMethodField()
    variant_attributes = serializers.SerializerMethodField()
    available_attribute_values = serializers.SerializerMethodField()
    in_stock = serializers.SerializerMethodField()
    variants = ProductVariantSerializer(many=True, read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    total_stock = serializers.SerializerMethodField()
    total_sold = serializers.SerializerMethodField()
    category_id = serializers.IntegerField(source='category.id', read_only=True)
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_slug = serializers.CharField(source='category.slug', read_only=True)
    customization_available_images = serializers.SerializerMethodField()

    def get_in_stock(self, obj):
        if hasattr(obj, '_has_stock'):
            return obj._has_stock > 0
        return obj.in_stock

    def get_total_stock(self, obj):
        if hasattr(obj, '_total_stock'):
            return obj._total_stock or 0
        return sum(v.stock_quantity for v in obj.variants.all())

    def get_variant_attributes(self, obj):
        if obj.variant_attributes:
            return obj.variant_attributes

        inferred = {}
        for variant in obj.variants.all():
            for key, value in (variant.attributes or {}).items():
                if not key:
                    continue
                inferred.setdefault(key, set())
                if value:
                    inferred[key].add(str(value))

        return [
            {'name': name, 'values': sorted(values)}
            for name, values in sorted(inferred.items())
        ]

    def get_available_attribute_values(self, obj):
        result = {}
        for variant in obj.variants.all():
            if not variant.is_available:
                continue
            for key, value in (variant.attributes or {}).items():
                if value:
                    result.setdefault(key, set()).add(value)

        attr_defs = {d['name']: d.get('values', []) for d in (obj.variant_attributes or [])}
        ordered = {}
        for attr_name, values in result.items():
            defined_order = attr_defs.get(attr_name, [])
            ordered[attr_name] = sorted(
                values,
                key=lambda v: defined_order.index(v) if v in defined_order else 999
            )
        return ordered

    def get_total_sold(self, obj):
        if hasattr(obj, 'total_sold'):
            return obj.total_sold or 0
        from orders.models import OrderItem
        from django.db.models import Sum
        checkout_statuses = [
            'pending', 'confirmed', 'paid',
            'processing', 'shipped', 'delivered',
        ]
        total = OrderItem.objects.filter(
            product=obj,
            order__status__in=checkout_statuses,
        ).aggregate(total=Sum('quantity'))['total']
        return total or 0

    def get_customization_available_images(self, obj):
        return obj.customization_available_images

    class Meta:
        model = Product
        fields = ['id', 'name', 'slug', 'description', 'price', 'sale_price', 'effective_price', 'is_on_sale', 'after_voucher_price', 'voucher_code', 'voucher_discount_type', 'voucher_value', 'sale_starts_at', 'sale_ends_at', 'category_id', 'category_name',
                  'category_slug', 'image_url', 'images', 'in_stock', 'variant_attributes',
                  'available_attribute_values', 'rating',
                  'review_count', 'is_personalized', 'variants',
                  'allow_preorder', 'preorder_message',
                  'status', 'total_stock', 'total_sold', 'created_at', 'updated_at',
                  'is_customizable', 'material',
                  'customization_display_name',
                  'customization_preview_image_url', 'customization_supports_3d',
                  'customization_3d_model_url', 'customization_placements',
                  'customization_image_rotations', 'customization_image_scale',
                  'customization_available_images']
        read_only_fields = ['id', 'slug', 'in_stock', 'variant_attributes',
                           'available_attribute_values',
                           'total_stock', 'total_sold', 'created_at', 'updated_at',
                           'category_id', 'category_name', 'category_slug']


# Backward compatibility alias
ProductSerializer = ProductListSerializer


# ============ Cart Serializers ============

class CartItemSerializer(serializers.ModelSerializer):
    """Serializer for cart items"""
    product_id = serializers.IntegerField(source='product.id', read_only=True)
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_image = serializers.CharField(source='product.image_url', read_only=True)
    variant_id = serializers.IntegerField(source='variant.id', read_only=True, allow_null=True)
    variant_info = serializers.SerializerMethodField()
    unit_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    line_total = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    
    class Meta:
        model = CartItem
        fields = ['id', 'product_id', 'product_name', 'product_image', 'variant_id', 
                  'variant_info', 'quantity', 'unit_price', 'line_total', 'is_personalized', 'added_at']
        read_only_fields = ['id', 'unit_price', 'line_total', 'added_at']
    
    def get_variant_info(self, obj):
        if obj.variant:
            attrs = obj.variant.attributes or {}
            parts = [f"{v}" for v in attrs.values() if v]
            return ' - '.join(parts) if parts else None
        return None


class CartItemCreateSerializer(serializers.Serializer):
    """Serializer for adding items to cart"""
    product_id = serializers.IntegerField()
    variant_id = serializers.IntegerField(required=False, allow_null=True)
    quantity = serializers.IntegerField(min_value=1, default=1)
    is_personalized = serializers.BooleanField(required=False, default=False)
    
    def validate_product_id(self, value):
        try:
            Product.objects.get(id=value, is_active=True)
        except Product.DoesNotExist:
            raise serializers.ValidationError("Product not found or inactive.")
        return value
    
    def validate_variant_id(self, value):
        if value:
            try:
                ProductVariant.objects.get(id=value, is_available=True)
            except ProductVariant.DoesNotExist:
                raise serializers.ValidationError("Variant not found or unavailable.")
        return value
    
    def validate(self, data):
        """Transform IDs to objects for the view"""
        product_id = data.get('product_id')
        variant_id = data.get('variant_id')
        
        # Get the product object
        try:
            data['product'] = Product.objects.get(id=product_id, is_active=True)
        except Product.DoesNotExist:
            raise serializers.ValidationError({"product_id": "Product not found or inactive."})
        
        # Get the variant object if provided
        if variant_id:
            try:
                variant = ProductVariant.objects.get(id=variant_id, is_available=True)
                # Verify variant belongs to product
                if variant.product_id != product_id:
                    raise serializers.ValidationError({"variant_id": "Variant does not belong to this product."})
                data['variant'] = variant
            except ProductVariant.DoesNotExist:
                raise serializers.ValidationError({"variant_id": "Variant not found or unavailable."})
        else:
            data['variant'] = None
        
        return data


class CartSerializer(serializers.ModelSerializer):
    """Serializer for the full cart"""
    items = CartItemSerializer(many=True, read_only=True)
    total_items = serializers.IntegerField(read_only=True)
    subtotal = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    
    class Meta:
        model = Cart
        fields = ['id', 'items', 'total_items', 'subtotal', 'updated_at']
        read_only_fields = ['id', 'updated_at']


class CartMergeSerializer(serializers.Serializer):
    """Serializer for merging localStorage cart with backend cart"""
    items = serializers.ListField(
        child=serializers.DictField(),
        required=True
    )
    
    def validate_items(self, value):
        for item in value:
            if 'product_id' not in item and 'id' not in item:
                raise serializers.ValidationError("Each item must have product_id or id.")
            if 'quantity' not in item:
                raise serializers.ValidationError("Each item must have quantity.")
        return value


# ============ Order Serializers ============

class OrderItemSerializer(serializers.ModelSerializer):
    """Serializer for order items"""
    has_review = serializers.SerializerMethodField()
    
    class Meta:
        model = OrderItem
        fields = ['id', 'product_id', 'product_name', 'product_image', 'variant_info', 
                  'sku', 'unit_price', 'quantity', 'line_total', 'is_personalized', 'has_review']
        read_only_fields = ['id']
    
    def get_has_review(self, obj):
        """Check if this order item has been reviewed"""
        return hasattr(obj, 'review') and obj.review is not None


class OrderSerializer(serializers.ModelSerializer):
    """Serializer for orders"""
    items = OrderItemSerializer(many=True, read_only=True)
    shipping_full_address = serializers.CharField(read_only=True)
    shipping_address_id = serializers.IntegerField(source='shipping_address.id', read_only=True, allow_null=True)
    
    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'status', 'subtotal', 'shipping_cost',
            'total',
            'shipping_address_id',
            'shipping_recipient_name', 'shipping_phone',
            'shipping_street_address', 'shipping_barangay',
            'shipping_city', 'shipping_province', 'shipping_region',
            'shipping_postal_code', 'shipping_country',
            'shipping_latitude', 'shipping_longitude',
            'shipping_full_address',
            'payment_method', 'customer_notes',
            'items',
            'created_at', 'paid_at', 'shipped_at', 'delivered_at',
        ]
        read_only_fields = [
            'id', 'order_number', 'status', 'subtotal', 'shipping_cost',
            'total', 'created_at', 'paid_at', 'shipped_at', 'delivered_at',
        ]


class OrderCreateSerializer(serializers.Serializer):
    """Serializer for creating an order from cart using a saved address"""
    address_id = serializers.IntegerField(help_text="ID of a saved UserAddress")
    customer_notes = serializers.CharField(required=False, allow_blank=True, default='')
    payment_method = serializers.CharField(max_length=50, required=False, allow_blank=True, default='')


# ============ Wishlist Serializers ============

class WishlistItemSerializer(serializers.ModelSerializer):
    """Serializer for wishlist items"""
    product_id = serializers.IntegerField(source='product.id', read_only=True)
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_image = serializers.CharField(source='product.image_url', read_only=True)
    product_price = serializers.DecimalField(source='product.base_price', max_digits=10, decimal_places=2, read_only=True)
    product_category = serializers.CharField(source='product.category.name', read_only=True)
    product_description = serializers.CharField(source='product.description', read_only=True)
    product_in_stock = serializers.SerializerMethodField()
    product_total_stock = serializers.SerializerMethodField()

    def get_product_total_stock(self, obj):
        return sum(
            max(variant.stock_quantity, 0)
            for variant in obj.product.variants.all()
            if variant.is_available
        )

    def get_product_in_stock(self, obj):
        return self.get_product_total_stock(obj) > 0
    
    class Meta:
        model = WishlistItem
        fields = ['id', 'product_id', 'product_name', 'product_image', 'product_price', 
                  'product_category', 'product_description', 'product_in_stock',
                  'product_total_stock', 'added_at']
        read_only_fields = ['id', 'added_at']


class WishlistItemCreateSerializer(serializers.Serializer):
    """Serializer for adding items to wishlist"""
    product_id = serializers.IntegerField()
    
    def validate_product_id(self, value):
        try:
            Product.objects.get(id=value, is_active=True)
        except Product.DoesNotExist:
            raise serializers.ValidationError("Product not found or inactive.")
        return value
    
    def validate(self, data):
        """Transform product_id to product object for the view"""
        product_id = data.get('product_id')
        
        try:
            data['product'] = Product.objects.get(id=product_id, is_active=True)
        except Product.DoesNotExist:
            raise serializers.ValidationError({"product_id": "Product not found or inactive."})
        
        return data


class WishlistSerializer(serializers.ModelSerializer):
    """Serializer for the full wishlist"""
    items = WishlistItemSerializer(many=True, read_only=True)
    total_items = serializers.IntegerField(read_only=True)
    
    class Meta:
        model = Wishlist
        fields = ['id', 'items', 'total_items', 'updated_at']
        read_only_fields = ['id', 'updated_at']


class WishlistMergeSerializer(serializers.Serializer):
    """Serializer for merging localStorage wishlist with backend wishlist"""
    items = serializers.ListField(
        child=serializers.DictField(),
        required=True
    )
    
    def validate_items(self, value):
        for item in value:
            if 'product_id' not in item and 'productId' not in item and 'id' not in item:
                raise serializers.ValidationError("Each item must have product_id, productId, or id.")
        return value


class UserAddressSerializer(serializers.ModelSerializer):
    """Serializer for user addresses - read operations"""
    label_display = serializers.CharField(source='get_label_display', read_only=True)
    full_address = serializers.CharField(read_only=True)
    
    class Meta:
        model = UserAddress
        fields = [
            'id', 'label', 'label_display', 'recipient_name', 'phone',
            'street_address', 'barangay', 'city', 'province', 'region',
            'postal_code', 'country', 'region_code', 'province_code',
            'city_code', 'barangay_code', 'is_default', 'notes', 'full_address',
            'latitude', 'longitude', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class UserAddressCreateUpdateSerializer(serializers.ModelSerializer):
    """Serializer for creating/updating user addresses"""
    
    class Meta:
        model = UserAddress
        fields = [
            'label', 'recipient_name', 'phone', 'street_address',
            'barangay', 'city', 'province', 'region', 'postal_code',
            'country', 'region_code', 'province_code', 'city_code',
            'barangay_code', 'is_default', 'notes', 'latitude', 'longitude'
        ]
    
    def validate_postal_code(self, value):
        """Validate Philippine postal code format"""
        if value and not value.isdigit():
            raise serializers.ValidationError("Postal code must contain only digits.")
        if value and len(value) != 4:
            raise serializers.ValidationError("Philippine postal code must be 4 digits.")
        return value
    
    def validate(self, data):
        """Additional validation"""
        # Ensure required fields for both create and partial update.
        # On PATCH, missing fields should fall back to existing instance values.
        required_fields = ['recipient_name', 'phone', 'street_address', 'barangay', 'city', 'region', 'postal_code']

        def get_field_value(field_name):
            if field_name in data:
                return data.get(field_name)
            if self.instance is not None:
                return getattr(self.instance, field_name, None)
            return None

        for field in required_fields:
            value = get_field_value(field)
            if isinstance(value, str):
                value = value.strip()

            if not value:
                raise serializers.ValidationError({field: f"{field.replace('_', ' ').title()} is required."})

        return data
