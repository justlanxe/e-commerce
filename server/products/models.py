from django.db import models
from django.db.models import DecimalField, F, Sum
from django.utils.text import slugify
from django.core.validators import MinValueValidator
from django.core.exceptions import ValidationError
from django.contrib.auth.models import User
from django.utils import timezone
from decimal import Decimal
from datetime import date


class Category(models.Model):
    """Product category model for dynamic category management"""
    
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=100, unique=True, blank=True)
    description = models.TextField(blank=True, default='')
    image_url = models.URLField(max_length=500, blank=True, default='')
    is_active = models.BooleanField(default=True)
    display_order = models.IntegerField(default=0, help_text="Order in which categories are displayed")
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        verbose_name_plural = 'Categories'
        ordering = ['display_order', 'name']
        indexes = [
            models.Index(fields=['slug']),
            models.Index(fields=['is_active']),
        ]
    
    def __str__(self):
        return self.name
    
    def save(self, *args, **kwargs):
        """Auto-generate slug from name if not provided; sync is_active with status"""
        if not self.slug:
            self.slug = slugify(self.name)
            original_slug = self.slug
            counter = 1
            while Product.objects.filter(slug=self.slug).exclude(pk=self.pk).exists():
                self.slug = f'{original_slug}-{counter}'
                counter += 1
        self.is_active = (self.status == 'active')
        super().save(*args, **kwargs)
    
    @property
    def product_count(self):
        """Get count of active products in this category"""
        return self.products.filter(status='active').count()


