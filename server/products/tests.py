from django.contrib.auth.models import User
from uuid import uuid4
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Category, Product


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
			"customization_supports_3d": True,
			"customization_3d_model_url": "",
			"is_active": True,
		}

		response = self.client.post("/api/products/", payload, format="json")
		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertIn("customization_3d_model_url", response.data)
