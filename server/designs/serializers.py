from rest_framework import serializers
from .models import SavedDesign, DesignTemplate, DesignElement


class SavedDesignSerializer(serializers.ModelSerializer):
    """Serializer for SavedDesign model with all details"""
    
    user_username = serializers.CharField(source='user.username', read_only=True)
    
    class Meta:
        model = SavedDesign
        fields = [
            'id',
            'user',
            'user_username',
            'name',
            'slug',
            'description',
            'product_type',
            'design_payload',
            'preview_url',
            'thumbnail_url',
            'is_public',
            'is_draft',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'user', 'slug', 'created_at', 'updated_at']


class SavedDesignListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for design listings (Dashboard)"""

    class Meta:
        model = SavedDesign
        fields = [
            'id',
            'name',
            'slug',
            'product_type',
            'thumbnail_url',
            'is_draft',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields


class SavedDesignCreateUpdateSerializer(serializers.ModelSerializer):
    """Serializer for creating and updating designs"""
    
    class Meta:
        model = SavedDesign
        fields = [
            'name',
            'description',
            'product_type',
            'design_payload',
            'preview_url',
            'thumbnail_url',
            'is_draft',
            'is_public',
        ]


class DesignTemplateListSerializer(serializers.ModelSerializer):
    """Serializer for template cards in the editor templates tab."""

    class Meta:
        model = DesignTemplate
        fields = [
            'id',
            'name',
            'slug',
            'description',
            'product_type',
            'template_kind',
            'is_editable',
            'preview_url',
            'thumbnail_url',
            'is_active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = fields


class DesignTemplateSerializer(serializers.ModelSerializer):
    """Detailed serializer including payload for editable templates."""

    created_by_username = serializers.CharField(
        source='created_by.username',
        read_only=True,
    )

    class Meta:
        model = DesignTemplate
        fields = [
            'id',
            'name',
            'slug',
            'description',
            'product_type',
            'template_kind',
            'is_editable',
            'design_payload',
            'preview_url',
            'thumbnail_url',
            'is_active',
            'created_by',
            'created_by_username',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'slug',
            'is_editable',
            'created_by',
            'created_by_username',
            'created_at',
            'updated_at',
        ]


class DesignTemplateCreateUpdateSerializer(serializers.ModelSerializer):
    """Admin serializer for creating/updating template records."""

    class Meta:
        model = DesignTemplate
        fields = [
            'name',
            'description',
            'product_type',
            'template_kind',
            'design_payload',
            'preview_url',
            'thumbnail_url',
            'is_active',
        ]

    def validate(self, attrs):
        instance = getattr(self, 'instance', None)

        template_kind = attrs.get(
            'template_kind',
            getattr(instance, 'template_kind', 'kst-pre-design'),
        )
        resolved_preview = attrs.get(
            'preview_url',
            getattr(instance, 'preview_url', ''),
        )
        resolved_payload = attrs.get(
            'design_payload',
            getattr(instance, 'design_payload', {}),
        )

        if template_kind == 'kst-pre-design':
            if not isinstance(resolved_preview, str) or not resolved_preview.strip():
                raise serializers.ValidationError(
                    {'preview_url': 'KST pre-design templates require an uploaded image preview.'}
                )
            attrs['design_payload'] = {}

        if template_kind == 'kst-design':
            if not isinstance(resolved_payload, dict) or len(resolved_payload) == 0:
                raise serializers.ValidationError(
                    {'design_payload': 'KST Design templates require editor payload data.'}
                )

        thumbnail = attrs.get('thumbnail_url')
        if isinstance(resolved_preview, str) and resolved_preview.strip() and not thumbnail:
            attrs['thumbnail_url'] = resolved_preview

        return attrs


class DesignElementSerializer(serializers.ModelSerializer):
    """Serializer for design elements."""

    created_by_username = serializers.CharField(
        source='created_by.username',
        read_only=True,
    )

    class Meta:
        model = DesignElement
        fields = [
            'id',
            'name',
            'slug',
            'category',
            'iconify_icon',
            'is_active',
            'created_by',
            'created_by_username',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'slug',
            'created_by',
            'created_by_username',
            'created_at',
            'updated_at',
        ]


class DesignElementCreateUpdateSerializer(serializers.ModelSerializer):
    """Admin serializer for creating/updating element records."""

    class Meta:
        model = DesignElement
        fields = [
            'name',
            'category',
            'iconify_icon',
            'is_active',
        ]
