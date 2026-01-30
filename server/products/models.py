from django.db import models
from django.utils.text import slugify
from django.core.validators import MinValueValidator
from django.contrib.auth.models import User
from decimal import Decimal
import uuid


class Product(models.Model):
    """Main product model representing a customizable product"""
    
    CATEGORY_CHOICES = [
        ('tote-bags', 'Tote Bags'),
        ('mugs', 'Mugs'),
        ('shirts', 'Shirts'),
        ('hoodies', 'Hoodies'),
        ('hats', 'Hats'),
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
    
    # Stock and availability
    is_active = models.BooleanField(default=True)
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
    
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='variants')
    sku = models.CharField(max_length=100, unique=True)
    
    # Variant attributes
    color = models.CharField(max_length=50, choices=COLOR_CHOICES, blank=True, null=True)
    size = models.CharField(max_length=20, choices=SIZE_CHOICES, blank=True, null=True)
    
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
        return f"{self.product.name} - {self.color} / {self.size}"
    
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


class Cart(models.Model):
    """Shopping cart for authenticated users"""
    
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='cart')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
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
    
    # Timestamps
    added_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['-added_at']
        # Prevent duplicate product+variant combinations in the same cart
        unique_together = ['cart', 'product', 'variant']
        indexes = [
            models.Index(fields=['cart', 'product']),
        ]
    
    def __str__(self):
        variant_str = f" ({self.variant})" if self.variant else ""
        return f"{self.quantity}x {self.product.name}{variant_str}"
    
    @property
    def unit_price(self):
        """Get unit price (from variant if exists, else base price)"""
        if self.variant:
            return self.variant.price
        return self.product.base_price
    
    @property
    def line_total(self):
        """Calculate line total for this item"""
        return self.unit_price * self.quantity


class Order(models.Model):
    """Customer orders"""
    
    STATUS_CHOICES = [
        ('pending', 'Pending'),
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
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    
    # Pricing
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    shipping_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    tax = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=10, decimal_places=2)
    
    # Shipping address
    shipping_name = models.CharField(max_length=200)
    shipping_address_line1 = models.CharField(max_length=255)
    shipping_address_line2 = models.CharField(max_length=255, blank=True, default='')
    shipping_city = models.CharField(max_length=100)
    shipping_state = models.CharField(max_length=100)
    shipping_postal_code = models.CharField(max_length=20)
    shipping_country = models.CharField(max_length=100, default='Philippines')
    shipping_phone = models.CharField(max_length=20, blank=True, default='')
    
    # Payment info
    payment_method = models.CharField(max_length=50, blank=True, default='')
    payment_id = models.CharField(max_length=255, blank=True, default='')  # Stripe payment intent ID
    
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
            # Generate unique order number: ORD-YYYYMMDD-XXXXX
            from django.utils import timezone
            date_str = timezone.now().strftime('%Y%m%d')
            unique_id = uuid.uuid4().hex[:8].upper()
            self.order_number = f"ORD-{date_str}-{unique_id}"
        super().save(*args, **kwargs)


class OrderItem(models.Model):
    """Individual items in an order (snapshot of product at purchase time)"""
    
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True)
    variant = models.ForeignKey(ProductVariant, on_delete=models.SET_NULL, null=True, blank=True)
    
    # Snapshot of product info at time of purchase
    product_name = models.CharField(max_length=200)
    variant_info = models.CharField(max_length=100, blank=True, default='')  # e.g., "Black - Medium"
    sku = models.CharField(max_length=100, blank=True, default='')
    
    # Pricing snapshot
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveIntegerField(default=1)
    line_total = models.DecimalField(max_digits=10, decimal_places=2)
    
    class Meta:
        ordering = ['id']
    
    def __str__(self):
        return f"{self.quantity}x {self.product_name}"
    
    def save(self, *args, **kwargs):
        """Calculate line total before saving"""
        self.line_total = self.unit_price * self.quantity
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
