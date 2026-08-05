from rest_framework import serializers
from .models import Cart, CartItem, Delivery, Order, OrderItem, Activity, AdminNotification
from products.models import Product, ProductVariant
from users.models import UserAddress


# ============ Cart Serializers ============

class CartItemSerializer(serializers.ModelSerializer):
    """Serializer for cart items"""
    product_id = serializers.IntegerField(source='product.id', read_only=True)
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_image = serializers.CharField(source='product.image_url', read_only=True)
    variant_id = serializers.IntegerField(source='variant.id', read_only=True, allow_null=True)
    variant_info = serializers.SerializerMethodField()
    is_available = serializers.SerializerMethodField()
    available_stock = serializers.SerializerMethodField()
    is_preorder = serializers.SerializerMethodField()
    preorder_message = serializers.SerializerMethodField()
    unit_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    line_total = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    
    class Meta:
        model = CartItem
        fields = ['id', 'product_id', 'product_name', 'product_image', 'variant_id',
              'variant_info', 'is_available', 'available_stock', 'is_preorder', 'preorder_message',
              'quantity', 'unit_price', 'line_total', 'is_personalized',
                  'design_name', 'design_preview_url', 'design_payload', 'added_at']
        read_only_fields = ['id', 'unit_price', 'line_total', 'added_at']
    
    def get_variant_info(self, obj):
        if obj.variant:
            attrs = obj.variant.attributes or {}
            parts = [str(value) for value in attrs.values() if value]
            return ' - '.join(parts) if parts else None
        return None

    def get_available_stock(self, obj):
        if obj.variant:
            if not obj.variant.is_available:
                return 0
            return max(obj.variant.stock_quantity, 0)

        # Iterate rather than .exists()/.filter(): both ignore the caller's
        # prefetch cache and re-query once per cart line.
        return sum(
            max(v.stock_quantity, 0)
            for v in obj.product.variants.all()
            if v.is_available
        )

    def get_is_available(self, obj):
        if not obj.product.is_active:
            return False
        if obj.is_preorder:
            return True
        if obj.variant and not obj.variant.is_available:
            return False
        return self.get_available_stock(obj) > 0 or obj.product.allow_preorder

    def get_is_preorder(self, obj):
        if obj.is_preorder:
            return True
        if not obj.product.allow_preorder:
            return False
        if obj.variant and not obj.variant.is_available:
            return False
        return self.get_available_stock(obj) <= 0

    def get_preorder_message(self, obj):
        if not self.get_is_preorder(obj):
            return ''
        return obj.product.preorder_message or 'This item will ship once it is back in stock.'


class CartItemCreateSerializer(serializers.Serializer):
    """Serializer for adding items to cart"""
    product_id = serializers.IntegerField()
    variant_id = serializers.IntegerField(required=False, allow_null=True)
    quantity = serializers.IntegerField(min_value=1, default=1)
    is_personalized = serializers.BooleanField(required=False, default=False)
    is_preorder = serializers.BooleanField(required=False, default=False)
    design_name = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')
    design_preview_url = serializers.CharField(required=False, allow_blank=True, default='')
    design_payload = serializers.JSONField(required=False, default=dict)
    
    def validate_product_id(self, value):
        try:
            Product.objects.get(id=value, is_active=True)
        except Product.DoesNotExist:
            raise serializers.ValidationError("Product not found or inactive.")
        return value
    
    def validate_variant_id(self, value):
        if value:
            try:
                ProductVariant.objects.get(id=value)
            except ProductVariant.DoesNotExist:
                raise serializers.ValidationError("Variant not found.")
        return value
    
    def validate(self, data):
        """Transform IDs to objects for the view"""
        product_id = data.get('product_id')
        variant_id = data.get('variant_id')
        
        try:
            data['product'] = Product.objects.get(id=product_id, is_active=True)
        except Product.DoesNotExist:
            raise serializers.ValidationError({"product_id": "Product not found or inactive."})
        
        if variant_id:
            try:
                variant = ProductVariant.objects.get(id=variant_id)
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
                  'sku', 'unit_price', 'quantity', 'line_total', 'is_personalized',
                  'design_name', 'design_preview_url', 'design_payload',
                  'is_preorder', 'preorder_message', 'preorder_queue_position',
                  'fulfilled_quantity',
                  'cogs_unit_snapshot', 'cogs_total_snapshot', 'cogs_locked_at',
                  'has_review']
        read_only_fields = ['id']
    
    def get_has_review(self, obj):
        """Check if this order item has been reviewed"""
        return hasattr(obj, 'review') and obj.review is not None


class DeliverySerializer(serializers.ModelSerializer):
    """Courier booking details. Safe to expose to the customer."""
    courier_display = serializers.CharField(read_only=True)
    booked_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Delivery
        fields = [
            'id', 'courier', 'courier_display', 'courier_other_name',
            'tracking_number', 'booking_reference', 'tracking_url',
            'fee_amount', 'estimated_delivery_date', 'notes',
            'booked_by_name', 'booked_at', 'updated_at',
        ]
        read_only_fields = fields

    def get_booked_by_name(self, obj):
        if not obj.booked_by:
            return ''
        return obj.booked_by.get_full_name().strip() or obj.booked_by.username


