from django.contrib import admin
from .models import Product, ProductVariant


class ProductVariantInline(admin.TabularInline):
    """Inline admin for product variants"""
    model = ProductVariant
    extra = 1
    fields = ['sku', 'color', 'size', 'price_adjustment', 'stock_quantity', 'is_available']
    readonly_fields = ['sku']


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    """Admin interface for Product model"""
    list_display = ['name', 'category', 'base_price', 'rating', 'is_active', 'in_stock', 'created_at']
    list_filter = ['category', 'is_active', 'created_at']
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
            'fields': ('is_active', 'in_stock')
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )


@admin.register(ProductVariant)
class ProductVariantAdmin(admin.ModelAdmin):
    """Admin interface for ProductVariant model"""
    list_display = ['__str__', 'sku', 'color', 'size', 'price', 'stock_quantity', 'is_available']
    list_filter = ['color', 'size', 'is_available', 'product__category']
    search_fields = ['sku', 'product__name']
    readonly_fields = ['created_at', 'updated_at', 'price']
    autocomplete_fields = ['product']
    
    fieldsets = (
        ('Product', {
            'fields': ('product',)
        }),
        ('Variant Details', {
            'fields': ('sku', 'color', 'size')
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
