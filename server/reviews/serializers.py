from rest_framework import serializers
from .models import Review
from orders.models import OrderItem


class ReviewSerializer(serializers.ModelSerializer):
    """Serializer for reading reviews"""
    user_display_name = serializers.SerializerMethodField()
    product_name = serializers.CharField(source='product.name', read_only=True)
    order_number = serializers.SerializerMethodField()
    likes_count = serializers.SerializerMethodField()
    liked_by_current_user = serializers.SerializerMethodField()
    
    class Meta:
        model = Review
        fields = [
            'id', 'user', 'user_display_name', 'product', 'product_name',
            'order_item', 'order_number', 'rating', 'title', 'comment', 'image_url',
            'likes_count', 'liked_by_current_user',
            'is_approved', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']
    
    def get_user_display_name(self, obj):
        """Get user display name (first+last or username)"""
        if obj.user.first_name or obj.user.last_name:
            return f"{obj.user.first_name} {obj.user.last_name}".strip()
        return obj.user.username
    
    def get_order_number(self, obj):
        """Get the order number for the order item this review belongs to"""
        if obj.order_item and obj.order_item.order:
            return obj.order_item.order.order_number
        return None

    def get_likes_count(self, obj):
        return obj.likes.count()

    def get_liked_by_current_user(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False
        return obj.likes.filter(user=request.user).exists()


class ReviewCreateSerializer(serializers.Serializer):
    """Serializer for creating a review (verified purchase)"""
    order_item_id = serializers.IntegerField()
    rating = serializers.IntegerField(min_value=1, max_value=5)
    title = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    comment = serializers.CharField()
    image_url = serializers.URLField(max_length=500, required=False, allow_blank=True, default='')
    
    def validate_order_item_id(self, value):
        """Validate the order item exists and belongs to the user"""
        request = self.context.get('request')
        if not request or not request.user:
            raise serializers.ValidationError("Authentication required.")
        
        try:
            order_item = OrderItem.objects.select_related('order').get(id=value)
        except OrderItem.DoesNotExist:
            raise serializers.ValidationError("Order item not found.")
        
        # Check ownership
        if order_item.order.user != request.user:
            raise serializers.ValidationError("This order item does not belong to you.")
        
        # Check order is delivered
        if order_item.order.status != 'delivered':
            raise serializers.ValidationError(
                "You can only review products from delivered orders."
            )
        
        # Check if already reviewed
        if hasattr(order_item, 'review') and order_item.review is not None:
            raise serializers.ValidationError("You have already reviewed this order item.")
        
        return value


class ReviewUpdateSerializer(serializers.Serializer):
    """Serializer for updating a review"""
    rating = serializers.IntegerField(min_value=1, max_value=5, required=False)
    title = serializers.CharField(max_length=200, required=False, allow_blank=True)
    comment = serializers.CharField(required=False)
    image_url = serializers.URLField(max_length=500, required=False, allow_blank=True)
