from decimal import Decimal
from unittest import mock

from django.contrib.auth.models import User
from django.test import TestCase, override_settings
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
            warehouse_role="fulfillment",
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
        # Queue positions count orders ahead in line, not units — the second
        # order is 2nd in the queue even though the first order holds 2 units.
        self.assertEqual(second_preorder.preorder_queue_position, 2)

    def test_pay_now_creates_checkout_session_for_pending_order(self):
        order = self._create_order(status="pending")

        session = {
            "checkout_session_id": "cs_test_123",
            "checkout_url": "https://checkout.paymongo.com/cs_test_123",
        }
        with override_settings(PAYMONGO_SECRET_KEY="sk_test_dummy"), mock.patch(
            "orders.views.create_checkout_session", return_value=session
        ) as mocked_session:
            response = self.client.post(
                f"/api/orders/{order.id}/pay-now/",
                {"payment_method": "gcash"},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["checkout_url"], session["checkout_url"])
        mocked_session.assert_called_once()
        order.refresh_from_db()
        # Payment confirmation happens via the PayMongo webhook, not here —
        # the order stays pending with the session id stored for verification.
        self.assertEqual(order.status, "pending")
        self.assertEqual(order.payment_id, "cs_test_123")
        self.assertEqual(order.payment_method, "paymongo")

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


class AdminNotificationRoutingTests(TestCase):
    """notify_admins fans out to exactly the roles routed for each type."""

    def setUp(self):
        from django.contrib.auth.models import Group

        self.super_admin = User.objects.create_user(
            username="root", email="root@example.com", password="x",
            is_staff=True, is_superuser=True,
        )
        self.admin = User.objects.create_user(
            username="admin", email="admin@example.com", password="x", is_staff=True,
        )
        self.wh_manager = User.objects.create_user(
            username="whm", email="whm@example.com", password="x", is_staff=True,
        )
        self.wh_manager.groups.add(Group.objects.create(name="warehouse-manager"))
        self.wh_staff = User.objects.create_user(
            username="whs", email="whs@example.com", password="x", is_staff=True,
        )
        self.wh_staff.groups.add(Group.objects.create(name="warehouse-staff"))
        self.designer = User.objects.create_user(
            username="gd", email="gd@example.com", password="x", is_staff=True,
        )
        self.designer.groups.add(Group.objects.create(name="graphic-designer"))
        self.customer = User.objects.create_user(
            username="cust", email="cust@example.com", password="x",
        )

    def _recipient_usernames(self, notification):
        return set(
            notification.recipients.values_list("user__username", flat=True)
        )

    def test_order_new_goes_to_ops_roles_only(self):
        from orders.models import notify_admins

        notification = notify_admins(
            "order_new", "New Order Received", "Order #1 placed",
        )
        self.assertEqual(
            self._recipient_usernames(notification),
            {"root", "admin", "whm", "whs"},
        )

    def test_new_user_goes_to_super_admin_only(self):
        from orders.models import notify_admins

        notification = notify_admins("new_user", "New User", "someone signed up")
        self.assertEqual(self._recipient_usernames(notification), {"root"})

    def test_order_refunded_excludes_warehouse_roles(self):
        from orders.models import notify_admins

        notification = notify_admins("order_refunded", "Order Refunded", "Order #1")
        self.assertEqual(self._recipient_usernames(notification), {"root", "admin"})

    def test_system_goes_to_all_admin_roles(self):
        from orders.models import notify_admins

        notification = notify_admins("system", "Maintenance", "heads up")
        self.assertEqual(
            self._recipient_usernames(notification),
            {"root", "admin", "whm", "whs", "gd"},
        )

    def test_customers_and_inactive_staff_never_receive(self):
        from orders.models import notify_admins

        self.admin.is_active = False
        self.admin.save(update_fields=["is_active"])
        notification = notify_admins("new_review", "New Review", "5 stars")
        self.assertEqual(self._recipient_usernames(notification), {"root"})

    def test_explicit_roles_override_routing(self):
        from orders.models import notify_admins

        notification = notify_admins(
            "system", "Designer ping", "new asset", roles={"graphic-designer"},
        )
        self.assertEqual(self._recipient_usernames(notification), {"gd"})


