"""
URL configuration for ecommerce project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
"""
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from rest_framework.routers import DefaultRouter
from . import views
from products.views import (
    CategoryViewSet,
    ProductViewSet,
    ProductVariantViewSet,
    PromotionViewSet,
    StorefrontSettingsView,
    storefront_settings_revisions,
    restore_storefront_settings_revision,
    WishlistViewSet,
    UserAddressViewSet,
    WarehouseViewSet,
    WarehouseInventoryViewSet,
    WarehouseProductMovementViewSet,
)
from orders.views import CartViewSet, CouponViewSet, OrderViewSet, ActivityViewSet, AdminNotificationViewSet, paymongo_webhook, verify_paymongo_payment
from reviews.views import ReviewViewSet
from designs.views import SavedDesignViewSet, DesignTemplateViewSet, DesignElementViewSet, SystemFontViewSet

# Create router and register viewsets
router = DefaultRouter()
router.register(r'categories', CategoryViewSet, basename='category')
router.register(r'products', ProductViewSet, basename='product')
router.register(r'variants', ProductVariantViewSet, basename='variant')
router.register(r'promotions', PromotionViewSet, basename='promotion')
router.register(r'cart', CartViewSet, basename='cart')
router.register(r'orders', OrderViewSet, basename='order')
router.register(r'coupons', CouponViewSet, basename='coupon')
router.register(r'wishlist', WishlistViewSet, basename='wishlist')
router.register(r'addresses', UserAddressViewSet, basename='address')
router.register(r'reviews', ReviewViewSet, basename='review')
router.register(r'designs', SavedDesignViewSet, basename='design')
router.register(r'design-templates', DesignTemplateViewSet, basename='design-template')
router.register(r'design-elements', DesignElementViewSet, basename='design-element')
router.register(r'system-fonts', SystemFontViewSet, basename='system-font')
router.register(r'activities', ActivityViewSet, basename='activity')
router.register(r'warehouses', WarehouseViewSet, basename='warehouse')
router.register(r'warehouse-inventory', WarehouseInventoryViewSet, basename='warehouse-inventory')
router.register(r'warehouse-product-movements', WarehouseProductMovementViewSet, basename='warehouse-product-movement')
router.register(r'admin-notifications', AdminNotificationViewSet, basename='admin-notification')

urlpatterns = [
    path('admin/', admin.site.urls),
    
    # API endpoints - DRF Router
    path('api/', include(router.urls)),
    
    # Additional API endpoints
    path('api/health/', views.api_health, name='api_health'),
    path('api/storefront-settings/', StorefrontSettingsView.as_view(), name='storefront_settings'),
    path('api/storefront-settings/revisions/', storefront_settings_revisions, name='storefront_settings_revisions'),
    path('api/storefront-settings/revisions/<int:revision_id>/restore/', restore_storefront_settings_revision, name='restore_storefront_settings_revision'),
    path('api/categories/', views.api_categories, name='api_categories'),
    path('api/categories/<slug:category_slug>/products/', views.api_category_products, name='api_category_products'),
    
    # Auth endpoints
    path('api/auth/sync-profile/', views.sync_user_profile, name='sync_user_profile'),
    path('api/auth/profile/', views.get_user_profile, name='get_user_profile'),
    path('api/auth/profile/avatar/', views.upload_profile_avatar, name='upload_profile_avatar'),
    path('api/auth/check-email-availability/', views.check_email_availability, name='check_email_availability'),
    path('api/auth/email-change/request/', views.request_email_change_verification, name='request_email_change_verification'),
    path('api/auth/email-change/confirm/', views.confirm_email_change, name='confirm_email_change'),

    # Admin endpoints
    path('api/admin/me/', views.admin_me, name='admin_me'),
    path('api/admin/users/', views.admin_users, name='admin_users'),
    path('api/admin/users/<int:user_id>/', views.admin_user_detail, name='admin_user_detail'),
    path('api/admin/dashboard-stats/', views.admin_dashboard_stats, name='admin_dashboard_stats'),
    path('api/admin/analytics/sales/', views.admin_sales_analytics, name='admin_sales_analytics'),
    path('api/auth/verify-email/', views.send_verification_email, name='send_verification_email'),
    path('api/auth/update-linked-email/', views.update_linked_provider_email, name='update_linked_provider_email'),
    path('api/auth/acknowledge-password-change/', views.acknowledge_password_change, name='acknowledge_password_change'),
    path('api/auth/staff-reset-request/', views.staff_request_password_reset, name='staff_request_password_reset'),
    path('api/auth/send-password-reset/', views.send_password_reset_link, name='send_password_reset_link'),

    # Admin password-reset management
    path('api/admin/password-reset-requests/', views.admin_password_reset_requests, name='admin_password_reset_requests'),
    path('api/admin/users/<int:user_id>/reset-password/', views.admin_reset_user_password, name='admin_reset_user_password'),

    # PayMongo payment endpoints
    path('api/payments/webhook/', paymongo_webhook, name='paymongo_webhook'),
    path('api/payments/verify/', verify_paymongo_payment, name='verify_paymongo_payment'),
    
    # Template views (backward compatibility)
    path('login/', views.login, name='login'),
    path('home/', views.home, name='home'),
    path('category/', views.category, name='category'),
    path('product/', views.product, name='product'),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