class DeliveryBookingSerializer(serializers.ModelSerializer):
    """Write serializer for an admin recording a courier booking."""

    class Meta:
        model = Delivery
        fields = [
            'courier', 'courier_other_name', 'tracking_number',
            'booking_reference', 'tracking_url', 'fee_amount',
            'estimated_delivery_date', 'notes',
        ]

    def validate(self, attrs):
        courier = attrs.get('courier') or getattr(self.instance, 'courier', '')
        other_name = (
            attrs.get('courier_other_name')
            if 'courier_other_name' in attrs
            else getattr(self.instance, 'courier_other_name', '')
        )
        if courier == 'other' and not (other_name or '').strip():
            raise serializers.ValidationError({
                'courier_other_name': "Required when courier is 'other'.",
            })
        return attrs


class OrderSerializer(serializers.ModelSerializer):
    """Serializer for orders (read)"""
    items = OrderItemSerializer(many=True, read_only=True)
    delivery = DeliverySerializer(read_only=True)
    shipping_full_address = serializers.CharField(read_only=True)
    shipping_address_id = serializers.IntegerField(source='shipping_address.id', read_only=True, allow_null=True)
    has_preorder_items = serializers.BooleanField(read_only=True)
    preorder_items_count = serializers.IntegerField(read_only=True)
    in_stock_items_count = serializers.IntegerField(read_only=True)
    fulfillment_split = serializers.CharField(read_only=True)
    
    class Meta:
        model = Order
        fields = [
            'id', 'order_number', 'status', 'subtotal', 'shipping_cost',
            'coupon_code', 'discount_amount', 'total',
            # Shipping address reference
            'shipping_address_id',
            # Shipping address snapshot
            'shipping_recipient_name', 'shipping_phone',
            'shipping_street_address', 'shipping_barangay',
            'shipping_city', 'shipping_province', 'shipping_region',
            'shipping_postal_code', 'shipping_country',
            'shipping_latitude', 'shipping_longitude',
            'shipping_full_address',
            # Payment & notes
            'payment_method', 'customer_notes',
            # Items
            'items',
            # Courier booking (null until an admin books delivery)
            'delivery',
            'has_preorder_items', 'preorder_items_count', 'in_stock_items_count', 'fulfillment_split',
            # Timestamps
            'created_at', 'paid_at', 'shipped_at', 'delivered_at',
        ]
        read_only_fields = [
            'id', 'order_number', 'status', 'subtotal', 'shipping_cost',
            'coupon_code', 'discount_amount', 'total', 'created_at', 'paid_at', 'shipped_at', 'delivered_at',
        ]


class AdminOrderSerializer(OrderSerializer):
    """Serializer for admin order management views."""
    user_id = serializers.IntegerField(source='user.id', read_only=True, allow_null=True)
    user_email = serializers.CharField(source='user.email', read_only=True, allow_blank=True)
    user_name = serializers.SerializerMethodField()
    admin_notes = serializers.CharField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)

    class Meta(OrderSerializer.Meta):
        fields = OrderSerializer.Meta.fields + [
            'user_id',
            'user_email',
            'user_name',
            'admin_notes',
            'updated_at',
        ]

    def get_user_name(self, obj):
        if not obj.user:
            return ''
        full_name = obj.user.get_full_name().strip()
        return full_name or obj.user.username


# ============ Activity Serializers ============

class ActivitySerializer(serializers.ModelSerializer):
    """Serializer for system activity logs"""
    user_id = serializers.IntegerField(source='user.id', read_only=True, allow_null=True)
    user_name = serializers.SerializerMethodField()
    type_display = serializers.CharField(source='get_type_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    
    class Meta:
        model = Activity
        fields = [
            'id', 'type', 'type_display', 'action', 'message', 'status', 'status_display',
            'user_id', 'user_name', 'target_type', 'target_id', 'created_at'
        ]
        read_only_fields = fields
    
    def get_user_name(self, obj):
        if not obj.user:
            return 'System'
        return obj.user.get_full_name().strip() or obj.user.username


# ============ Admin Notification Serializers ============

class AdminNotificationSerializer(serializers.ModelSerializer):
    """Serializer for admin notifications"""
    notification_type_display = serializers.CharField(
        source='get_notification_type_display', read_only=True,
    )
    is_read = serializers.SerializerMethodField()

    class Meta:
        model = AdminNotification
        fields = [
            'id', 'notification_type', 'notification_type_display',
            'severity', 'title', 'message', 'is_read',
            'target_type', 'target_id', 'created_at',
        ]
        read_only_fields = fields

    def get_is_read(self, obj) -> bool:
        # Per-user read state annotated by AdminNotificationViewSet.get_queryset;
        # falls back to the deprecated global flag for unannotated instances.
        return bool(getattr(obj, 'user_is_read', obj.is_read))


class OrderCreateSerializer(serializers.Serializer):
    """Serializer for creating an order from cart using a saved address"""
    address_id = serializers.IntegerField(help_text="ID of a saved UserAddress")
    customer_notes = serializers.CharField(required=False, allow_blank=True, default='')
    payment_method = serializers.CharField(max_length=50, required=False, allow_blank=True, default='')
    coupon_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default='')
    # False when the shopper removed the auto-applied coupon; without this a
    # blank coupon_code is indistinguishable from "never asked".
    apply_best_coupon = serializers.BooleanField(required=False, default=True)
    cart_item_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
        allow_empty=False,
    )
    
    def validate_address_id(self, value):
        """Validate the address exists and belongs to the requesting user"""
        request = self.context.get('request')
        if not request or not request.user:
            raise serializers.ValidationError("Authentication required.")
        
        try:
            address = UserAddress.objects.get(id=value, user=request.user)
        except UserAddress.DoesNotExist:
            raise serializers.ValidationError("Address not found or does not belong to you.")
        
        return value
