from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from datetime import timedelta
from decimal import Decimal
from uuid import uuid4
from rest_framework import status
from rest_framework.test import APITestCase
from orders.models import Coupon, Order, OrderItem

from .models import Category, Product, ProductVariant, Promotion, StorefrontSettings, StorefrontSettingsRevision


class CustomizableProductsApiTests(APITestCase):
	def setUp(self):
		unique = uuid4().hex[:8]
		self.category = Category.objects.create(
			name=f"Kitchen Knives {unique}",
			slug=f"kitchen-knives-{unique}",
			is_active=True,
		)

	def test_customizable_endpoint_returns_only_active_customizable_products(self):
		user = User.objects.create_user(
			username="customizable_reader",
			email="customizable_reader@example.com",
			password="pass1234",
		)
		self.client.force_authenticate(user=user)

		Product.objects.create(
			name="Knife A",
			description="Customizable knife",
			base_price=100,
			category=self.category,
			is_active=True,
			is_customizable=True,
		)
		Product.objects.create(
			name="Knife B",
			description="Inactive customizable knife",
			base_price=100,
			category=self.category,
			status="inactive",
			is_active=False,
			is_customizable=True,
		)
		Product.objects.create(
			name="Knife C",
			description="Active but not customizable",
			base_price=100,
			category=self.category,
			is_active=True,
			is_customizable=False,
		)

		response = self.client.get("/api/products/customizable/")
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		names = {item["name"] for item in response.data["results"]}
		self.assertIn("Knife A", names)
		self.assertNotIn("Knife B", names)
		self.assertNotIn("Knife C", names)

	def test_supports_3d_requires_model_url(self):
		admin_user = User.objects.create_user(
			username="admin2",
			email="admin2@example.com",
			password="pass1234",
			is_staff=True,
		)
		self.client.force_authenticate(user=admin_user)

		payload = {
			"name": "3D Knife",
			"description": "Needs model URL",
			"base_price": "199.99",
			"category_id": self.category.id,
			"is_customizable": True,
			"image_url": "https://example.com/3d-knife-preview.png",
			"customization_supports_3d": True,
			"customization_3d_model_url": "",
			"is_active": True,
		}

		response = self.client.post("/api/products/", payload, format="json")
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertIn("customization_3d_model_url", response.data)

	def test_customizable_product_requires_preview_source(self):
		admin_user = User.objects.create_user(
			username="admin3",
			email="admin3@example.com",
			password="pass1234",
			is_staff=True,
		)
		self.client.force_authenticate(user=admin_user)

		payload = {
			"name": "Custom Knife No Preview",
			"description": "Missing preview fields",
			"base_price": "179.99",
			"category_id": self.category.id,
			"is_customizable": True,
			"customization_preview_image_url": "",
			"image_url": "",
			"is_active": True,
		}

		response = self.client.post("/api/products/", payload, format="json")
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertIn("customization_preview_image_url", response.data)


