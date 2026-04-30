from django.contrib import admin
from .models import (
    Category,
    Product,
    ProductVariant,
    StorefrontSettings,
    Warehouse,
    WarehouseInventory,
    WarehouseInventoryMovement,
)


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    """Admin interface for Category model"""
    list_display = ['name', 'slug', 'display_order', 'is_active', 'product_count', 'created_at']
    list_filter = ['is_active', 'created_at']
    search_fields = ['name', 'description', 'slug']
    prepopulated_fields = {'slug': ('name',)}
    readonly_fields = ['created_at', 'updated_at', 'product_count']
    ordering = ['display_order', 'name']
    
    fieldsets = (
        ('Basic Information', {
            'fields': ('name', 'slug', 'description')
        }),
        ('Display Settings', {
            'fields': ('display_order', 'is_active')
        }),
        ('Statistics', {
            'fields': ('product_count',),
            'classes': ('collapse',)
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )


class ProductVariantInline(admin.TabularInline):
    """Inline admin for product variants"""
    model = ProductVariant
    extra = 1
    fields = ['sku', 'attributes', 'image_url', 'price_adjustment', 'stock_quantity', 'is_available']
    readonly_fields = ['sku']


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    """Admin interface for Product model"""
    list_display = [
        'name',
        'category',
        'base_price',
        'is_personalized',
        'allow_preorder',
        'is_customizable',
        'customization_product_type',
        'customization_supports_3d',
        'is_active',
        'in_stock',
        'created_at',
    ]
    list_filter = [
        'category',
        'is_active',
        'is_personalized',
        'allow_preorder',
        'is_customizable',
        'customization_product_type',
        'customization_supports_3d',
        'created_at',
    ]
    search_fields = ['name', 'description', 'slug']
    prepopulated_fields = {'slug': ('name',)}
    readonly_fields = ['created_at', 'updated_at', 'in_stock']
    inlines = [ProductVariantInline]
    
    fieldsets = (
        ('Basic Information', {
            'fields': ('name', 'slug', 'description', 'category')
        }),
        ('Pricing', {
            'fields': ('base_price',)
        }),
        ('Media', {
            'fields': ('image_url',)
        }),
        ('Ratings & Reviews', {
            'fields': ('rating', 'review_count')
        }),
        ('Status', {
            'fields': (
                'is_active',
                'in_stock',
                'is_personalized',
                'minimum_quantity',
                'maximum_quantity',
                'allow_preorder',
                'preorder_message',
            )
        }),
        ('Customization Editor', {
            'fields': (
                'is_customizable',
                'customization_product_type',
                'customization_display_name',
                'customization_preview_image_url',
                'customization_supports_3d',
                'customization_3d_model_url',
            )
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )


@admin.register(ProductVariant)
class ProductVariantAdmin(admin.ModelAdmin):
    """Admin interface for ProductVariant model"""
    list_display = ['__str__', 'sku', 'price', 'stock_quantity', 'is_available']
    list_filter = ['is_available', 'product__category']
    search_fields = ['sku', 'product__name']
    readonly_fields = ['created_at', 'updated_at', 'price']
    autocomplete_fields = ['product']
    
    fieldsets = (
        ('Product', {
            'fields': ('product',)
        }),
        ('Variant Details', {
            'fields': ('sku', 'attributes', 'image_url')
        }),
        ('Pricing', {
            'fields': ('price_adjustment', 'price')
        }),
        ('Inventory', {
            'fields': ('stock_quantity', 'is_available')
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )


@admin.register(StorefrontSettings)
class StorefrontSettingsAdmin(admin.ModelAdmin):
    list_display = ['id', 'updated_at']
    readonly_fields = ['created_at', 'updated_at']

    fieldsets = (
        ('Hero', {
            'fields': ('hero_category_slugs',),
            'description': 'Ordered list of category slugs shown in the home hero panel.',
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )


class WarehouseInventoryInline(admin.TabularInline):
    model = WarehouseInventory
    extra = 0
    fields = ['product_name', 'sku', 'quantity', 'reserved_quantity', 'unit_cost', 'status', 'last_restocked']
    readonly_fields = ['last_restocked']


@admin.register(Warehouse)
class WarehouseAdmin(admin.ModelAdmin):
    list_display = ['name', 'warehouse_type', 'warehouse_role', 'flow_position', 'city', 'state', 'manager', 'capacity', 'status', 'updated_at']
    list_filter = ['warehouse_type', 'warehouse_role', 'status', 'state', 'country']
    search_fields = ['name', 'city', 'state', 'manager', 'email']
    readonly_fields = ['created_at', 'updated_at']
    inlines = [WarehouseInventoryInline]


@admin.register(WarehouseInventory)
class WarehouseInventoryAdmin(admin.ModelAdmin):
    list_display = [
        'product_name',
        'sku',
        'warehouse',
        'quantity',
        'reserved_quantity',
        'reorder_point',
        'unit_cost',
        'status',
        'last_restocked',
    ]
    list_filter = ['warehouse', 'status', 'category']
    search_fields = ['product_name', 'sku', 'supplier', 'warehouse__name']
    readonly_fields = ['created_at', 'updated_at']
    autocomplete_fields = ['warehouse', 'product']


@admin.register(WarehouseInventoryMovement)
class WarehouseInventoryMovementAdmin(admin.ModelAdmin):
    list_display = [
        'created_at',
        'warehouse',
        'sku',
        'movement_type',
        'quantity_delta',
        'quantity_after',
        'unit_cost_applied',
        'performed_by',
    ]
    list_filter = ['movement_type', 'warehouse', 'created_at']
    search_fields = ['sku', 'product_name', 'reference_type', 'reference_id']
    readonly_fields = ['created_at']
    autocomplete_fields = ['warehouse', 'inventory_item', 'product', 'performed_by']