class StorefrontSettings(models.Model):
    """Singleton storefront settings managed from admin experiences."""

    HERO_CATEGORY_LIMIT = 4

    hero_category_slugs = models.JSONField(
        default=list,
        blank=True,
        help_text="Ordered category slugs shown in the home hero panel.",
    )

    trust_stats_overrides = models.JSONField(
        default=dict,
        blank=True,
        help_text=(
            "Optional admin overrides for the landing-page trust stats. "
            "Keys: happy_customers (int|null), show_happy_customers (bool), "
            "show_average_rating (bool), show_products_created (bool)."
        ),
    )

    landing_theme = models.CharField(
        max_length=50,
        blank=True,
        null=True,
        help_text="Selected landing page theme: christmas, new-year, anniversary, or custom",
    )

    custom_background_image = models.TextField(
        blank=True,
        null=True,
        help_text="Base64 encoded custom background image for custom theme",
    )

    christmas_theme_date = models.DateField(
        blank=True,
        null=True,
        help_text="Date when Christmas theme should be automatically activated",
    )

    new_year_theme_date = models.DateField(
        blank=True,
        null=True,
        help_text="Date when New Year theme should be automatically activated",
    )

    anniversary_theme_date = models.DateField(
        blank=True,
        null=True,
        help_text="Date when Anniversary theme should be automatically activated",
    )

    custom_theme_date = models.DateField(
        blank=True,
        null=True,
        help_text="Date when Custom theme should be automatically activated",
    )

    banner_images = models.JSONField(
        default=list,
        blank=True,
        help_text="Array of base64 encoded banner images for product pages",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Storefront Settings"
        verbose_name_plural = "Storefront Settings"

    def __str__(self):
        return "Storefront Settings"

    @classmethod
    def get_solo(cls):
        settings_obj = cls.objects.order_by('id').first()
        if settings_obj:
            return settings_obj
        return cls.objects.create()

    def get_active_theme(self):
        """Get the active theme based on current date and scheduled theme dates"""
        today = date.today()
        
        # Check if any scheduled theme date matches today
        theme_date_map = {
            'christmas': self.christmas_theme_date,
            'new-year': self.new_year_theme_date,
            'anniversary': self.anniversary_theme_date,
            'custom': self.custom_theme_date,
        }
        
        for theme, theme_date in theme_date_map.items():
            if theme_date and theme_date == today:
                return theme
        
        # If no scheduled theme matches today, return the manually set theme
        return self.landing_theme


class Product(models.Model):
    """Main product model representing a customizable product"""

    CUSTOMIZATION_PRODUCT_TYPE_CHOICES = [
        ('chopping-board', 'Chopping Board'),
        ('knife-handle', 'Knife Handle'),
        ('mug-lid', 'Mug Lid'),
    ]

    MATERIAL_CHOICES = [
        ('wood', 'Wood'),
        ('slate', 'Slate'),
        ('glass', 'Glass'),
    ]

    STATUS_CHOICES = [
        ('active', 'Active'),
        ('inactive', 'Inactive'),
        ('deleted', 'Deleted'),
        ('permanently_deleted', 'Permanently Deleted'),
    ]
    
    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=250, unique=True, blank=True)
    description = models.TextField()
    base_price = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))]
    )
    category = models.ForeignKey(
        Category, 
        on_delete=models.PROTECT, 
        related_name='products',
        help_text="Category for this product"
    )
    image_url = models.URLField(max_length=500, blank=True, default='')
    
    # Stock and availability
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active', db_index=True)
    is_active = models.BooleanField(default=True)
    is_personalized = models.BooleanField(
        default=False,
        help_text="If true, this product is personalized and limited to 1 per order"
    )
    allow_preorder = models.BooleanField(
        default=False,
        help_text="Allow cart checkout when inventory is depleted"
    )
    preorder_message = models.CharField(
        max_length=255,
        blank=True,
        default='',
        help_text="Optional message shown when item is being pre-ordered"
    )

    # Customization editor settings
    is_customizable = models.BooleanField(
        default=False,
        help_text="If true, this product can be used in Design Your Own editor"
    )
    customization_product_type = models.CharField(
        max_length=40,
        choices=CUSTOMIZATION_PRODUCT_TYPE_CHOICES,
        blank=True,
        default='',
        help_text="Template/product type used by editor (required when customizable)"
    )
    material = models.CharField(
        max_length=20,
        choices=MATERIAL_CHOICES,
        blank=True,
        default='wood',
        help_text="Base material used for auto-coloring canvas layers in the editor"
    )
    customization_display_name = models.CharField(
        max_length=120,
        blank=True,
        default='',
        help_text="Optional label shown in editor product selector"
    )
    customization_preview_image_url = models.URLField(
        max_length=500,
        blank=True,
        default='',
        help_text="Optional preview image URL used by editor listing"
    )
    customization_supports_3d = models.BooleanField(
        default=False,
        help_text="If true, editor may allow 3D preview for this customizable product"
    )
    customization_3d_model_url = models.URLField(
        max_length=500,
        blank=True,
        default='',
        help_text="Optional GLB/GLTF model URL when 3D preview is enabled"
    )
    customization_placements = models.JSONField(
        default=list,
        blank=True,
        help_text=(
            "Admin-defined design/engraving zones used by the customer-facing editor. "
            "Each entry is {id, label, description?, svgX, svgY, width, height, rotation?, shape?, cornerRadius?, imageIndex?, material?}. "
            "Each zone defines a design area (center at svgX/svgY with given width/height). "
            "Shape options: 'rectangle', 'circle'. cornerRadius (0+) rounds rectangle corners. "
            "Optional material ('wood'/'slate'/'glass') overrides the product's material for layers placed "
            "in this zone only, for composite products (e.g. a wood container with a glass insert). "
            "When unset, the zone falls back to the product's material field. "
            "When empty, the editor falls back to built-in defaults for the product type."
        ),
    )
    customization_image_rotations = models.JSONField(
        default=dict,
        blank=True,
        help_text=(
            "Per-image rotation overrides for customization_available_images, keyed by "
            "image index (string) to rotation degrees. Allowed values: 0, 90, 180, 270. "
            "Images without an entry default to 0."
        ),
    )
    customization_image_scale = models.FloatField(
        default=1.0,
        help_text=(
            "Scale factor applied to the product preview image in the editor. "
            "Allowed values: 0.5 to 2.0."
        ),
    )
    customization_available_images = models.JSONField(
        default=list,
        blank=True,
        help_text=(
            "List of image URLs pre-loaded in the Design Your Own editor for customers to add to their design. "
            "Each entry is a URL string."
        ),
    )

    # Variant attribute definitions (dynamic, admin-defined)
    variant_attributes = models.JSONField(
        default=list,
        blank=True,
        help_text='Defines which attributes variants use. E.g. [{"name": "Color", "values": ["Red", "Blue"]}, {"name": "Size", "values": ["S", "M"]}]'
    )

    # Ratings and reviews (aggregated)
    rating = models.DecimalField(
        max_digits=3, 
        decimal_places=2, 
        default=0.0,
        validators=[MinValueValidator(Decimal('0.0'))]
    )
    review_count = models.IntegerField(default=0)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['slug']),
            models.Index(fields=['category']),
            models.Index(fields=['is_active']),
            models.Index(fields=['is_active', '-created_at']),
            models.Index(fields=['category', 'is_active']),
            models.Index(fields=['-created_at']),
        ]
    
    def __str__(self):
        return self.name
    
    def save(self, *args, **kwargs):
        """Auto-generate slug from name if not provided"""
        if not self.slug:
            self.slug = slugify(self.name)
            # Ensure unique slug
            original_slug = self.slug
            counter = 1
            while Product.objects.filter(slug=self.slug).exists():
                self.slug = f'{original_slug}-{counter}'
                counter += 1
        super().save(*args, **kwargs)
    
    @property
    def in_stock(self):
        """Check if any variant is in stock"""
        return self.variants.filter(is_available=True, stock_quantity__gt=0).exists()
    
    @property
    def available_attribute_values(self):
        """Get aggregated attribute values from all available variants.
        Returns a dict like {"Color": ["Red", "Blue"], "Size": ["S", "M", "L"]}.
        Values are ordered by how they appear in variant_attributes definitions.
        """
        result = {}
        # Collect values from available variants
        for variant in self.variants.filter(is_available=True):
            for key, value in (variant.attributes or {}).items():
                if value:
                    result.setdefault(key, set()).add(value)

        # Order values based on variant_attributes definitions
        attr_defs = {d['name']: d.get('values', []) for d in (self.variant_attributes or [])}
        ordered = {}
        for attr_name, values in result.items():
            defined_order = attr_defs.get(attr_name, [])
            ordered[attr_name] = sorted(
                values,
                key=lambda v: defined_order.index(v) if v in defined_order else 999
            )
        return ordered

    def sync_variant_attributes_from_variants(self):
        """Normalize and persist explicit variant attribute definitions.

        Admin-managed `variant_attributes` is the source of truth. We intentionally
        do not infer values from existing variants here so removed values stay removed.
        """
        existing_defs = self.variant_attributes or []
        synced_defs = []
        seen_names = set()

        for attr in existing_defs:
            name = str(attr.get('name') or '').strip()
            if not name or name in seen_names:
                continue

            seen_names.add(name)

            normalized_values = []
            seen_values = set()
            for value in (attr.get('values') or []):
                clean_value = str(value).strip() if value is not None else ''
                if not clean_value or clean_value in seen_values:
                    continue
                normalized_values.append(clean_value)
                seen_values.add(clean_value)

            if normalized_values:
                synced_defs.append({'name': name, 'values': normalized_values})

        Product.objects.filter(pk=self.pk).update(
            variant_attributes=synced_defs,
            updated_at=timezone.now(),
        )
        self.variant_attributes = synced_defs


