from rest_framework import viewsets, status, filters
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.db import transaction
from django.utils import timezone
from django.conf import settings
from products.models import Product, ProductVariant
from users.models import UserAddress
from .models import Cart, CartItem, Order, OrderItem
from .serializers import (
    CartSerializer,
    CartItemSerializer,
    CartItemCreateSerializer,
    CartMergeSerializer,
    OrderSerializer,
    OrderCreateSerializer,
    OrderItemSerializer,
)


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
        is_personalized = serializer.validated_data.get('is_personalized', False)
        design_name = serializer.validated_data.get('design_name', '')
        design_preview_url = serializer.validated_data.get('design_preview_url', '')
        design_payload = serializer.validated_data.get('design_payload', {})
        has_custom_design = bool(design_name or design_preview_url or design_payload)
        
        # Check minimum quantity requirement
        if quantity < product.minimum_quantity:
            return Response(
                {
                    'error': f'Minimum quantity for {product.name} is {product.minimum_quantity}',
                    'minimum_quantity': product.minimum_quantity
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # For personalized items, always create new entries (don't merge)
        # For non-personalized items, check if item already exists in cart
        existing_item = None
        if not is_personalized and not has_custom_design:
            existing_item = CartItem.objects.filter(
                cart=cart,
                product=product,
                variant=variant,
                is_personalized=False
            ).first()
        
        if existing_item:
            new_quantity = existing_item.quantity + quantity
            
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
                quantity=quantity,
                is_personalized=is_personalized,
                design_name=design_name,
                design_preview_url=design_preview_url,
                design_payload=design_payload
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
                is_personalized = item_data.get('is_personalized', False)
                design_name = item_data.get('design_name', '')
                design_preview_url = item_data.get('design_preview_url', '')
                design_payload = item_data.get('design_payload', {})
                has_custom_design = bool(design_name or design_preview_url or design_payload)
                
                try:
                    product = Product.objects.get(id=product_id, is_active=True)
                except Product.DoesNotExist:
                    continue
                
                variant = None
                if variant_id:
                    try:
                        variant = ProductVariant.objects.get(id=variant_id, product=product)
                    except ProductVariant.DoesNotExist:
                        continue
                
                existing_item = None
                # For personalized items, always create new entries (don't merge)
                if not is_personalized and not has_custom_design:
                    existing_item = CartItem.objects.filter(
                        cart=cart,
                        product=product,
                        variant=variant,
                        is_personalized=False
                    ).first()
                
                if existing_item:
                    existing_item.quantity += quantity
                    existing_item.save()
                else:
                    CartItem.objects.create(
                        cart=cart,
                        product=product,
                        variant=variant,
                        quantity=quantity,
                        is_personalized=is_personalized,
                        design_name=design_name,
                        design_preview_url=design_preview_url,
                        design_payload=design_payload,
                    )
        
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
        """Create an order from the user's cart using a saved address"""
        serializer = OrderCreateSerializer(data=request.data, context={'request': request})
        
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
        
        # Look up the saved address
        address_id = serializer.validated_data['address_id']
        try:
            address = UserAddress.objects.get(id=address_id, user=request.user)
        except UserAddress.DoesNotExist:
            return Response(
                {'error': 'Address not found'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        with transaction.atomic():
            # Calculate pricing
            subtotal = sum(item.line_total for item in cart_items)
            shipping_cost = 0  # TODO: Calculate based on address/weight
            total = subtotal + shipping_cost
            
            # Create the order with PSGC address snapshot
            order = Order.objects.create(
                user=request.user,
                subtotal=subtotal,
                shipping_cost=shipping_cost,
                total=total,
                # Address reference
                shipping_address=address,
                # Address snapshot (preserved even if address is later deleted)
                shipping_recipient_name=address.recipient_name,
                shipping_phone=address.phone,
                shipping_street_address=address.street_address,
                shipping_barangay=address.barangay,
                shipping_city=address.city,
                shipping_province=address.province,
                shipping_region=address.region,
                shipping_postal_code=address.postal_code,
                shipping_country=address.country,
                # Optional fields
                customer_notes=serializer.validated_data.get('customer_notes', ''),
                payment_method=serializer.validated_data.get('payment_method', ''),
            )
            
            # Create order items from cart items
            for cart_item in cart_items:
                variant_info = ''
                if cart_item.variant:
                    attrs = cart_item.variant.attributes or {}
                    parts = [f"{k}: {v}" for k, v in attrs.items() if v]
                    variant_info = ', '.join(parts)
                
                OrderItem.objects.create(
                    order=order,
                    product=cart_item.product,
                    variant=cart_item.variant,
                    product_name=cart_item.product.name,
                    product_image=cart_item.product.image_url or '',
                    variant_info=variant_info,
                    sku=cart_item.variant.sku if cart_item.variant else '',
                    quantity=cart_item.quantity,
                    unit_price=cart_item.unit_price,
                    is_personalized=cart_item.is_personalized,
                    design_name=cart_item.design_name,
                    design_preview_url=cart_item.design_preview_url,
                    design_payload=cart_item.design_payload,
                )
            
            # Clear the cart
            cart.items.all().delete()
        
        order_serializer = OrderSerializer(order)
        return Response(order_serializer.data, status=status.HTTP_201_CREATED)
    
    @action(detail=True, methods=['post'], url_path='mark-delivered')
    def mark_delivered(self, request, pk=None):
        """
        Dev-only endpoint to mark an order as delivered.
        Only works when DEBUG=True.
        """
        # Only allow in development mode
        if not settings.DEBUG:
            return Response(
                {'error': 'This endpoint is only available in development mode'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        try:
            order = Order.objects.get(id=pk, user=request.user)
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        # Update order status to delivered
        order.status = 'delivered'
        order.delivered_at = timezone.now()
        order.save()
        
        serializer = OrderSerializer(order)
        return Response(serializer.data)
    
    @action(detail=True, methods=['post'], url_path='update-status')
    def update_status(self, request, pk=None):
        """
        Dev-only endpoint to update order status for testing.
        Only works when DEBUG=True.
        """
        # Only allow in development mode
        if not settings.DEBUG:
            return Response(
                {'error': 'This endpoint is only available in development mode'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        try:
            order = Order.objects.get(id=pk, user=request.user)
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        # Get and validate the new status
        new_status = request.data.get('status')
        if not new_status:
            return Response(
                {'error': 'Status is required'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Validate status is one of the allowed choices
        valid_statuses = [choice[0] for choice in Order.STATUS_CHOICES]
        if new_status not in valid_statuses:
            return Response(
                {'error': f'Invalid status. Must be one of: {", ".join(valid_statuses)}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Update order status
        order.status = new_status
        
        # Auto-set corresponding timestamps based on status
        if new_status == 'paid' and not order.paid_at:
            order.paid_at = timezone.now()
        elif new_status == 'shipped' and not order.shipped_at:
            order.shipped_at = timezone.now()
        elif new_status == 'delivered' and not order.delivered_at:
            order.delivered_at = timezone.now()
        
        order.save()
        
        serializer = OrderSerializer(order)
        return Response(serializer.data)
