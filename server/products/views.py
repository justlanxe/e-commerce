from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.pagination import PageNumberPagination
from django.shortcuts import get_object_or_404
from .models import Product, ProductVariant, Wishlist, WishlistItem
from users.models import UserAddress
from ecommerce.serializers import (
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


class ProductViewSet(viewsets.ModelViewSet):
    """
    ViewSet for viewing and editing products.
    Supports lookup by both slug and pk.
    """
    queryset = Product.objects.filter(is_active=True)
    permission_classes = [AllowAny]
    lookup_field = 'pk'
    pagination_class = ProductPagination
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'description', 'category']
    ordering_fields = ['base_price', 'created_at', 'rating', 'name']
    ordering = ['-created_at']  # Default ordering by newest
    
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
        queryset = Product.objects.filter(is_active=True)
        category = self.request.query_params.get('category', None)
        if category:
            queryset = queryset.filter(category=category)
        return queryset


class ProductVariantViewSet(viewsets.ModelViewSet):
    """
    ViewSet for viewing and editing product variants.
    """
    queryset = ProductVariant.objects.all()
    serializer_class = ProductVariantSerializer
    permission_classes = [AllowAny]
    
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
    
    def get_wishlist(self, user):
        """Get or create wishlist for user"""
        wishlist, _ = Wishlist.objects.get_or_create(user=user)
        return wishlist
    
    def list(self, request):
        """Get the user's wishlist with all items"""
        wishlist = self.get_wishlist(request.user)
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
