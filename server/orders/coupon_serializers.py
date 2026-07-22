from rest_framework import serializers

from .models import Coupon


class CouponSerializer(serializers.ModelSerializer):
    """Admin representation of a coupon."""

    is_expired = serializers.SerializerMethodField()
    remaining_uses = serializers.SerializerMethodField()

    class Meta:
        model = Coupon
        fields = [
            'id',
            'code',
            'description',
            'discount_type',
            'value',
            'min_order_amount',
            'max_discount_amount',
            'max_uses',
            'max_uses_per_customer',
            'used_count',
            'remaining_uses',
            'starts_at',
            'expires_at',
            'is_active',
            'show_on_products',
            'is_expired',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'used_count', 'created_at', 'updated_at']

    def get_is_expired(self, obj):
        from django.utils import timezone

        return bool(obj.expires_at and obj.expires_at <= timezone.now())

    def get_remaining_uses(self, obj):
        if obj.max_uses is None:
            return None
        return max(obj.max_uses - obj.used_count, 0)

    def validate_code(self, value):
        normalized = (value or '').strip().upper()
        if not normalized:
            raise serializers.ValidationError('A coupon needs a code.')
        # unique=True is case-sensitive at the DB level, and codes are stored
        # uppercase, so compare against the normalized form.
        existing = Coupon.objects.filter(code=normalized)
        if self.instance:
            existing = existing.exclude(pk=self.instance.pk)
        if existing.exists():
            raise serializers.ValidationError('That coupon code already exists.')
        return normalized

    def validate(self, attrs):
        discount_type = attrs.get(
            'discount_type',
            getattr(self.instance, 'discount_type', Coupon.TYPE_PERCENTAGE),
        )
        value = attrs.get('value', getattr(self.instance, 'value', None))
        if discount_type == Coupon.TYPE_PERCENTAGE and value is not None and value > 100:
            raise serializers.ValidationError(
                {'value': 'A percentage discount cannot exceed 100%.'}
            )

        starts_at = attrs.get('starts_at', getattr(self.instance, 'starts_at', None))
        expires_at = attrs.get('expires_at', getattr(self.instance, 'expires_at', None))
        if starts_at and expires_at and expires_at <= starts_at:
            raise serializers.ValidationError(
                {'expires_at': 'Expiry must be after the start date.'}
            )
        return attrs
