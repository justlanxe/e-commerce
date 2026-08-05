from rest_framework import viewsets, status, filters
from rest_framework.decorators import action, api_view, permission_classes as perm_classes
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, IsAdminUser, AllowAny
from django.db import transaction
from django.db.models import F, Q, Sum
from django.utils import timezone
from django.conf import settings
from decimal import Decimal, ROUND_HALF_UP
import json
import logging

from ecommerce.throttling import CouponRateThrottle
from .paymongo import create_checkout_session, to_centavos, verify_webhook_signature, retrieve_checkout_session

logger = logging.getLogger(__name__)
from products.models import Product, ProductVariant, WarehouseInventory, WarehouseInventoryMovement
from users.models import UserAddress
from .models import Cart, CartItem, Coupon, CouponRedemption, Order, OrderItem, Activity, AdminNotification, AdminNotificationRecipient, log_activity
from .coupons import (
    CouponError,
    advertisable_coupons,
    best_auto_coupon,
    build_paymongo_line_items,
    resolve_coupon,
)
from .coupon_serializers import CouponSerializer
from .serializers import (
    CartSerializer,
    CartItemSerializer,
    CartItemCreateSerializer,
    CartMergeSerializer,
    OrderSerializer,
    AdminOrderSerializer,
    DeliveryBookingSerializer,
    OrderCreateSerializer,
    OrderItemSerializer,
    ActivitySerializer,
    AdminNotificationSerializer,
)


