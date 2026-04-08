from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework.pagination import PageNumberPagination
from django.shortcuts import get_object_or_404
from django.db import transaction
from django.core.files.storage import default_storage
from django.utils.text import slugify
import uuid
from .models import Category, Product, ProductVariant, Wishlist, WishlistItem
from users.models import UserAddress
from ecommerce.serializers import (
    CategorySerializer,
    CategoryCreateUpdateSerializer,
    ProductListSerializer, 
    ProductDetailSerializer,
    ProductCreateSerializer,
    ProductVariantSerializer,
    WishlistSerializer,
    UserAddressSerializer,
    UserAddressCreateUpdateSerializer,
    WishlistItemSerializer,
    WishlistItemCreateSerializer,
    WishlistMergeSerializer,
)


class ProductPagination(PageNumberPagination):
    page_size = 12
    page_size_query_param = 'page_size'
    max_page_size = 100


class CategoryViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing product categories.
    List and retrieve are public, but create/update/delete require admin permissions.
    """
    queryset = Category.objects.all()
    lookup_field = 'slug'
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'display_order', 'created_at']
    ordering = ['display_order', 'name']
    
    def get_queryset(self):
        """Filter to active categories for non-admin users"""
        queryset = Category.objects.all()
        # Show only active categories to non-admin users
        if not (self.request.user and self.request.user.is_staff):
            queryset = queryset.filter(is_active=True)
        return queryset
    
    def get_permissions(self):
        """
        Allow anyone to list/retrieve categories.
        Require admin permissions for create/update/delete.
        """
        if self.action in ['list', 'retrieve']:
            permission_classes = [AllowAny]
        else:
            permission_classes = [IsAdminUser]
        return [permission() for permission in permission_classes]
    
    def get_serializer_class(self):
        """Use appropriate serializer based on action"""
        if self.action in ['create', 'update', 'partial_update']:
            return CategoryCreateUpdateSerializer
        return CategorySerializer
    
    def destroy(self, request, *args, **kwargs):
        """
        Prevent deletion of categories that have products.
        """
        category = self.get_object()
        
        if category.products.exists():
            return Response(
                {
                    'error': 'Cannot delete category with existing products',
                    'product_count': category.products.count()
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        return super().destroy(request, *args, **kwargs)
    
    @action(detail=True, methods=['get'], url_path='products', permission_classes=[AllowAny])
    def products(self, request, slug=None):
        """Get all products in this category"""
        category = self.get_object()
        products = category.products.filter(is_active=True)
        
        # Apply pagination
        paginator = ProductPagination()
        page = paginator.paginate_queryset(products, request)
        
        if page is not None:
            serializer = ProductListSerializer(page, many=True)
            return paginator.get_paginated_response(serializer.data)
        
        serializer = ProductListSerializer(products, many=True)
        return Response(serializer.data)


class ProductViewSet(viewsets.ModelViewSet):
    """
    ViewSet for viewing and editing products.
    Supports lookup by both slug and pk.
    List and retrieve are public, but create/update/delete require admin permissions.
    """
    queryset = Product.objects.all()
    lookup_field = 'pk'
    pagination_class = ProductPagination
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'description', 'category']
    ordering_fields = ['base_price', 'created_at', 'rating', 'name']
    ordering = ['-created_at']  # Default ordering by newest
    
    def get_permissions(self):
        """
        Allow anyone to list/retrieve products.
        Require admin permissions for create/update/delete.
        """
        if self.action in ['list', 'retrieve', 'customizable']:
            permission_classes = [AllowAny]
        else:
            permission_classes = [IsAdminUser]
        return [permission() for permission in permission_classes]
    
    def get_object(self):
        """Get product by slug or pk"""
        lookup_value = self.kwargs.get(self.lookup_field)
        queryset = self.filter_queryset(self.get_queryset())
        
        # Try slug first
        try:
            obj = get_object_or_404(queryset, slug=lookup_value)
            self.check_object_permissions(self.request, obj)
            return obj
        except:
            # Fall back to pk for backward compatibility
            try:
                obj = get_object_or_404(queryset, pk=lookup_value)
                self.check_object_permissions(self.request, obj)
                return obj
            except:
                # Let the default error handling take over
                return super().get_object()
    
    def get_serializer_class(self):
        """Use appropriate serializer based on action"""
        if self.action == 'retrieve':
            return ProductDetailSerializer
        elif self.action in ['create', 'update', 'partial_update']:
            return ProductCreateSerializer
        return ProductListSerializer
    
    def get_queryset(self):
        """Filter products by category if specified"""
        queryset = Product.objects.select_related('category')
        if not (self.request.user and self.request.user.is_staff):
            queryset = queryset.filter(is_active=True)

        category = self.request.query_params.get('category', None)
        if category:
            # Try to filter by category slug first, fall back to ID
            try:
                queryset = queryset.filter(category__slug=category)
            except:
                queryset = queryset.filter(category_id=category)

        customization_product_type = self.request.query_params.get('customization_product_type', None)
        if customization_product_type:
            queryset = queryset.filter(customization_product_type=customization_product_type)

        is_customizable = self.request.query_params.get('is_customizable', None)
        if is_customizable is not None:
            value = str(is_customizable).lower() in ['1', 'true', 'yes']
            queryset = queryset.filter(is_customizable=value)

        return queryset

    @action(detail=False, methods=['get'], url_path='customizable', permission_classes=[AllowAny])
    def customizable(self, request):
        """Return active products enabled for customization editor."""
        queryset = Product.objects.filter(is_active=True, is_customizable=True).select_related('category')

        category = request.query_params.get('category')
        if category:
            queryset = queryset.filter(category__slug=category)

        product_type = request.query_params.get('product_type')
        if product_type:
            queryset = queryset.filter(customization_product_type=product_type)

        supports_3d = request.query_params.get('supports_3d')
        if supports_3d is not None:
            value = str(supports_3d).lower() in ['1', 'true', 'yes']
            queryset = queryset.filter(customization_supports_3d=value)

        serializer = ProductListSerializer(queryset.order_by('name'), many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['post'], url_path='upload-asset')
    def upload_asset(self, request):
        """Upload product assets (images or 3D models) and return a public URL."""
        uploaded_file = (
            request.FILES.get('file')
            or request.FILES.get('image')
            or request.FILES.get('model')
        )
        if not uploaded_file:
            return Response(
                {'error': 'No file uploaded.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        asset_type = str(request.data.get('asset_type', 'image')).strip().lower()
        if asset_type not in ['image', 'model']:
            return Response(
                {'error': "asset_type must be either 'image' or 'model'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        content_type = str(getattr(uploaded_file, 'content_type', '') or '').lower()
        original_name = str(getattr(uploaded_file, 'name', 'product-asset') or 'product-asset')
        extension = original_name.rsplit('.', 1)[-1].lower() if '.' in original_name else ''

        if asset_type == 'image':
            if not content_type.startswith('image/'):
                return Response(
                    {'error': 'Only image uploads are allowed for image assets.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            max_size = 10 * 1024 * 1024
            folder = 'products/images'
            fallback_extension = 'jpg'
        else:
            allowed_model_extensions = {'glb', 'gltf'}
            allowed_model_content_types = {
                'model/gltf-binary',
                'model/gltf+json',
                'application/octet-stream',
            }

            if extension not in allowed_model_extensions and content_type not in allowed_model_content_types:
                return Response(
                    {'error': 'Only .glb or .gltf model files are allowed for model assets.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            max_size = 25 * 1024 * 1024
            folder = 'products/models'
            fallback_extension = 'glb'

        if uploaded_file.size > max_size:
            limit_mb = 10 if asset_type == 'image' else 25
            return Response(
                {'error': f'File must be {limit_mb}MB or smaller.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        safe_name = slugify(original_name.rsplit('.', 1)[0]) or f'product-{asset_type}'
        filename = f"{folder}/{uuid.uuid4().hex}-{safe_name}.{extension or fallback_extension}"
        saved_path = default_storage.save(filename, uploaded_file)
        asset_url = request.build_absolute_uri(default_storage.url(saved_path))

        response_data = {
            'asset_url': asset_url,
            'asset_type': asset_type,
        }
        if asset_type == 'image':
            response_data['image_url'] = asset_url
        else:
            response_data['model_url'] = asset_url

        return Response(response_data, status=status.HTTP_201_CREATED)
    
    def update(self, request, *args, **kwargs):
        """Override to return ProductListSerializer response with all fields"""
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        
        # Return full product data using ProductListSerializer
        response_serializer = ProductListSerializer(instance)
        return Response(response_serializer.data)
    
    def partial_update(self, request, *args, **kwargs):
        """Override to use update method with partial=True"""
        kwargs['partial'] = True
        return self.update(request, *args, **kwargs)


class ProductVariantViewSet(viewsets.ModelViewSet):
    """
    ViewSet for viewing and editing product variants.
    List and retrieve are public, but create/update/delete require admin permissions.
    """
    queryset = ProductVariant.objects.all()
    serializer_class = ProductVariantSerializer
    
    def get_permissions(self):
        """
        Allow anyone to list/retrieve variants.
        Require admin permissions for create/update/delete.
        """
        if self.action in ['list', 'retrieve']:
            permission_classes = [AllowAny]
        else:
            permission_classes = [IsAdminUser]
        return [permission() for permission in permission_classes]
    
    def get_queryset(self):
        """Filter variants by product if specified"""
        queryset = ProductVariant.objects.all()
        product_id = self.request.query_params.get('product', None)
        if product_id:
            queryset = queryset.filter(product_id=product_id)
        return queryset


class WishlistViewSet(viewsets.GenericViewSet):
    """
    ViewSet for managing user wishlist.
    Requires authentication.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = WishlistSerializer
    
    def get_wishlist(self, user, prefetch_items=False):
        """Get or create wishlist for user"""
        if prefetch_items:
            wishlist = (
                Wishlist.objects.filter(user=user)
                .prefetch_related('items__product__variants', 'items__product__category')
                .first()
            )
            if wishlist:
                return wishlist

        wishlist, _ = Wishlist.objects.get_or_create(user=user)
        return wishlist
    
    def list(self, request):
        """Get the user's wishlist with all items"""
        wishlist = self.get_wishlist(request.user, prefetch_items=True)
        serializer = WishlistSerializer(wishlist)
        return Response(serializer.data)
    
    @action(detail=False, methods=['post'], url_path='items')
    def add_item(self, request):
        """Add an item to the wishlist"""
        wishlist = self.get_wishlist(request.user)
        serializer = WishlistItemCreateSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        product = serializer.validated_data['product']
        
        # Check if item already exists in wishlist
        existing_item = WishlistItem.objects.filter(
            wishlist=wishlist,
            product=product
        ).first()
        
        if existing_item:
            # Already in wishlist, just return it
            item_serializer = WishlistItemSerializer(existing_item)
            return Response(item_serializer.data, status=status.HTTP_200_OK)
        
        # Create new wishlist item
        wishlist_item = WishlistItem.objects.create(
            wishlist=wishlist,
            product=product
        )
        item_serializer = WishlistItemSerializer(wishlist_item)
        return Response(item_serializer.data, status=status.HTTP_201_CREATED)
    
    @action(detail=False, methods=['delete'], url_path='items/(?P<item_id>[^/.]+)/remove')
    def remove_item(self, request, item_id=None):
        """Remove an item from the wishlist"""
        wishlist = self.get_wishlist(request.user)
        
        try:
            wishlist_item = WishlistItem.objects.get(id=item_id, wishlist=wishlist)
        except WishlistItem.DoesNotExist:
            return Response(
                {'error': 'Wishlist item not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        wishlist_item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    
    @action(detail=False, methods=['delete'], url_path='items/by-product/(?P<product_id>[^/.]+)/remove')
    def remove_by_product(self, request, product_id=None):
        """Remove an item from the wishlist by product ID"""
        wishlist = self.get_wishlist(request.user)
        
        try:
            wishlist_item = WishlistItem.objects.get(product_id=product_id, wishlist=wishlist)
        except WishlistItem.DoesNotExist:
            return Response(
                {'error': 'Product not in wishlist'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        wishlist_item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    
    @action(detail=False, methods=['delete'], url_path='clear')
    def clear_wishlist(self, request):
        """Remove all items from the wishlist"""
        wishlist = self.get_wishlist(request.user)
        wishlist.items.all().delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    
    @action(detail=False, methods=['post'], url_path='merge')
    def merge_wishlist(self, request):
        """Merge localStorage wishlist items after login"""
        wishlist = self.get_wishlist(request.user)
        serializer = WishlistMergeSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        items = serializer.validated_data.get('items', [])
        
        with transaction.atomic():
            for item_data in items:
                # Support multiple field names from frontend
                product_id = item_data.get('product_id') or item_data.get('productId') or item_data.get('id')
                
                if not product_id:
                    continue
                
                # Convert to int if string
                try:
                    product_id = int(product_id)
                except (ValueError, TypeError):
                    continue
                
                try:
                    product = Product.objects.get(id=product_id, is_active=True)
                except Product.DoesNotExist:
                    continue  # Skip invalid products
                
                # Check if item already exists (use get_or_create for simplicity)
                WishlistItem.objects.get_or_create(
                    wishlist=wishlist,
                    product=product
                )
        
        # Return updated wishlist
        wishlist_serializer = WishlistSerializer(wishlist)
        return Response(wishlist_serializer.data)


class UserAddressViewSet(viewsets.GenericViewSet):
    """
    ViewSet for managing user addresses.
    Requires authentication.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = UserAddressSerializer
    
    def get_queryset(self):
        """Return addresses for the authenticated user only"""
        return UserAddress.objects.filter(user=self.request.user)
    
    def list(self, request):
        """Get all addresses for the authenticated user"""
        queryset = self.get_queryset()
        serializer = UserAddressSerializer(queryset, many=True)
        return Response(serializer.data)
    
    def retrieve(self, request, pk=None):
        """Get a specific address"""
        try:
            address = self.get_queryset().get(pk=pk)
            serializer = UserAddressSerializer(address)
            return Response(serializer.data)
        except UserAddress.DoesNotExist:
            return Response(
                {"error": "Address not found"},
                status=status.HTTP_404_NOT_FOUND
            )
    
    def create(self, request):
        """Create a new address for the authenticated user"""
        serializer = UserAddressCreateUpdateSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        # Save with the authenticated user
        address = serializer.save(user=request.user)
        
        # Return the created address
        response_serializer = UserAddressSerializer(address)
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)
    
    def update(self, request, pk=None):
        """Update an existing address"""
        try:
            address = self.get_queryset().get(pk=pk)
        except UserAddress.DoesNotExist:
            return Response(
                {"error": "Address not found"},
                status=status.HTTP_404_NOT_FOUND
            )
        
        serializer = UserAddressCreateUpdateSerializer(address, data=request.data, partial=True)
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        address = serializer.save()
        response_serializer = UserAddressSerializer(address)
        return Response(response_serializer.data)

    def partial_update(self, request, pk=None):
        """Allow PATCH updates from the frontend address editor."""
        return self.update(request, pk=pk)
    
    def destroy(self, request, pk=None):
        """Delete an address"""
        try:
            address = self.get_queryset().get(pk=pk)
            address.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        except UserAddress.DoesNotExist:
            return Response(
                {"error": "Address not found"},
                status=status.HTTP_404_NOT_FOUND
            )
    
    @action(detail=True, methods=['post'], url_path='set-default')
    def set_default(self, request, pk=None):
        """Set an address as the default address"""
        try:
            address = self.get_queryset().get(pk=pk)
            
            # The model's save method handles unsetting other defaults
            address.is_default = True
            address.save()
            
            serializer = UserAddressSerializer(address)
            return Response(serializer.data)
        except UserAddress.DoesNotExist:
            return Response(
                {"error": "Address not found"},
                status=status.HTTP_404_NOT_FOUND
            )
