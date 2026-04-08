from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from uuid import uuid4
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Category, Product, ProductVariant, StorefrontSettings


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
			customization_product_type="knife-handle",
		)
		Product.objects.create(
			name="Knife B",
			description="Inactive customizable knife",
			base_price=100,
			category=self.category,
			is_active=False,
			is_customizable=True,
			customization_product_type="knife-handle",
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
		names = {item["name"] for item in response.data}
		self.assertIn("Knife A", names)
		self.assertNotIn("Knife B", names)
		self.assertNotIn("Knife C", names)

	def test_create_personalized_product_auto_sets_customizable_type(self):
		admin_user = User.objects.create_user(
			username="admin",
			email="admin@example.com",
			password="pass1234",
			is_staff=True,
		)
		self.client.force_authenticate(user=admin_user)

		payload = {
			"name": "Chef Knife",
			"description": "Custom chef knife",
			"base_price": "149.99",
			"category_id": self.category.id,
			"is_personalized": True,
			"image_url": "https://example.com/chef-knife-preview.png",
			"is_active": True,
		}

		response = self.client.post("/api/products/", payload, format="json")
		self.assertEqual(response.status_code, status.HTTP_201_CREATED)
		self.assertEqual(response.data["is_customizable"], True)
		self.assertEqual(response.data["customization_product_type"], "knife-handle")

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
			"customization_product_type": "knife-handle",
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
			"customization_product_type": "knife-handle",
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
				"warehouse_type": "kst",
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
				"warehouse_type": "mighty-mart",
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

	def test_inventory_create_auto_creates_and_syncs_default_variant_stock(self):
		warehouse_response = self.client.post(
			"/api/warehouses/",
			{
				"name": "Sync KST",
				"warehouse_type": "kst",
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
				"warehouse_type": "kst",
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

		delete_response = self.client.delete(f"/api/warehouse-inventory/{inventory_id}/")
		self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)

		variant.refresh_from_db()
		self.assertEqual(variant.stock_quantity, 0)
		self.assertFalse(variant.is_available)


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
