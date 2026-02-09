from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.pagination import PageNumberPagination
from rest_framework.views import APIView
from django.db import transaction
from django.utils import timezone
from .models import Product, ProductVariant, Cart, CartItem, Order, OrderItem, Wishlist, WishlistItem
from ecommerce.serializers import (
    ProductListSerializer, 
    ProductDetailSerializer,
    ProductCreateSerializer,
    ProductVariantSerializer,
    CartSerializer,
    CartItemSerializer,
    CartItemCreateSerializer,
    CartMergeSerializer,
    OrderSerializer,
    OrderCreateSerializer,
    WishlistSerializer,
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
    """
    queryset = Product.objects.filter(is_active=True)
    permission_classes = [AllowAny]
    lookup_field = 'pk'
    pagination_class = ProductPagination
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['name', 'description', 'category']
    ordering_fields = ['base_price', 'created_at', 'rating', 'name']
    ordering = ['-created_at']  # Default ordering by newest
    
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


class CartViewSet(viewsets.GenericViewSet):
    """
    ViewSet for managing user cart.
    Requires authentication.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = CartSerializer
    
    def get_cart(self, user):
        """Get or create cart for user"""
        cart, _ = Cart.objects.get_or_create(user=user)
        return cart
    
    def list(self, request):
        """Get the user's cart with all items"""
        cart = self.get_cart(request.user)
        serializer = CartSerializer(cart)
        return Response(serializer.data)
    
    @action(detail=False, methods=['post'], url_path='items')
    def add_item(self, request):
        """Add an item to the cart"""
        cart = self.get_cart(request.user)
        serializer = CartItemCreateSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        product = serializer.validated_data['product']
        variant = serializer.validated_data.get('variant')
        quantity = serializer.validated_data['quantity']
        
        # Check minimum quantity requirement
        if quantity < product.minimum_quantity:
            return Response(
                {
                    'error': f'Minimum quantity for {product.name} is {product.minimum_quantity}',
                    'minimum_quantity': product.minimum_quantity
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Check if item already exists in cart
        existing_item = CartItem.objects.filter(
            cart=cart,
            product=product,
            variant=variant
        ).first()
        
        if existing_item:
            new_quantity = existing_item.quantity + quantity
            # Check minimum quantity when updating existing item
            if new_quantity < product.minimum_quantity:
                return Response(
                    {
                        'error': f'Total quantity for {product.name} must be at least {product.minimum_quantity}',
                        'minimum_quantity': product.minimum_quantity
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )
            existing_item.quantity = new_quantity
            existing_item.save()
            item_serializer = CartItemSerializer(existing_item)
        else:
            cart_item = CartItem.objects.create(
                cart=cart,
                product=product,
                variant=variant,
                quantity=quantity
            )
            item_serializer = CartItemSerializer(cart_item)
        
        return Response(item_serializer.data, status=status.HTTP_201_CREATED)
    
    @action(detail=False, methods=['patch'], url_path='items/(?P<item_id>[^/.]+)')
    def update_item(self, request, item_id=None):
        """Update cart item quantity"""
        cart = self.get_cart(request.user)
        
        try:
            cart_item = CartItem.objects.get(id=item_id, cart=cart)
        except CartItem.DoesNotExist:
            return Response(
                {'error': 'Cart item not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        quantity = request.data.get('quantity')
        if quantity is None or not isinstance(quantity, int) or quantity < 1:
            return Response(
                {'error': 'Valid quantity required'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Check minimum quantity requirement
        if quantity < cart_item.product.minimum_quantity:
            return Response(
                {
                    'error': f'Minimum quantity for {cart_item.product.name} is {cart_item.product.minimum_quantity}',
                    'minimum_quantity': cart_item.product.minimum_quantity
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        cart_item.quantity = quantity
        cart_item.save()
        serializer = CartItemSerializer(cart_item)
        return Response(serializer.data)
    
    @action(detail=False, methods=['delete'], url_path='items/(?P<item_id>[^/.]+)/remove')
    def remove_item(self, request, item_id=None):
        """Remove an item from the cart"""
        cart = self.get_cart(request.user)
        
        try:
            cart_item = CartItem.objects.get(id=item_id, cart=cart)
        except CartItem.DoesNotExist:
            return Response(
                {'error': 'Cart item not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        cart_item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    
    @action(detail=False, methods=['delete'], url_path='clear')
    def clear_cart(self, request):
        """Remove all items from the cart"""
        cart = self.get_cart(request.user)
        cart.items.all().delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    
    @action(detail=False, methods=['post'], url_path='merge')
    def merge_cart(self, request):
        """Merge localStorage cart items after login"""
        cart = self.get_cart(request.user)
        serializer = CartMergeSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        items = serializer.validated_data.get('items', [])
        
        with transaction.atomic():
            for item_data in items:
                product_id = item_data.get('product_id')
                variant_id = item_data.get('variant_id')
                quantity = item_data.get('quantity', 1)
                
                try:
                    product = Product.objects.get(id=product_id, is_active=True)
                except Product.DoesNotExist:
                    continue  # Skip invalid products
                
                variant = None
                if variant_id:
                    try:
                        variant = ProductVariant.objects.get(id=variant_id, product=product)
                    except ProductVariant.DoesNotExist:
                        continue  # Skip invalid variants
                
                # Check if item already exists
                existing_item = CartItem.objects.filter(
                    cart=cart,
                    product=product,
                    variant=variant
                ).first()
                
                if existing_item:
                    # Add quantities together
                    existing_item.quantity += quantity
                    existing_item.save()
                else:
                    CartItem.objects.create(
                        cart=cart,
                        product=product,
                        variant=variant,
                        quantity=quantity
                    )
        
        # Return updated cart
        cart_serializer = CartSerializer(cart)
        return Response(cart_serializer.data)


class OrderViewSet(viewsets.GenericViewSet):
    """
    ViewSet for managing user orders.
    Requires authentication.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = OrderSerializer
    
    def get_queryset(self):
        """Get orders for the current user"""
        return Order.objects.filter(user=self.request.user).order_by('-created_at')
    
    def list(self, request):
        """List all orders for the user"""
        orders = self.get_queryset()
        serializer = OrderSerializer(orders, many=True)
        return Response(serializer.data)
    
    def retrieve(self, request, pk=None):
        """Get a specific order"""
        try:
            order = Order.objects.get(id=pk, user=request.user)
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        serializer = OrderSerializer(order)
        return Response(serializer.data)
    
    def create(self, request):
        """Create an order from the user's cart"""
        serializer = OrderCreateSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        # Get user's cart
        try:
            cart = Cart.objects.get(user=request.user)
        except Cart.DoesNotExist:
            return Response(
                {'error': 'Cart is empty'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        cart_items = cart.items.all()
        if not cart_items.exists():
            return Response(
                {'error': 'Cart is empty'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        with transaction.atomic():
            # Calculate total
            total = sum(item.line_total for item in cart_items)
            
            # Create the order
            order = Order.objects.create(
                user=request.user,
                total_amount=total,
                shipping_name=serializer.validated_data['shipping_name'],
                shipping_address=serializer.validated_data['shipping_address'],
                shipping_city=serializer.validated_data['shipping_city'],
                shipping_postal_code=serializer.validated_data['shipping_postal_code'],
                shipping_country=serializer.validated_data['shipping_country'],
                shipping_phone=serializer.validated_data.get('shipping_phone', ''),
            )
            
            # Create order items from cart items
            for cart_item in cart_items:
                # Get variant info
                variant_info = ''
                if cart_item.variant:
                    parts = []
                    if cart_item.variant.color:
                        parts.append(f"Color: {cart_item.variant.color}")
                    if cart_item.variant.size:
                        parts.append(f"Size: {cart_item.variant.size}")
                    variant_info = ', '.join(parts)
                
                OrderItem.objects.create(
                    order=order,
                    product=cart_item.product,
                    variant=cart_item.variant,
                    product_name=cart_item.product.name,
                    variant_info=variant_info,
                    quantity=cart_item.quantity,
                    unit_price=cart_item.unit_price
                )
            
            # Clear the cart
            cart.items.all().delete()
        
        order_serializer = OrderSerializer(order)
        return Response(order_serializer.data, status=status.HTTP_201_CREATED)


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
