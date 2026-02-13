from rest_framework import serializers
from django.contrib.auth.models import User
from products.models import Product, ProductVariant, ProductImage, Wishlist, WishlistItem
from orders.models import Cart, CartItem, Order, OrderItem
from users.models import UserAddress


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name']
        read_only_fields = ['id']


class ProductVariantSerializer(serializers.ModelSerializer):
    """Serializer for product variants"""
    price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    is_personalized = serializers.BooleanField(read_only=True)
    
    class Meta:
        model = ProductVariant
        fields = ['id', 'product', 'sku', 'color', 'size', 'variation_type', 'price', 
                  'price_adjustment', 'stock_quantity', 'is_available', 'is_personalized']
        read_only_fields = ['id', 'price', 'sku', 'is_personalized']


class ProductImageSerializer(serializers.ModelSerializer):
    """Serializer for product images"""
    
    class Meta:
        model = ProductImage
        fields = ['id', 'url', 'alt_text', 'is_primary', 'display_order']
        read_only_fields = ['id']


class ProductListSerializer(serializers.ModelSerializer):
    """Serializer for product list view with aggregated variant data"""
    price = serializers.DecimalField(source='base_price', max_digits=10, decimal_places=2)
    colors = serializers.ListField(source='available_colors', read_only=True)
    sizes = serializers.ListField(source='available_sizes', read_only=True)
    variant_count = serializers.SerializerMethodField()
    total_stock = serializers.SerializerMethodField()
    total_sold = serializers.SerializerMethodField()
    
    def get_variant_count(self, obj):
        return obj.variants.count()
    
    def get_total_stock(self, obj):
        """Calculate total stock across all variants"""
        return sum(variant.stock_quantity for variant in obj.variants.all())
    
    def get_total_sold(self, obj):
        """Calculate total units sold from delivered orders"""
        from orders.models import OrderItem
        from django.db.models import Sum
        
        total = OrderItem.objects.filter(
            product=obj,
            order__status='delivered'
        ).aggregate(total=Sum('quantity'))['total']
        
        return total or 0
    
    class Meta:
        model = Product
        fields = ['id', 'name', 'slug', 'description', 'price', 'category', 
                  'image_url', 'in_stock', 'colors', 'sizes', 'rating', 'review_count', 
                  'is_active', 'is_personalized', 'minimum_quantity', 'variant_count',
                  'total_stock', 'total_sold', 'set_options', 'add_ons']
        read_only_fields = ['id', 'slug', 'in_stock', 'colors', 'sizes', 'variant_count',
                           'total_stock', 'total_sold']


class ProductCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating/updating products"""
    image_urls = serializers.ListField(
        child=serializers.URLField(max_length=500),
        write_only=True,
        required=False,
        default=list
    )
    
    class Meta:
        model = Product
        fields = ['id', 'name', 'slug', 'description', 'base_price', 'category', 
                  'image_url', 'image_urls', 'rating', 'review_count', 'is_personalized',
                  'minimum_quantity', 'is_active', 'set_options', 'add_ons']
        read_only_fields = ['id', 'slug']
    
    def create(self, validated_data):
        image_urls = validated_data.pop('image_urls', [])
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
        
        return product


class ProductDetailSerializer(serializers.ModelSerializer):
    """Detailed serializer with all variants and images"""
    price = serializers.DecimalField(source='base_price', max_digits=10, decimal_places=2)
    colors = serializers.ListField(source='available_colors', read_only=True)
    sizes = serializers.ListField(source='available_sizes', read_only=True)
    variants = ProductVariantSerializer(many=True, read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    total_stock = serializers.SerializerMethodField()
    total_sold = serializers.SerializerMethodField()
    
    def get_total_stock(self, obj):
        """Calculate total stock across all variants"""
        return sum(variant.stock_quantity for variant in obj.variants.all())
    
    def get_total_sold(self, obj):
        """Calculate total units sold from delivered orders"""
        from orders.models import OrderItem
        from django.db.models import Sum
        
        total = OrderItem.objects.filter(
            product=obj,
            order__status='delivered'
        ).aggregate(total=Sum('quantity'))['total']
        
        return total or 0
    
    class Meta:
        model = Product
        fields = ['id', 'name', 'slug', 'description', 'price', 'category', 
                  'image_url', 'images', 'in_stock', 'colors', 'sizes', 'rating', 
                  'review_count', 'is_personalized', 'minimum_quantity', 'variants', 
                  'total_stock', 'total_sold', 'created_at', 'updated_at', 'set_options', 'add_ons']
        read_only_fields = ['id', 'slug', 'in_stock', 'colors', 'sizes', 
                           'total_stock', 'total_sold', 'created_at', 'updated_at']


# Backward compatibility alias
ProductSerializer = ProductListSerializer


class CategorySerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    name = serializers.CharField(max_length=100)
    slug = serializers.SlugField()
    description = serializers.CharField()
    product_count = serializers.IntegerField(read_only=True)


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
            parts = []
            if obj.variant.color:
                parts.append(obj.variant.color)
            if obj.variant.size:
                parts.append(obj.variant.size)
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
    product_category = serializers.CharField(source='product.category', read_only=True)
    
    class Meta:
        model = WishlistItem
        fields = ['id', 'product_id', 'product_name', 'product_image', 'product_price', 
                  'product_category', 'added_at']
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
            'created_at', 'updated_at'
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
            'barangay_code', 'is_default', 'notes'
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
        # Ensure required fields
        required_fields = ['recipient_name', 'phone', 'street_address', 'barangay', 'city', 'region', 'postal_code']
        for field in required_fields:
            if not data.get(field):
                raise serializers.ValidationError({field: f"{field.replace('_', ' ').title()} is required."})
        return data