class ProductImage(models.Model):
    """Multiple images for a product"""
    
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='images')
    url = models.URLField(max_length=500)
    alt_text = models.CharField(max_length=200, blank=True, default='')
    is_primary = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=0)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ['display_order', 'created_at']
        indexes = [
            models.Index(fields=['product', 'is_primary']),
        ]
    
    def __str__(self):
        return f"{self.product.name} - Image {self.display_order}"
    
    def save(self, *args, **kwargs):
        """Ensure only one primary image per product"""
        if self.is_primary:
            # Set all other images for this product to non-primary
            ProductImage.objects.filter(product=self.product, is_primary=True).update(is_primary=False)
        super().save(*args, **kwargs)


class ProductVariant(models.Model):
    """Product variants with dynamic attributes"""
    
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='variants')
    sku = models.CharField(max_length=100, unique=True)
    
    # Dynamic variant attributes
    attributes = models.JSONField(
        default=dict,
        blank=True,
        help_text='Attribute values for this variant. E.g. {"Color": "Red", "Size": "M"}'
    )

    image_url = models.URLField(
        max_length=500,
        blank=True,
        default='',
        help_text='Optional image URL specific to this variant (e.g., color-specific photo).'
    )

    image_urls = models.JSONField(
        default=list,
        blank=True,
        help_text='Optional gallery URLs specific to this variant. First image is used as primary.'
    )

    # Pricing (optional adjustment from base price)
    price_adjustment = models.DecimalField(
        max_digits=10, 
        decimal_places=2, 
        default=0.0,
        help_text="Price difference from base product price. Can be negative."
    )
    
    # Inventory
    stock_quantity = models.IntegerField(default=0, validators=[MinValueValidator(0)])
    reserved_stock = models.IntegerField(default=0, validators=[MinValueValidator(0)])
    is_available = models.BooleanField(default=True)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['id']
        indexes = [
            models.Index(fields=['sku']),
            models.Index(fields=['product', 'is_available']),
        ]
    
    def __str__(self):
        parts = [self.product.name]
        for value in (self.attributes or {}).values():
            if value:
                parts.append(str(value))
        return " - ".join(parts) if len(parts) > 1 else parts[0]
    
    @property
    def is_personalized(self):
        """Check if this variant is personalized (inherits from product level)"""
        return self.product.is_personalized
    
    @property
    def price(self):
        """Calculate final price including adjustment."""
        return self.product.base_price + self.price_adjustment

    @staticmethod
    def normalize_attributes(attributes):
        """Normalize attribute keys/values by trimming whitespace."""
        normalized = {}
        for key, value in (attributes or {}).items():
            clean_key = str(key).strip() if key is not None else ''
            if not clean_key:
                continue

            clean_value = '' if value is None else str(value).strip()
            normalized[clean_key] = clean_value

        return normalized
    
    def save(self, *args, **kwargs):
        """Auto-generate SKU if not provided"""
        self.attributes = self.normalize_attributes(self.attributes)

        # Keep single-image and gallery fields synchronized.
        urls = [str(url).strip() for url in (self.image_urls or []) if str(url).strip()]
        if urls:
            self.image_urls = urls
            if not self.image_url:
                self.image_url = urls[0]
        elif self.image_url:
            self.image_urls = [self.image_url]

        # Keep availability consistent with inventory when saving.
        if self.stock_quantity <= 0:
            self.is_available = False

        if not self.sku:
            product_code = self.product.slug[:10].upper().replace('-', '')
            # Build SKU suffix from attribute values
            attr_parts = []
            for value in (self.attributes or {}).values():
                if value:
                    attr_parts.append(str(value).replace(' ', '')[:3].upper())
            suffix = '-'.join(attr_parts) if attr_parts else 'DEF'
            self.sku = f"{product_code}-{suffix}"
            
            # Ensure unique SKU
            original_sku = self.sku
            counter = 1
            while ProductVariant.objects.filter(sku=self.sku).exists():
                self.sku = f'{original_sku}-{counter}'
                counter += 1
        super().save(*args, **kwargs)
        self.product.sync_variant_attributes_from_variants()

    def delete(self, *args, **kwargs):
        product = self.product
        super().delete(*args, **kwargs)
        product.sync_variant_attributes_from_variants()


