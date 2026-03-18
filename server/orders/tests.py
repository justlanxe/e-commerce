from decimal import Decimal

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from ecommerce.serializers import UserAddressCreateUpdateSerializer
from orders.models import Cart, CartItem, OrderItem
from products.models import Category, Product, ProductVariant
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
