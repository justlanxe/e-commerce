from django.shortcuts import render
from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from .serializers import ProductSerializer, CategorySerializer, UserSerializer
from .emails import send_welcome_email, send_login_notification_email
import logging

logger = logging.getLogger(__name__)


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


# Auth Views
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def sync_user_profile(request):
    """
    Sync Firebase user with Django User model.
    Called after successful Firebase authentication.
    Creates a new user if one doesn't exist, or updates existing user info.
    """
    firebase_user = getattr(request, 'firebase_user', None)
    
    if not firebase_user:
        return Response(
            {'error': 'Firebase user data not found'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    uid = firebase_user.get('uid')
    email = firebase_user.get('email')
    phone_number = firebase_user.get('phone_number')
    name = firebase_user.get('name', '')
    picture = firebase_user.get('picture')
    
    # Determine username (email or phone or uid)
    if email:
        username = email
    elif phone_number:
        username = phone_number
    else:
        username = uid
    
    # Split name into first and last
    name_parts = name.split(' ', 1) if name else ['', '']
    first_name = name_parts[0]
    last_name = name_parts[1] if len(name_parts) > 1 else ''
    
    # Get or create user
    try:
        user = User.objects.get(username=username)
        created = False
        print(f"[sync_user_profile] Existing user found: {username}")
        
        # Update user info if changed
        updated = False
        if email and user.email != email:
            user.email = email
            updated = True
        if first_name and user.first_name != first_name:
            user.first_name = first_name
            updated = True
        if last_name and user.last_name != last_name:
            user.last_name = last_name
            updated = True
        
        if updated:
            user.save()
            print(f"[sync_user_profile] User info updated for {username}")
            
    except User.DoesNotExist:
        print(f"[sync_user_profile] Creating NEW user: {username}")
        user = User.objects.create_user(
            username=username,
            email=email or '',
            first_name=first_name,
            last_name=last_name,
        )
        user.set_unusable_password()
        user.save()
        created = True
        print(f"[sync_user_profile] New user created successfully: {username}")
        
        # Send welcome email to new users
        if email:
            print(f"[Email] Attempting to send welcome email to NEW user: {email}")
            try:
                result = send_welcome_email(user)
                print(f"[Email] Welcome email sent - Result: {result}")
            except Exception as e:
                print(f"[Email] FAILED to send welcome email: {str(e)}")
                import traceback
                traceback.print_exc()
                logger.error(f"Failed to send welcome email to {email}: {str(e)}")
        else:
            print(f"[Email] No email address for new user {username}, skipping welcome email")
    
    # Send login notification for existing users (optional - can be commented out if too frequent)
    # if not created and email:
    #     try:
    #         send_login_notification_email(user)
    #     except Exception as e:
    #         logger.error(f"Failed to send login notification to {email}: {str(e)}")
    
    serializer = UserSerializer(user)
    return Response({
        'user': serializer.data,
        'created': created,
        'firebase_uid': uid,
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_user_profile(request):
    """
    Get the current authenticated user's profile.
    """
    user = request.user
    firebase_user = getattr(request, 'firebase_user', {})
    
    serializer = UserSerializer(user)
    return Response({
        'user': serializer.data,
        'firebase_uid': firebase_user.get('uid'),
        'email_verified': firebase_user.get('email_verified', False),
        'provider': firebase_user.get('firebase', {}).get('sign_in_provider', 'unknown'),
    })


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