class Wishlist(models.Model):
    """Wishlist for authenticated users"""
    
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='wishlist')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        indexes = [
            models.Index(fields=['user']),
        ]
    
    def __str__(self):
        return f"Wishlist for {self.user.username}"
    
    @property
    def total_items(self):
        """Get total number of items in wishlist"""
        return self.items.count()


class WishlistItem(models.Model):
    """Individual items in a wishlist"""
    
    wishlist = models.ForeignKey(Wishlist, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    
    # Timestamps
    added_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ['-added_at']
        # Prevent duplicate products in the same wishlist
        unique_together = ['wishlist', 'product']
        indexes = [
            models.Index(fields=['wishlist', 'product']),
        ]
    
    def __str__(self):
        return f"{self.product.name} in {self.wishlist.user.username}'s wishlist"


class Warehouse(models.Model):
    """Physical warehouse locations used by admin inventory workflows."""

    WAREHOUSE_ROLE_CHOICES = [
        ('supply', 'Supply Hub'),
        ('fulfillment', 'Fulfillment'),
    ]

    STATUS_CHOICES = [
        ('active', 'Active'),
        ('inactive', 'Inactive'),
        ('maintenance', 'Maintenance'),
    ]

    name = models.CharField(max_length=120, unique=True)
    warehouse_role = models.CharField(
        max_length=20,
        choices=WAREHOUSE_ROLE_CHOICES,
        default='fulfillment',
        help_text='supply = primary storage hub that receives supplier stock; fulfillment = selling/dispatch point.',
    )
    description = models.TextField(blank=True, default='')

    address = models.CharField(max_length=255)
    city = models.CharField(max_length=120)
    state = models.CharField(max_length=120)
    zip_code = models.CharField(max_length=20, blank=True, default='')
    country = models.CharField(max_length=120, default='United States')

    manager = models.CharField(max_length=120, blank=True, default='')

    capacity = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    flow_position = models.PositiveIntegerField(
        default=100,
        help_text='Lower values appear earlier in warehouse flow diagrams.',
    )
    flow_stage = models.CharField(
        max_length=80,
        blank=True,
        default='',
        help_text='Custom stage label shown in warehouse operating flow cards.',
    )
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']
        indexes = [
            models.Index(fields=['name']),
            models.Index(fields=['status']),
            models.Index(fields=['warehouse_role']),
            models.Index(fields=['flow_position']),
        ]

    def __str__(self):
        return self.name

    @property
    def total_products(self):
        total = self.inventory_items.aggregate(total=Sum('quantity'))['total']
        return int(total or 0)

    @property
    def total_value(self):
        total = self.inventory_items.aggregate(
            total=Sum(
                F('quantity') * F('unit_cost'),
                output_field=DecimalField(max_digits=14, decimal_places=2),
            )
        )['total']
        return total or Decimal('0.00')

    @property
    def utilization_rate(self):
        if self.capacity <= 0:
            return Decimal('0.00')
        rate = (Decimal(self.total_products) / Decimal(self.capacity)) * Decimal('100')
        return max(Decimal('0.00'), min(rate, Decimal('100.00')))


class WarehouseInventory(models.Model):
    """Inventory tracking per warehouse, independent of storefront variant stock."""

    STATUS_CHOICES = [
        ('in-stock', 'In Stock'),
        ('low-stock', 'Low Stock'),
        ('out-of-stock', 'Out of Stock'),
        ('discontinued', 'Discontinued'),
    ]

    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name='inventory_items')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, related_name='warehouse_inventory')
    external_product_id = models.CharField(max_length=64, blank=True, default='')

    product_name = models.CharField(max_length=200)
    sku = models.CharField(max_length=100)
    category = models.CharField(max_length=120, blank=True, default='')
    supplier = models.CharField(max_length=150, blank=True, default='')

    quantity = models.PositiveIntegerField(default=0)
    reserved_quantity = models.PositiveIntegerField(default=0)
    reorder_point = models.PositiveIntegerField(default=0)
    max_stock = models.PositiveIntegerField(default=100)
    unit_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='in-stock')
    last_restocked = models.DateTimeField(default=timezone.now)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']
        constraints = [
            models.UniqueConstraint(fields=['warehouse', 'sku'], name='unique_sku_per_warehouse'),
        ]
        indexes = [
            models.Index(fields=['warehouse']),
            models.Index(fields=['sku']),
            models.Index(fields=['status']),
            models.Index(fields=['category']),
        ]

    @staticmethod
    def _inventory_total_for_product(product_id):
        totals = (
            WarehouseInventory.objects.filter(product_id=product_id)
            .exclude(status='discontinued')
            .aggregate(
                total=Sum(
                    F('quantity') - F('reserved_quantity'),
                    output_field=models.IntegerField(),
                )
            )
        )
        return max(int(totals.get('total') or 0), 0)

    @classmethod
    def sync_product_variant_stock(cls, product_id):
        if not product_id:
            return

        product = Product.objects.filter(pk=product_id).first()
        if not product:
            return

        inventory_rows = cls.objects.filter(product_id=product_id).exclude(status='discontinued')
        if not inventory_rows.exists():
            for variant in product.variants.all():
                if variant.stock_quantity != 0 or variant.is_available:
                    variant.stock_quantity = 0
                    variant.is_available = False
                    variant.save(update_fields=['stock_quantity', 'is_available', 'updated_at'])
            return

        total_available = cls._inventory_total_for_product(product_id)
        variants = list(product.variants.all().order_by('id'))

        if not variants:
            ProductVariant.objects.create(
                product=product,
                attributes={},
                stock_quantity=total_available,
                is_available=total_available > 0,
            )
            return

        sku_totals = {
            row['sku']: max(int(row['available'] or 0), 0)
            for row in inventory_rows.values('sku').annotate(
                available=Sum(
                    F('quantity') - F('reserved_quantity'),
                    output_field=models.IntegerField(),
                )
            )
        }

        has_sku_match = any(variant.sku in sku_totals for variant in variants)

        for index, variant in enumerate(variants):
            if has_sku_match:
                target_stock = sku_totals.get(variant.sku, 0)
            elif len(variants) == 1:
                target_stock = total_available
            else:
                target_stock = total_available if index == 0 else 0

            target_available = target_stock > 0

            if (
                variant.stock_quantity != target_stock
                or variant.is_available != target_available
            ):
                variant.stock_quantity = target_stock
                variant.is_available = target_available
                variant.save(update_fields=['stock_quantity', 'is_available', 'updated_at'])

    def __str__(self):
        return f"{self.sku} @ {self.warehouse.name}"

    @property
    def available_quantity(self):
        return max(self.quantity - self.reserved_quantity, 0)

    @property
    def total_value(self):
        return (self.unit_cost or Decimal('0.00')) * Decimal(self.quantity)

    def calculate_weighted_unit_cost(self, added_quantity, added_unit_cost):
        current_qty = Decimal(self.quantity)
        incoming_qty = Decimal(int(added_quantity or 0))
        incoming_cost = Decimal(added_unit_cost or Decimal('0.00'))

        if incoming_qty <= 0:
            return self.unit_cost or Decimal('0.00')

        if current_qty <= 0:
            return incoming_cost

        total_qty = current_qty + incoming_qty
        if total_qty <= 0:
            return self.unit_cost or Decimal('0.00')

        weighted = (
            (current_qty * (self.unit_cost or Decimal('0.00')))
            + (incoming_qty * incoming_cost)
        ) / total_qty
        return weighted.quantize(Decimal('0.01'))

    def apply_receipt(self, quantity, unit_cost=None, notes='', performed_by=None):
        receipt_qty = int(quantity or 0)
        if receipt_qty <= 0:
            raise ValidationError('Receipt quantity must be greater than zero.')

        applied_unit_cost = (
            Decimal(unit_cost)
            if unit_cost is not None
            else (self.unit_cost or Decimal('0.00'))
        )

        self.unit_cost = self.calculate_weighted_unit_cost(receipt_qty, applied_unit_cost)
        self.quantity += receipt_qty
        self.last_restocked = timezone.now()
        self.save(update_fields=['quantity', 'unit_cost', 'last_restocked', 'status', 'updated_at'])

        return WarehouseInventoryMovement.objects.create(
            inventory_item=self,
            warehouse=self.warehouse,
            product=self.product,
            sku=self.sku,
            product_name=self.product_name,
            movement_type='receipt',
            quantity_delta=receipt_qty,
            quantity_after=self.quantity,
            unit_cost_applied=self.unit_cost,
            notes=notes,
            performed_by=performed_by,
        )

    def apply_adjustment(self, target_quantity, notes='', performed_by=None):
        adjusted_quantity = int(target_quantity)
        if adjusted_quantity < 0:
            raise ValidationError('Adjusted quantity cannot be negative.')

        delta = adjusted_quantity - self.quantity
        self.quantity = adjusted_quantity
        self.last_restocked = timezone.now()
        self.save(update_fields=['quantity', 'last_restocked', 'status', 'updated_at'])

        return WarehouseInventoryMovement.objects.create(
            inventory_item=self,
            warehouse=self.warehouse,
            product=self.product,
            sku=self.sku,
            product_name=self.product_name,
            movement_type='adjustment',
            quantity_delta=delta,
            quantity_after=self.quantity,
            unit_cost_applied=self.unit_cost,
            notes=notes,
            performed_by=performed_by,
        )

    def clean(self):
        if self.reserved_quantity > self.quantity:
            raise ValidationError("Reserved quantity cannot exceed total quantity.")
        if self.reorder_point > self.max_stock:
            raise ValidationError("Reorder point cannot exceed max stock.")

    def save(self, *args, **kwargs):
        previous_product_id = None
        if self.pk:
            previous_product_id = (
                WarehouseInventory.objects.filter(pk=self.pk)
                .values_list('product_id', flat=True)
                .first()
            )

        self.full_clean()

        if self.status != 'discontinued':
            if self.quantity <= 0:
                self.status = 'out-of-stock'
            elif self.quantity <= self.reorder_point:
                self.status = 'low-stock'
            else:
                self.status = 'in-stock'

        if self.product:
            if not self.product_name:
                self.product_name = self.product.name
            if not self.category and self.product.category:
                self.category = self.product.category.name

        super().save(*args, **kwargs)

        current_product_id = self.product_id
        self.sync_product_variant_stock(current_product_id)
        if previous_product_id and previous_product_id != current_product_id:
            self.sync_product_variant_stock(previous_product_id)

    def delete(self, *args, **kwargs):
        product_id = self.product_id
        super().delete(*args, **kwargs)
        self.sync_product_variant_stock(product_id)


