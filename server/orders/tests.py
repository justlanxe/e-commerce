from decimal import Decimal

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from ecommerce.serializers import UserAddressCreateUpdateSerializer
from orders.models import Cart, CartItem, Order, OrderItem
from products.models import Category, Product, ProductVariant, Warehouse, WarehouseInventory, WarehouseInventoryMovement
from users.models import UserAddress


class CustomerFlowOrderTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="customer",
            email="customer@example.com",
            password="password123",
        )
        self.client.force_authenticate(user=self.user)

        self.category = Category.objects.create(name=f"Mugs-{self._testMethodName}")
        self.product = Product.objects.create(
            name="Ceramic Mug",
            description="Test mug",
            base_price=Decimal("199.00"),
            category=self.category,
            minimum_quantity=1,
        )

        self.variant_red = ProductVariant.objects.create(
            product=self.product,
            sku="MUG-RED",
            attributes={"Color": "Red", "Size": "12oz"},
            stock_quantity=8,
            is_available=True,
        )
        self.variant_blue = ProductVariant.objects.create(
            product=self.product,
            sku="MUG-BLUE",
            attributes={"Color": "Blue", "Size": "12oz"},
            stock_quantity=6,
            is_available=True,
        )

        self.address = UserAddress.objects.create(
            user=self.user,
            label="home",
            recipient_name="Sample User",
            phone="+639123456789",
            street_address="Blk 1 Lot 1",
            barangay="Barangay 1",
            city="Quezon City",
            province="Metro Manila",
            region="National Capital Region",
            postal_code="1101",
            country="Philippines",
            region_code="130000000",
            city_code="137404000",
            barangay_code="137404001",
        )

        self.cart = Cart.objects.create(user=self.user)

    def _create_order(self, status: str = "pending") -> Order:
        return Order.objects.create(
            user=self.user,
            status=status,
            subtotal=Decimal("199.00"),
            shipping_cost=Decimal("0.00"),
            total=Decimal("199.00"),
            shipping_address=self.address,
            shipping_recipient_name=self.address.recipient_name,
            shipping_phone=self.address.phone,
            shipping_street_address=self.address.street_address,
            shipping_barangay=self.address.barangay,
            shipping_city=self.address.city,
            shipping_province=self.address.province,
            shipping_region=self.address.region,
            shipping_postal_code=self.address.postal_code,
            shipping_country=self.address.country,
            payment_method="gcash",
        )

    def _create_inventory(self, *, sku: str, quantity: int, unit_cost: Decimal, flow_position: int = 0):
        warehouse = Warehouse.objects.create(
            name=f"Warehouse-{self._testMethodName}-{flow_position}",
            warehouse_type="kst",
            address="123 Warehouse St",
            city="Quezon City",
            state="NCR",
            capacity=1000,
            flow_position=flow_position,
        )
        return WarehouseInventory.objects.create(
            warehouse=warehouse,
            product=self.product,
            product_name=self.product.name,
            sku=sku,
            quantity=quantity,
            reserved_quantity=0,
            reorder_point=1,
            max_stock=5000,
            unit_cost=unit_cost,
            status="in-stock",
            category=self.category.name,
        )

    def test_create_order_only_processes_selected_cart_items(self):
        red_item = CartItem.objects.create(
            cart=self.cart,
            product=self.product,
            variant=self.variant_red,
            quantity=2,
        )
        blue_item = CartItem.objects.create(
            cart=self.cart,
            product=self.product,
            variant=self.variant_blue,
            quantity=3,
        )

        response = self.client.post(
            "/api/orders/",
            {
                "address_id": self.address.id,
                "payment_method": "gcash",
                "cart_item_ids": [red_item.id],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        order_item_ids = list(
            OrderItem.objects.filter(order_id=response.data["id"]).values_list(
                "variant_id",
                flat=True,
            ),
        )
        self.assertEqual(order_item_ids, [self.variant_red.id])

        self.variant_red.refresh_from_db()
        self.variant_blue.refresh_from_db()
        self.assertEqual(self.variant_red.stock_quantity, 6)
        self.assertEqual(self.variant_blue.stock_quantity, 6)

        remaining_ids = set(self.cart.items.values_list("id", flat=True))
        self.assertNotIn(red_item.id, remaining_ids)
        self.assertIn(blue_item.id, remaining_ids)

    def test_create_order_skips_unavailable_items_but_continues(self):
        unavailable_variant = ProductVariant.objects.create(
            product=self.product,
            sku="MUG-GREEN",
            attributes={"Color": "Green", "Size": "12oz"},
            stock_quantity=0,
            is_available=False,
        )

        valid_item = CartItem.objects.create(
            cart=self.cart,
            product=self.product,
            variant=self.variant_blue,
            quantity=2,
        )
        invalid_item = CartItem.objects.create(
            cart=self.cart,
            product=self.product,
            variant=unavailable_variant,
            quantity=1,
        )

        response = self.client.post(
            "/api/orders/",
            {
                "address_id": self.address.id,
                "payment_method": "gcash",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("skipped_items", response.data)
        self.assertEqual(len(response.data["skipped_items"]), 1)
        self.assertEqual(response.data["skipped_items"][0]["reason"], "out_of_stock")
        self.assertEqual(response.data["skipped_items"][0]["variant_id"], unavailable_variant.id)

        order_variants = list(
            OrderItem.objects.filter(order_id=response.data["id"]).values_list(
                "variant_id",
                flat=True,
            ),
        )
        self.assertEqual(order_variants, [self.variant_blue.id])

        remaining_ids = set(self.cart.items.values_list("id", flat=True))
        self.assertIn(invalid_item.id, remaining_ids)
        self.assertNotIn(valid_item.id, remaining_ids)

    def test_create_order_splits_in_stock_and_preorder_lines(self):
        self.product.allow_preorder = True
        self.product.preorder_message = "Ships in 7-10 business days"
        self.product.save(update_fields=["allow_preorder", "preorder_message"])

        self.variant_red.stock_quantity = 1
        self.variant_red.is_available = True
        self.variant_red.save(update_fields=["stock_quantity", "is_available"])

        CartItem.objects.create(
            cart=self.cart,
            product=self.product,
            variant=self.variant_red,
            quantity=3,
        )

        response = self.client.post(
            "/api/orders/",
            {
                "address_id": self.address.id,
                "payment_method": "gcash",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("preorder_confirmation", response.data)
        self.assertTrue(response.data.get("has_preorder_items"))
        self.assertEqual(response.data.get("preorder_items_count"), 2)
        self.assertEqual(response.data.get("in_stock_items_count"), 1)

        order = Order.objects.get(id=response.data["id"])
        order_items = list(OrderItem.objects.filter(order=order).order_by("id"))
        self.assertEqual(len(order_items), 2)

        in_stock_item = next(item for item in order_items if not item.is_preorder)
        preorder_item = next(item for item in order_items if item.is_preorder)

        self.assertEqual(in_stock_item.quantity, 1)
        self.assertEqual(preorder_item.quantity, 2)
        self.assertEqual(preorder_item.preorder_queue_position, 1)
        self.assertIn("Ships", preorder_item.preorder_message)

        self.variant_red.refresh_from_db()
        self.assertEqual(self.variant_red.stock_quantity, 0)

    def test_preorder_queue_position_is_fcfs_by_created_order(self):
        self.product.allow_preorder = True
        self.product.preorder_message = "Backorder accepted"
        self.product.save(update_fields=["allow_preorder", "preorder_message"])

        self.variant_red.stock_quantity = 0
        self.variant_red.is_available = False
        self.variant_red.save(update_fields=["stock_quantity", "is_available"])

        CartItem.objects.create(
            cart=self.cart,
            product=self.product,
            variant=self.variant_red,
            quantity=2,
        )

        first_response = self.client.post(
            "/api/orders/",
            {
                "address_id": self.address.id,
                "payment_method": "gcash",
            },
            format="json",
        )
        self.assertEqual(first_response.status_code, status.HTTP_201_CREATED)

        CartItem.objects.create(
            cart=self.cart,
            product=self.product,
            variant=self.variant_red,
            quantity=1,
        )

        second_response = self.client.post(
            "/api/orders/",
            {
                "address_id": self.address.id,
                "payment_method": "gcash",
            },
            format="json",
        )
        self.assertEqual(second_response.status_code, status.HTTP_201_CREATED)

        first_order = Order.objects.get(id=first_response.data["id"])
        second_order = Order.objects.get(id=second_response.data["id"])

        first_preorder = OrderItem.objects.get(order=first_order, is_preorder=True)
        second_preorder = OrderItem.objects.get(order=second_order, is_preorder=True)

        self.assertEqual(first_preorder.preorder_queue_position, 1)
        self.assertEqual(second_preorder.preorder_queue_position, 3)

    def test_pay_now_updates_pending_order_to_paid(self):
        order = self._create_order(status="pending")

        response = self.client.post(
            f"/api/orders/{order.id}/pay-now/",
            {"payment_method": "gcash", "payment_id": "TXN-123"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.status, "paid")
        self.assertIsNotNone(order.paid_at)
        self.assertEqual(order.payment_id, "TXN-123")

    def test_pay_now_rejects_non_payable_status(self):
        order = self._create_order(status="shipped")

        response = self.client.post(
            f"/api/orders/{order.id}/pay-now/",
            {"payment_method": "gcash"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", response.data)

    def test_request_return_updates_delivered_order_to_refunded(self):
        order = self._create_order(status="delivered")

        response = self.client.post(
            f"/api/orders/{order.id}/request-return/",
            {"reason": "Wrong size delivered"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.status, "refunded")
        self.assertIn("Return request reason:", order.customer_notes)

    def test_request_return_rejects_non_delivered_status(self):
        order = self._create_order(status="processing")

        response = self.client.post(
            f"/api/orders/{order.id}/request-return/",
            {"reason": "Changed mind"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", response.data)

    def test_confirm_received_updates_shipped_order_to_delivered(self):
        order = self._create_order(status="shipped")

        response = self.client.post(
            f"/api/orders/{order.id}/confirm-received/",
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        order.refresh_from_db()
        self.assertEqual(order.status, "delivered")
        self.assertIsNotNone(order.delivered_at)

    def test_confirm_received_rejects_non_shipped_status(self):
        order = self._create_order(status="processing")

        response = self.client.post(
            f"/api/orders/{order.id}/confirm-received/",
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", response.data)

    def test_confirm_received_issues_inventory_and_locks_cogs_snapshots(self):
        order = self._create_order(status="shipped")
        order_item = OrderItem.objects.create(
            order=order,
            product=self.product,
            variant=self.variant_red,
            product_name=self.product.name,
            sku=self.variant_red.sku,
            unit_price=Decimal("199.00"),
            quantity=3,
        )

        self._create_inventory(sku=self.variant_red.sku, quantity=2, unit_cost=Decimal("20.00"), flow_position=0)
        trailing_inventory = self._create_inventory(
            sku=self.variant_red.sku,
            quantity=10,
            unit_cost=Decimal("30.00"),
            flow_position=1,
        )

        response = self.client.post(
            f"/api/orders/{order.id}/confirm-received/",
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        order.refresh_from_db()
        order_item.refresh_from_db()
        trailing_inventory.refresh_from_db()

        self.assertEqual(order.status, "delivered")
        self.assertIsNotNone(order_item.cogs_locked_at)
        self.assertEqual(order_item.cogs_total_snapshot, Decimal("70.00"))
        self.assertEqual(order_item.cogs_unit_snapshot, Decimal("23.33"))
        self.assertEqual(trailing_inventory.quantity, 9)

        movements = WarehouseInventoryMovement.objects.filter(
            movement_type="issue",
            reference_type="order_fulfillment",
            reference_id=str(order.id),
        )
        self.assertEqual(movements.count(), 2)

        # Idempotency: calling again should not issue additional stock.
        second_response = self.client.post(
            f"/api/orders/{order.id}/confirm-received/",
            format="json",
        )
        self.assertEqual(second_response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            WarehouseInventoryMovement.objects.filter(
                movement_type="issue",
                reference_type="order_fulfillment",
                reference_id=str(order.id),
            ).count(),
            2,
        )

    def test_confirm_received_returns_conflict_when_fulfillment_stock_is_insufficient(self):
        order = self._create_order(status="shipped")
        order_item = OrderItem.objects.create(
            order=order,
            product=self.product,
            variant=self.variant_red,
            product_name=self.product.name,
            sku=self.variant_red.sku,
            unit_price=Decimal("199.00"),
            quantity=5,
        )

        self._create_inventory(sku=self.variant_red.sku, quantity=2, unit_cost=Decimal("20.00"), flow_position=0)

        response = self.client.post(
            f"/api/orders/{order.id}/confirm-received/",
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data.get("code"), "fulfillment_stock_error")

        order.refresh_from_db()
        order_item.refresh_from_db()
        self.assertEqual(order.status, "shipped")
        self.assertIsNone(order_item.cogs_locked_at)
        self.assertIsNone(order_item.cogs_total_snapshot)


class UserAddressSerializerValidationTests(TestCase):
    def test_region_is_required_for_create(self):
        serializer = UserAddressCreateUpdateSerializer(
            data={
                "label": "home",
                "recipient_name": "Sample User",
                "phone": "+639123456789",
                "street_address": "Blk 1 Lot 1",
                "barangay": "Barangay 1",
                "city": "Quezon City",
                "province": "Metro Manila",
                "region": "",
                "postal_code": "1101",
                "country": "Philippines",
            }
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("region", serializer.errors)
