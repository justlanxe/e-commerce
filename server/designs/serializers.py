from rest_framework import serializers
from .models import SavedDesign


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
