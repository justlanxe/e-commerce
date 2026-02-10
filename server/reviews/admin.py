from django.contrib import admin
from .models import Review


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ['product', 'user', 'rating', 'title', 'is_approved', 'created_at']
    list_filter = ['rating', 'is_approved', 'created_at']
    search_fields = ['product__name', 'user__username', 'user__email', 'title', 'comment']
    readonly_fields = ['created_at', 'updated_at']
    list_editable = ['is_approved']
    
    fieldsets = (
        ('Review Info', {
            'fields': ('user', 'product', 'order_item')
        }),
        ('Content', {
            'fields': ('rating', 'title', 'comment', 'image_url')
        }),
        ('Moderation', {
            'fields': ('is_approved',)
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )
