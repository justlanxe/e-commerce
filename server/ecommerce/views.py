from django.shortcuts import render
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .serializers import ProductSerializer, CategorySerializer


# API Views
@api_view(['GET'])
def api_health(request):
    """Health check endpoint"""
    return Response({
        'status': 'ok',
        'message': 'API is running'
    })


@api_view(['GET'])
def api_products(request):
    """Get all products"""
    # Mock data - replace with actual database queries
    products = [
        {
            'id': i,
            'name': f'Custom Product {i}',
            'description': 'High-quality customizable product',
            'price': 29.99 + (i * 5),
            'category': 'tote-bags' if i % 3 == 0 else 'mugs' if i % 3 == 1 else 'shirts',
            'image_url': '',
            'in_stock': True
        }
        for i in range(1, 13)
    ]
    
    serializer = ProductSerializer(products, many=True)
    return Response(serializer.data)


@api_view(['GET'])
def api_product_detail(request, product_id):
    """Get product by ID"""
    # Mock data - replace with actual database query
    product = {
        'id': product_id,
        'name': f'Custom Product {product_id}',
        'description': 'Create your own unique design with our high-quality customizable products.',
        'price': 29.99 + (product_id * 5),
        'category': 'tote-bags',
        'image_url': '',
        'in_stock': True
    }
    
    serializer = ProductSerializer(product)
    return Response(serializer.data)


@api_view(['GET'])
def api_categories(request):
    """Get all categories"""
    categories = [
        {
            'id': 1,
            'name': 'Tote Bags',
            'slug': 'tote-bags',
            'description': 'Carry your style everywhere',
            'product_count': 12
        },
        {
            'id': 2,
            'name': 'Mugs',
            'slug': 'mugs',
            'description': 'Start your day with personality',
            'product_count': 8
        },
        {
            'id': 3,
            'name': 'Shirts',
            'slug': 'shirts',
            'description': 'Wear what makes you unique',
            'product_count': 15
        }
    ]
    
    serializer = CategorySerializer(categories, many=True)
    return Response(serializer.data)


@api_view(['GET'])
def api_category_products(request, category_slug):
    """Get products by category"""
    # Mock data - replace with actual database query
    products = [
        {
            'id': i,
            'name': f'{category_slug.title()} Design {i}',
            'description': 'Customizable product',
            'price': 29.99 + (i * 3),
            'category': category_slug,
            'image_url': '',
            'in_stock': True
        }
        for i in range(1, 10)
    ]
    
    serializer = ProductSerializer(products, many=True)
    return Response(serializer.data)


# Template Views (for backward compatibility)
def home(request):
    """View function for the home page"""
    return render(request, 'home.html')


def login(request):
    """View function for the login page"""
    return render(request, 'login.html')


def category(request):
    """View function for the category page"""
    return render(request, 'category.html')


def product(request):
    """View function for the product page"""
    return render(request, 'product.html')

