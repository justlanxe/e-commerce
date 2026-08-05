import hashlib
import hmac
import json
import time
from datetime import timedelta
from decimal import Decimal
from unittest import mock
from uuid import uuid4

from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from ecommerce.serializers import UserAddressCreateUpdateSerializer
from django.db import connection
from django.test.utils import CaptureQueriesContext
from orders.coupons import advertisable_coupons, best_voucher_for_unit_price, build_paymongo_line_items
from orders.paymongo import to_centavos
from orders.models import Cart, CartItem, Coupon, CouponRedemption, Delivery, Order, OrderItem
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


class CouponDiscountMathTests(TestCase):
	"""Discount arithmetic, exercised on the model directly."""

	def test_percentage_discount(self):
		coupon = Coupon(code='TEN', discount_type='percentage', value=Decimal('10'))
		self.assertEqual(coupon.discount_for(Decimal('1000.00')), Decimal('100.00'))

	def test_fixed_discount(self):
		coupon = Coupon(code='FIFTY', discount_type='fixed', value=Decimal('50.00'))
		self.assertEqual(coupon.discount_for(Decimal('1000.00')), Decimal('50.00'))

	def test_percentage_respects_max_discount_cap(self):
		coupon = Coupon(
			code='CAPPED',
			discount_type='percentage',
			value=Decimal('50'),
			max_discount_amount=Decimal('100.00'),
		)
		self.assertEqual(coupon.discount_for(Decimal('1000.00')), Decimal('100.00'))

	def test_fixed_discount_never_exceeds_subtotal(self):
		"""A PHP 500 coupon on a PHP 100 cart must not produce a negative total."""
		coupon = Coupon(code='BIG', discount_type='fixed', value=Decimal('500.00'))
		self.assertEqual(coupon.discount_for(Decimal('100.00')), Decimal('100.00'))

	def test_discount_is_rounded_to_two_places(self):
		coupon = Coupon(code='THIRD', discount_type='percentage', value=Decimal('33.33'))
		discount = coupon.discount_for(Decimal('99.99'))
		self.assertEqual(discount.as_tuple().exponent, -2)


class CouponAvailabilityTests(TestCase):
	def setUp(self):
		self.user = User.objects.create_user(
			username='coupon_shopper',
			email='coupon_shopper@example.com',
			password='pass1234',
		)
		self.subtotal = Decimal('1000.00')

	def _coupon(self, **overrides):
		defaults = {
			'code': 'SAVE10',
			'discount_type': 'percentage',
			'value': Decimal('10'),
		}
		defaults.update(overrides)
		return Coupon.objects.create(**defaults)

	def test_active_coupon_is_available(self):
		coupon = self._coupon()
		self.assertIsNone(coupon.availability_error(self.subtotal, self.user))

	def test_inactive_coupon_is_rejected(self):
		coupon = self._coupon(is_active=False)
		self.assertIsNotNone(coupon.availability_error(self.subtotal, self.user))

	def test_expired_coupon_is_rejected(self):
		coupon = self._coupon(expires_at=timezone.now() - timedelta(hours=1))
		self.assertIn('expired', coupon.availability_error(self.subtotal, self.user).lower())

	def test_future_coupon_is_rejected(self):
		coupon = self._coupon(starts_at=timezone.now() + timedelta(days=1))
		self.assertIsNotNone(coupon.availability_error(self.subtotal, self.user))

	def test_min_order_amount_is_enforced(self):
		coupon = self._coupon(min_order_amount=Decimal('2000.00'))
		self.assertIsNotNone(coupon.availability_error(self.subtotal, self.user))
		self.assertIsNone(coupon.availability_error(Decimal('2000.00'), self.user))

	def test_global_usage_limit_is_enforced(self):
		coupon = self._coupon(max_uses=5)
		Coupon.objects.filter(pk=coupon.pk).update(used_count=5)
		coupon.refresh_from_db()
		self.assertIn('limit', coupon.availability_error(self.subtotal, self.user).lower())


