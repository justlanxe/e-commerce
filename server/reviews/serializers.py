from rest_framework import serializers
from .models import Review
from orders.models import OrderItem
from users.models import UserProfile


def normalize_image_urls(image_urls, fallback_image_url=""):
    urls = []

    if isinstance(image_urls, list):
        for value in image_urls:
            if isinstance(value, str):
                candidate = value.strip()
                if candidate:
                    urls.append(candidate)

    if fallback_image_url:
        fallback = str(fallback_image_url).strip()
        if fallback and fallback not in urls:
            urls.insert(0, fallback)

    deduped_urls = []
    seen = set()
    for url in urls:
        if url in seen:
            continue
        deduped_urls.append(url)
        seen.add(url)

    return deduped_urls[:5]


class ReviewSerializer(serializers.ModelSerializer):
    """Serializer for reading reviews"""
    user_display_name = serializers.SerializerMethodField()
    user_avatar_url = serializers.SerializerMethodField()
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_image_url = serializers.SerializerMethodField()
    order_number = serializers.SerializerMethodField()
    likes_count = serializers.SerializerMethodField()
    liked_by_current_user = serializers.SerializerMethodField()
    image_urls = serializers.SerializerMethodField()
    
    class Meta:
        model = Review
        fields = [
            'id', 'user', 'user_display_name', 'user_avatar_url', 'product', 'product_name',
            'product_image_url',
            'order_item', 'order_number', 'rating', 'title', 'comment', 'image_url', 'image_urls',
            'likes_count', 'liked_by_current_user',
            'is_approved', 'show_on_landing', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']
    
    def get_user_display_name(self, obj):
        """Get user display name — external_reviewer_name takes priority for imported reviews"""
        if obj.external_reviewer_name:
            return obj.external_reviewer_name
        if obj.user.first_name or obj.user.last_name:
            return f"{obj.user.first_name} {obj.user.last_name}".strip()
        return obj.user.username

    def get_product_image_url(self, obj):
        """Primary product photo, used by the landing testimonial cards."""
        product = obj.product
        if not product:
            return ''
        if product.image_url:
            return product.image_url
        image = next(
            (img for img in product.images.all() if img.is_primary),
            None,
        ) or next(iter(product.images.all()), None)
        return image.url if image else ''

    def get_user_avatar_url(self, obj):
        """Return profile photo URL when available for testimonial/review avatars.
        External reviews always return '' so the UI renders the reviewer's initials."""
        if obj.external_reviewer_name:
            return ''
        try:
            profile = obj.user.profile
        except UserProfile.DoesNotExist:
            return ''
        return getattr(profile, 'photo_url', '') or ''
    
    def get_order_number(self, obj):
        """Get the order number for the order item this review belongs to"""
        if obj.order_item and obj.order_item.order:
            return obj.order_item.order.order_number
        return None

    # Both of these read the prefetched `likes` list rather than issuing their
    # own query. `.count()` and `.filter()` on a related manager always hit the
    # database even when the relation was prefetched, which turned every list
    # endpoint into one extra query per review.
    def get_likes_count(self, obj):
        return len(obj.likes.all())

    def get_liked_by_current_user(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False
        return any(like.user_id == request.user.id for like in obj.likes.all())

    def get_image_urls(self, obj):
        return normalize_image_urls(obj.image_urls, obj.image_url)


class ReviewCreateSerializer(serializers.Serializer):
    """Serializer for creating a review (verified purchase)"""
    order_item_id = serializers.IntegerField()
    rating = serializers.IntegerField(min_value=1, max_value=5)
    title = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    comment = serializers.CharField()
    image_url = serializers.URLField(max_length=500, required=False, allow_blank=True, default='')
    image_urls = serializers.ListField(
        child=serializers.URLField(max_length=500),
        required=False,
        allow_empty=True,
        default=list,
    )
    
    def validate_order_item_id(self, value):
        """Validate the order item exists and belongs to the user"""
        request = self.context.get('request')
        if not request or not request.user:
            raise serializers.ValidationError("Authentication required.")
        
        try:
            order_item = OrderItem.objects.select_related('order', 'product').get(id=value)
        except OrderItem.DoesNotExist:
            raise serializers.ValidationError("Order item not found.")

        if order_item.product is None:
            raise serializers.ValidationError(
                "This product is no longer available and cannot be reviewed."
            )
        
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

    def validate(self, attrs):
        image_url = attrs.get('image_url', '')
        image_urls = attrs.get('image_urls', [])

        merged_urls = normalize_image_urls(image_urls, image_url)
        if len(merged_urls) > 5:
            raise serializers.ValidationError({
                'image_urls': 'You can upload up to 5 review images only.',
            })

        attrs['image_urls'] = merged_urls
        attrs['image_url'] = merged_urls[0] if merged_urls else ''
        return attrs


class ExternalReviewCreateSerializer(serializers.Serializer):
    """Serializer for admin-created external reviews (Lazada / Shopee imports)"""
    rating = serializers.IntegerField(min_value=1, max_value=5)
    product_name = serializers.CharField(max_length=300)
    user_name = serializers.CharField(max_length=200)
    title = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    comment = serializers.CharField()
    image_urls = serializers.ListField(
        child=serializers.URLField(max_length=500),
        required=False,
        allow_empty=True,
        default=list,
    )


class ReviewUpdateSerializer(serializers.Serializer):
    """Serializer for updating a review"""
    rating = serializers.IntegerField(min_value=1, max_value=5, required=False)
    title = serializers.CharField(max_length=200, required=False, allow_blank=True)
    comment = serializers.CharField(required=False)
    image_url = serializers.URLField(max_length=500, required=False, allow_blank=True)
    image_urls = serializers.ListField(
        child=serializers.URLField(max_length=500),
        required=False,
        allow_empty=True,
    )

    def validate(self, attrs):
        has_image_url = 'image_url' in attrs
        has_image_urls = 'image_urls' in attrs

        if not has_image_url and not has_image_urls:
            return attrs

        merged_urls = normalize_image_urls(
            attrs.get('image_urls', []),
            attrs.get('image_url', ''),
        )

        if len(merged_urls) > 5:
            raise serializers.ValidationError({
                'image_urls': 'You can upload up to 5 review images only.',
            })

        attrs['image_urls'] = merged_urls
        attrs['image_url'] = merged_urls[0] if merged_urls else ''
        return attrs
