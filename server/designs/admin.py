from django.contrib import admin
from .models import SavedDesign


@admin.register(SavedDesign)
class SavedDesignAdmin(admin.ModelAdmin):
	list_display = ('name', 'user', 'product_type', 'is_draft', 'updated_at')
	list_filter = ('product_type', 'is_draft', 'is_public', 'created_at')
	search_fields = ('name', 'user__username', 'slug')
	readonly_fields = ('slug', 'created_at', 'updated_at')
	fieldsets = (
		('Basic Info', {
			'fields': ('user', 'name', 'slug', 'description')
		}),
		('Design Content', {
			'fields': ('product_type', 'design_payload', 'preview_url', 'thumbnail_url')
		}),
		('Status', {
			'fields': ('is_draft', 'is_public')
		}),
		('Timestamps', {
			'fields': ('created_at', 'updated_at'),
			'classes': ('collapse',)
		}),
	)