class CouponCheckoutTests(APITestCase):
	"""The part that actually moves money."""

	def setUp(self):
		self.user = User.objects.create_user(
			username='checkout_shopper',
			email='checkout_shopper@example.com',
			password='pass1234',
		)
		unique = uuid4().hex[:8]
		self.category = Category.objects.create(
			name=f'Boards {unique}',
			slug=f'boards-{unique}',
			is_active=True,
		)
		self.product = Product.objects.create(
			name='Chopping Board',
			description='A board',
			base_price=Decimal('500.00'),
			category=self.category,
			is_active=True,
		)
		self.variant = ProductVariant.objects.create(
			product=self.product,
			sku=f'SKU-{unique}',
			stock_quantity=50,
			is_available=True,
		)
		self.address = UserAddress.objects.create(
			user=self.user,
			recipient_name='Test Person',
			phone='09171234567',
			street_address='1 Test St',
			barangay='Barangay',
			city='City',
			region='Region',
			postal_code='1000',
		)
		cart = Cart.objects.create(user=self.user)
		CartItem.objects.create(cart=cart, product=self.product, variant=self.variant, quantity=2)
		self.cart = cart
		self.client.force_authenticate(user=self.user)

	def _checkout(self, **extra):
		payload = {'address_id': self.address.id}
		payload.update(extra)
		return self.client.post('/api/orders/', payload, format='json')

	def test_checkout_without_coupon_has_no_discount(self):
		response = self._checkout()
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		order = Order.objects.get(id=response.data['id'])
		self.assertEqual(order.discount_amount, Decimal('0.00'))
		self.assertEqual(order.total, order.subtotal)

	def test_percentage_coupon_reduces_order_total(self):
		Coupon.objects.create(code='SAVE10', discount_type='percentage', value=Decimal('10'))
		response = self._checkout(coupon_code='SAVE10')
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		order = Order.objects.get(id=response.data['id'])
		self.assertEqual(order.subtotal, Decimal('1000.00'))
		self.assertEqual(order.discount_amount, Decimal('100.00'))
		self.assertEqual(order.total, Decimal('900.00'))
		self.assertEqual(order.coupon_code, 'SAVE10')

	def test_coupon_code_is_case_insensitive(self):
		Coupon.objects.create(code='SAVE10', discount_type='percentage', value=Decimal('10'))
		response = self._checkout(coupon_code='save10')
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		self.assertEqual(Order.objects.get(id=response.data['id']).discount_amount, Decimal('100.00'))

	def test_unknown_coupon_is_rejected(self):
		response = self._checkout(coupon_code='NOPE')
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertEqual(Order.objects.count(), 0)

	def test_expired_coupon_is_rejected_at_checkout(self):
		Coupon.objects.create(
			code='OLD',
			discount_type='percentage',
			value=Decimal('10'),
			expires_at=timezone.now() - timedelta(days=1),
		)
		response = self._checkout(coupon_code='OLD')
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertEqual(Order.objects.count(), 0)

	def test_min_order_amount_is_enforced_at_checkout(self):
		Coupon.objects.create(
			code='BIGSPEND',
			discount_type='fixed',
			value=Decimal('100.00'),
			min_order_amount=Decimal('5000.00'),
		)
		response = self._checkout(coupon_code='BIGSPEND')
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_redemption_is_recorded_and_counted(self):
		coupon = Coupon.objects.create(code='SAVE10', discount_type='percentage', value=Decimal('10'))
		response = self._checkout(coupon_code='SAVE10')
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		coupon.refresh_from_db()
		self.assertEqual(coupon.used_count, 1)
		self.assertEqual(CouponRedemption.objects.filter(coupon=coupon, user=self.user).count(), 1)

	def test_per_customer_limit_blocks_second_use(self):
		Coupon.objects.create(
			code='ONCE',
			discount_type='percentage',
			value=Decimal('10'),
			max_uses_per_customer=1,
		)
		first = self._checkout(coupon_code='ONCE')
		self.assertEqual(first.status_code, status.HTTP_201_CREATED)

		CartItem.objects.create(cart=self.cart, product=self.product, variant=self.variant, quantity=1)
		second = self._checkout(coupon_code='ONCE')
		self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)

	def test_client_cannot_dictate_the_discount_amount(self):
		"""A forged discount_amount in the request body must be ignored."""
		Coupon.objects.create(code='SAVE10', discount_type='percentage', value=Decimal('10'))
		response = self._checkout(coupon_code='SAVE10', discount_amount='999.00', total='1.00')
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		order = Order.objects.get(id=response.data['id'])
		self.assertEqual(order.discount_amount, Decimal('100.00'))
		self.assertEqual(order.total, Decimal('900.00'))

	def test_preview_reports_the_same_discount_checkout_will_apply(self):
		Coupon.objects.create(code='SAVE10', discount_type='percentage', value=Decimal('10'))
		preview = self.client.post('/api/coupons/preview/', {'code': 'SAVE10'}, format='json')
		self.assertEqual(preview.status_code, status.HTTP_200_OK)
		self.assertEqual(Decimal(str(preview.data['discount_amount'])), Decimal('100.00'))

		checkout = self._checkout(coupon_code='SAVE10')
		order = Order.objects.get(id=checkout.data['id'])
		self.assertEqual(order.discount_amount, Decimal(str(preview.data['discount_amount'])))

	def test_preview_rejects_unknown_code(self):
		response = self.client.post('/api/coupons/preview/', {'code': 'NOPE'}, format='json')
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_preview_requires_authentication(self):
		self.client.force_authenticate(user=None)
		response = self.client.post('/api/coupons/preview/', {'code': 'SAVE10'}, format='json')
		self.assertIn(
			response.status_code,
			(status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
		)


class CouponAdminApiTests(APITestCase):
	def setUp(self):
		self.admin_user = User.objects.create_user(
			username='coupon_admin',
			email='coupon_admin@example.com',
			password='pass1234',
			is_staff=True,
		)
		self.regular_user = User.objects.create_user(
			username='coupon_regular',
			email='coupon_regular@example.com',
			password='pass1234',
		)

	def test_coupon_list_requires_admin(self):
		self.client.force_authenticate(user=self.regular_user)
		response = self.client.get('/api/coupons/')
		self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

	def test_admin_can_create_coupon(self):
		self.client.force_authenticate(user=self.admin_user)
		response = self.client.post(
			'/api/coupons/',
			{'code': 'welcome10', 'discount_type': 'percentage', 'value': '10.00'},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		# Codes are normalized so lookup at checkout is predictable.
		self.assertTrue(Coupon.objects.filter(code='WELCOME10').exists())

	def test_duplicate_code_is_rejected_case_insensitively(self):
		Coupon.objects.create(code='SAVE10', discount_type='percentage', value=Decimal('10'))
		self.client.force_authenticate(user=self.admin_user)
		response = self.client.post(
			'/api/coupons/',
			{'code': 'save10', 'discount_type': 'percentage', 'value': '10.00'},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_percentage_over_100_is_rejected(self):
		self.client.force_authenticate(user=self.admin_user)
		response = self.client.post(
			'/api/coupons/',
			{'code': 'TOOMUCH', 'discount_type': 'percentage', 'value': '150.00'},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class PaymongoDiscountLineItemTests(TestCase):
	"""The gateway must be asked for the discounted amount, not the gross."""

	def setUp(self):
		unique = uuid4().hex[:8]
		self.user = User.objects.create_user(
			username=f'pm_{unique}',
			email=f'pm_{unique}@example.com',
			password='pass1234',
		)
		self.category = Category.objects.create(
			name=f'Cat {unique}', slug=f'cat-{unique}', is_active=True,
		)
		self.product = Product.objects.create(
			name='Board', description='d', base_price=Decimal('500.00'),
			category=self.category, is_active=True,
		)

	def _order_with(self, subtotal, discount):
		order = Order.objects.create(
			user=self.user,
			subtotal=subtotal,
			shipping_cost=Decimal('0.00'),
			discount_amount=discount,
			total=subtotal - discount,
			shipping_recipient_name='X',
			shipping_street_address='1 St',
			shipping_barangay='B',
			shipping_city='C',
			shipping_region='R',
			shipping_postal_code='1000',
		)
		OrderItem.objects.create(
			order=order,
			product=self.product,
			product_name='Board',
			quantity=2,
			unit_price=Decimal('500.00'),
			line_total=Decimal('1000.00'),
		)
		return order

	def test_line_items_sum_to_discounted_total(self):
		order = self._order_with(Decimal('1000.00'), Decimal('100.00'))
		line_items = build_paymongo_line_items(order)
		self.assertEqual(sum(entry['amount'] for entry in line_items), to_centavos(order.total))

	def test_line_items_unchanged_without_discount(self):
		order = self._order_with(Decimal('1000.00'), Decimal('0.00'))
		line_items = build_paymongo_line_items(order)
		self.assertEqual(sum(entry['amount'] for entry in line_items), to_centavos(Decimal('1000.00')))


class ProductSalePriceTests(APITestCase):
	def setUp(self):
		unique = uuid4().hex[:8]
		self.category = Category.objects.create(
			name=f'Sale Cat {unique}', slug=f'sale-cat-{unique}', is_active=True,
		)
		self.product = Product.objects.create(
			name='Sale Board',
			description='d',
			base_price=Decimal('1000.00'),
			category=self.category,
			is_active=True,
		)

	def test_product_without_sale_price_is_not_on_sale(self):
		self.assertFalse(self.product.is_on_sale)
		self.assertEqual(self.product.effective_price, Decimal('1000.00'))

	def test_sale_price_becomes_the_effective_price(self):
		self.product.sale_price = Decimal('750.00')
		self.product.save()
		self.assertTrue(self.product.is_on_sale)
		self.assertEqual(self.product.effective_price, Decimal('750.00'))

	def test_sale_outside_its_window_is_ignored(self):
		self.product.sale_price = Decimal('750.00')
		self.product.sale_starts_at = timezone.now() + timedelta(days=1)
		self.product.save()
		self.assertFalse(self.product.is_on_sale)
		self.assertEqual(self.product.effective_price, Decimal('1000.00'))

	def test_expired_sale_is_ignored(self):
		self.product.sale_price = Decimal('750.00')
		self.product.sale_ends_at = timezone.now() - timedelta(hours=1)
		self.product.save()
		self.assertFalse(self.product.is_on_sale)

	def test_sale_price_above_base_price_is_ignored(self):
		"""Defensive: a bad row must never charge more than the regular price."""
		self.product.sale_price = Decimal('1200.00')
		self.product.save()
		self.assertFalse(self.product.is_on_sale)
		self.assertEqual(self.product.effective_price, Decimal('1000.00'))

	def test_variant_price_follows_the_sale(self):
		variant = ProductVariant.objects.create(
			product=self.product,
			sku=f'VAR-{uuid4().hex[:6]}',
			price_adjustment=Decimal('100.00'),
			stock_quantity=5,
			is_available=True,
		)
		self.assertEqual(variant.price, Decimal('1100.00'))

		self.product.sale_price = Decimal('750.00')
		self.product.save()
		variant.refresh_from_db()
		self.assertEqual(variant.price, Decimal('850.00'))
		self.assertEqual(variant.original_price, Decimal('1100.00'))

	def test_cart_line_total_uses_the_sale_price(self):
		"""The whole point: a displayed sale must actually be charged."""
		user = User.objects.create_user(
			username=f'sale_{uuid4().hex[:6]}',
			email=f'sale_{uuid4().hex[:6]}@example.com',
			password='pass1234',
		)
		self.product.sale_price = Decimal('750.00')
		self.product.save()
		cart = Cart.objects.create(user=user)
		item = CartItem.objects.create(cart=cart, product=self.product, quantity=2)
		self.assertEqual(item.unit_price, Decimal('750.00'))
		self.assertEqual(item.line_total, Decimal('1500.00'))


class AfterVoucherPriceTests(APITestCase):
	"""The advertised 'after voucher' price must always be achievable."""

	def setUp(self):
		unique = uuid4().hex[:8]
		self.category = Category.objects.create(
			name=f'Voucher Cat {unique}', slug=f'voucher-cat-{unique}', is_active=True,
		)
		self.product = Product.objects.create(
			name='Voucher Board',
			description='d',
			base_price=Decimal('1000.00'),
			category=self.category,
			is_active=True,
		)

	def _coupon(self, **overrides):
		defaults = {
			'code': f'ADV{uuid4().hex[:6].upper()}',
			'discount_type': 'percentage',
			'value': Decimal('10'),
			'show_on_products': True,
		}
		defaults.update(overrides)
		return Coupon.objects.create(**defaults)

	def _best(self):
		return best_voucher_for_unit_price(self.product.effective_price, advertisable_coupons())

	def test_no_voucher_when_none_opted_in(self):
		self._coupon(show_on_products=False)
		price, coupon = self._best()
		self.assertIsNone(price)
		self.assertIsNone(coupon)

	def test_percentage_voucher_price(self):
		self._coupon(value=Decimal('10'))
		price, coupon = self._best()
		self.assertEqual(price, Decimal('900.00'))
		self.assertIsNotNone(coupon)

	def test_fixed_voucher_price(self):
		self._coupon(discount_type='fixed', value=Decimal('150.00'))
		price, _ = self._best()
		self.assertEqual(price, Decimal('850.00'))

	def test_unreachable_minimum_order_is_not_advertised(self):
		"""A ₱2,000-minimum coupon must not advertise on a ₱1,000 item.

		Buying only this product can never satisfy the minimum, so the price
		would be a promise the shopper cannot collect.
		"""
		self._coupon(min_order_amount=Decimal('2000.00'))
		price, coupon = self._best()
		self.assertIsNone(price)
		self.assertIsNone(coupon)

	def test_reachable_minimum_order_is_advertised(self):
		self._coupon(min_order_amount=Decimal('500.00'))
		price, _ = self._best()
		self.assertEqual(price, Decimal('900.00'))

	def test_expired_coupon_is_not_advertised(self):
		self._coupon(expires_at=timezone.now() - timedelta(days=1))
		price, _ = self._best()
		self.assertIsNone(price)

	def test_inactive_coupon_is_not_advertised(self):
		self._coupon(is_active=False)
		price, _ = self._best()
		self.assertIsNone(price)

	def test_used_up_coupon_is_not_advertised(self):
		coupon = self._coupon(max_uses=3)
		Coupon.objects.filter(pk=coupon.pk).update(used_count=3)
		price, _ = self._best()
		self.assertIsNone(price)

	def test_future_coupon_is_not_advertised(self):
		self._coupon(starts_at=timezone.now() + timedelta(days=1))
		price, _ = self._best()
		self.assertIsNone(price)

	def test_best_of_several_vouchers_wins(self):
		self._coupon(code='SMALL', value=Decimal('5'))
		self._coupon(code='BIG', value=Decimal('30'))
		price, coupon = self._best()
		self.assertEqual(price, Decimal('700.00'))
		self.assertEqual(coupon.code, 'BIG')

	def test_voucher_applies_on_top_of_a_sale_price(self):
		self.product.sale_price = Decimal('800.00')
		self.product.save()
		self._coupon(value=Decimal('10'))
		price, _ = self._best()
		# 10% off the sale price, not the original.
		self.assertEqual(price, Decimal('720.00'))

	def test_percentage_cap_is_respected(self):
		self._coupon(value=Decimal('50'), max_discount_amount=Decimal('100.00'))
		price, _ = self._best()
		self.assertEqual(price, Decimal('900.00'))

	def test_api_exposes_after_voucher_price(self):
		self._coupon(code='APIADV', value=Decimal('10'))
		response = self.client.get(f'/api/products/{self.product.id}/')
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertEqual(Decimal(str(response.data['after_voucher_price'])), Decimal('900.00'))
		self.assertEqual(response.data['voucher_code'], 'APIADV')

	def test_api_returns_null_without_an_advertised_voucher(self):
		response = self.client.get(f'/api/products/{self.product.id}/')
		self.assertIsNone(response.data['after_voucher_price'])
		self.assertIsNone(response.data['voucher_code'])

	def test_listing_does_not_query_coupons_per_product(self):
		"""One coupon lookup for the whole page, not one per card."""
		self._coupon(code='NPLUS1', value=Decimal('10'))
		for index in range(5):
			Product.objects.create(
				name=f'Bulk {index}',
				description='d',
				base_price=Decimal('500.00'),
				category=self.category,
				is_active=True,
			)

		with CaptureQueriesContext(connection) as ctx:
			response = self.client.get('/api/products/?page_size=10')
		self.assertEqual(response.status_code, status.HTTP_200_OK)

		coupon_queries = [
			q for q in ctx.captured_queries if 'orders_coupon' in q['sql'].lower()
		]
		self.assertLessEqual(
			len(coupon_queries),
			1,
			f'Expected one coupon query for the page, got {len(coupon_queries)}',
		)


class VoucherLabelTests(APITestCase):
	"""Fields backing the "5% discount from coupon" label."""

	def setUp(self):
		unique = uuid4().hex[:8]
		self.category = Category.objects.create(
			name=f'Label Cat {unique}', slug=f'label-cat-{unique}', is_active=True,
		)
		self.product = Product.objects.create(
			name='Label Board',
			description='d',
			base_price=Decimal('1000.00'),
			category=self.category,
			is_active=True,
		)

	def _payload(self):
		return self.client.get(f'/api/products/{self.product.id}/').data

	def test_percentage_coupon_reports_its_percentage(self):
		Coupon.objects.create(
			code='PCT5', discount_type='percentage', value=Decimal('5'), show_on_products=True,
		)
		data = self._payload()
		self.assertEqual(data['voucher_discount_type'], 'percentage')
		self.assertEqual(Decimal(str(data['voucher_value'])), Decimal('5'))

	def test_fixed_coupon_reports_a_peso_amount(self):
		Coupon.objects.create(
			code='FIX150',
			discount_type='fixed',
			value=Decimal('150.00'),
			show_on_products=True,
		)
		data = self._payload()
		self.assertEqual(data['voucher_discount_type'], 'fixed')
		self.assertEqual(Decimal(str(data['voucher_value'])), Decimal('150.00'))

	def test_capped_percentage_reports_the_real_saving_not_the_headline(self):
		"""A 50%-off coupon capped at ₱100 saves 10% here, not 50%.

		Reporting 'fixed' with the capped amount keeps the label honest.
		"""
		Coupon.objects.create(
			code='CAPPED50',
			discount_type='percentage',
			value=Decimal('50'),
			max_discount_amount=Decimal('100.00'),
			show_on_products=True,
		)
		data = self._payload()
		self.assertEqual(data['voucher_discount_type'], 'fixed')
		self.assertEqual(Decimal(str(data['voucher_value'])), Decimal('100.00'))

	def test_uncapped_percentage_still_reports_percentage(self):
		Coupon.objects.create(
			code='CAPHIGH',
			discount_type='percentage',
			value=Decimal('10'),
			max_discount_amount=Decimal('500.00'),
			show_on_products=True,
		)
		data = self._payload()
		self.assertEqual(data['voucher_discount_type'], 'percentage')
		self.assertEqual(Decimal(str(data['voucher_value'])), Decimal('10'))

	def test_percentage_is_measured_against_the_sale_price(self):
		self.product.sale_price = Decimal('800.00')
		self.product.save()
		Coupon.objects.create(
			code='ONSALE', discount_type='percentage', value=Decimal('10'), show_on_products=True,
		)
		data = self._payload()
		self.assertEqual(Decimal(str(data['after_voucher_price'])), Decimal('720.00'))
		self.assertEqual(Decimal(str(data['voucher_value'])), Decimal('10'))

	def test_no_voucher_leaves_label_fields_null(self):
		data = self._payload()
		self.assertIsNone(data['voucher_discount_type'])
		self.assertIsNone(data['voucher_value'])


class AutoAppliedCouponTests(APITestCase):
	"""Advertised coupons must apply without the shopper typing anything."""

	def setUp(self):
		unique = uuid4().hex[:8]
		self.user = User.objects.create_user(
			username=f'auto_{unique}',
			email=f'auto_{unique}@example.com',
			password='pass1234',
		)
		self.category = Category.objects.create(
			name=f'Auto Cat {unique}', slug=f'auto-cat-{unique}', is_active=True,
		)
		self.product = Product.objects.create(
			name='Auto Board',
			description='d',
			base_price=Decimal('500.00'),
			category=self.category,
			is_active=True,
		)
		self.variant = ProductVariant.objects.create(
			product=self.product,
			sku=f'AUTO-{unique}',
			stock_quantity=50,
			is_available=True,
		)
		self.address = UserAddress.objects.create(
			user=self.user,
			recipient_name='Auto Person',
			phone='09171234567',
			street_address='1 Auto St',
			barangay='B',
			city='C',
			region='R',
			postal_code='1000',
		)
		self.cart = Cart.objects.create(user=self.user)
		CartItem.objects.create(
			cart=self.cart, product=self.product, variant=self.variant, quantity=2,
		)
		self.client.force_authenticate(user=self.user)

	def _advertised(self, **overrides):
		defaults = {
			'code': f'AUTO{uuid4().hex[:5].upper()}',
			'discount_type': 'percentage',
			'value': Decimal('5'),
			'show_on_products': True,
		}
		defaults.update(overrides)
		return Coupon.objects.create(**defaults)

	def _checkout(self, **extra):
		payload = {'address_id': self.address.id}
		payload.update(extra)
		return self.client.post('/api/orders/', payload, format='json')

	def test_advertised_coupon_applies_without_a_code(self):
		coupon = self._advertised(value=Decimal('5'))
		response = self._checkout()
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		order = Order.objects.get(id=response.data['id'])
		self.assertEqual(order.subtotal, Decimal('1000.00'))
		self.assertEqual(order.discount_amount, Decimal('50.00'))
		self.assertEqual(order.total, Decimal('950.00'))
		self.assertEqual(order.coupon_code, coupon.code)

	def test_unadvertised_coupon_does_not_auto_apply(self):
		"""A private code still has to be typed."""
		self._advertised(show_on_products=False, value=Decimal('20'))
		response = self._checkout()
		order = Order.objects.get(id=response.data['id'])
		self.assertEqual(order.discount_amount, Decimal('0.00'))
		self.assertEqual(order.coupon_code, '')

	def test_best_advertised_coupon_wins(self):
		self._advertised(code='SMALL5', value=Decimal('5'))
		self._advertised(code='BIG20', value=Decimal('20'))
		response = self._checkout()
		order = Order.objects.get(id=response.data['id'])
		self.assertEqual(order.coupon_code, 'BIG20')
		self.assertEqual(order.discount_amount, Decimal('200.00'))

	def test_typed_code_overrides_the_automatic_one(self):
		self._advertised(code='AUTOBIG', value=Decimal('20'))
		Coupon.objects.create(
			code='TYPED5', discount_type='percentage', value=Decimal('5'),
		)
		response = self._checkout(coupon_code='TYPED5')
		order = Order.objects.get(id=response.data['id'])
		self.assertEqual(order.coupon_code, 'TYPED5')
		self.assertEqual(order.discount_amount, Decimal('50.00'))

	def test_shopper_can_decline_the_automatic_coupon(self):
		self._advertised(value=Decimal('5'))
		response = self._checkout(apply_best_coupon=False)
		order = Order.objects.get(id=response.data['id'])
		self.assertEqual(order.discount_amount, Decimal('0.00'))
		self.assertEqual(order.coupon_code, '')

	def test_ineligible_coupon_is_skipped_silently(self):
		"""Below the minimum order: no discount, but checkout still succeeds."""
		self._advertised(value=Decimal('5'), min_order_amount=Decimal('5000.00'))
		response = self._checkout()
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		order = Order.objects.get(id=response.data['id'])
		self.assertEqual(order.discount_amount, Decimal('0.00'))

	def test_expired_coupon_is_not_auto_applied(self):
		self._advertised(value=Decimal('5'), expires_at=timezone.now() - timedelta(days=1))
		response = self._checkout()
		order = Order.objects.get(id=response.data['id'])
		self.assertEqual(order.discount_amount, Decimal('0.00'))

	def test_per_customer_limit_stops_a_second_auto_apply(self):
		self._advertised(value=Decimal('5'), max_uses_per_customer=1)
		first = self._checkout()
		self.assertEqual(
			Order.objects.get(id=first.data['id']).discount_amount, Decimal('50.00')
		)

		CartItem.objects.create(
			cart=self.cart, product=self.product, variant=self.variant, quantity=2,
		)
		second = self._checkout()
		self.assertEqual(second.status_code, status.HTTP_201_CREATED)
		self.assertEqual(
			Order.objects.get(id=second.data['id']).discount_amount, Decimal('0.00')
		)

	def test_auto_endpoint_matches_what_checkout_applies(self):
		self._advertised(code='MATCH5', value=Decimal('5'))
		preview = self.client.post('/api/coupons/auto/', {}, format='json')
		self.assertEqual(preview.status_code, status.HTTP_200_OK)
		self.assertEqual(preview.data['coupon']['code'], 'MATCH5')
		self.assertEqual(
			Decimal(str(preview.data['coupon']['discount_amount'])), Decimal('50.00')
		)

		checkout = self._checkout()
		order = Order.objects.get(id=checkout.data['id'])
		self.assertEqual(
			order.discount_amount,
			Decimal(str(preview.data['coupon']['discount_amount'])),
		)

	def test_auto_endpoint_returns_null_without_an_advertised_coupon(self):
		response = self.client.post('/api/coupons/auto/', {}, format='json')
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertIsNone(response.data['coupon'])

	def test_auto_endpoint_requires_authentication(self):
		self.client.force_authenticate(user=None)
		response = self.client.post('/api/coupons/auto/', {}, format='json')
		self.assertIn(
			response.status_code,
			(status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
		)

	def test_auto_applied_redemption_is_recorded(self):
		coupon = self._advertised(value=Decimal('5'))
		self._checkout()
		coupon.refresh_from_db()
		self.assertEqual(coupon.used_count, 1)
		self.assertEqual(
			CouponRedemption.objects.filter(coupon=coupon, user=self.user).count(), 1
		)

	def test_advertised_card_price_equals_what_is_charged(self):
		"""The whole point: no gap between the card and the receipt."""
		self._advertised(value=Decimal('5'))
		advertised_unit = self.client.get(
			f'/api/products/{self.product.id}/'
		).data['after_voucher_price']

		order = Order.objects.get(id=self._checkout().data['id'])
		charged_unit = order.total / 2  # two units, no shipping
		self.assertEqual(Decimal(str(advertised_unit)), charged_unit)


class AvailableVouchersTests(APITestCase):
	"""The picker's data source: what the shopper can switch between."""

	def setUp(self):
		unique = uuid4().hex[:8]
		self.user = User.objects.create_user(
			username=f'pick_{unique}',
			email=f'pick_{unique}@example.com',
			password='pass1234',
		)
		self.category = Category.objects.create(
			name=f'Pick Cat {unique}', slug=f'pick-cat-{unique}', is_active=True,
		)
		self.product = Product.objects.create(
			name='Pick Board',
			description='d',
			base_price=Decimal('500.00'),
			category=self.category,
			is_active=True,
		)
		self.variant = ProductVariant.objects.create(
			product=self.product,
			sku=f'PICK-{unique}',
			stock_quantity=20,
			is_available=True,
		)
		cart = Cart.objects.create(user=self.user)
		CartItem.objects.create(
			cart=cart, product=self.product, variant=self.variant, quantity=2,
		)
		self.client.force_authenticate(user=self.user)

	def _advertised(self, code, **overrides):
		defaults = {
			'code': code,
			'discount_type': 'percentage',
			'value': Decimal('5'),
			'show_on_products': True,
		}
		defaults.update(overrides)
		return Coupon.objects.create(**defaults)

	def _vouchers(self):
		response = self.client.post('/api/coupons/available/', {}, format='json')
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		return response.data['vouchers']

	def test_lists_advertised_vouchers_with_their_savings(self):
		self._advertised('PICK5', value=Decimal('5'))
		vouchers = self._vouchers()
		self.assertEqual(len(vouchers), 1)
		self.assertEqual(vouchers[0]['code'], 'PICK5')
		self.assertEqual(Decimal(str(vouchers[0]['discount_amount'])), Decimal('50.00'))
		self.assertTrue(vouchers[0]['eligible'])

	def test_private_codes_are_not_listed(self):
		self._advertised('PUBLIC5')
		Coupon.objects.create(
			code='PRIVATE50', discount_type='percentage', value=Decimal('50'),
		)
		codes = [voucher['code'] for voucher in self._vouchers()]
		self.assertIn('PUBLIC5', codes)
		self.assertNotIn('PRIVATE50', codes)

	def test_best_voucher_is_flagged(self):
		self._advertised('SMALL', value=Decimal('5'))
		self._advertised('LARGE', value=Decimal('25'))
		vouchers = self._vouchers()
		best = [voucher['code'] for voucher in vouchers if voucher['is_best']]
		self.assertEqual(best, ['LARGE'])

	def test_biggest_saving_is_listed_first(self):
		self._advertised('SMALL', value=Decimal('5'))
		self._advertised('LARGE', value=Decimal('25'))
		self.assertEqual(self._vouchers()[0]['code'], 'LARGE')

	def test_ineligible_voucher_is_listed_with_a_reason(self):
		"""Shown greyed out rather than hidden, so a near-miss is visible."""
		self._advertised('BIGSPEND', min_order_amount=Decimal('5000.00'))
		voucher = self._vouchers()[0]
		self.assertFalse(voucher['eligible'])
		self.assertIn('5000', voucher['reason'])
		self.assertEqual(Decimal(str(voucher['discount_amount'])), Decimal('0.00'))

	def test_eligible_vouchers_sort_above_ineligible_ones(self):
		self._advertised('CANNOT', min_order_amount=Decimal('9999.00'), value=Decimal('50'))
		self._advertised('CANUSE', value=Decimal('5'))
		vouchers = self._vouchers()
		self.assertEqual(vouchers[0]['code'], 'CANUSE')
		self.assertEqual(vouchers[1]['code'], 'CANNOT')

	def test_expired_voucher_is_not_listed(self):
		self._advertised('GONE', expires_at=timezone.now() - timedelta(days=1))
		self.assertEqual(self._vouchers(), [])

	def test_empty_cart_returns_no_vouchers(self):
		Cart.objects.filter(user=self.user).delete()
		self._advertised('ANY5')
		response = self.client.post('/api/coupons/available/', {}, format='json')
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertEqual(response.data['vouchers'], [])

	def test_requires_authentication(self):
		self.client.force_authenticate(user=None)
		response = self.client.post('/api/coupons/available/', {}, format='json')
		self.assertIn(
			response.status_code,
			(status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
		)

	def test_picking_a_listed_voucher_is_accepted_by_preview(self):
		"""Anything the picker offers must survive being applied."""
		self._advertised('SMALL', value=Decimal('5'))
		self._advertised('LARGE', value=Decimal('25'))
		for voucher in self._vouchers():
			if not voucher['eligible']:
				continue
			response = self.client.post(
				'/api/coupons/preview/', {'code': voucher['code']}, format='json',
			)
			self.assertEqual(response.status_code, status.HTTP_200_OK, voucher['code'])
			self.assertEqual(
				Decimal(str(response.data['discount_amount'])),
				Decimal(str(voucher['discount_amount'])),
			)


class AdminBookDeliveryTests(APITestCase):
	"""Admin records a third-party courier booking for a paid order.

	Delivery is outsourced and the customer pays the rider on arrival, so the
	booking must never alter order pricing.
	"""

	def setUp(self):
		self.admin = User.objects.create_user(
			username='delivery-admin', email='delivery-admin@example.com',
			password='x', is_staff=True,
		)
		self.customer = User.objects.create_user(
			username='delivery-customer', email='delivery-customer@example.com',
			password='x',
		)
		self.order = Order.objects.create(
			user=self.customer,
			status='paid',
			subtotal=Decimal('2400.00'),
			shipping_cost=Decimal('0.00'),
			total=Decimal('2400.00'),
			shipping_recipient_name='Juan Dela Cruz',
			shipping_phone='09171234567',
			shipping_street_address='Blk 1 Lot 1',
			shipping_barangay='Barangay 1',
			shipping_city='Quezon City',
			shipping_province='Metro Manila',
			shipping_region='National Capital Region',
			shipping_postal_code='1101',
			shipping_country='Philippines',
		)
		self.url = f'/api/orders/{self.order.id}/admin/book-delivery/'

	def _payload(self, **overrides):
		payload = {
			'courier': 'lalamove',
			'tracking_number': 'LM-88213',
			'fee_amount': '180.00',
			'estimated_delivery_date': '2026-08-10',
		}
		payload.update(overrides)
		return payload

	def test_requires_authentication(self):
		self.client.force_authenticate(user=None)
		response = self.client.post(self.url, self._payload(), format='json')
		self.assertIn(
			response.status_code,
			(status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
		)

	def test_rejects_non_staff_user(self):
		self.client.force_authenticate(user=self.customer)
		response = self.client.post(self.url, self._payload(), format='json')
		self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
		self.assertFalse(hasattr(self.order, 'delivery'))

	def test_booking_records_courier_and_ships_order(self):
		self.client.force_authenticate(user=self.admin)
		response = self.client.post(self.url, self._payload(), format='json')

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'shipped')
		self.assertIsNotNone(self.order.shipped_at)

		delivery = self.order.delivery
		self.assertEqual(delivery.courier, 'lalamove')
		self.assertEqual(delivery.tracking_number, 'LM-88213')
		self.assertEqual(delivery.fee_amount, Decimal('180.00'))
		self.assertEqual(delivery.booked_by, self.admin)

	def test_booking_never_changes_order_pricing(self):
		"""The rider is paid directly, so the fee must stay out of the total."""
		self.client.force_authenticate(user=self.admin)
		self.client.post(self.url, self._payload(), format='json')

		self.order.refresh_from_db()
		self.assertEqual(self.order.shipping_cost, Decimal('0.00'))
		self.assertEqual(self.order.total, Decimal('2400.00'))
		self.assertEqual(self.order.subtotal, Decimal('2400.00'))

	def test_rebooking_updates_existing_record_without_duplicating(self):
		self.client.force_authenticate(user=self.admin)
		self.client.post(self.url, self._payload(), format='json')
		response = self.client.post(
			self.url, {'tracking_number': 'LM-99999'}, format='json',
		)

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.order.refresh_from_db()
		self.assertEqual(Delivery.objects.filter(order=self.order).count(), 1)
		self.assertEqual(self.order.delivery.tracking_number, 'LM-99999')
		# Untouched fields survive the partial update.
		self.assertEqual(self.order.delivery.courier, 'lalamove')

	def test_rejects_booking_for_unpaid_order(self):
		self.order.status = 'confirmed'
		self.order.save(update_fields=['status'])
		self.client.force_authenticate(user=self.admin)

		response = self.client.post(self.url, self._payload(), format='json')

		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'confirmed')
		self.assertFalse(Delivery.objects.filter(order=self.order).exists())

	def test_other_courier_requires_a_name(self):
		self.client.force_authenticate(user=self.admin)
		response = self.client.post(
			self.url, self._payload(courier='other'), format='json',
		)

		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertIn('courier_other_name', response.data)

	def test_delivery_is_exposed_to_the_owning_customer(self):
		self.client.force_authenticate(user=self.admin)
		self.client.post(self.url, self._payload(), format='json')

		self.client.force_authenticate(user=self.customer)
		response = self.client.get(f'/api/orders/{self.order.id}/')

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		delivery = response.data.get('delivery')
		self.assertIsNotNone(delivery)
		self.assertEqual(delivery['tracking_number'], 'LM-88213')
		self.assertEqual(delivery['courier_display'], 'Lalamove')


class CustomerCannotSelfMarkOrderPaidTests(APITestCase):
	"""The removed `update-status` backdoor must stay removed.

	It previously let any authenticated customer set an arbitrary status on
	their own order, guarded only by `settings.DEBUG`. A debug flag is not an
	authorization control, so the endpoint is gone entirely — these tests fail
	if anything reintroduces it.
	"""

	def setUp(self):
		self.customer = User.objects.create_user(
			username='selfpay-customer', email='selfpay@example.com', password='x',
		)
		self.order = Order.objects.create(
			user=self.customer,
			status='confirmed',
			subtotal=Decimal('5000.00'),
			shipping_cost=Decimal('0.00'),
			total=Decimal('5000.00'),
			shipping_recipient_name='Juan Dela Cruz',
			shipping_phone='09171234567',
			shipping_street_address='Blk 1 Lot 1',
			shipping_barangay='Barangay 1',
			shipping_city='Quezon City',
			shipping_province='Metro Manila',
			shipping_region='National Capital Region',
			shipping_postal_code='1101',
			shipping_country='Philippines',
		)
		self.url = f'/api/orders/{self.order.id}/update-status/'

	@override_settings(DEBUG=True)
	def test_cannot_self_mark_paid_even_with_debug_on(self):
		"""DEBUG=True was the condition that used to open the hole."""
		self.client.force_authenticate(user=self.customer)
		response = self.client.post(self.url, {'status': 'paid'}, format='json')

		self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'confirmed')
		self.assertIsNone(self.order.paid_at)

	@override_settings(DEBUG=False)
	def test_endpoint_is_absent_with_debug_off(self):
		self.client.force_authenticate(user=self.customer)
		response = self.client.post(self.url, {'status': 'paid'}, format='json')

		self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'confirmed')

	@override_settings(DEBUG=True)
	def test_cannot_self_mark_delivered(self):
		"""`delivered` also burns stock and locks COGS, so it must be shut too."""
		self.client.force_authenticate(user=self.customer)
		response = self.client.post(self.url, {'status': 'delivered'}, format='json')

		self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'confirmed')
		self.assertIsNone(self.order.delivered_at)

	@override_settings(DEBUG=True)
	def test_admin_path_still_works(self):
		"""Removing the backdoor must not break legitimate admin control."""
		admin = User.objects.create_user(
			username='selfpay-admin', email='selfpay-admin@example.com',
			password='x', is_staff=True,
		)
		self.client.force_authenticate(user=admin)
		response = self.client.post(
			f'/api/orders/{self.order.id}/admin/update-status/',
			{'status': 'paid'}, format='json',
		)

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'paid')


class PaymongoWebhookSignatureTests(APITestCase):
	"""The webhook must refuse anything it cannot cryptographically trust.

	It is unauthenticated by necessity (PayMongo holds no credentials of ours)
	and it can mark an order paid, while order IDs are sequential integers.
	The signature is the only control, so it must fail closed.
	"""

	WEBHOOK_URL = '/api/payments/webhook/'
	SECRET = 'whsk_test_signing_secret'

	def setUp(self):
		self.customer = User.objects.create_user(
			username='wh-customer', email='wh-customer@example.com', password='x',
		)
		self.order = Order.objects.create(
			user=self.customer,
			status='confirmed',
			subtotal=Decimal('5000.00'),
			shipping_cost=Decimal('0.00'),
			total=Decimal('5000.00'),
			shipping_recipient_name='Juan Dela Cruz',
			shipping_phone='09171234567',
			shipping_street_address='Blk 1 Lot 1',
			shipping_barangay='Barangay 1',
			shipping_city='Quezon City',
			shipping_province='Metro Manila',
			shipping_region='National Capital Region',
			shipping_postal_code='1101',
			shipping_country='Philippines',
		)

	def _body(self):
		return json.dumps({
			'data': {
				'attributes': {
					'type': 'checkout_session.payment.paid',
					'data': {
						'id': 'cs_test_123',
						'attributes': {
							'payment_method_used': 'gcash',
							'payment_intent': {'id': 'pi_test_123'},
							'metadata': {
								'order_id': str(self.order.id),
								'order_number': self.order.order_number,
							},
						},
					},
				},
			},
		})

	def _signature(self, raw_body, timestamp=None, secret=None):
		ts = str(int(timestamp if timestamp is not None else time.time()))
		digest = hmac.new(
			(secret or self.SECRET).encode(),
			f'{ts}.{raw_body}'.encode(),
			hashlib.sha256,
		).hexdigest()
		return f't={ts},te={digest}'

	def _post(self, raw_body, signature):
		return self.client.post(
			self.WEBHOOK_URL, raw_body,
			content_type='application/json',
			HTTP_PAYMONGO_SIGNATURE=signature,
		)

	# ── fails closed ────────────────────────────────────────────────────────

	@override_settings(PAYMONGO_WEBHOOK_SECRET='')
	def test_unsigned_request_is_refused_when_secret_is_unset(self):
		"""The original hole: no secret configured meant every caller trusted."""
		response = self._post(self._body(), '')

		self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'confirmed')
		self.assertIsNone(self.order.paid_at)

	@override_settings(PAYMONGO_WEBHOOK_SECRET='')
	def test_even_a_correctly_signed_request_is_refused_when_secret_is_unset(self):
		body = self._body()
		response = self._post(body, self._signature(body))

		self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'confirmed')

	@override_settings(PAYMONGO_WEBHOOK_SECRET=SECRET)
	def test_missing_signature_header_is_rejected(self):
		response = self._post(self._body(), '')

		self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'confirmed')

	@override_settings(PAYMONGO_WEBHOOK_SECRET=SECRET)
	def test_signature_from_the_wrong_secret_is_rejected(self):
		body = self._body()
		forged = self._signature(body, secret='attacker-guess')

		response = self._post(body, forged)

		self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'confirmed')

	@override_settings(PAYMONGO_WEBHOOK_SECRET=SECRET)
	def test_tampered_body_invalidates_the_signature(self):
		"""Signing one order and swapping in another must not work."""
		body = self._body()
		signature = self._signature(body)
		tampered = body.replace(
			f'"order_id": "{self.order.id}"', '"order_id": "999999"',
		)

		response = self._post(tampered, signature)

		self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'confirmed')

	@override_settings(PAYMONGO_WEBHOOK_SECRET=SECRET)
	def test_stale_signature_is_rejected_as_a_replay(self):
		body = self._body()
		old = self._signature(body, timestamp=time.time() - 3600)

		response = self._post(body, old)

		self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'confirmed')

	@override_settings(PAYMONGO_WEBHOOK_SECRET=SECRET)
	def test_non_numeric_timestamp_is_rejected(self):
		body = self._body()
		digest = hmac.new(
			self.SECRET.encode(), f'not-a-number.{body}'.encode(), hashlib.sha256,
		).hexdigest()

		response = self._post(body, f't=not-a-number,te={digest}')

		self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

	# ── still works for real payments ───────────────────────────────────────

	@override_settings(PAYMONGO_WEBHOOK_SECRET=SECRET)
	def test_valid_signature_marks_the_order_paid(self):
		"""Hardening must not break genuine payment confirmation."""
		body = self._body()
		response = self._post(body, self._signature(body))

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.order.refresh_from_db()
		self.assertEqual(self.order.status, 'paid')
		self.assertIsNotNone(self.order.paid_at)
		self.assertEqual(self.order.payment_method, 'paymongo_gcash')
		self.assertEqual(self.order.payment_id, 'pi_test_123')

	@override_settings(PAYMONGO_WEBHOOK_SECRET=SECRET)
	def test_duplicate_delivery_is_idempotent(self):
		body = self._body()
		self._post(body, self._signature(body))
		self.order.refresh_from_db()
		first_paid_at = self.order.paid_at

		response = self._post(body, self._signature(body))

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertEqual(response.data.get('status'), 'already_paid')
		self.order.refresh_from_db()
		self.assertEqual(self.order.paid_at, first_paid_at)


