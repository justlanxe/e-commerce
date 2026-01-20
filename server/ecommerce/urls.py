"""
URL configuration for ecommerce project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
"""
from django.contrib import admin
from django.urls import path, include
from . import views

urlpatterns = [
    path('admin/', admin.site.urls),
    
    # API endpoints
    path('api/health/', views.api_health, name='api_health'),
    path('api/products/', views.api_products, name='api_products'),
    path('api/products/<int:product_id>/', views.api_product_detail, name='api_product_detail'),
    path('api/categories/', views.api_categories, name='api_categories'),
    path('api/categories/<slug:category_slug>/products/', views.api_category_products, name='api_category_products'),
    
    # Auth endpoints
    path('api/auth/sync-profile/', views.sync_user_profile, name='sync_user_profile'),
    path('api/auth/profile/', views.get_user_profile, name='get_user_profile'),
    
    # Template views (backward compatibility)
    path('login/', views.login, name='login'),
    path('home/', views.home, name='home'),
    path('category/', views.category, name='category'),
    path('product/', views.product, name='product'),
]