class WarehouseInventoryApiTests(APITestCase):
	def setUp(self):
		self.admin_user = User.objects.create_user(
			username="warehouse_admin",
			email="warehouse_admin@example.com",
			password="pass1234",
			is_staff=True,
		)
		self.client.force_authenticate(user=self.admin_user)

		unique = uuid4().hex[:8]
		self.category = Category.objects.create(
			name=f"Warehouse Category {unique}",
			slug=f"warehouse-category-{unique}",
			is_active=True,
		)
		self.product = Product.objects.create(
			name=f"Warehouse Product {unique}",
			description="Warehouse test product",
			base_price=100,
			category=self.category,
			is_active=True,
		)

	def test_create_and_list_warehouses_and_inventory(self):
		warehouse_response = self.client.post(
			"/api/warehouses/",
			{
				"name": "KST Main",
				"warehouse_role": "fulfillment",
				"address": "123 Warehouse Lane",
				"city": "Los Angeles",
				"state": "CA",
				"zip_code": "90001",
				"country": "United States",
				"manager": "Alex Manager",
				"phone": "+1 (555) 111-2222",
				"email": "manager@example.com",
				"capacity": 1000,
				"status": "active",
			},
			format="json",
		)

		self.assertEqual(warehouse_response.status_code, status.HTTP_201_CREATED)
		warehouse_id = warehouse_response.data["id"]

		inventory_response = self.client.post(
			"/api/warehouse-inventory/",
			{
				"warehouse": warehouse_id,
				"product": self.product.id,
				"external_product_id": "EXT-001",
				"product_name": self.product.name,
				"sku": "KST-001",
				"quantity": 120,
				"reserved_quantity": 10,
				"reorder_point": 20,
				"max_stock": 500,
				"unit_cost": "12.50",
				"supplier": "Supplier A",
				"category": "Kitchen",
			},
			format="json",
		)

		self.assertEqual(inventory_response.status_code, status.HTTP_201_CREATED)
		self.assertEqual(inventory_response.data["available_quantity"], 110)

		warehouses_response = self.client.get("/api/warehouses/")
		self.assertEqual(warehouses_response.status_code, status.HTTP_200_OK)
		warehouse_list = (
			warehouses_response.data.get("results", [])
			if isinstance(warehouses_response.data, dict)
			else warehouses_response.data
		)
		created_warehouse = next(
			(item for item in warehouse_list if str(item["id"]) == str(warehouse_id)),
			None,
		)
		self.assertIsNotNone(created_warehouse)
		self.assertEqual(created_warehouse["total_products"], 120)

		items_response = self.client.get("/api/warehouse-inventory/")
		self.assertEqual(items_response.status_code, status.HTTP_200_OK)
		item_list = (
			items_response.data.get("results", [])
			if isinstance(items_response.data, dict)
			else items_response.data
		)
		self.assertTrue(any(item.get("sku") == "KST-001" for item in item_list))

	def test_cannot_delete_warehouse_with_inventory(self):
		warehouse_response = self.client.post(
			"/api/warehouses/",
			{
				"name": "Mighty Mart Main",
				"warehouse_role": "supply",
				"address": "456 Supplier Road",
				"city": "Chicago",
				"state": "IL",
				"zip_code": "60601",
				"country": "United States",
				"capacity": 800,
				"status": "active",
			},
			format="json",
		)
		warehouse_id = warehouse_response.data["id"]

		self.client.post(
			"/api/warehouse-inventory/",
			{
				"warehouse": warehouse_id,
				"product_name": "Loose Product",
				"sku": "MM-001",
				"quantity": 25,
				"reserved_quantity": 0,
				"reorder_point": 5,
				"max_stock": 100,
				"unit_cost": "7.50",
				"supplier": "Supplier B",
				"category": "General",
			},
			format="json",
		)

		delete_response = self.client.delete(f"/api/warehouses/{warehouse_id}/")
		self.assertEqual(delete_response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertIn("Cannot delete warehouse", delete_response.data["error"])

	def test_retire_requires_reason(self):
		warehouse_response = self.client.post(
			"/api/warehouses/",
			{
				"name": "Reason Required Warehouse",
				"warehouse_role": "fulfillment",
				"address": "123 Test Ave",
				"city": "Cebu City",
				"state": "Cebu",
				"zip_code": "6000",
				"country": "Philippines",
				"capacity": 100,
				"status": "active",
			},
			format="json",
		)
		warehouse_id = warehouse_response.data["id"]

		retire_response = self.client.post(
			f"/api/warehouses/{warehouse_id}/retire/",
			{"mode": "deactivate", "reason": ""},
			format="json",
		)

		self.assertEqual(retire_response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertIn("reason is required", retire_response.data["error"].lower())

	def test_retire_deactivate_with_reason(self):
		warehouse_response = self.client.post(
			"/api/warehouses/",
			{
				"name": "Deactivate Warehouse",
				"warehouse_role": "fulfillment",
				"address": "456 Test Ave",
				"city": "Davao City",
				"state": "Davao del Sur",
				"zip_code": "8000",
				"country": "Philippines",
				"capacity": 120,
				"status": "active",
			},
			format="json",
		)
		warehouse_id = warehouse_response.data["id"]

		self.client.post(
			"/api/warehouse-inventory/",
			{
				"warehouse": warehouse_id,
				"product_name": "Deactivate Product",
				"sku": "DEACT-001",
				"quantity": 5,
				"reserved_quantity": 0,
				"reorder_point": 1,
				"max_stock": 20,
				"unit_cost": "5.00",
			},
			format="json",
		)

		reason = "Warehouse name typo in setup"
		retire_response = self.client.post(
			f"/api/warehouses/{warehouse_id}/retire/",
			{"mode": "deactivate", "reason": reason},
			format="json",
		)

		self.assertEqual(retire_response.status_code, status.HTTP_200_OK)
		self.assertEqual(retire_response.data["status"], "deactivated")
		self.assertEqual(retire_response.data["warehouse"]["status"], "inactive")
		self.assertIn(reason, retire_response.data["warehouse"]["description"])

	def test_inventory_create_auto_creates_and_syncs_default_variant_stock(self):
		warehouse_response = self.client.post(
			"/api/warehouses/",
			{
				"name": "Sync KST",
				"warehouse_role": "fulfillment",
				"address": "123 Sync Lane",
				"city": "Quezon City",
				"state": "NCR",
				"zip_code": "1100",
				"country": "Philippines",
				"capacity": 1500,
				"status": "active",
			},
			format="json",
		)
		warehouse_id = warehouse_response.data["id"]

		create_response = self.client.post(
			"/api/warehouse-inventory/",
			{
				"warehouse": warehouse_id,
				"product": self.product.id,
				"product_name": self.product.name,
				"sku": "SYNC-001",
				"quantity": 100,
				"reserved_quantity": 15,
				"reorder_point": 20,
				"max_stock": 200,
				"unit_cost": "10.00",
			},
			format="json",
		)

		self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)

		self.product.refresh_from_db()
		self.assertEqual(self.product.variants.count(), 1)
		variant = self.product.variants.first()
		self.assertIsNotNone(variant)
		self.assertEqual(variant.stock_quantity, 85)
		self.assertTrue(variant.is_available)

	def test_inventory_update_and_delete_sync_existing_variant_stock(self):
		warehouse_response = self.client.post(
			"/api/warehouses/",
			{
				"name": "Sync Main",
				"warehouse_role": "fulfillment",
				"address": "789 Sync Street",
				"city": "Makati",
				"state": "NCR",
				"zip_code": "1200",
				"country": "Philippines",
				"capacity": 1200,
				"status": "active",
			},
			format="json",
		)
		warehouse_id = warehouse_response.data["id"]

		variant = ProductVariant.objects.create(
			product=self.product,
			sku="SYNC-EXISTING-001",
			stock_quantity=5,
			is_available=True,
		)

		create_response = self.client.post(
			"/api/warehouse-inventory/",
			{
				"warehouse": warehouse_id,
				"product": self.product.id,
				"product_name": self.product.name,
				"sku": "SYNC-EXISTING-001",
				"quantity": 40,
				"reserved_quantity": 10,
				"reorder_point": 5,
				"max_stock": 120,
				"unit_cost": "8.50",
			},
			format="json",
		)

		self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
		inventory_id = create_response.data["id"]

		variant.refresh_from_db()
		self.assertEqual(variant.stock_quantity, 30)

		update_response = self.client.patch(
			f"/api/warehouse-inventory/{inventory_id}/",
			{
				"quantity": 12,
				"reserved_quantity": 12,
			},
			format="json",
		)
		self.assertEqual(update_response.status_code, status.HTTP_200_OK)

		variant.refresh_from_db()
		self.assertEqual(variant.stock_quantity, 0)
		self.assertFalse(variant.is_available)

	def test_warehouse_flow_reorder_receive_adjust_and_movements(self):
		first = self.client.post(
			"/api/warehouses/",
			{
				"name": "Flow A",
				"warehouse_role": "supply",
				"address": "A Street",
				"city": "City A",
				"state": "ST",
				"capacity": 100,
				"flow_position": 20,
			},
			format="json",
		)
		second = self.client.post(
			"/api/warehouses/",
			{
				"name": "Flow B",
				"warehouse_role": "fulfillment",
				"address": "B Street",
				"city": "City B",
				"state": "ST",
				"capacity": 100,
				"flow_position": 10,
			},
			format="json",
		)

		self.assertEqual(first.status_code, status.HTTP_201_CREATED)
		self.assertEqual(second.status_code, status.HTTP_201_CREATED)

		reorder_response = self.client.post(
			"/api/warehouses/reorder-flow/",
			{
				"items": [
					{"id": first.data["id"], "flow_position": 1},
					{"id": second.data["id"], "flow_position": 2},
				]
			},
			format="json",
		)
		self.assertEqual(reorder_response.status_code, status.HTTP_200_OK)
		self.assertEqual(reorder_response.data[0]["id"], first.data["id"])

		inventory_response = self.client.post(
			"/api/warehouse-inventory/",
			{
				"warehouse": first.data["id"],
				"product": self.product.id,
				"product_name": self.product.name,
				"sku": "FLOW-001",
				"quantity": 10,
				"reserved_quantity": 0,
				"reorder_point": 2,
				"max_stock": 100,
				"unit_cost": "10.00",
			},
			format="json",
		)
		self.assertEqual(inventory_response.status_code, status.HTTP_201_CREATED)
		inventory_id = inventory_response.data["id"]

		receive_response = self.client.post(
			f"/api/warehouse-inventory/{inventory_id}/receive/",
			{"quantity": 10, "unit_cost": "14.00", "notes": "supplier receipt"},
			format="json",
		)
		self.assertEqual(receive_response.status_code, status.HTTP_200_OK)
		self.assertEqual(receive_response.data["movement"]["movement_type"], "receipt")

		adjust_response = self.client.post(
			f"/api/warehouse-inventory/{inventory_id}/adjust/",
			{"quantity": 15, "notes": "cycle count"},
			format="json",
		)
		self.assertEqual(adjust_response.status_code, status.HTTP_200_OK)
		self.assertEqual(adjust_response.data["movement"]["movement_type"], "adjustment")

		movements_response = self.client.get("/api/warehouse-inventory/movements/?sku=FLOW-001")
		self.assertEqual(movements_response.status_code, status.HTTP_200_OK)
		self.assertGreaterEqual(len(movements_response.data), 2)

	def test_transfer_creates_transfer_movement_entries(self):
		source = self.client.post(
			"/api/warehouses/",
			{
				"name": "Source Warehouse",
				"warehouse_role": "supply",
				"address": "Source",
				"city": "A",
				"state": "ST",
				"capacity": 500,
			},
			format="json",
		)
		target = self.client.post(
			"/api/warehouses/",
			{
				"name": "Target Warehouse",
				"warehouse_role": "fulfillment",
				"address": "Target",
				"city": "B",
				"state": "ST",
				"capacity": 500,
			},
			format="json",
		)

		item = self.client.post(
			"/api/warehouse-inventory/",
			{
				"warehouse": source.data["id"],
				"product": self.product.id,
				"product_name": self.product.name,
				"sku": "MOVE-001",
				"quantity": 30,
				"reserved_quantity": 0,
				"reorder_point": 5,
				"max_stock": 100,
				"unit_cost": "11.00",
			},
			format="json",
		)

		transfer = self.client.post(
			f"/api/warehouse-inventory/{item.data['id']}/transfer/",
			{"target_warehouse_id": target.data["id"], "quantity": 12},
			format="json",
		)

		self.assertEqual(transfer.status_code, status.HTTP_200_OK)
		self.assertEqual(transfer.data["source_movement"]["movement_type"], "transfer_out")
		self.assertEqual(transfer.data["target_movement"]["movement_type"], "transfer_in")

	def test_inventory_summary_returns_sales_spend_income_fields(self):
		warehouse = self.client.post(
			"/api/warehouses/",
			{
				"name": "Summary Warehouse",
				"warehouse_role": "fulfillment",
				"address": "Summary",
				"city": "C",
				"state": "ST",
				"capacity": 900,
			},
			format="json",
		)

		self.client.post(
			"/api/warehouse-inventory/",
			{
				"warehouse": warehouse.data["id"],
				"product": self.product.id,
				"product_name": self.product.name,
				"sku": "SUM-001",
				"quantity": 100,
				"reserved_quantity": 0,
				"reorder_point": 10,
				"max_stock": 300,
				"unit_cost": "20.00",
			},
			format="json",
		)

		order = Order.objects.create(
			user=self.admin_user,
			status="delivered",
			subtotal=Decimal("500.00"),
			shipping_cost=Decimal("0.00"),
			total=Decimal("500.00"),
			shipping_recipient_name="Test User",
			shipping_phone="",
			shipping_street_address="Street",
			shipping_barangay="Barangay",
			shipping_city="City",
			shipping_region="Region",
			shipping_postal_code="1000",
		)
		OrderItem.objects.create(
			order=order,
			product=self.product,
			product_name=self.product.name,
			sku="SUM-001",
			unit_price=Decimal("50.00"),
			quantity=5,
			cogs_unit_snapshot=Decimal("22.50"),
			cogs_total_snapshot=Decimal("112.50"),
		)

		summary = self.client.get("/api/warehouse-inventory/summary/")
		self.assertEqual(summary.status_code, status.HTTP_200_OK)
		self.assertIn("sales_delivered", summary.data)
		self.assertIn("cogs_delivered", summary.data)
		self.assertIn("gross_income_delivered", summary.data)
		self.assertIn("current_inventory_value", summary.data)
		self.assertEqual(summary.data["cogs_delivered"], 112.5)
		self.assertEqual(summary.data["gross_income_delivered"], 387.5)
		self.assertEqual(summary.data["delivered_items_without_cogs"], 0)


class ProductAssetUploadApiTests(APITestCase):
	def setUp(self):
		self.admin_user = User.objects.create_user(
			username="asset_admin",
			email="asset_admin@example.com",
			password="pass1234",
			is_staff=True,
		)
		self.client.force_authenticate(user=self.admin_user)

	def test_upload_image_asset_returns_public_url(self):
		file = SimpleUploadedFile(
			"product.png",
			b"fake-image-content",
			content_type="image/png",
		)

		response = self.client.post(
			"/api/products/upload-asset/",
			{"asset_type": "image", "file": file},
		)

		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		self.assertEqual(response.data.get("asset_type"), "image")
		self.assertTrue(str(response.data.get("asset_url", "")).startswith("http"))
		self.assertIn("image_url", response.data)

	def test_upload_model_asset_rejects_wrong_extension(self):
		file = SimpleUploadedFile(
			"not-a-model.txt",
			b"fake-model-content",
			content_type="text/plain",
		)

		response = self.client.post(
			"/api/products/upload-asset/",
			{"asset_type": "model", "file": file},
		)

		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertIn("error", response.data)


class StorefrontSettingsApiTests(APITestCase):
	def setUp(self):
		self.admin_user = User.objects.create_user(
			username="storefront_admin",
			email="storefront_admin@example.com",
			password="pass1234",
			is_staff=True,
		)
		self.regular_user = User.objects.create_user(
			username="storefront_viewer",
			email="storefront_viewer@example.com",
			password="pass1234",
		)

		unique = uuid4().hex[:8]
		self.category_a = Category.objects.create(
			name=f"Hero A {unique}",
			slug=f"hero-a-{unique}",
			is_active=True,
			display_order=1,
		)
		self.category_b = Category.objects.create(
			name=f"Hero B {unique}",
			slug=f"hero-b-{unique}",
			is_active=True,
			display_order=2,
		)

	def test_get_storefront_settings_returns_fallback_categories(self):
		response = self.client.get("/api/storefront-settings/")

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertEqual(response.data["source"], "fallback")
		self.assertIn(self.category_a.slug, response.data["hero_category_slugs"])

	def test_admin_can_update_hero_category_slugs(self):
		self.client.force_authenticate(user=self.admin_user)

		response = self.client.patch(
			"/api/storefront-settings/",
			{
				"hero_category_slugs": [
					self.category_b.slug,
					self.category_a.slug,
				],
			},
			format="json",
		)

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertEqual(response.data["source"], "custom")
		self.assertEqual(
			response.data["hero_category_slugs"],
			[self.category_b.slug, self.category_a.slug],
		)

		stored = StorefrontSettings.get_solo()
		self.assertEqual(stored.hero_category_slugs, [self.category_b.slug, self.category_a.slug])

	def test_non_admin_cannot_update_storefront_settings(self):
		self.client.force_authenticate(user=self.regular_user)

		response = self.client.patch(
			"/api/storefront-settings/",
			{"hero_category_slugs": [self.category_a.slug]},
			format="json",
		)

		self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

	def test_admin_can_update_site_branding(self):
		self.client.force_authenticate(user=self.admin_user)

		response = self.client.patch(
			"/api/storefront-settings/",
			{
				"site_name": "  KST Merchandising  ",
				"site_logo_url": "https://cdn.example.com/logo.png",
				"hero_headline": "Make It Yours",
				"hero_subtitle": "Design personalized products.",
				"hero_image_url": "https://cdn.example.com/hero.jpg",
			},
			format="json",
		)

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertEqual(response.data["site_name"], "KST Merchandising")
		self.assertEqual(response.data["site_logo_url"], "https://cdn.example.com/logo.png")
		self.assertEqual(response.data["hero_image_url"], "https://cdn.example.com/hero.jpg")

		stored = StorefrontSettings.get_solo()
		self.assertEqual(stored.site_name, "KST Merchandising")
		self.assertEqual(stored.hero_headline, "Make It Yours")
		self.assertEqual(stored.hero_image_url, "https://cdn.example.com/hero.jpg")

	def test_branding_rejects_overlong_hero_image_url(self):
		self.client.force_authenticate(user=self.admin_user)

		response = self.client.patch(
			"/api/storefront-settings/",
			{"hero_image_url": "https://cdn.example.com/" + ("a" * 500)},
			format="json",
		)

		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertEqual(StorefrontSettings.get_solo().hero_image_url, "")

	def test_branding_rejects_non_string_values(self):
		self.client.force_authenticate(user=self.admin_user)

		response = self.client.patch(
			"/api/storefront-settings/",
			{"site_name": 123},
			format="json",
		)

		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_admin_can_update_sample_designs(self):
		self.client.force_authenticate(user=self.admin_user)
		product = Product.objects.create(
			name="Sample Board",
			description="Board",
			base_price=Decimal("100.00"),
			category=self.category_a,
			status="active",
		)

		response = self.client.patch(
			"/api/storefront-settings/",
			{
				"sample_designs": [
					{
						"id": "abc123",
						"title": "Family Name Board",
						"description": "Engraved chopping board.",
						"image_url": "https://cdn.example.com/sample1.png",
						"product_slug": product.slug,
					},
					{
						"title": "Minimal Mug Lid",
						"image_url": "https://cdn.example.com/sample2.png",
					},
				],
			},
			format="json",
		)

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		samples = response.data["sample_designs"]
		self.assertEqual(len(samples), 2)
		self.assertEqual(samples[0]["product_slug"], product.slug)
		self.assertEqual(samples[1]["description"], "")

		stored = StorefrontSettings.get_solo()
		self.assertEqual(len(stored.sample_designs), 2)

	def test_sample_designs_reject_missing_image(self):
		self.client.force_authenticate(user=self.admin_user)

		response = self.client.patch(
			"/api/storefront-settings/",
			{"sample_designs": [{"title": "No image"}]},
			format="json",
		)

		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_sample_designs_reject_unknown_product_slug(self):
		self.client.force_authenticate(user=self.admin_user)

		response = self.client.patch(
			"/api/storefront-settings/",
			{
				"sample_designs": [
					{
						"title": "Broken link",
						"image_url": "https://cdn.example.com/sample.png",
						"product_slug": "does-not-exist",
					},
				],
			},
			format="json",
		)

		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class StorefrontSettingsRevisionApiTests(APITestCase):
	def setUp(self):
		self.admin_user = User.objects.create_user(
			username="revision_admin",
			email="revision_admin@example.com",
			password="pass1234",
			is_staff=True,
		)
		self.regular_user = User.objects.create_user(
			username="revision_viewer",
			email="revision_viewer@example.com",
			password="pass1234",
		)

	def _patch_branding(self, site_name):
		return self.client.patch(
			"/api/storefront-settings/",
			{"site_name": site_name},
			format="json",
		)

	def test_saving_settings_creates_a_snapshot_of_previous_state(self):
		self.client.force_authenticate(user=self.admin_user)

		self._patch_branding("First Name")
		self._patch_branding("Second Name")

		revisions = StorefrontSettingsRevision.objects.order_by("-created_at", "-id")
		self.assertEqual(revisions.count(), 2)
		latest = revisions.first()
		self.assertEqual(latest.section, "branding")
		self.assertEqual(latest.saved_by_email, "revision_admin@example.com")
		# The newest snapshot holds the state BEFORE the second save.
		self.assertEqual(latest.data["site_name"], "First Name")

	def test_admin_can_list_revisions(self):
		self.client.force_authenticate(user=self.admin_user)
		self._patch_branding("Snapshot Me")

		response = self.client.get("/api/storefront-settings/revisions/")

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertEqual(len(response.data["results"]), 1)
		self.assertEqual(response.data["results"][0]["section"], "branding")
		self.assertNotIn("data", response.data["results"][0])

	def test_restore_reapplies_snapshot_and_snapshots_current_state(self):
		self.client.force_authenticate(user=self.admin_user)

		self._patch_branding("Original Name")
		self._patch_branding("Broken Name")

		revision = (
			StorefrontSettingsRevision.objects
			.order_by("-created_at", "-id")
			.first()
		)
		self.assertEqual(revision.data["site_name"], "Original Name")

		response = self.client.post(
			f"/api/storefront-settings/revisions/{revision.id}/restore/",
		)

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertEqual(response.data["site_name"], "Original Name")

		stored = StorefrontSettings.get_solo()
		self.assertEqual(stored.site_name, "Original Name")

		# Restore snapshots the pre-restore state so it can be undone.
		latest = StorefrontSettingsRevision.objects.order_by("-created_at", "-id").first()
		self.assertEqual(latest.section, "restore")
		self.assertEqual(latest.data["site_name"], "Broken Name")

	def test_restore_unknown_revision_returns_404(self):
		self.client.force_authenticate(user=self.admin_user)

		response = self.client.post("/api/storefront-settings/revisions/999999/restore/")

		self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

	def test_non_admin_cannot_list_or_restore_revisions(self):
		self.client.force_authenticate(user=self.regular_user)

		list_response = self.client.get("/api/storefront-settings/revisions/")
		restore_response = self.client.post("/api/storefront-settings/revisions/1/restore/")

		self.assertEqual(list_response.status_code, status.HTTP_403_FORBIDDEN)
		self.assertEqual(restore_response.status_code, status.HTTP_403_FORBIDDEN)

	def test_revisions_are_pruned_to_limit(self):
		self.client.force_authenticate(user=self.admin_user)

		for index in range(25):
			self._patch_branding(f"Name {index}")

		self.assertLessEqual(StorefrontSettingsRevision.objects.count(), 20)


class PromotionScheduleTests(APITestCase):
	"""The active feed must resolve the schedule server-side."""

	def setUp(self):
		self.now = timezone.now()

	def _create(self, **overrides):
		defaults = {
			'name': 'Test promo',
			'kind': Promotion.KIND_ANNOUNCEMENT,
			'message': 'Free shipping',
			'placement': Promotion.PLACEMENT_GLOBAL,
		}
		defaults.update(overrides)
		return Promotion.objects.create(**defaults)

	def test_active_endpoint_is_public(self):
		self._create()
		response = self.client.get('/api/promotions/active/')
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertEqual(len(response.data), 1)

	def test_inactive_promotion_is_excluded(self):
		self._create(is_active=False)
		response = self.client.get('/api/promotions/active/')
		self.assertEqual(response.data, [])

	def test_promotion_before_start_date_is_excluded(self):
		self._create(starts_at=self.now + timedelta(days=1))
		response = self.client.get('/api/promotions/active/')
		self.assertEqual(response.data, [])

	def test_promotion_after_end_date_is_excluded(self):
		self._create(ends_at=self.now - timedelta(hours=1))
		response = self.client.get('/api/promotions/active/')
		self.assertEqual(response.data, [])

	def test_promotion_inside_window_is_included(self):
		self._create(
			starts_at=self.now - timedelta(days=1),
			ends_at=self.now + timedelta(days=1),
		)
		response = self.client.get('/api/promotions/active/')
		self.assertEqual(len(response.data), 1)

	def test_higher_priority_is_returned_first(self):
		self._create(name='Low', message='Low', priority=1)
		self._create(name='High', message='High', priority=10)
		response = self.client.get('/api/promotions/active/')
		self.assertEqual([item['message'] for item in response.data], ['High', 'Low'])

	def test_public_payload_omits_schedule_and_internal_name(self):
		self._create(starts_at=self.now - timedelta(days=1))
		response = self.client.get('/api/promotions/active/')
		payload = response.data[0]
		self.assertNotIn('name', payload)
		self.assertNotIn('starts_at', payload)
		self.assertNotIn('ends_at', payload)
		# The client keys dismissals on updated_at, so it must be present.
		self.assertIn('updated_at', payload)


class PromotionPlacementTests(APITestCase):
	def setUp(self):
		self.global_promo = Promotion.objects.create(
			name='Global',
			message='Global',
			placement=Promotion.PLACEMENT_GLOBAL,
		)
		self.home_promo = Promotion.objects.create(
			name='Home',
			message='Home',
			placement=Promotion.PLACEMENT_HOME,
		)
		self.category_promo = Promotion.objects.create(
			name='Category',
			message='Category',
			placement=Promotion.PLACEMENT_CATEGORY,
			category_slugs=['chopping-boards'],
		)

	def test_global_promotion_shows_on_every_placement(self):
		for placement in ('home', 'category'):
			response = self.client.get('/api/promotions/active/?placement=' + placement)
			messages = [item['message'] for item in response.data]
			self.assertIn('Global', messages)

	def test_home_placement_excludes_category_promotion(self):
		response = self.client.get('/api/promotions/active/?placement=home')
		messages = [item['message'] for item in response.data]
		self.assertIn('Home', messages)
		self.assertNotIn('Category', messages)

	def test_category_promotion_respects_slug_targeting(self):
		matching = self.client.get(
			'/api/promotions/active/?placement=category&category=chopping-boards'
		)
		self.assertIn('Category', [item['message'] for item in matching.data])

		other = self.client.get('/api/promotions/active/?placement=category&category=mugs')
		self.assertNotIn('Category', [item['message'] for item in other.data])

	def test_untargeted_category_promotion_shows_on_all_categories(self):
		self.category_promo.category_slugs = []
		self.category_promo.save(update_fields=['category_slugs'])
		response = self.client.get('/api/promotions/active/?placement=category&category=mugs')
		self.assertIn('Category', [item['message'] for item in response.data])

	def test_invalid_placement_is_rejected(self):
		response = self.client.get('/api/promotions/active/?placement=nowhere')
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_kind_filter_narrows_results(self):
		Promotion.objects.create(
			name='Banner',
			kind=Promotion.KIND_BANNER,
			message='Banner',
			image_url='https://example.com/banner.png',
			placement=Promotion.PLACEMENT_GLOBAL,
		)
		response = self.client.get('/api/promotions/active/?kind=banner')
		self.assertEqual([item['message'] for item in response.data], ['Banner'])


class PromotionAdminApiTests(APITestCase):
	def setUp(self):
		self.admin_user = User.objects.create_user(
			username='promo_admin',
			email='promo_admin@example.com',
			password='pass1234',
			is_staff=True,
		)
		self.regular_user = User.objects.create_user(
			username='promo_shopper',
			email='promo_shopper@example.com',
			password='pass1234',
		)

	def test_listing_promotions_requires_admin(self):
		response = self.client.get('/api/promotions/')
		self.assertIn(
			response.status_code,
			(status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
		)

		self.client.force_authenticate(user=self.regular_user)
		response = self.client.get('/api/promotions/')
		self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

	def test_admin_can_create_promotion(self):
		# The advertised code must resolve to a real coupon, so create it first.
		Coupon.objects.create(
			code='HOLIDAY20',
			discount_type='percentage',
			value=Decimal('20'),
		)
		self.client.force_authenticate(user=self.admin_user)
		response = self.client.post(
			'/api/promotions/',
			{
				'name': 'Holiday sale',
				'kind': 'announcement',
				'message': '20% off everything',
				'discount_code': 'HOLIDAY20',
				'cta_label': 'Shop now',
				'cta_url': '/category/all',
				'placement': 'global',
				'style': 'sale',
			},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		self.assertTrue(Promotion.objects.filter(name='Holiday sale').exists())

	def test_announcement_without_message_is_rejected(self):
		self.client.force_authenticate(user=self.admin_user)
		response = self.client.post(
			'/api/promotions/',
			{'name': 'Empty', 'kind': 'announcement', 'message': ''},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_cta_label_without_url_is_rejected(self):
		self.client.force_authenticate(user=self.admin_user)
		response = self.client.post(
			'/api/promotions/',
			{
				'name': 'Dangling CTA',
				'kind': 'announcement',
				'message': 'Sale',
				'cta_label': 'Shop now',
				'cta_url': '',
			},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_end_date_before_start_date_is_rejected(self):
		self.client.force_authenticate(user=self.admin_user)
		now = timezone.now()
		response = self.client.post(
			'/api/promotions/',
			{
				'name': 'Backwards',
				'kind': 'announcement',
				'message': 'Sale',
				'starts_at': (now + timedelta(days=2)).isoformat(),
				'ends_at': (now + timedelta(days=1)).isoformat(),
			},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_admin_can_update_promotion_message(self):
		promotion = Promotion.objects.create(name='Sale', message='20% off')
		self.client.force_authenticate(user=self.admin_user)
		response = self.client.patch(
			'/api/promotions/' + str(promotion.id) + '/',
			{'message': '25% off'},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		promotion.refresh_from_db()
		self.assertEqual(promotion.message, '25% off')

	def test_admin_list_exposes_is_live(self):
		Promotion.objects.create(
			name='Expired',
			message='Old sale',
			ends_at=timezone.now() - timedelta(days=1),
		)
		self.client.force_authenticate(user=self.admin_user)
		response = self.client.get('/api/promotions/')
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertFalse(response.data[0]['is_live'])


class ProductSaleApiTests(APITestCase):
	"""Admin write path for sale pricing.

	These exist because the sale checks were once added as a second validate()
	on ProductCreateSerializer, which Python silently shadowed with the
	existing one — the rules looked present but never ran.
	"""

	def setUp(self):
		unique = uuid4().hex[:8]
		self.admin_user = User.objects.create_user(
			username=f'sale_admin_{unique}',
			email=f'sale_admin_{unique}@example.com',
			password='pass1234',
			is_staff=True,
		)
		self.category = Category.objects.create(
			name=f'Sale API {unique}',
			slug=f'sale-api-{unique}',
			is_active=True,
		)
		self.product = Product.objects.create(
			name='API Sale Board',
			description='d',
			base_price=Decimal('599.00'),
			category=self.category,
			is_active=True,
		)
		self.client.force_authenticate(user=self.admin_user)

	def test_admin_can_set_sale_price(self):
		response = self.client.patch(
			f'/api/products/{self.product.id}/',
			{'sale_price': '449.00'},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.product.refresh_from_db()
		self.assertEqual(self.product.sale_price, Decimal('449.00'))
		self.assertTrue(self.product.is_on_sale)

	def test_sale_price_above_regular_price_is_rejected(self):
		response = self.client.patch(
			f'/api/products/{self.product.id}/',
			{'sale_price': '999.00'},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertIn('sale_price', response.data)
		self.product.refresh_from_db()
		self.assertIsNone(self.product.sale_price)

	def test_sale_price_equal_to_regular_price_is_rejected(self):
		response = self.client.patch(
			f'/api/products/{self.product.id}/',
			{'sale_price': '599.00'},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_sale_end_before_start_is_rejected(self):
		now = timezone.now()
		response = self.client.patch(
			f'/api/products/{self.product.id}/',
			{
				'sale_price': '449.00',
				'sale_starts_at': (now + timedelta(days=2)).isoformat(),
				'sale_ends_at': (now + timedelta(days=1)).isoformat(),
			},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

	def test_clearing_sale_price_removes_the_sale(self):
		self.product.sale_price = Decimal('449.00')
		self.product.save()

		response = self.client.patch(
			f'/api/products/{self.product.id}/',
			{'sale_price': None},
			format='json',
		)
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.product.refresh_from_db()
		self.assertIsNone(self.product.sale_price)
		self.assertFalse(self.product.is_on_sale)

	def test_detail_response_exposes_sale_fields(self):
		self.product.sale_price = Decimal('449.00')
		self.product.save()
		response = self.client.get(f'/api/products/{self.product.id}/')
		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.assertEqual(Decimal(str(response.data['effective_price'])), Decimal('449.00'))
		self.assertTrue(response.data['is_on_sale'])

	def test_variant_exposes_original_price_while_on_sale(self):
		variant = ProductVariant.objects.create(
			product=self.product,
			sku=f'SALEVAR-{uuid4().hex[:6]}',
			price_adjustment=Decimal('100.00'),
			stock_quantity=5,
			is_available=True,
		)
		self.product.sale_price = Decimal('449.00')
		self.product.save()

		response = self.client.get(f'/api/products/{self.product.id}/')
		payload = next(v for v in response.data['variants'] if v['id'] == variant.id)
		self.assertEqual(Decimal(str(payload['price'])), Decimal('549.00'))
		self.assertEqual(Decimal(str(payload['original_price'])), Decimal('699.00'))


class PromotionCouponLinkTests(APITestCase):
	"""A promo may only advertise a code that actually exists."""

	def setUp(self):
		unique = uuid4().hex[:8]
		self.admin_user = User.objects.create_user(
			username=f'promo_link_admin_{unique}',
			email=f'promo_link_{unique}@example.com',
			password='pass1234',
			is_staff=True,
		)
		self.client.force_authenticate(user=self.admin_user)
		self.coupon = Coupon.objects.create(
			code='SAVE20',
			discount_type='percentage',
			value=Decimal('20'),
		)

	def _create_promotion(self, code):
		return self.client.post(
			'/api/promotions/',
			{
				'name': 'Linked promo',
				'kind': 'announcement',
				'message': '20% off',
				'discount_code': code,
			},
			format='json',
		)

	def test_promotion_can_reference_an_existing_coupon(self):
		response = self._create_promotion('SAVE20')
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		self.assertEqual(response.data['discount_code'], 'SAVE20')

	def test_code_is_normalized_to_uppercase(self):
		response = self._create_promotion('save20')
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		self.assertEqual(response.data['discount_code'], 'SAVE20')

	def test_typo_code_is_rejected(self):
		"""The exact bug this replaced: SAVE2O instead of SAVE20."""
		response = self._create_promotion('SAVE2O')
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertIn('discount_code', response.data)

	def test_blank_code_is_allowed(self):
		response = self._create_promotion('')
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		self.assertEqual(response.data['discount_code'], '')

	def test_status_reports_live_for_a_usable_coupon(self):
		self._create_promotion('SAVE20')
		listing = self.client.get('/api/promotions/')
		self.assertEqual(listing.data[0]['discount_code_status'], 'live')

	def test_status_reports_missing_when_coupon_is_deleted(self):
		self._create_promotion('SAVE20')
		self.coupon.delete()
		listing = self.client.get('/api/promotions/')
		self.assertEqual(listing.data[0]['discount_code_status'], 'missing')

	def test_status_reports_expired_coupon(self):
		self._create_promotion('SAVE20')
		self.coupon.expires_at = timezone.now() - timedelta(days=1)
		self.coupon.save()
		listing = self.client.get('/api/promotions/')
		self.assertEqual(listing.data[0]['discount_code_status'], 'expired')

	def test_status_reports_inactive_coupon(self):
		self._create_promotion('SAVE20')
		self.coupon.is_active = False
		self.coupon.save()
		listing = self.client.get('/api/promotions/')
		self.assertEqual(listing.data[0]['discount_code_status'], 'inactive')

	def test_status_reports_used_up_coupon(self):
		self._create_promotion('SAVE20')
		Coupon.objects.filter(pk=self.coupon.pk).update(max_uses=5, used_count=5)
		listing = self.client.get('/api/promotions/')
		self.assertEqual(listing.data[0]['discount_code_status'], 'used_up')

	def test_status_is_none_without_a_code(self):
		self._create_promotion('')
		listing = self.client.get('/api/promotions/')
		self.assertEqual(listing.data[0]['discount_code_status'], 'none')