class AdminNotificationStockCoalescingTests(TestCase):
    """Repeated low/out-of-stock events for one product refresh a single alert."""

    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin", email="admin@example.com", password="x", is_staff=True,
        )

    def test_repeat_low_stock_updates_existing_unread_notification(self):
        from orders.models import AdminNotification, notify_admins

        first = notify_admins(
            "low_stock", "Low Stock Alert", "Mug has 5 left",
            severity="warning", target_type="Product", target_id="42",
        )
        second = notify_admins(
            "low_stock", "Low Stock Alert", "Mug has 3 left",
            severity="warning", target_type="Product", target_id="42",
        )

        self.assertEqual(first.pk, second.pk)
        self.assertEqual(AdminNotification.objects.filter(target_id="42").count(), 1)
        self.assertEqual(second.message, "Mug has 3 left")

    def test_low_to_out_of_stock_flips_type_in_place(self):
        from orders.models import AdminNotification, notify_admins

        first = notify_admins(
            "low_stock", "Low Stock Alert", "Mug has 2 left",
            severity="warning", target_type="Product", target_id="42",
        )
        second = notify_admins(
            "out_of_stock", "Out of Stock", "Mug is out of stock",
            severity="error", target_type="Product", target_id="42",
        )

        self.assertEqual(first.pk, second.pk)
        self.assertEqual(second.notification_type, "out_of_stock")
        self.assertEqual(second.severity, "error")

    def test_coalesce_remarks_unread_for_recipients_who_read_it(self):
        from orders.models import AdminNotificationRecipient, notify_admins

        first = notify_admins(
            "low_stock", "Low Stock Alert", "Mug has 5 left",
            target_type="Product", target_id="42",
        )
        other_admin = User.objects.create_user(
            username="admin2", email="admin2@example.com", password="x", is_staff=True,
        )
        AdminNotificationRecipient.objects.create(
            notification=first, user=other_admin, is_read=True,
        )

        notify_admins(
            "low_stock", "Low Stock Alert", "Mug has 1 left",
            target_type="Product", target_id="42",
        )
        self.assertFalse(
            AdminNotificationRecipient.objects.filter(
                notification=first, is_read=True,
            ).exists()
        )

    def test_fully_read_alert_gets_a_fresh_notification(self):
        from orders.models import AdminNotification, AdminNotificationRecipient, notify_admins

        first = notify_admins(
            "low_stock", "Low Stock Alert", "Mug has 5 left",
            target_type="Product", target_id="42",
        )
        AdminNotificationRecipient.objects.filter(notification=first).update(is_read=True)

        second = notify_admins(
            "low_stock", "Low Stock Alert", "Mug has 4 left",
            target_type="Product", target_id="42",
        )
        self.assertNotEqual(first.pk, second.pk)
        self.assertEqual(AdminNotification.objects.filter(target_id="42").count(), 2)

    def test_non_stock_types_are_never_coalesced(self):
        from orders.models import AdminNotification, notify_admins

        notify_admins("order_new", "New Order", "Order #1", target_type="Order", target_id="7")
        notify_admins("order_new", "New Order", "Order #7 again", target_type="Order", target_id="7")
        self.assertEqual(
            AdminNotification.objects.filter(notification_type="order_new").count(), 2,
        )


class AdminNotificationApiTests(TestCase):
    """Per-user scoping and read state on /api/admin-notifications/."""

    def setUp(self):
        from django.contrib.auth.models import Group

        self.client = APIClient()
        self.admin_a = User.objects.create_user(
            username="admin_a", email="a@example.com", password="x", is_staff=True,
        )
        self.admin_b = User.objects.create_user(
            username="admin_b", email="b@example.com", password="x", is_staff=True,
        )
        self.designer = User.objects.create_user(
            username="designer", email="d@example.com", password="x", is_staff=True,
        )
        self.designer.groups.add(Group.objects.create(name="graphic-designer"))

    def _notify(self, notification_type="order_new", title="New Order", message="Order #1"):
        from orders.models import notify_admins

        return notify_admins(notification_type, title, message)

    def test_requires_staff(self):
        customer = User.objects.create_user(
            username="cust", email="c@example.com", password="x",
        )
        self.client.force_authenticate(user=customer)
        response = self.client.get("/api/admin-notifications/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_list_only_shows_notifications_routed_to_my_role(self):
        self._notify("order_new")
        self._notify("system", "Maintenance", "heads up")

        self.client.force_authenticate(user=self.designer)
        response = self.client.get("/api/admin-notifications/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        types = [n["notification_type"] for n in response.data["results"]]
        self.assertEqual(types, ["system"])
        self.assertEqual(response.data["unread_count"], 1)

    def test_read_state_is_per_user(self):
        notification = self._notify("order_new")

        self.client.force_authenticate(user=self.admin_a)
        response = self.client.post(
            f"/api/admin-notifications/{notification.pk}/mark-read/",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["is_read"])

        # admin_a sees it read, admin_b still unread
        self.assertEqual(
            self.client.get("/api/admin-notifications/unread-count/").data["unread_count"], 0,
        )
        self.client.force_authenticate(user=self.admin_b)
        response = self.client.get("/api/admin-notifications/")
        self.assertEqual(response.data["unread_count"], 1)
        self.assertFalse(response.data["results"][0]["is_read"])

    def test_mark_all_read_only_affects_requesting_user(self):
        self._notify("order_new")
        self._notify("new_review", "New Review", "4 stars")

        self.client.force_authenticate(user=self.admin_a)
        response = self.client.post("/api/admin-notifications/mark-all-read/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["updated"], 2)

        self.client.force_authenticate(user=self.admin_b)
        self.assertEqual(
            self.client.get("/api/admin-notifications/unread-count/").data["unread_count"], 2,
        )

    def test_cannot_mark_read_a_notification_not_routed_to_me(self):
        notification = self._notify("order_new")
        self.client.force_authenticate(user=self.designer)
        response = self.client.post(
            f"/api/admin-notifications/{notification.pk}/mark-read/",
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_is_read_filter_uses_per_user_state(self):
        first = self._notify("order_new")
        self._notify("new_review", "New Review", "4 stars")

        self.client.force_authenticate(user=self.admin_a)
        self.client.post(f"/api/admin-notifications/{first.pk}/mark-read/")

        response = self.client.get("/api/admin-notifications/", {"is_read": "false"})
        types = [n["notification_type"] for n in response.data["results"]]
        self.assertEqual(types, ["new_review"])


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
