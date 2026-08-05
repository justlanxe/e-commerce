from decimal import Decimal

from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase

from orders.models import Order, OrderItem
from products.models import Category, Product
from reviews.models import Review
from reviews.views import ReviewViewSet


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


class ReviewAdminEndpointAuthorizationTests(APITestCase):
	"""The /reviews/admin/* actions must be staff-only.

	Regression cover for a real privilege escalation: every one of these
	actions carried `permission_classes=[IsAdminUser]` on its @action
	decorator, but ReviewViewSet overrides get_permissions(), and DRF ignores
	the decorator kwarg when it does. The decorators were dead code and any
	signed-in customer could approve, reject, and read every review.
	"""

	def setUp(self):
		self.customer = User.objects.create_user(
			username='rv-customer', email='rv-customer@example.com', password='x',
		)
		self.admin = User.objects.create_user(
			username='rv-admin', email='rv-admin@example.com', password='x',
			is_staff=True,
		)
		self.category = Category.objects.create(name='Review Authz Category')
		self.product = Product.objects.create(
			name='Review Authz Product',
			description='d',
			base_price=Decimal('100.00'),
			category=self.category,
			is_active=True,
		)
		self.review = Review.objects.create(
			user=self.customer,
			product=self.product,
			rating=5,
			comment='pending moderation',
			is_approved=False,
		)

	def _admin_endpoints(self):
		"""(label, http method, url) for every admin-only review endpoint."""
		return [
			('list_all', 'get', '/api/reviews/admin/all/'),
			('create_external', 'post', '/api/reviews/admin/create-external/'),
			('approve', 'post', f'/api/reviews/{self.review.id}/admin/approve/'),
			('reject', 'post', f'/api/reviews/{self.review.id}/admin/reject/'),
			('toggle_landing', 'post', f'/api/reviews/{self.review.id}/admin/toggle-landing/'),
		]

	def test_signed_in_customer_is_forbidden_from_every_admin_endpoint(self):
		self.client.force_authenticate(user=self.customer)
		for label, method, url in self._admin_endpoints():
			with self.subTest(endpoint=label):
				response = getattr(self.client, method)(url, {}, format='json')
				self.assertEqual(
					response.status_code,
					status.HTTP_403_FORBIDDEN,
					f'{label} allowed a non-staff user through',
				)

	def test_anonymous_is_rejected_from_every_admin_endpoint(self):
		self.client.force_authenticate(user=None)
		for label, method, url in self._admin_endpoints():
			with self.subTest(endpoint=label):
				response = getattr(self.client, method)(url, {}, format='json')
				self.assertIn(
					response.status_code,
					(status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
					f'{label} allowed an anonymous caller through',
				)

	def test_customer_cannot_approve_a_review(self):
		"""The escalation that mattered most: self-approving your own review."""
		self.client.force_authenticate(user=self.customer)
		self.client.post(f'/api/reviews/{self.review.id}/admin/approve/')

		self.review.refresh_from_db()
		self.assertFalse(self.review.is_approved)

	def test_customer_cannot_read_unapproved_reviews(self):
		self.client.force_authenticate(user=self.customer)
		response = self.client.get('/api/reviews/admin/all/')
		self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

	def test_admin_can_still_approve(self):
		"""Locking these down must not break real moderation."""
		self.client.force_authenticate(user=self.admin)
		response = self.client.post(f'/api/reviews/{self.review.id}/admin/approve/')

		self.assertEqual(response.status_code, status.HTTP_200_OK)
		self.review.refresh_from_db()
		self.assertTrue(self.review.is_approved)

	def test_admin_can_still_list_all_reviews(self):
		self.client.force_authenticate(user=self.admin)
		response = self.client.get('/api/reviews/admin/all/')
		self.assertEqual(response.status_code, status.HTTP_200_OK)

	def test_every_admin_url_action_is_declared_in_ADMIN_ACTIONS(self):
		"""Structural guard against repeating the original mistake.

		get_permissions() gates on the ADMIN_ACTIONS set, not on the decorator,
		so an admin action added with only a decorator would be reachable by
		any signed-in customer. This fails the moment that happens.
		"""
		missing = []
		for attr in dir(ReviewViewSet):
			handler = getattr(ReviewViewSet, attr, None)
			url_path = getattr(handler, 'url_path', None)
			if url_path and str(url_path).startswith('admin/'):
				if attr not in ReviewViewSet.ADMIN_ACTIONS:
					missing.append(f'{attr} (url_path={url_path})')

		self.assertEqual(
			missing, [],
			'These admin actions are not in ReviewViewSet.ADMIN_ACTIONS, so '
			'get_permissions() falls through to IsAuthenticated and any '
			'signed-in customer can call them: ' + ', '.join(missing),
		)