class OrderFulfillmentPropertyTests(APITestCase):
    """Order's fulfillment properties bucket prefetched items in Python.

    They used to call ``items.filter(...)``, which ignores prefetch_related and
    re-queries. These pin the values so the rewrite cannot drift, including the
    quantity-weighting that ``has_preorder_items`` depends on.
    """

    def setUp(self):
        self.user = User.objects.create_user(username='fp@example.com', password='x')
        self.category = Category.objects.create(name='FP', slug='fp', is_active=True)
        self.product = Product.objects.create(
            name='FP Product', slug='fp-product', category=self.category,
            description='d', base_price=Decimal('100.00'), is_active=True)

    def _order(self):
        return Order.objects.create(
            user=self.user, status='confirmed', subtotal=Decimal('100.00'),
            shipping_cost=Decimal('0.00'), discount_amount=Decimal('0.00'),
            total=Decimal('100.00'), shipping_recipient_name='R', shipping_phone='09',
            shipping_street_address='s', shipping_barangay='b', shipping_city='c',
            shipping_province='p', shipping_region='r', shipping_postal_code='1000',
            shipping_country='PH')

    def _item(self, order, quantity, is_preorder):
        return OrderItem.objects.create(
            order=order, product=self.product, product_name=self.product.name,
            quantity=quantity, unit_price=Decimal('100.00'), is_preorder=is_preorder)

    def test_in_stock_only_order(self):
        order = self._order()
        self._item(order, 2, False)
        self._item(order, 3, False)
        self.assertEqual(order.preorder_items_count, 0)
        self.assertEqual(order.in_stock_items_count, 5)
        self.assertFalse(order.has_preorder_items)
        self.assertEqual(order.fulfillment_split, 'in_stock_only')

    def test_preorder_only_order(self):
        order = self._order()
        self._item(order, 4, True)
        self.assertEqual(order.preorder_items_count, 4)
        self.assertEqual(order.in_stock_items_count, 0)
        self.assertTrue(order.has_preorder_items)
        self.assertEqual(order.fulfillment_split, 'preorder_only')

    def test_mixed_order(self):
        order = self._order()
        self._item(order, 2, True)
        self._item(order, 5, False)
        self.assertEqual(order.preorder_items_count, 2)
        self.assertEqual(order.in_stock_items_count, 5)
        self.assertTrue(order.has_preorder_items)
        self.assertEqual(order.fulfillment_split, 'mixed')

    def test_zero_quantity_preorder_line_does_not_count(self):
        """quantity has no MinValueValidator on OrderItem, so this row is
        representable. has_preorder_items is quantity-weighted, not a plain
        any(is_preorder)."""
        order = self._order()
        self._item(order, 0, True)
        self._item(order, 3, False)
        self.assertEqual(order.preorder_items_count, 0)
        self.assertFalse(order.has_preorder_items)
        self.assertEqual(order.fulfillment_split, 'in_stock_only')

    def test_empty_order(self):
        order = self._order()
        self.assertEqual(order.preorder_items_count, 0)
        self.assertEqual(order.in_stock_items_count, 0)
        self.assertFalse(order.has_preorder_items)
        self.assertEqual(order.fulfillment_split, 'in_stock_only')

    def test_order_list_query_count_does_not_grow_with_order_count(self):
        """The N+1 guard. Serializing four fulfillment properties per order used
        to cost roughly five queries each; the list must now be flat."""
        for _ in range(3):
            order = self._order()
            self._item(order, 1, True)
            self._item(order, 2, False)
        self.client.force_authenticate(user=self.user)

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get('/api/orders/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        baseline = len(ctx.captured_queries)

        for _ in range(7):
            order = self._order()
            self._item(order, 1, True)
            self._item(order, 2, False)

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get('/api/orders/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            len(ctx.captured_queries), baseline,
            'query count grew with the number of orders - the prefetch or the '
            'Python bucketing was defeated somewhere',
        )


class CartAvailableStockTests(APITestCase):
    """CartItemSerializer.get_available_stock iterates variants.all() rather
    than calling .exists()/.filter(), which bypass the prefetch cache."""

    def setUp(self):
        self.user = User.objects.create_user(username='cs@example.com', password='x')
        self.category = Category.objects.create(name='CS', slug='cs', is_active=True)
        self.client.force_authenticate(user=self.user)

    def _product(self, slug):
        return Product.objects.create(
            name=slug, slug=slug, category=self.category, description='d',
            base_price=Decimal('100.00'), is_active=True)

    def _cart_items_by_product(self):
        response = self.client.get('/api/cart/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return {item['product_id']: item for item in response.data['items']}

    def test_line_with_explicit_variant_reports_that_variant_stock(self):
        product = self._product('cs-variant')
        variant = ProductVariant.objects.create(
            product=product, sku='CS-1', stock_quantity=7,
            price_adjustment=Decimal('0.00'))
        cart = Cart.objects.create(user=self.user)
        CartItem.objects.create(cart=cart, product=product, variant=variant, quantity=1)

        self.assertEqual(self._cart_items_by_product()[product.id]['available_stock'], 7)

    def test_line_without_variant_sums_only_available_variants(self):
        product = self._product('cs-sum')
        ProductVariant.objects.create(product=product, sku='CS-2', stock_quantity=4,
                                      price_adjustment=Decimal('0.00'), is_available=True)
        ProductVariant.objects.create(product=product, sku='CS-3', stock_quantity=6,
                                      price_adjustment=Decimal('0.00'), is_available=True)
        ProductVariant.objects.create(product=product, sku='CS-4', stock_quantity=99,
                                      price_adjustment=Decimal('0.00'), is_available=False)
        cart = Cart.objects.create(user=self.user)
        CartItem.objects.create(cart=cart, product=product, quantity=1)

        self.assertEqual(self._cart_items_by_product()[product.id]['available_stock'], 10)

    def test_product_with_no_variants_reports_zero(self):
        product = self._product('cs-none')
        cart = Cart.objects.create(user=self.user)
        CartItem.objects.create(cart=cart, product=product, quantity=1)

        self.assertEqual(self._cart_items_by_product()[product.id]['available_stock'], 0)

    def test_cart_query_count_does_not_grow_with_line_count(self):
        cart = Cart.objects.create(user=self.user)
        for i in range(3):
            product = self._product('cs-perf-%d' % i)
            variant = ProductVariant.objects.create(
                product=product, sku='CSP-%d' % i, stock_quantity=5,
                price_adjustment=Decimal('0.00'))
            CartItem.objects.create(cart=cart, product=product, variant=variant, quantity=1)

        with CaptureQueriesContext(connection) as ctx:
            self.assertEqual(self.client.get('/api/cart/').status_code, status.HTTP_200_OK)
        baseline = len(ctx.captured_queries)

        for i in range(3, 10):
            product = self._product('cs-perf-%d' % i)
            variant = ProductVariant.objects.create(
                product=product, sku='CSP-%d' % i, stock_quantity=5,
                price_adjustment=Decimal('0.00'))
            CartItem.objects.create(cart=cart, product=product, variant=variant, quantity=1)

        with CaptureQueriesContext(connection) as ctx:
            self.assertEqual(self.client.get('/api/cart/').status_code, status.HTTP_200_OK)
        self.assertEqual(
            len(ctx.captured_queries), baseline,
            'query count grew with the number of cart lines',
        )