class CartViewSet(viewsets.GenericViewSet):
    """
    ViewSet for managing user cart.
    Requires authentication.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = CartSerializer
    
    def get_cart(self, user, prefetch=False):
        """Get or create cart for user.

        When *prefetch* is True the cart's items, their products and variants
        are eagerly loaded so the serializer never issues per-item queries.
        """
        if prefetch:
            cart = (
                Cart.objects.filter(user=user)
                .prefetch_related(
                    'items__product',
                    # ProductVariant.price reads product.effective_price, so the
                    # variant's own product is walked for every priced line.
                    'items__variant__product',
                    # get_available_stock walks product.variants for any line
                    # without an explicit variant.
                    'items__product__variants',
                )
                .first()
            )
            if cart:
                return cart
        cart, _ = Cart.objects.get_or_create(user=user)
        return cart

    def _variant_stock_error(self, product, quantity, available_stock):
        return {
            'error': f'Only {available_stock} item(s) available for {product.name}',
            'available_stock': available_stock,
            'requested_quantity': quantity,
        }

    def _get_default_variant(self, product):
        """Pick a default purchasable variant for quick-add flows."""
        return (
            product.variants.filter(is_available=True, stock_quantity__gt=0)
            .order_by('-stock_quantity', 'id')
            .first()
        )

    def _design_signature(self, design_name, design_preview_url, design_payload):
        """Create a stable signature so identical personalized designs can be merged."""
        normalized_name = (design_name or '').strip()
        normalized_preview = (design_preview_url or '').strip()

        payload = design_payload if isinstance(design_payload, dict) else {}
        try:
            payload_signature = json.dumps(payload, sort_keys=True, separators=(',', ':'))
        except (TypeError, ValueError):
            payload_signature = '{}'

        return normalized_name, normalized_preview, payload_signature

    def _validate_stock(self, product, variant, quantity, is_preorder=False):
        """Return (is_valid, payload_or_none)."""
        if variant:
            # Allow pre-order through even if variant is marked unavailable
            if is_preorder:
                return True, None

            if not variant.is_available:
                return False, {
                    'error': f'{product.name} is out of stock',
                    'available_stock': 0,
                    'requested_quantity': quantity,
                }

            if variant.stock_quantity <= 0:
                if product.allow_preorder:
                    return True, None
                return False, {
                    'error': f'{product.name} is out of stock',
                    'available_stock': 0,
                    'requested_quantity': quantity,
                }

            if quantity > variant.stock_quantity and not product.allow_preorder:
                return False, self._variant_stock_error(product, quantity, variant.stock_quantity)
            return True, None

        # Fallback for products without selected variant.
        if is_preorder:
            return True, None

        if not product.in_stock and not product.allow_preorder:
            return False, {
                'error': f'{product.name} is out of stock',
                'available_stock': 0,
                'requested_quantity': quantity,
            }

        total_available = sum(
            v.stock_quantity
            for v in product.variants.filter(is_available=True, stock_quantity__gt=0)
        )
        if total_available and quantity > total_available and not product.allow_preorder:
            return False, self._variant_stock_error(product, quantity, total_available)

        return True, None
    
    def list(self, request):
        """Get the user's cart with all items"""
        cart = self.get_cart(request.user, prefetch=True)
        serializer = CartSerializer(cart)
        return Response(serializer.data)
    
    @action(detail=False, methods=['post'], url_path='items')
    def add_item(self, request):
        """Add an item to the cart"""
        cart = self.get_cart(request.user)
        serializer = CartItemCreateSerializer(data=request.data)

        if not serializer.is_valid():
            logger.error(f"Cart add_item validation error: {serializer.errors}")
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        product = serializer.validated_data['product']
        variant = serializer.validated_data.get('variant')
        quantity = serializer.validated_data['quantity']
        is_personalized = serializer.validated_data.get('is_personalized', False)
        is_preorder = serializer.validated_data.get('is_preorder', False)
        design_name = serializer.validated_data.get('design_name', '')
        design_preview_url = serializer.validated_data.get('design_preview_url', '')
        design_payload = serializer.validated_data.get('design_payload', {})
        has_custom_design = bool(design_name or design_preview_url or design_payload)
        
        requires_variant_selection = bool(product.variant_attributes)
        if requires_variant_selection and variant is None and not (is_personalized or has_custom_design):
            return Response(
                {
                    'error': f'Select required options for {product.name} before adding to cart.',
                    'variant_required': True,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Keep variant unset when no variant_id is provided so cart uses base product pricing.

        selection_items = CartItem.objects.filter(
            cart=cart,
            product=product,
            variant=variant,
        )
        existing_selection_quantity = sum(item.quantity for item in selection_items)
        requested_total_quantity = existing_selection_quantity + quantity

        stock_ok, stock_error = self._validate_stock(product, variant, requested_total_quantity, is_preorder=is_preorder)
        if not stock_ok:
            logger.error(f"Stock validation failed: {stock_error}, is_preorder={is_preorder}, allow_preorder={product.allow_preorder}")
            return Response(stock_error, status=status.HTTP_400_BAD_REQUEST)
        
        existing_item = None
        if is_personalized or has_custom_design:
            incoming_signature = self._design_signature(
                design_name,
                design_preview_url,
                design_payload,
            )

            candidates = selection_items.filter(is_personalized=True)
            for candidate in candidates:
                candidate_signature = self._design_signature(
                    candidate.design_name,
                    candidate.design_preview_url,
                    candidate.design_payload,
                )
                if candidate_signature == incoming_signature:
                    existing_item = candidate
                    break
        elif not is_personalized and not has_custom_design:
            existing_item = CartItem.objects.filter(
                cart=cart,
                product=product,
                variant=variant,
                is_personalized=False
            ).first()
        
        if existing_item:
            new_quantity = existing_item.quantity + quantity
            existing_item.quantity = new_quantity
            if is_preorder:
                existing_item.is_preorder = True
            existing_item.save()
            item_serializer = CartItemSerializer(existing_item)
        else:
            cart_item = CartItem.objects.create(
                cart=cart,
                product=product,
                variant=variant,
                quantity=quantity,
                is_personalized=is_personalized,
                is_preorder=is_preorder,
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
        
        sibling_quantity = sum(
            item.quantity
            for item in CartItem.objects.filter(
                cart=cart,
                product=cart_item.product,
                variant=cart_item.variant,
            ).exclude(id=cart_item.id)
        )
        requested_total_quantity = sibling_quantity + quantity

        stock_ok, stock_error = self._validate_stock(
            cart_item.product,
            cart_item.variant,
            requested_total_quantity,
        )
        if not stock_ok:
            return Response(stock_error, status=status.HTTP_400_BAD_REQUEST)
        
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
        try:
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

                    if product.variant_attributes and variant is None:
                        continue
                    selection_items = CartItem.objects.filter(
                        cart=cart,
                        product=product,
                        variant=variant,
                    )
                    existing_selection_quantity = sum(item.quantity for item in selection_items)
                    requested_total_quantity = existing_selection_quantity + quantity

                    stock_ok, _ = self._validate_stock(product, variant, requested_total_quantity)
                    if not stock_ok:
                        continue

                    existing_item = None
                    if is_personalized or has_custom_design:
                        incoming_signature = self._design_signature(
                            design_name,
                            design_preview_url,
                            design_payload,
                        )

                        candidates = selection_items.filter(is_personalized=True)
                        for candidate in candidates:
                            candidate_signature = self._design_signature(
                                candidate.design_name,
                                candidate.design_preview_url,
                                candidate.design_payload,
                            )
                            if candidate_signature == incoming_signature:
                                existing_item = candidate
                                break
                    elif not is_personalized and not has_custom_design:
                        existing_item = CartItem.objects.filter(
                            cart=cart,
                            product=product,
                            variant=variant,
                            is_personalized=False
                        ).first()

                    if existing_item:
                        new_quantity = existing_item.quantity + quantity
                        existing_item.quantity = new_quantity
                        existing_item.save()
                    else:
                        CartItem.objects.create(
                            cart=cart,
                            product=product,
                            variant=variant,
                            quantity=quantity,
                            is_personalized=is_personalized,
                            is_preorder=item_data.get('is_preorder', False),
                            design_name=design_name,
                            design_preview_url=design_preview_url,
                            design_payload=design_payload,
                        )

            cart_serializer = CartSerializer(cart)
            return Response(cart_serializer.data)
        except Exception as exc:
            logger.exception("Cart merge failed: %s", exc)
            return Response({'error': 'Failed to merge cart'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class OrderViewSet(viewsets.GenericViewSet):
    """
    ViewSet for managing user orders.
    Requires authentication.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = OrderSerializer

    def _is_active_preorder_order(self, order):
        return order.status not in {'cancelled', 'refunded'}

    def _calculate_fcfs_queue_position(self, order_item):
        if not order_item.is_preorder:
            return None

        if order_item.variant_id:
            qs = OrderItem.objects.filter(variant_id=order_item.variant_id, is_preorder=True)
        else:
            qs = OrderItem.objects.filter(product_id=order_item.product_id, variant__isnull=True, is_preorder=True)

        orders_ahead = (
            qs
            .exclude(order__status__in=['cancelled', 'refunded'])
            .filter(
                Q(order__created_at__lt=order_item.order.created_at)
                | Q(
                    order__created_at=order_item.order.created_at,
                    order_id__lt=order_item.order_id,
                )
            )
            .values('order_id')
            .distinct()
            .count()
        )
        return orders_ahead + 1

    def _build_preorder_confirmation(self, preorder_items):
        if not preorder_items:
            return ''

        total_units = sum(item.quantity for item in preorder_items)
        return (
            f'Pre-order confirmed for {total_units} item(s). '
            'You will be notified when stock is available.'
        )

    def _to_money(self, value):
        return Decimal(value).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    def _issue_inventory_for_fulfillment(self, order, actor=None):
        # Lock only non-preorder lines that have not been costed yet.
        pending_items = list(
            OrderItem.objects.select_for_update()
            .filter(order=order, is_preorder=False, cogs_locked_at__isnull=True)
            .order_by('id')
        )
        if not pending_items:
            return

        missing_sku_items = [item for item in pending_items if not (item.sku or '').strip()]
        if missing_sku_items:
            raise ValueError('Cannot fulfill order because one or more items are missing SKU snapshots.')

        demand_by_sku = {}
        for item in pending_items:
            demand_by_sku[item.sku] = demand_by_sku.get(item.sku, 0) + int(item.quantity)

        inventory_rows = list(
            WarehouseInventory.objects.select_related('warehouse')
            .select_for_update()
            .filter(sku__in=demand_by_sku.keys())
            .exclude(status='discontinued')
            .order_by('warehouse__flow_position', 'warehouse_id', 'id')
        )

        inventory_by_sku = {}
        for row in inventory_rows:
            inventory_by_sku.setdefault(row.sku, []).append(
                {'inventory': row, 'available': max(int(row.available_quantity), 0)}
            )

        for sku, demanded_qty in demand_by_sku.items():
            pools = inventory_by_sku.get(sku, [])
            available_qty = sum(pool['available'] for pool in pools)
            if available_qty < demanded_qty:
                raise ValueError(
                    f'Insufficient warehouse stock for SKU {sku}: required {demanded_qty}, available {available_qty}.'
                )

        for order_item in pending_items:
            remaining_qty = int(order_item.quantity)
            total_cogs = Decimal('0.00')
            pools = inventory_by_sku.get(order_item.sku, [])

            for pool in pools:
                if remaining_qty <= 0:
                    break

                available = int(pool['available'])
                if available <= 0:
                    continue

                issue_qty = min(remaining_qty, available)
                inventory_item = pool['inventory']
                applied_unit_cost = self._to_money(inventory_item.unit_cost or Decimal('0.00'))

                inventory_item.quantity -= issue_qty
                inventory_item.last_restocked = timezone.now()
                inventory_item.save(update_fields=['quantity', 'last_restocked', 'status', 'updated_at'])

                pool['available'] -= issue_qty
                remaining_qty -= issue_qty

                issue_cost = self._to_money(applied_unit_cost * Decimal(issue_qty))
                total_cogs += issue_cost

                WarehouseInventoryMovement.objects.create(
                    inventory_item=inventory_item,
                    warehouse=inventory_item.warehouse,
                    product=inventory_item.product,
                    sku=inventory_item.sku,
                    product_name=inventory_item.product_name,
                    movement_type='issue',
                    quantity_delta=-issue_qty,
                    quantity_after=inventory_item.quantity,
                    unit_cost_applied=applied_unit_cost,
                    reference_type='order_fulfillment',
                    reference_id=str(order.id),
                    notes=f'Issue for order {order.order_number} item #{order_item.id}',
                    performed_by=actor,
                )

            if remaining_qty > 0:
                raise ValueError(f'Failed to allocate full fulfillment quantity for SKU {order_item.sku}.')

            if order_item.quantity > 0:
                unit_snapshot = self._to_money(total_cogs / Decimal(order_item.quantity))
            else:
                unit_snapshot = Decimal('0.00')

            order_item.cogs_unit_snapshot = unit_snapshot
            order_item.cogs_total_snapshot = self._to_money(total_cogs)
            order_item.cogs_locked_at = timezone.now()
            order_item.save(update_fields=['cogs_unit_snapshot', 'cogs_total_snapshot', 'cogs_locked_at'])

    def _deliver_order(self, order, actor=None):
        with transaction.atomic():
            locked_order = Order.objects.select_for_update().get(pk=order.pk)

            if locked_order.status == 'delivered':
                return locked_order

            self._issue_inventory_for_fulfillment(locked_order, actor=actor)

            locked_order.status = 'delivered'
            if not locked_order.delivered_at:
                locked_order.delivered_at = timezone.now()
            locked_order._activity_user = actor
            locked_order.save(update_fields=['status', 'delivered_at', 'updated_at'])
            return locked_order
    
    def get_queryset(self):
        """Get orders for the current user with prefetched items.

        `items__review` matters: OrderItemSerializer.get_has_review touches the
        reverse one-to-one on every line, which is one query per item without
        it — the dominant cost on this endpoint.
        """
        return (
            Order.objects
            .filter(user=self.request.user)
            .select_related('delivery')
            .prefetch_related('items__review')
            .order_by('-created_at')
        )
    
    def list(self, request):
        """List all orders for the user"""
        orders = self.get_queryset()
        serializer = OrderSerializer(orders, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='admin/all', permission_classes=[IsAdminUser])
    def admin_all(self, request):
        """Admin endpoint to list all orders with optional filters."""
        # `items__review` for the same reason as OrderViewSet.get_queryset —
        # get_has_review is a reverse one-to-one hit on every line item.
        queryset = (
            Order.objects
            .select_related('user', 'delivery')
            .prefetch_related('items__review')
            .order_by('-created_at')
        )

        status_filter = request.query_params.get('status')
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        search = request.query_params.get('search')
        if search:
            search_value = search.strip()
            if search_value:
                queryset = queryset.filter(
                    Q(order_number__icontains=search_value)
                    | Q(user__username__icontains=search_value)
                    | Q(user__email__icontains=search_value)
                    | Q(shipping_recipient_name__icontains=search_value)
                )

        serializer = AdminOrderSerializer(queryset, many=True)
        return Response(serializer.data)
    
    def retrieve(self, request, pk=None):
        """Get a specific order"""
        try:
            order = self.get_queryset().get(id=pk)
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        
        serializer = OrderSerializer(order)
        return Response(serializer.data)
    
    def create(self, request):
        """Create an order from selected cart items using a saved address."""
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
        selected_item_ids = serializer.validated_data.get('cart_item_ids')
        if selected_item_ids:
            cart_items = cart_items.filter(id__in=selected_item_ids)

        if not cart_items.exists():
            return Response(
                {'error': 'No selected items found in cart'},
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
            cart_items = list(cart_items.select_related('product', 'variant'))

            variant_demands = {}
            invalid_items = []
            valid_cart_items = []

            for cart_item in cart_items:
                if not cart_item.product.is_active:
                    invalid_items.append(
                        {
                            'cart_item_id': cart_item.id,
                            'product_id': cart_item.product.id,
                            'product_name': cart_item.product.name,
                            'reason': 'inactive',
                            'available_stock': 0,
                            'requested_quantity': cart_item.quantity,
                            'message': f'{cart_item.product.name} is no longer available',
                        }
                    )
                    continue

                if cart_item.variant_id:
                    variant_demands[cart_item.variant_id] = (
                        variant_demands.get(cart_item.variant_id, 0) + cart_item.quantity
                    )
                    valid_cart_items.append(cart_item)
                    continue

                # Products without customer-facing variant options (variant_attributes
                # empty) may still carry a single auto-generated variant used only for
                # warehouse stock tracking (see ProductVariant.sync_product_variant_stock).
                # There is nothing for the customer to have selected, so resolve it here
                # instead of requiring the frontend to send an explicit variant_id.
                if not cart_item.product.variant_attributes:
                    default_variant = cart_item.product.variants.first()
                    if default_variant:
                        cart_item.variant = default_variant
                        variant_demands[default_variant.id] = (
                            variant_demands.get(default_variant.id, 0) + cart_item.quantity
                        )
                    valid_cart_items.append(cart_item)
                    continue

                # Legacy safety: require explicit variant for products that have real
                # customer-facing variant options (e.g. color/size) the customer must pick.
                if cart_item.product.variants.exists():
                    invalid_items.append(
                        {
                            'cart_item_id': cart_item.id,
                            'product_id': cart_item.product.id,
                            'product_name': cart_item.product.name,
                            'reason': 'variant_required',
                            'available_stock': 0,
                            'requested_quantity': cart_item.quantity,
                            'message': f'Please update {cart_item.product.name} options in your cart',
                        }
                    )
                    continue

                # For products without variants, keep as valid.
                valid_cart_items.append(cart_item)

            locked_variants = {
                v.id: v
                for v in ProductVariant.objects.select_for_update().filter(id__in=variant_demands.keys())
            }

            invalid_variant_ids = set()
            variant_fulfillment_plan = {}
            preorder_variant_ids = {
                item.variant_id for item in cart_items
                if item.is_preorder and item.variant_id
            }
            for variant_id, requested_quantity in variant_demands.items():
                variant = locked_variants.get(variant_id)
                if not variant:
                    invalid_items.append(
                        {
                            'variant_id': variant_id,
                            'reason': 'missing_variant',
                            'message': 'A selected variant is no longer available',
                            'available_stock': 0,
                            'requested_quantity': requested_quantity,
                        }
                    )
                    invalid_variant_ids.add(variant_id)
                    continue

                is_out_of_stock = variant.stock_quantity <= 0
                if (not variant.is_available) and (not is_out_of_stock):
                    invalid_items.append(
                        {
                            'variant_id': variant_id,
                            'product_id': variant.product_id,
                            'product_name': variant.product.name,
                            'reason': 'out_of_stock',
                            'message': f'{variant.product.name} is out of stock',
                            'available_stock': 0,
                            'requested_quantity': requested_quantity,
                        }
                    )
                    invalid_variant_ids.add(variant_id)
                    continue

                if is_out_of_stock:
                    if variant.product.allow_preorder or variant_id in preorder_variant_ids:
                        variant_fulfillment_plan[variant_id] = {
                            'immediate_quantity': 0,
                            'preorder_quantity': requested_quantity,
                        }
                        continue

                    invalid_items.append(
                        {
                            'variant_id': variant_id,
                            'product_id': variant.product_id,
                            'product_name': variant.product.name,
                            'reason': 'out_of_stock',
                            'message': f'{variant.product.name} is out of stock',
                            'available_stock': 0,
                            'requested_quantity': requested_quantity,
                        }
                    )
                    invalid_variant_ids.add(variant_id)
                    continue

                if requested_quantity > variant.stock_quantity and not variant.product.allow_preorder and variant_id not in preorder_variant_ids:
                    invalid_items.append(
                        {
                            'variant_id': variant_id,
                            'product_id': variant.product_id,
                            'product_name': variant.product.name,
                            'reason': 'insufficient_stock',
                            'message': f'Only {variant.stock_quantity} item(s) left for {variant.product.name}',
                            'available_stock': variant.stock_quantity,
                            'requested_quantity': requested_quantity,
                        }
                    )
                    invalid_variant_ids.add(variant_id)
                    continue

                immediate_quantity = min(requested_quantity, variant.stock_quantity)
                preorder_quantity = max(requested_quantity - immediate_quantity, 0)
                variant_fulfillment_plan[variant_id] = {
                    'immediate_quantity': immediate_quantity,
                    'preorder_quantity': preorder_quantity,
                }

            valid_cart_items = [
                item
                for item in valid_cart_items
                if not item.variant_id or item.variant_id not in invalid_variant_ids
            ]

            if not valid_cart_items:
                return Response(
                    {
                        'error': 'No available selected items to checkout',
                        'invalid_items': invalid_items,
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Calculate pricing
            subtotal = sum(item.line_total for item in valid_cart_items)
            # Deliberately zero, not a placeholder: fulfillment is via third-party
            # couriers booked by an admin after payment, and the customer settles
            # the delivery fee directly with the rider on arrival. Nothing for
            # shipping is ever charged through us, so this must not be folded
            # into `total`. The column is kept (rather than dropped) so historical
            # orders stay accurate if a shipping charge is introduced later.
            shipping_cost = Decimal('0.00')

            # Recompute the discount here rather than trusting anything the
            # client sent — a client-supplied amount would let anyone post
            # themselves a free order. The row lock makes the usage-limit
            # check safe against concurrent redemptions.
            coupon = None
            discount_amount = Decimal('0.00')
            coupon_code_input = serializer.validated_data.get('coupon_code', '')
            if coupon_code_input:
                try:
                    coupon, discount_amount = resolve_coupon(
                        coupon_code_input,
                        subtotal,
                        request.user,
                        lock=True,
                    )
                except CouponError as exc:
                    return Response(
                        {'error': str(exc), 'field': 'coupon_code'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            elif serializer.validated_data.get('apply_best_coupon', True):
                # No code typed: honour the best advertised coupon on the
                # customer's behalf, so the price shown on product cards is
                # the price actually charged. Silent by design — an
                # ineligible coupon simply is not applied.
                coupon, discount_amount = best_auto_coupon(
                    subtotal,
                    request.user,
                    lock=True,
                )

            total = subtotal - discount_amount + shipping_cost

            # Create the order with PSGC address snapshot
            order = Order.objects.create(
                user=request.user,
                status='confirmed',
                subtotal=subtotal,
                shipping_cost=shipping_cost,
                coupon_code=coupon.code if coupon else '',
                discount_amount=discount_amount,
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
                shipping_latitude=address.latitude,
                shipping_longitude=address.longitude,
                # Optional fields
                customer_notes=serializer.validated_data.get('customer_notes', ''),
                payment_method=serializer.validated_data.get('payment_method', ''),
            )
            
            # Create order items from valid cart items
            preorder_order_items = []
            variant_remaining_immediate = {
                variant_id: plan['immediate_quantity']
                for variant_id, plan in variant_fulfillment_plan.items()
            }

            for cart_item in valid_cart_items:
                resolved_variant = (
                    locked_variants.get(cart_item.variant_id)
                    if cart_item.variant_id
                    else None
                )

                variant_info = ''
                if resolved_variant:
                    attrs = resolved_variant.attributes or {}
                    parts = [f"{k}: {v}" for k, v in attrs.items() if v]
                    variant_info = ', '.join(parts)

                # If cart item is explicitly marked as pre-order, create entire item as pre-order
                if cart_item.is_preorder:
                    preorder_message = (
                        cart_item.product.preorder_message
                        or 'This item will ship once it is back in stock.'
                    )
                    preorder_item = OrderItem.objects.create(
                        order=order,
                        product=cart_item.product,
                        variant=resolved_variant,
                        product_name=cart_item.product.name,
                        product_image=cart_item.product.image_url or '',
                        variant_info=variant_info,
                        sku=resolved_variant.sku if resolved_variant else '',
                        quantity=cart_item.quantity,
                        unit_price=cart_item.unit_price,
                        is_personalized=cart_item.is_personalized,
                        design_name=cart_item.design_name,
                        design_preview_url=cart_item.design_preview_url,
                        design_payload=cart_item.design_payload,
                        is_preorder=True,
                        preorder_message=preorder_message,
                    )
                    preorder_order_items.append(preorder_item)
                else:
                    # Normal stock-based fulfillment logic
                    immediate_quantity = cart_item.quantity
                    preorder_quantity = 0
                    preorder_message = ''

                    if resolved_variant:
                        remaining_immediate = variant_remaining_immediate.get(
                            resolved_variant.id,
                            0,
                        )
                        immediate_quantity = min(cart_item.quantity, remaining_immediate)
                        preorder_quantity = max(cart_item.quantity - immediate_quantity, 0)
                        variant_remaining_immediate[resolved_variant.id] = max(
                            remaining_immediate - immediate_quantity,
                            0,
                        )
                        if preorder_quantity > 0:
                            preorder_message = (
                                cart_item.product.preorder_message
                                or 'This item will ship once it is back in stock.'
                            )

                    if immediate_quantity > 0:
                        OrderItem.objects.create(
                            order=order,
                            product=cart_item.product,
                            variant=resolved_variant,
                            product_name=cart_item.product.name,
                            product_image=cart_item.product.image_url or '',
                            variant_info=variant_info,
                            sku=resolved_variant.sku if resolved_variant else '',
                            quantity=immediate_quantity,
                            unit_price=cart_item.unit_price,
                            is_personalized=cart_item.is_personalized,
                            design_name=cart_item.design_name,
                            design_preview_url=cart_item.design_preview_url,
                            design_payload=cart_item.design_payload,
                            is_preorder=False,
                            preorder_message='',
                        )

                    if preorder_quantity > 0:
                        preorder_item = OrderItem.objects.create(
                            order=order,
                            product=cart_item.product,
                            variant=resolved_variant,
                            product_name=cart_item.product.name,
                            product_image=cart_item.product.image_url or '',
                            variant_info=variant_info,
                            sku=resolved_variant.sku if resolved_variant else '',
                            quantity=preorder_quantity,
                            unit_price=cart_item.unit_price,
                            is_personalized=cart_item.is_personalized,
                            design_name=cart_item.design_name,
                            design_preview_url=cart_item.design_preview_url,
                            design_payload=cart_item.design_payload,
                            is_preorder=True,
                            preorder_message=preorder_message,
                        )
                        preorder_order_items.append(preorder_item)

            # Assign FCFS queue positions for preorder lines.
            for preorder_item in preorder_order_items:
                preorder_item.preorder_queue_position = self._calculate_fcfs_queue_position(
                    preorder_item,
                )
                preorder_item.save(update_fields=['preorder_queue_position'])

            # Fire admin notifications for pre-order items.
            if preorder_order_items:
                from .models import notify_admins
                user_display = order.user.get_full_name().strip() or order.user.username if order.user else 'Guest'
                for preorder_item in preorder_order_items:
                    queue_pos = preorder_item.preorder_queue_position or '—'
                    notify_admins(
                        notification_type='preorder_new',
                        severity='info',
                        title='Pre-Order Placed',
                        message=(
                            f"{user_display} pre-ordered {preorder_item.product_name}"
                            + (f" × {preorder_item.quantity}" if preorder_item.quantity > 1 else "")
                            + f" — Queue #{queue_pos} (Order #{order.order_number})"
                        ),
                        target_type='Order',
                        target_id=str(order.id),
                    )

            # Deduct inventory after order item creation while locks are held.
            for variant_id, requested_quantity in variant_demands.items():
                if variant_id in invalid_variant_ids:
                    continue
                immediate_quantity = variant_fulfillment_plan.get(variant_id, {}).get(
                    'immediate_quantity',
                    requested_quantity,
                )
                if immediate_quantity <= 0:
                    continue
                ProductVariant.objects.filter(id=variant_id).update(
                    stock_quantity=F('stock_quantity') - immediate_quantity
                )
                ProductVariant.objects.filter(id=variant_id, stock_quantity__lte=0).update(
                    stock_quantity=0,
                    is_available=False,
                )
            
            # Record the redemption inside the same transaction as the order,
            # so a failed checkout can never burn a use of the coupon.
            if coupon is not None:
                Coupon.objects.filter(pk=coupon.pk).update(used_count=F('used_count') + 1)
                CouponRedemption.objects.create(
                    coupon=coupon,
                    user=request.user,
                    order=order,
                    discount_amount=discount_amount,
                )

            # Remove only purchased items; keep skipped items in cart.
            purchased_ids = [item.id for item in valid_cart_items]
            cart.items.filter(id__in=purchased_ids).delete()
        
        order_serializer = OrderSerializer(order)
        payload = order_serializer.data
        if invalid_items:
            payload['skipped_items'] = invalid_items
        if preorder_order_items:
            payload['preorder_confirmation'] = self._build_preorder_confirmation(
                preorder_order_items,
            )

        # --- PayMongo Checkout Session ---
        if settings.PAYMONGO_SECRET_KEY:
            try:
                frontend_base = settings.FRONTEND_BASE_URL.rstrip('/')
                success_url = f'{frontend_base}/payment/success?session_id={{CHECKOUT_SESSION_ID}}'
                cancel_url = f'{frontend_base}/payment/cancelled?order_id={order.id}'

                pm_line_items = build_paymongo_line_items(order)

                session = create_checkout_session(
                    order=order,
                    line_items=pm_line_items,
                    success_url=success_url,
                    cancel_url=cancel_url,
                )

                order.payment_id = session['checkout_session_id']
                order.payment_method = 'paymongo'
                order.save(update_fields=['payment_id', 'payment_method', 'updated_at'])

                payload['checkout_url'] = session['checkout_url']
                payload['checkout_session_id'] = session['checkout_session_id']
            except Exception as exc:
                logger.error('PayMongo checkout session creation failed: %s', exc)
                payload['payment_error'] = 'Payment gateway temporarily unavailable. You can pay later from your orders.'

        return Response(payload, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='pay-now')
    def pay_now(self, request, pk=None):
        """Create a new PayMongo checkout session for unpaid orders."""
        try:
            order = Order.objects.get(id=pk, user=request.user)
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        payable_statuses = {'pending', 'confirmed'}
        if order.status not in payable_statuses:
            return Response(
                {
                    'error': f'Order cannot be paid in its current status ({order.status})',
                    'status': order.status,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not settings.PAYMONGO_SECRET_KEY:
            return Response(
                {'error': 'Payment gateway is not configured.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            frontend_base = settings.FRONTEND_BASE_URL.rstrip('/')
            success_url = f'{frontend_base}/payment/success?session_id={{CHECKOUT_SESSION_ID}}'
            cancel_url = f'{frontend_base}/payment/cancelled?order_id={order.id}'

            pm_line_items = build_paymongo_line_items(order)

            session = create_checkout_session(
                order=order,
                line_items=pm_line_items,
                success_url=success_url,
                cancel_url=cancel_url,
            )

            order.payment_id = session['checkout_session_id']
            order.payment_method = 'paymongo'
            order.save(update_fields=['payment_id', 'payment_method', 'updated_at'])

            return Response({
                'checkout_url': session['checkout_url'],
                'checkout_session_id': session['checkout_session_id'],
            })
        except Exception as exc:
            logger.error('PayMongo pay-now session creation failed: %s', exc)
            return Response(
                {'error': 'Payment gateway temporarily unavailable. Please try again later.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    @action(detail=True, methods=['post'], url_path='request-return')
    def request_return(self, request, pk=None):
        """Allow customers to request a return/refund for delivered orders."""
        try:
            order = Order.objects.get(id=pk, user=request.user)
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        if order.status != 'delivered':
            return Response(
                {
                    'error': f'Return requests are only allowed for delivered orders (current: {order.status})',
                    'status': order.status,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        reason = request.data.get('reason', '')
        reason_text = reason.strip() if isinstance(reason, str) else ''
        if reason_text:
            prefix = 'Return request reason:'
            existing_notes = order.customer_notes or ''
            order.customer_notes = f"{existing_notes}\n{prefix} {reason_text}".strip()

        # Current status model has no separate return-requested state.
        # Use refunded so the order moves under Return/Refund tab.
        order.status = 'refunded'
        order.save(update_fields=['status', 'customer_notes', 'updated_at'])

        serializer = OrderSerializer(order)
        return Response(serializer.data)

    @action(detail=True, methods=['post'], url_path='confirm-received')
    def confirm_received(self, request, pk=None):
        """Allow customers to confirm that a shipped order was received."""
        try:
            order = Order.objects.get(id=pk, user=request.user)
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        if order.status == 'delivered':
            serializer = OrderSerializer(order)
            return Response(serializer.data)

        if order.status != 'shipped':
            return Response(
                {
                    'error': f'Order cannot be confirmed as received in its current status ({order.status})',
                    'status': order.status,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            order = self._deliver_order(order, actor=request.user)
        except ValueError as exc:
            return Response(
                {
                    'error': str(exc),
                    'code': 'fulfillment_stock_error',
                },
                status=status.HTTP_409_CONFLICT,
            )

        serializer = OrderSerializer(order)
        return Response(serializer.data)
    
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
        
        try:
            order = self._deliver_order(order, actor=request.user)
        except ValueError as exc:
            return Response(
                {
                    'error': str(exc),
                    'code': 'fulfillment_stock_error',
                },
                status=status.HTTP_409_CONFLICT,
            )
        
        serializer = OrderSerializer(order)
        return Response(serializer.data)
    
    # NOTE: a customer-facing `update-status` action used to live here. It let
    # any authenticated user set an arbitrary status on their own order —
    # including `paid` and `delivered` — and its only guard was `settings.DEBUG`.
    # A debug flag is not an authorization control: with DEBUG left on (it
    # defaults to True), a customer could mark a ₱5,000 order paid for free.
    # Removed outright rather than re-gated; `admin/update-status` below is the
    # supported path, and `admin/book-delivery` handles shipping.

    @action(detail=True, methods=['post'], url_path='admin/update-status', permission_classes=[IsAdminUser])
    def admin_update_status(self, request, pk=None):
        """Admin endpoint to update order status and internal notes."""
        try:
            order = Order.objects.get(id=pk)
        except Order.DoesNotExist:
            return Response(
                {'error': 'Order not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        new_status = request.data.get('status')
        if not new_status:
            return Response(
                {'error': 'Status is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        valid_statuses = [choice[0] for choice in Order.STATUS_CHOICES]
        if new_status not in valid_statuses:
            return Response(
                {'error': f'Invalid status. Must be one of: {", ".join(valid_statuses)}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        admin_notes = request.data.get('admin_notes')

        if new_status == 'delivered':
            try:
                order = self._deliver_order(order, actor=request.user)
            except ValueError:
                # Inventory check failed — admin override: mark delivered without deducting stock
                order.status = 'delivered'
                if not order.delivered_at:
                    order.delivered_at = timezone.now()
                if isinstance(admin_notes, str):
                    order.admin_notes = admin_notes.strip()
                order._activity_user = request.user
                order.save()
                serializer = AdminOrderSerializer(order)
                return Response(serializer.data)

            if isinstance(admin_notes, str):
                order.admin_notes = admin_notes.strip()
                order._activity_user = request.user
                order.save(update_fields=['admin_notes', 'updated_at'])

            serializer = AdminOrderSerializer(order)
            return Response(serializer.data)

        order.status = new_status
        if new_status == 'paid' and not order.paid_at:
            order.paid_at = timezone.now()
        elif new_status == 'shipped' and not order.shipped_at:
            order.shipped_at = timezone.now()

        if isinstance(admin_notes, str):
            order.admin_notes = admin_notes.strip()
        order._activity_user = request.user
        order.save()

        serializer = AdminOrderSerializer(order)
        return Response(serializer.data)

    @action(
        detail=True,
        methods=['post'],
        url_path='admin/book-delivery',
        permission_classes=[IsAuthenticated, IsAdminUser],
    )
    def admin_book_delivery(self, request, pk=None):
        """Record a third-party courier booking and move the order to shipped.

        Fulfillment is outsourced: the admin books the courier in that
        courier's own system, then records the resulting tracking details
        here. Re-posting updates the existing booking rather than creating a
        second one, so correcting a mistyped tracking number is safe.
        """
        try:
            order = Order.objects.get(id=pk)
        except Order.DoesNotExist:
            return Response({'error': 'Order not found'}, status=status.HTTP_404_NOT_FOUND)

        # Booking a courier for an order that was never paid for, or that is
        # already closed out, is virtually always a mis-click on the admin's part.
        bookable_statuses = {'paid', 'processing', 'shipped'}
        if order.status not in bookable_statuses:
            return Response(
                {
                    'error': (
                        f'Delivery cannot be booked while the order is {order.status}. '
                        f'Expected one of: {", ".join(sorted(bookable_statuses))}.'
                    ),
                    'status': order.status,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing = getattr(order, 'delivery', None)
        serializer = DeliveryBookingSerializer(existing, data=request.data, partial=bool(existing))
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            delivery = serializer.save(order=order, booked_by=request.user)

            if order.status != 'shipped':
                order.status = 'shipped'
            if not order.shipped_at:
                order.shipped_at = timezone.now()
            order._activity_user = request.user
            order.save(update_fields=['status', 'shipped_at', 'updated_at'])

        log_activity(
            activity_type='order',
            action='updated' if existing else 'created',
            message=(
                f"Delivery for {order.order_number} booked with "
                f"{delivery.courier_display}"
                + (f" (tracking {delivery.tracking_number})" if delivery.tracking_number else '')
            ),
            user=request.user,
            status='success',
            target_type='Order',
            target_id=str(order.id),
        )

        return Response(AdminOrderSerializer(order).data)


class ActivityViewSet(viewsets.ReadOnlyModelViewSet):
    """
    ViewSet for viewing system activity logs.
    Admin only.
    """
    permission_classes = [IsAdminUser]
    serializer_class = ActivitySerializer
    queryset = Activity.objects.all()
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['message', 'target_id', 'user__username', 'user__email']
    ordering_fields = ['created_at', 'type', 'status']
    ordering = ['-created_at']
    
    def get_queryset(self):
        """Get activities, optionally filtered by type.

        `select_related('user')` because ActivitySerializer.get_user_name reads
        the actor's name on every row.
        """
        queryset = Activity.objects.select_related('user')
        
        # Filter by type if provided
        activity_type = self.request.query_params.get('type')
        if activity_type:
            queryset = queryset.filter(type=activity_type)
        
        # Filter by status if provided
        status_param = self.request.query_params.get('status')
        if status_param:
            queryset = queryset.filter(status=status_param)
        
        return queryset
    
    @action(detail=False, methods=['get'], url_path='recent')
    def recent(self, request):
        """Get recent activities (last 50)"""
        limit = request.query_params.get('limit', 50)
        try:
            limit = int(limit)
        except (ValueError, TypeError):
            limit = 50
        activities = Activity.objects.all()[:limit]
        serializer = self.get_serializer(activities, many=True)
        return Response(serializer.data)


class AdminNotificationViewSet(viewsets.GenericViewSet):
    """
    ViewSet for admin notifications (bell icon dropdown).

    Notifications are fanned out per staff user at creation time
    (orders.models.notify_admins / NOTIFICATION_ROUTING), so every query here
    is scoped to the requesting user's own AdminNotificationRecipient rows —
    read state is per user, and a user only ever sees notifications routed
    to their role.
    """
    permission_classes = [IsAdminUser]
    serializer_class = AdminNotificationSerializer

    def get_queryset(self):
        # One recipient row per (notification, user), so this join yields at
        # most one row per notification for the requesting user.
        return (
            AdminNotification.objects
            .filter(recipients__user=self.request.user)
            .annotate(user_is_read=F('recipients__is_read'))
        )

    def _unread_count(self):
        return AdminNotificationRecipient.objects.filter(
            user=self.request.user, is_read=False,
        ).count()

    def list(self, request):
        """List the requesting admin's notifications (most recent first) with unread count."""
        queryset = self.get_queryset()

        # Optional filters
        notification_type = request.query_params.get('type')
        if notification_type:
            queryset = queryset.filter(notification_type=notification_type)

        is_read = request.query_params.get('is_read')
        if is_read is not None:
            queryset = queryset.filter(user_is_read=is_read.lower() == 'true')

        limit = min(int(request.query_params.get('limit', 50)), 200)
        notifications = queryset[:limit]
        serializer = self.get_serializer(notifications, many=True)

        return Response({
            'results': serializer.data,
            'unread_count': self._unread_count(),
        })

    @action(detail=True, methods=['post'], url_path='mark-read')
    def mark_read(self, request, pk=None):
        """Mark a single notification as read for the requesting user."""
        try:
            recipient = AdminNotificationRecipient.objects.select_related('notification').get(
                notification_id=pk, user=request.user,
            )
        except AdminNotificationRecipient.DoesNotExist:
            return Response({'error': 'Not found'}, status=status.HTTP_404_NOT_FOUND)

        if not recipient.is_read:
            recipient.is_read = True
            recipient.read_at = timezone.now()
            recipient.save(update_fields=['is_read', 'read_at'])

        notification = recipient.notification
        notification.user_is_read = True
        serializer = self.get_serializer(notification)
        return Response(serializer.data)

    @action(detail=False, methods=['post'], url_path='mark-all-read')
    def mark_all_read(self, request):
        """Mark all of the requesting user's unread notifications as read."""
        updated = AdminNotificationRecipient.objects.filter(
            user=request.user, is_read=False,
        ).update(is_read=True, read_at=timezone.now())
        return Response({'updated': updated})

    @action(detail=False, methods=['get'], url_path='unread-count')
    def unread_count(self, request):
        """Quick endpoint to get just the requesting user's unread count."""
        return Response({'unread_count': self._unread_count()})


# ============ PayMongo Webhook & Verification ============

@api_view(['POST'])
@perm_classes([AllowAny])
def paymongo_webhook(request):
    """
    Receive payment confirmation webhooks from PayMongo.
    PayMongo sends a POST with event data when a checkout session is paid.
    """
    raw_body = request.body.decode('utf-8')
    signature_header = request.META.get('HTTP_PAYMONGO_SIGNATURE', '')

    # Fail closed. This endpoint is unauthenticated by necessity (PayMongo has
    # no credentials of ours) and it can mark an order paid, so the signature
    # is the only thing separating a real payment from a forged one.
    if not settings.PAYMONGO_WEBHOOK_SECRET:
        # 503 rather than 401 on purpose: this is our misconfiguration, not a
        # bad caller, and PayMongo retries 5xx — so genuine payment events are
        # recovered once the secret is set instead of being lost.
        logger.error(
            'PayMongo webhook rejected: PAYMONGO_WEBHOOK_SECRET is not set. '
            'Payments cannot be confirmed until it is configured.'
        )
        return Response(
            {'error': 'Webhook verification is not configured.'},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    if not verify_webhook_signature(raw_body, signature_header):
        logger.warning('PayMongo webhook signature verification failed.')
        return Response({'error': 'Invalid signature'}, status=status.HTTP_401_UNAUTHORIZED)

    try:
        payload = json.loads(raw_body)
    except json.JSONDecodeError:
        return Response({'error': 'Invalid JSON'}, status=status.HTTP_400_BAD_REQUEST)

    event_type = payload.get('data', {}).get('attributes', {}).get('type', '')
    event_data = payload.get('data', {}).get('attributes', {}).get('data', {})

    if event_type == 'checkout_session.payment.paid':
        session_attributes = event_data.get('attributes', {})
        metadata = session_attributes.get('metadata', {})
        order_id = metadata.get('order_id')
        payment_intent_id = session_attributes.get('payment_intent', {}).get('id', '')
        checkout_session_id = event_data.get('id', '')
        pm_method = session_attributes.get('payment_method_used', '')

        if not order_id:
            logger.warning('PayMongo webhook: no order_id in metadata. Session: %s', checkout_session_id)
            return Response({'status': 'ignored'})

        try:
            with transaction.atomic():
                order = Order.objects.select_for_update().get(id=order_id)

                if order.status in ('paid', 'processing', 'shipped', 'delivered'):
                    logger.info('Order %s already paid; ignoring duplicate webhook.', order.order_number)
                    return Response({'status': 'already_paid'})

                order.status = 'paid'
                order.paid_at = timezone.now()
                order.payment_method = f'paymongo_{pm_method}' if pm_method else 'paymongo'
                order.payment_id = payment_intent_id or checkout_session_id
                order.save(update_fields=['status', 'paid_at', 'payment_method', 'payment_id', 'updated_at'])

                logger.info('Order %s marked as paid via PayMongo webhook.', order.order_number)

        except Order.DoesNotExist:
            logger.error('PayMongo webhook: Order %s not found.', order_id)
            return Response({'error': 'Order not found'}, status=status.HTTP_404_NOT_FOUND)

    return Response({'status': 'received'})


@api_view(['GET'])
@perm_classes([IsAuthenticated])
def verify_paymongo_payment(request):
    """
    Frontend calls this after being redirected from PayMongo success URL.
    Verifies the checkout session status and returns the order info.
    """
    session_id = request.query_params.get('session_id', '').strip()
    if not session_id:
        return Response({'error': 'session_id is required'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        order = Order.objects.get(payment_id=session_id, user=request.user)
    except Order.DoesNotExist:
        # Try to look up by retrieving from PayMongo
        try:
            session_data = retrieve_checkout_session(session_id)
            metadata = session_data.get('data', {}).get('attributes', {}).get('metadata', {})
            order_id = metadata.get('order_id')
            if order_id:
                order = Order.objects.get(id=order_id, user=request.user)
            else:
                return Response({'error': 'Order not found'}, status=status.HTTP_404_NOT_FOUND)
        except Exception:
            return Response({'error': 'Order not found'}, status=status.HTTP_404_NOT_FOUND)

    # If webhook hasn't fired yet, check PayMongo directly and update
    if order.status in ('pending', 'confirmed') and settings.PAYMONGO_SECRET_KEY:
        try:
            session_data = retrieve_checkout_session(session_id)
            pm_status = session_data.get('data', {}).get('attributes', {}).get('status', '')
            if pm_status == 'paid':
                pm_method = session_data.get('data', {}).get('attributes', {}).get('payment_method_used', '')
                payment_intent = session_data.get('data', {}).get('attributes', {}).get('payment_intent', {})
                pi_id = payment_intent.get('id', '') if isinstance(payment_intent, dict) else ''

                order.status = 'paid'
                order.paid_at = timezone.now()
                order.payment_method = f'paymongo_{pm_method}' if pm_method else 'paymongo'
                order.payment_id = pi_id or session_id
                order.save(update_fields=['status', 'paid_at', 'payment_method', 'payment_id', 'updated_at'])
        except Exception as exc:
            logger.warning('Failed to verify PayMongo session %s: %s', session_id, exc)

    serializer = OrderSerializer(order)
    return Response(serializer.data)


class CouponViewSet(viewsets.ModelViewSet):
    """Admin CRUD for coupons, plus a customer-facing preview action."""

    queryset = Coupon.objects.all()
    serializer_class = CouponSerializer
    pagination_class = None

    # Customer-facing actions; everything else on this viewset is admin CRUD.
    CUSTOMER_ACTIONS = {'preview', 'auto', 'available'}

    def get_permissions(self):
        if self.action in self.CUSTOMER_ACTIONS:
            permission_classes = [IsAuthenticated]
        else:
            permission_classes = [IsAuthenticated, IsAdminUser]
        return [permission() for permission in permission_classes]

    def get_throttles(self):
        """Cap coupon lookups per account.

        `preview` reports whether a code is real and what it is worth, which
        makes it an enumeration oracle for short, guessable codes. Admin CRUD
        on this viewset keeps the default rates.
        """
        if self.action in self.CUSTOMER_ACTIONS:
            return [CouponRateThrottle()]
        return super().get_throttles()

    def _cart_subtotal(self, request):
        """Subtotal of the caller's selected cart items, or None when empty."""
        try:
            cart = Cart.objects.get(user=request.user)
        except Cart.DoesNotExist:
            return None

        cart_items = cart.items.all()
        raw_item_ids = request.data.get('cart_item_ids') if request.data else None
        if isinstance(raw_item_ids, list) and raw_item_ids:
            try:
                item_ids = [int(value) for value in raw_item_ids]
            except (TypeError, ValueError):
                return None
            cart_items = cart_items.filter(id__in=item_ids)

        subtotal = sum(
            (item.line_total for item in cart_items.select_related('product', 'variant')),
            Decimal('0.00'),
        )
        return subtotal if subtotal > 0 else None

    @action(detail=False, methods=['post'], url_path='auto', permission_classes=[IsAuthenticated])
    def auto(self, request):
        """The coupon that will be applied automatically for this cart.

        Lets the cart and checkout show the discount before the order is
        placed, using the same resolver checkout uses, so the preview and the
        charge cannot disagree.
        """
        subtotal = self._cart_subtotal(request)
        if subtotal is None:
            return Response({'coupon': None})

        coupon, discount = best_auto_coupon(subtotal, request.user)
        if coupon is None:
            return Response({'coupon': None})

        return Response(
            {
                'coupon': {
                    'code': coupon.code,
                    'description': coupon.description,
                    'discount_type': coupon.discount_type,
                    'value': coupon.value,
                    'subtotal': subtotal,
                    'discount_amount': discount,
                    'new_total': subtotal - discount,
                    'auto_applied': True,
                }
            }
        )

    @action(detail=False, methods=['post'], url_path='available', permission_classes=[IsAuthenticated])
    def available(self, request):
        """Vouchers the customer can pick from for this cart.

        Ineligible ones are returned too, with the reason, so the picker can
        show them greyed out ("Spend PHP 500 more") rather than hiding them —
        a voucher the shopper can nearly reach is worth surfacing.
        """
        subtotal = self._cart_subtotal(request)
        if subtotal is None:
            return Response({'vouchers': [], 'subtotal': '0.00'})

        best_coupon, _ = best_auto_coupon(subtotal, request.user)

        vouchers = []
        for coupon in advertisable_coupons():
            reason = coupon.availability_error(subtotal, user=request.user)
            discount = Decimal('0.00') if reason else coupon.discount_for(subtotal)
            vouchers.append(
                {
                    'code': coupon.code,
                    'description': coupon.description,
                    'discount_type': coupon.discount_type,
                    'value': coupon.value,
                    'min_order_amount': coupon.min_order_amount,
                    'discount_amount': discount,
                    'eligible': reason is None,
                    'reason': reason or '',
                    'is_best': best_coupon is not None and coupon.pk == best_coupon.pk,
                }
            )

        # Usable first, biggest saving first within that.
        vouchers.sort(key=lambda item: (not item['eligible'], -item['discount_amount']))
        return Response({'vouchers': vouchers, 'subtotal': subtotal})

    @action(detail=False, methods=['post'], url_path='preview', permission_classes=[IsAuthenticated])
    def preview(self, request):
        """Check a code against the caller's own cart and report the discount.

        The subtotal is read from the cart server-side rather than accepted
        from the request, so this preview always matches what checkout will
        actually charge.
        """
        code = request.data.get('code', '')
        if not str(code).strip():
            return Response(
                {'error': 'Enter a coupon code.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            cart = Cart.objects.get(user=request.user)
        except Cart.DoesNotExist:
            return Response(
                {'error': 'Your cart is empty.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cart_items = cart.items.all()
        raw_item_ids = request.data.get('cart_item_ids')
        if isinstance(raw_item_ids, list) and raw_item_ids:
            try:
                item_ids = [int(value) for value in raw_item_ids]
            except (TypeError, ValueError):
                return Response(
                    {'error': 'cart_item_ids must be integers.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            cart_items = cart_items.filter(id__in=item_ids)

        subtotal = sum(
            (item.line_total for item in cart_items.select_related('product', 'variant')),
            Decimal('0.00'),
        )
        if subtotal <= 0:
            return Response(
                {'error': 'Your cart is empty.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            coupon, discount = resolve_coupon(code, subtotal, request.user)
        except CouponError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                'code': coupon.code,
                'description': coupon.description,
                'discount_type': coupon.discount_type,
                'value': coupon.value,
                'subtotal': subtotal,
                'discount_amount': discount,
                'new_total': subtotal - discount,
            }
        )

    def perform_create(self, serializer):
        coupon = serializer.save()
        log_activity(
            activity_type='system',
            action='created',
            message=f'Coupon "{coupon.code}" created',
            user=self.request.user,
            status='success',
            target_type='Coupon',
            target_id=str(coupon.id),
        )

    def perform_update(self, serializer):
        coupon = serializer.save()
        log_activity(
            activity_type='system',
            action='updated',
            message=f'Coupon "{coupon.code}" updated',
            user=self.request.user,
            status='info',
            target_type='Coupon',
            target_id=str(coupon.id),
        )

    def perform_destroy(self, instance):
        code = instance.code
        coupon_id = instance.id
        instance.delete()
        log_activity(
            activity_type='system',
            action='deleted',
            message=f'Coupon "{code}" deleted',
            user=self.request.user,
            status='warning',
            target_type='Coupon',
            target_id=str(coupon_id),
        )
