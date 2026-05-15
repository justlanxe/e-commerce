from django.contrib import admin
from .models import UserProfile, UserAddress, PasswordResetRequest


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    """Admin configuration for UserProfile model"""
    
    list_display = ['user', 'firebase_uid', 'phone_number', 'assigned_warehouses_count', 'created_at']
    search_fields = ['user__username', 'user__email', 'firebase_uid', 'phone_number']
    list_filter = ['created_at', 'assigned_warehouses']
    readonly_fields = ['created_at', 'updated_at']
    filter_horizontal = ('assigned_warehouses',)

    fieldsets = (
        ('User Link', {
            'fields': ('user', 'firebase_uid')
        }),
        ('Firebase Info', {
            'fields': ('phone_number', 'photo_url')
        }),
        ('Staff / Organisation', {
            'fields': ('job_title', 'department', 'employee_id', 'internal_notes'),
            'description': 'Optional fields primarily used for admin/manager accounts.',
        }),
        ('Warehouse Scoping', {
            'fields': ('assigned_warehouses',),
            'description': (
                'Admins/managers can only create/edit inventory in their assigned warehouses. '
                'Leave empty for super-admins or admins without scoping. '
                'Managers should have exactly one assignment.'
            ),
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )

    @admin.display(description='Assigned Warehouses')
    def assigned_warehouses_count(self, obj):
        return obj.assigned_warehouses.count()


@admin.register(PasswordResetRequest)
class PasswordResetRequestAdmin(admin.ModelAdmin):
    list_display = ['user', 'status', 'reviewed_by', 'created_at', 'reviewed_at']
    list_filter = ['status', 'created_at']
    search_fields = ['user__username', 'user__email']
    readonly_fields = ['created_at']


@admin.register(UserAddress)
class UserAddressAdmin(admin.ModelAdmin):
    """Admin configuration for UserAddress model"""
    
    list_display = ['recipient_name', 'user', 'label', 'city', 'region', 'is_default', 'created_at']
    search_fields = ['recipient_name', 'user__username', 'user__email', 'phone', 'city', 'region', 'barangay']
    list_filter = ['label', 'is_default', 'region', 'created_at']
    readonly_fields = ['created_at', 'updated_at', 'full_address']
    
    fieldsets = (
        ('User & Label', {
            'fields': ('user', 'label', 'is_default')
        }),
        ('Contact Information', {
            'fields': ('recipient_name', 'phone')
        }),
        ('Address Details', {
            'fields': ('street_address', 'barangay', 'city', 'province', 'region', 'postal_code', 'country', 'notes')
        }),
        ('PSGC Codes', {
            'fields': ('region_code', 'province_code', 'city_code', 'barangay_code'),
            'classes': ('collapse',)
        }),
        ('Formatted Address', {
            'fields': ('full_address',),
            'classes': ('collapse',)
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )

