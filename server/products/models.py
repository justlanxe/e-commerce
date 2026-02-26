from django.db import models
from django.utils.text import slugify
from django.core.validators import MinValueValidator
from django.contrib.auth.models import User
from decimal import Decimal


class Product(models.Model):
    """Main product model representing a customizable product"""
    
    CATEGORY_CHOICES = [
        ('chopping-boards', 'Chopping Boards'),
        ('kitchen-knives', 'Kitchen Knives'),
        ('can-openers', 'Can Openers'),
        ('cheese-tags', 'Cheese Tags'),
        ('other', 'Other'),
    ]
    
    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=250, unique=True, blank=True)
    description = models.TextField()
    base_price = models.DecimalField(
        max_digits=10, 
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))]
    )
    category = models.CharField(max_length=100, choices=CATEGORY_CHOICES, default='other')
    image_url = models.URLField(max_length=500, blank=True, default='')

    # Optional option groups (JSON lists)
    set_options = models.JSONField(default=list, blank=True)
    add_ons = models.JSONField(default=list, blank=True)
    
    # Stock and availability
    is_active = models.BooleanField(default=True)
    is_personalized = models.BooleanField(
        default=False,
        help_text="If true, this product is personalized and limited to 1 per order"
    )
    minimum_quantity = models.PositiveIntegerField(
        default=1, 
        validators=[MinValueValidator(1)],
        help_text="Minimum quantity required when adding this product to cart"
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
    def available_colors(self):
        """Get list of unique available colors from variants (excluding null/empty)"""
        colors = (
            self.variants.filter(is_available=True)
            .exclude(color__isnull=True)
            .exclude(color='')
            .values_list('color', flat=True)
        )
        # Convert to set to remove duplicates, then back to sorted list
        return sorted(list(set(colors)))
    
    @property
    def available_sizes(self):
        """Get list of unique available sizes from variants (excluding null/empty)"""
        sizes = (
            self.variants.filter(is_available=True)
            .exclude(size__isnull=True)
            .exclude(size='')
            .values_list('size', flat=True)
        )
        # Convert to set to remove duplicates, maintain size order
        size_order = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'One Size']
        unique_sizes = list(set(sizes))
        # Sort by predefined order
        return sorted(unique_sizes, key=lambda x: size_order.index(x) if x in size_order else 999)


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
    """Product variants with different colors and sizes"""
    
    COLOR_CHOICES = [
        ('natural', 'Natural'),
        ('black', 'Black'),
        ('white', 'White'),
        ('navy', 'Navy'),
        ('gray', 'Gray'),
        ('red', 'Red'),
        ('blue', 'Blue'),
        ('green', 'Green'),
        ('yellow', 'Yellow'),
        ('pink', 'Pink'),
    ]
    
    SIZE_CHOICES = [
        ('XS', 'Extra Small'),
        ('S', 'Small'),
        ('M', 'Medium'),
        ('L', 'Large'),
        ('XL', 'Extra Large'),
        ('XXL', '2X Large'),
        ('One Size', 'One Size'),
    ]
    
    VARIATION_TYPE_CHOICES = [
        ('no_engrave', 'NO Engrave'),
        ('engraved_board_only', 'Engraved Board only'),
        ('engraved_board_knives', 'Engrave Board&Knives'),
        ('engraved_complete_set', 'Engrave Complete set'),
        ('engraved', 'Engraved'),
        ('standard', 'Standard'),
    ]
    
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='variants')
    sku = models.CharField(max_length=100, unique=True)
    
    # Variant attributes
    color = models.CharField(max_length=50, choices=COLOR_CHOICES, blank=True, null=True)
    size = models.CharField(max_length=20, choices=SIZE_CHOICES, blank=True, null=True)
    variation_type = models.CharField(
        max_length=30, 
        choices=VARIATION_TYPE_CHOICES, 
        default='standard',
        help_text="Variation type: engraved items are limited to 1 per order"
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
    is_available = models.BooleanField(default=True)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['color', 'size']
        # unique_together removed since color/size are now optional
        indexes = [
            models.Index(fields=['sku']),
            models.Index(fields=['product', 'is_available']),
        ]
    
    def __str__(self):
        parts = [self.product.name]
        if self.color:
            parts.append(self.color)
        if self.size:
            parts.append(self.size)
        if self.variation_type and self.variation_type != 'standard':
            parts.append(self.get_variation_type_display())
        return " - ".join(parts)
    
    @property
    def is_personalized(self):
        """Check if this variant is personalized (any engraved type or product is personalized)"""
        engraved_types = ['engraved', 'engraved_board_only', 'engraved_board_knives', 'engraved_complete_set']
        return self.variation_type in engraved_types or self.product.is_personalized
    
    @property
    def price(self):
        """Calculate final price including adjustment"""
        return self.product.base_price + self.price_adjustment
    
    def save(self, *args, **kwargs):
        """Auto-generate SKU if not provided"""
        if not self.sku:
            # Generate SKU: PRODUCT-COLOR-SIZE
            product_code = self.product.slug[:10].upper().replace('-', '')
            color_code = self.color[:3].upper() if self.color else 'NOC'
            size_code = self.size.replace(' ', '').upper() if self.size else 'NOS'
            self.sku = f"{product_code}-{color_code}-{size_code}"
            
            # Ensure unique SKU
            original_sku = self.sku
            counter = 1
            while ProductVariant.objects.filter(sku=self.sku).exists():
                self.sku = f'{original_sku}-{counter}'
                counter += 1
        super().save(*args, **kwargs)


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

