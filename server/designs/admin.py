from django.contrib import admin
from .models import SavedDesign, DesignTemplate, SystemFont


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


@admin.register(DesignTemplate)
class DesignTemplateAdmin(admin.ModelAdmin):
	list_display = (
		'name',
		'template_kind',
		'product_type',
		'is_editable',
		'is_active',
		'updated_at',
	)
	list_filter = ('template_kind', 'product_type', 'is_active', 'created_at')
	search_fields = ('name', 'slug', 'description', 'created_by__username')
	readonly_fields = ('slug', 'is_editable', 'created_at', 'updated_at')
	fieldsets = (
		('Template Info', {
			'fields': ('name', 'slug', 'description', 'product_type', 'template_kind')
		}),
		('Content', {
			'fields': ('preview_url', 'thumbnail_url', 'design_payload')
		}),
		('Visibility', {
			'fields': ('is_active', 'is_editable', 'created_by')
		}),
		('Timestamps', {
			'fields': ('created_at', 'updated_at'),
			'classes': ('collapse',)
		}),
	)


@admin.register(SystemFont)
class SystemFontAdmin(admin.ModelAdmin):
	list_display = ('name', 'category', 'is_active', 'uploaded_by', 'created_at')
	list_filter = ('category', 'is_active')
	search_fields = ('name',)
	readonly_fields = ('created_at', 'updated_at')
