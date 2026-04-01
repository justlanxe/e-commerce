from decimal import Decimal

from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from orders.models import Order, OrderItem
from products.models import Category, Product


class ReviewDeletedProductHandlingTests(APITestCase):
	def setUp(self):
		self.user = User.objects.create_user(
			username='reviewer',
			email='reviewer@example.com',
			password='testpass123',
		)
		self.client.force_authenticate(user=self.user)
		self.category = Category.objects.create(name='Test Category')

	def _create_product(self, name='Test Product'):
		return Product.objects.create(
			name=name,
			description='Test description',
			base_price=Decimal('100.00'),
			category=self.category,
			image_url='https://example.com/product.jpg',
			is_active=True,
		)

	def _create_delivered_order(self):
		return Order.objects.create(
			user=self.user,
			status='delivered',
			subtotal=Decimal('100.00'),
			shipping_cost=Decimal('0.00'),
			total=Decimal('100.00'),
			shipping_recipient_name='Test User',
			shipping_phone='09123456789',
			shipping_street_address='123 Test St',
			shipping_barangay='Test Barangay',
			shipping_city='Test City',
			shipping_province='Test Province',
			shipping_region='Test Region',
			shipping_postal_code='1000',
			shipping_country='Philippines',
		)

	def _create_order_item(self, order, product, product_name='Test Product'):
		return OrderItem.objects.create(
			order=order,
			product=product,
			product_name=product_name,
			product_image='https://example.com/product.jpg',
			variant_info='',
			sku='TEST-SKU-1',
			unit_price=Decimal('100.00'),
			quantity=1,
			line_total=Decimal('100.00'),
		)

	def test_review_create_rejects_deleted_product_order_item(self):
		order = self._create_delivered_order()
		product = self._create_product(name='Deleted Product')
		order_item = self._create_order_item(order, product, product_name='Deleted Product')

		product.delete()
		order_item.refresh_from_db()

		response = self.client.post(
			'/api/reviews/',
			{
				'order_item_id': order_item.id,
				'rating': 5,
				'comment': 'Great product',
			},
			format='json',
		)

		self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
		self.assertIn('no longer available', str(response.data).lower())

	def test_reviewable_items_excludes_deleted_product_items(self):
		order = self._create_delivered_order()

		active_product = self._create_product(name='Active Product')
		deleted_product = self._create_product(name='Soon Deleted Product')

		active_item = self._create_order_item(order, active_product, product_name='Active Product')
		deleted_item = self._create_order_item(order, deleted_product, product_name='Soon Deleted Product')

		deleted_product.delete()
		deleted_item.refresh_from_db()

		response = self.client.get('/api/reviews/reviewable/')

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		returned_ids = [item['id'] for item in response.data]

		self.assertIn(active_item.id, returned_ids)
		self.assertNotIn(deleted_item.id, returned_ids)
