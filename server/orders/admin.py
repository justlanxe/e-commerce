from django.contrib import admin
from .models import Cart, CartItem, Delivery, Order, OrderItem, Activity, AdminNotification, AdminNotificationRecipient


class CartItemInline(admin.TabularInline):
    model = CartItem
    extra = 0
    readonly_fields = ['unit_price', 'line_total', 'added_at']
    fields = ['product', 'variant', 'quantity', 'unit_price', 'line_total', 'added_at']


@admin.register(Cart)
class CartAdmin(admin.ModelAdmin):
    list_display = ['user', 'total_items', 'subtotal', 'updated_at']
    search_fields = ['user__username', 'user__email']
    readonly_fields = ['created_at', 'updated_at', 'total_items', 'subtotal']
    inlines = [CartItemInline]


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ['product_name', 'product_image', 'variant_info', 'sku', 'unit_price', 'quantity', 'line_total']
    fields = ['product_name', 'variant_info', 'sku', 'unit_price', 'quantity', 'line_total']


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ['order_number', 'user', 'status', 'total', 'shipping_city', 'created_at']
    list_filter = ['status', 'created_at', 'payment_method']
    search_fields = ['order_number', 'user__username', 'user__email', 'shipping_recipient_name']
    readonly_fields = ['order_number', 'created_at', 'updated_at', 'paid_at', 'shipped_at', 'delivered_at', 'shipping_full_address']
    inlines = [OrderItemInline]
    
    fieldsets = (
        ('Order Info', {
            'fields': ('order_number', 'user', 'status')
        }),
        ('Pricing', {
            'fields': ('subtotal', 'shipping_cost', 'total')
        }),
        ('Shipping Address', {
            'fields': (
                'shipping_address', 'shipping_recipient_name', 'shipping_phone',
                'shipping_street_address', 'shipping_barangay', 'shipping_city',
                'shipping_province', 'shipping_region', 'shipping_postal_code',
                'shipping_country', 'shipping_full_address',
            )
        }),
        ('Payment', {
            'fields': ('payment_method', 'payment_id')
        }),
        ('Notes', {
            'fields': ('customer_notes', 'admin_notes')
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at', 'paid_at', 'shipped_at', 'delivered_at'),
            'classes': ('collapse',)
        }),
    )


@admin.register(Delivery)
class DeliveryAdmin(admin.ModelAdmin):
    list_display = ['order', 'courier', 'tracking_number', 'fee_amount', 'booked_by', 'booked_at']
    list_filter = ['courier', 'booked_at']
    search_fields = ['order__order_number', 'tracking_number', 'booking_reference']
    readonly_fields = ['booked_at', 'updated_at']


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ['id', 'type', 'action', 'user', 'status', 'created_at']
    list_filter = ['type', 'action', 'status', 'created_at']
    search_fields = ['message', 'target_id', 'user__username', 'user__email']
    readonly_fields = ['created_at']
    
    fieldsets = (
        ('Activity Info', {
            'fields': ('type', 'action', 'message', 'status')
        }),
        ('Who & What', {
            'fields': ('user', 'target_type', 'target_id')
        }),
        ('Timestamp', {
            'fields': ('created_at',),
            'classes': ('collapse',)
        }),
    )


class AdminNotificationRecipientInline(admin.TabularInline):
    model = AdminNotificationRecipient
    extra = 0
    readonly_fields = ['user', 'is_read', 'read_at']


@admin.register(AdminNotification)
class AdminNotificationAdmin(admin.ModelAdmin):
    list_display = ['id', 'notification_type', 'title', 'severity', 'created_at']
    list_filter = ['notification_type', 'severity', 'created_at']
    search_fields = ['title', 'message', 'target_id']
    readonly_fields = ['created_at']
    inlines = [AdminNotificationRecipientInline]
