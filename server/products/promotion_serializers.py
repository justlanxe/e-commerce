from django.utils import timezone
from rest_framework import serializers

from orders.models import Coupon

from .models import Promotion


PUBLIC_FIELDS = [
    'id',
    'kind',
    'message',
    'subtitle',
    'discount_code',
    'cta_label',
    'cta_url',
    'image_url',
    'style',
    'background_color',
    'text_color',
    'placement',
    'dismissible',
    'priority',
    'updated_at',
]


class PublicPromotionSerializer(serializers.ModelSerializer):
    """Trimmed payload for the storefront.

    Deliberately omits the schedule and the internal name — visitors only need
    what renders. ``updated_at`` is included because the client keys dismissals
    on it, so editing a promo re-shows it to people who dismissed the old copy.
    """

    class Meta:
        model = Promotion
        fields = PUBLIC_FIELDS
        read_only_fields = fields


class PromotionSerializer(serializers.ModelSerializer):
    """Full admin representation."""

    is_live = serializers.SerializerMethodField()
    discount_code_status = serializers.SerializerMethodField()

    class Meta:
        model = Promotion
        fields = PUBLIC_FIELDS + [
            'name',
            'category_slugs',
            'starts_at',
            'ends_at',
            'is_active',
            'is_live',
            'discount_code_status',
            'created_at',
        ]
        read_only_fields = ['id', 'is_live', 'discount_code_status', 'created_at', 'updated_at']

    def get_is_live(self, obj):
        return obj.is_live()

    def get_discount_code_status(self, obj):
        """Whether the advertised code still resolves to a usable coupon.

        A banner promising SAVE20 is worse than no banner when the coupon
        behind it has expired or been deleted, so the admin list surfaces
        this rather than leaving it to be discovered by a customer.
        """
        if not obj.discount_code:
            return 'none'
        coupon = Coupon.objects.filter(code=obj.discount_code.upper()).first()
        if coupon is None:
            return 'missing'
        # Subtotal 0 only checks the code's own state, not cart eligibility.
        if not coupon.is_active:
            return 'inactive'
        if coupon.expires_at and coupon.expires_at <= timezone.now():
            return 'expired'
        if coupon.max_uses is not None and coupon.used_count >= coupon.max_uses:
            return 'used_up'
        return 'live'

    def validate_discount_code(self, value):
        """Reject codes with no matching coupon.

        The bar used to take free text, so a typo shipped a code that always
        failed at checkout.
        """
        normalized = (value or '').strip().upper()
        if not normalized:
            return ''
        if not Coupon.objects.filter(code=normalized).exists():
            raise serializers.ValidationError(
                f'No coupon exists with the code "{normalized}". '
                'Create the coupon first, or leave this blank.'
            )
        return normalized

    def validate_category_slugs(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError('Expected a list of category slugs.')
        cleaned = []
        for slug in value:
            if not isinstance(slug, str) or not slug.strip():
                raise serializers.ValidationError('Category slugs must be non-empty strings.')
            slug = slug.strip()
            if slug not in cleaned:
                cleaned.append(slug)
        return cleaned

    def validate(self, attrs):
        # Run the model's own rules so the API and Django admin agree on what
        # a valid promotion looks like.
        instance = Promotion(**{**self._instance_values(), **attrs})
        instance.full_clean(exclude=['id'], validate_unique=False)
        return attrs

    def _instance_values(self):
        if self.instance is None:
            return {}
        return {
            field.name: getattr(self.instance, field.name)
            for field in Promotion._meta.fields
            if field.name != 'id'
        }