class WarehouseInventoryMovement(models.Model):
    """Ledger of inventory movements for auditability and costing summaries."""

    MOVEMENT_TYPE_CHOICES = [
        ('receipt', 'Receipt'),
        ('transfer_in', 'Transfer In'),
        ('transfer_out', 'Transfer Out'),
        ('adjustment', 'Adjustment'),
        ('issue', 'Issue'),
    ]

    inventory_item = models.ForeignKey(
        WarehouseInventory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='movements',
    )
    warehouse = models.ForeignKey(
        Warehouse,
        on_delete=models.CASCADE,
        related_name='inventory_movements',
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='warehouse_movements',
    )

    sku = models.CharField(max_length=100)
    product_name = models.CharField(max_length=200)
    movement_type = models.CharField(max_length=20, choices=MOVEMENT_TYPE_CHOICES)
    quantity_delta = models.IntegerField()
    quantity_after = models.PositiveIntegerField(default=0)
    unit_cost_applied = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    reference_type = models.CharField(max_length=50, blank=True, default='')
    reference_id = models.CharField(max_length=100, blank=True, default='')
    notes = models.TextField(blank=True, default='')
    performed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='inventory_movements_performed',
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['warehouse', 'created_at']),
            models.Index(fields=['sku', 'created_at']),
            models.Index(fields=['movement_type', 'created_at']),
        ]

    def __str__(self):
        return f"{self.sku} {self.movement_type} {self.quantity_delta}"

    @property
    def total_cost_delta(self):
        return (self.unit_cost_applied or Decimal('0.00')) * Decimal(self.quantity_delta)

