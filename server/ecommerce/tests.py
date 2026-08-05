from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from datetime import datetime, timezone as dt_timezone
from decimal import Decimal
from unittest import mock

from firebase_admin import auth as firebase_auth
from rest_framework import status
from rest_framework.test import APITestCase
from ecommerce.throttling import CouponRateThrottle, PasswordResetRateThrottle
from orders.models import Order
from users.models import UserAddress, UserProfile


class AdminSalesAnalyticsApiTests(APITestCase):
    def setUp(self):
        self.endpoint = '/api/admin/analytics/sales/'
        self.admin_user = User.objects.create_user(
            username='analytics_admin',
            email='analytics_admin@example.com',
            password='pass1234',
            is_staff=True,
        )
        self.regular_user = User.objects.create_user(
            username='regular_user',
            email='regular_user@example.com',
            password='pass1234',
            is_staff=False,
        )

    def _create_order(self, *, status_value: str, total: str, created_at=None, delivered_at=None):
        order = Order.objects.create(
            user=self.admin_user,
            status=status_value,
            subtotal=Decimal(total),
            shipping_cost=Decimal('0.00'),
            total=Decimal(total),
            shipping_recipient_name='Test Recipient',
            shipping_phone='+639171234567',
            shipping_street_address='123 Test Street',
            shipping_barangay='Test Barangay',
            shipping_city='Quezon City',
            shipping_province='Metro Manila',
            shipping_region='National Capital Region',
            shipping_postal_code='1100',
            shipping_country='Philippines',
            payment_method='gcash',
        )

        update_fields = {}
        if created_at is not None:
            update_fields['created_at'] = created_at
        if delivered_at is not None:
            update_fields['delivered_at'] = delivered_at
        if update_fields:
            Order.objects.filter(pk=order.pk).update(**update_fields)

        return Order.objects.get(pk=order.pk)

    def test_requires_authentication(self):
        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-31',
                'granularity': 'day',
            },
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_requires_admin_permissions(self):
        self.client.force_authenticate(user=self.regular_user)
        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-31',
                'granularity': 'day',
            },
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_rejects_invalid_granularity(self):
        self.client.force_authenticate(user=self.admin_user)
        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-31',
                'granularity': 'hour',
            },
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('error', response.data)

    def test_rejects_invalid_date_range(self):
        self.client.force_authenticate(user=self.admin_user)
        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-04-01',
                'end_date': '2026-03-01',
                'granularity': 'day',
            },
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('error', response.data)

    def test_rejects_invalid_timezone(self):
        self.client.force_authenticate(user=self.admin_user)
        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-31',
                'granularity': 'day',
                'timezone': 'Mars/Olympus',
            },
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('error', response.data)

    def test_returns_schema_for_valid_request(self):
        self.client.force_authenticate(user=self.admin_user)
        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-03',
                'granularity': 'day',
                'compare': 'false',
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('meta', response.data)
        self.assertIn('summary', response.data)
        self.assertIn('series', response.data)
        self.assertIn('compare', response.data)
        self.assertEqual(response.data['meta']['period']['bucket_count'], 3)
        self.assertEqual(len(response.data['series']), 3)
        self.assertIsNone(response.data['compare'])

    def test_returns_compare_payload_when_requested(self):
        self.client.force_authenticate(user=self.admin_user)
        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-07',
                'granularity': 'day',
                'compare': 'true',
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(response.data['compare'])
        self.assertEqual(
            len(response.data['series']),
            len(response.data['compare']['series']),
        )

    def test_aggregates_delivered_orders_and_excludes_non_delivered(self):
        self.client.force_authenticate(user=self.admin_user)

        self._create_order(
            status_value='delivered',
            total='100.00',
            created_at=datetime(2026, 3, 1, 2, 0, tzinfo=dt_timezone.utc),
            delivered_at=datetime(2026, 3, 1, 5, 0, tzinfo=dt_timezone.utc),
        )
        self._create_order(
            status_value='delivered',
            total='50.00',
            created_at=datetime(2026, 3, 2, 2, 0, tzinfo=dt_timezone.utc),
            delivered_at=datetime(2026, 3, 2, 3, 0, tzinfo=dt_timezone.utc),
        )
        self._create_order(
            status_value='cancelled',
            total='999.00',
            created_at=datetime(2026, 3, 2, 4, 0, tzinfo=dt_timezone.utc),
            delivered_at=None,
        )

        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-03',
                'granularity': 'day',
                'compare': 'false',
                'timezone': 'Asia/Manila',
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['summary']['orders'], 2)
        self.assertEqual(response.data['summary']['revenue'], 150.0)
        self.assertEqual(response.data['summary']['average_order_value'], 75.0)

        day1 = response.data['series'][0]
        day2 = response.data['series'][1]
        day3 = response.data['series'][2]
        self.assertEqual(day1['orders'], 1)
        self.assertEqual(day1['revenue'], 100.0)
        self.assertEqual(day2['orders'], 1)
        self.assertEqual(day2['revenue'], 50.0)
        self.assertEqual(day3['orders'], 0)
        self.assertEqual(day3['revenue'], 0.0)

    def test_uses_created_at_when_delivered_at_missing(self):
        self.client.force_authenticate(user=self.admin_user)

        self._create_order(
            status_value='delivered',
            total='80.00',
            created_at=datetime(2026, 3, 3, 4, 0, tzinfo=dt_timezone.utc),
            delivered_at=None,
        )

        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-03',
                'end_date': '2026-03-03',
                'granularity': 'day',
                'timezone': 'Asia/Manila',
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['summary']['orders'], 1)
        self.assertEqual(response.data['summary']['revenue'], 80.0)

    def test_compare_returns_previous_period_summary_and_deltas(self):
        self.client.force_authenticate(user=self.admin_user)

        self._create_order(
            status_value='delivered',
            total='80.00',
            created_at=datetime(2026, 2, 27, 4, 0, tzinfo=dt_timezone.utc),
            delivered_at=None,
        )

        self._create_order(
            status_value='delivered',
            total='120.00',
            created_at=datetime(2026, 3, 1, 4, 0, tzinfo=dt_timezone.utc),
            delivered_at=None,
        )
        self._create_order(
            status_value='delivered',
            total='80.00',
            created_at=datetime(2026, 3, 2, 4, 0, tzinfo=dt_timezone.utc),
            delivered_at=None,
        )

        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-03',
                'granularity': 'day',
                'compare': 'true',
                'timezone': 'Asia/Manila',
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['summary']['orders'], 2)
        self.assertEqual(response.data['summary']['revenue'], 200.0)
        self.assertEqual(response.data['compare']['summary']['orders'], 1)
        self.assertEqual(response.data['compare']['summary']['revenue'], 80.0)
        self.assertEqual(response.data['compare']['deltas']['orders_pct'], 100.0)
        self.assertEqual(response.data['compare']['deltas']['revenue_pct'], 150.0)
        self.assertEqual(response.data['compare']['deltas']['average_order_value_pct'], 25.0)

    def test_leap_day_included_in_daily_buckets(self):
        self.client.force_authenticate(user=self.admin_user)

        self._create_order(
            status_value='delivered',
            total='90.00',
            created_at=datetime(2024, 2, 29, 3, 0, tzinfo=dt_timezone.utc),
            delivered_at=datetime(2024, 2, 29, 3, 0, tzinfo=dt_timezone.utc),
        )

        response = self.client.get(
            self.endpoint,
            {
                'start_date': '2024-02-28',
                'end_date': '2024-03-01',
                'granularity': 'day',
                'timezone': 'Asia/Manila',
            },
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['meta']['period']['bucket_count'], 3)
        self.assertEqual(len(response.data['series']), 3)
        self.assertEqual(response.data['summary']['orders'], 1)
        self.assertEqual(response.data['summary']['revenue'], 90.0)
        self.assertEqual(response.data['series'][1]['period_start'], '2024-02-29')
        self.assertEqual(response.data['series'][1]['orders'], 1)

    def test_timezone_rollover_changes_bucket_day(self):
        self.client.force_authenticate(user=self.admin_user)

        # 23:30 UTC is already next calendar day in Asia/Manila.
        self._create_order(
            status_value='delivered',
            total='70.00',
            created_at=datetime(2026, 3, 1, 23, 30, tzinfo=dt_timezone.utc),
            delivered_at=datetime(2026, 3, 1, 23, 30, tzinfo=dt_timezone.utc),
        )

        response_utc = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-02',
                'granularity': 'day',
                'timezone': 'UTC',
            },
        )
        response_manila = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-02',
                'granularity': 'day',
                'timezone': 'Asia/Manila',
            },
        )

        self.assertEqual(response_utc.status_code, status.HTTP_200_OK)
        self.assertEqual(response_manila.status_code, status.HTTP_200_OK)
        self.assertEqual(response_utc.data['series'][0]['orders'], 1)
        self.assertEqual(response_utc.data['series'][1]['orders'], 0)
        self.assertEqual(response_manila.data['series'][0]['orders'], 0)
        self.assertEqual(response_manila.data['series'][1]['orders'], 1)

    def test_week_granularity_respects_week_start(self):
        self.client.force_authenticate(user=self.admin_user)

        response_monday = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-10',
                'granularity': 'week',
                'week_start': 'monday',
            },
        )
        response_sunday = self.client.get(
            self.endpoint,
            {
                'start_date': '2026-03-01',
                'end_date': '2026-03-10',
                'granularity': 'week',
                'week_start': 'sunday',
            },
        )

        self.assertEqual(response_monday.status_code, status.HTTP_200_OK)
        self.assertEqual(response_sunday.status_code, status.HTTP_200_OK)

        # Monday week-start splits the first day into a short week bucket.
        self.assertEqual(response_monday.data['meta']['period']['bucket_count'], 3)
        self.assertEqual(response_monday.data['series'][0]['period_start'], '2026-03-01')
        self.assertEqual(response_monday.data['series'][0]['period_end'], '2026-03-01')

        # Sunday week-start keeps the first full week together.
        self.assertEqual(response_sunday.data['meta']['period']['bucket_count'], 2)
        self.assertEqual(response_sunday.data['series'][0]['period_start'], '2026-03-01')
        self.assertEqual(response_sunday.data['series'][0]['period_end'], '2026-03-07')

    def test_monthly_and_yearly_boundaries_generate_expected_bucket_counts(self):
        self.client.force_authenticate(user=self.admin_user)

        monthly = self.client.get(
            self.endpoint,
            {
                'start_date': '2025-12-15',
                'end_date': '2026-02-10',
                'granularity': 'month',
            },
        )
        yearly = self.client.get(
            self.endpoint,
            {
                'start_date': '2025-12-15',
                'end_date': '2027-01-10',
                'granularity': 'year',
            },
        )

        self.assertEqual(monthly.status_code, status.HTTP_200_OK)
        self.assertEqual(monthly.data['meta']['period']['bucket_count'], 3)
        self.assertEqual(monthly.data['series'][0]['period_start'], '2025-12-15')
        self.assertEqual(monthly.data['series'][0]['period_end'], '2025-12-31')
        self.assertEqual(monthly.data['series'][1]['period_start'], '2026-01-01')
        self.assertEqual(monthly.data['series'][2]['period_start'], '2026-02-01')

        self.assertEqual(yearly.status_code, status.HTTP_200_OK)
        self.assertEqual(yearly.data['meta']['period']['bucket_count'], 3)
        self.assertEqual(yearly.data['series'][0]['period_start'], '2025-12-15')
        self.assertEqual(yearly.data['series'][0]['period_end'], '2025-12-31')
        self.assertEqual(yearly.data['series'][1]['period_start'], '2026-01-01')
        self.assertEqual(yearly.data['series'][1]['period_end'], '2026-12-31')
        self.assertEqual(yearly.data['series'][2]['period_start'], '2027-01-01')


class FirebaseAuthenticationFailureTests(APITestCase):
	"""A presented-but-unusable token must be rejected, not downgraded.

	These failures used to be gated behind a `FIREBASE_STRICT_AUTH` setting
	that was never defined anywhere, so it evaluated False forever and every
	bad token silently became an anonymous request. Combined with the global
	`AllowAny` default, a revoked token still reached any endpoint that had
	not set its own permission_classes.
	"""

	# Any authenticated endpoint works; this one is unambiguous.
	PROTECTED_URL = '/api/orders/'
	# Public endpoint — proves rejection is about the bad credential itself,
	# not about which view was targeted.
	PUBLIC_URL = '/api/products/'

	def _get(self, url):
		return self.client.get(url, HTTP_AUTHORIZATION='Bearer some-token')

	def _patch_verify(self, exc):
		return mock.patch(
			'ecommerce.middleware.verify_id_token', side_effect=exc,
		)

	def test_expired_token_is_rejected(self):
		with self._patch_verify(firebase_auth.ExpiredIdTokenError('expired', cause=None)):
			response = self._get(self.PROTECTED_URL)
		self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

	def test_revoked_token_is_rejected(self):
		with self._patch_verify(firebase_auth.RevokedIdTokenError('revoked')):
			response = self._get(self.PROTECTED_URL)
		self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

	def test_invalid_token_is_rejected(self):
		with self._patch_verify(firebase_auth.InvalidIdTokenError('bad signature')):
			response = self._get(self.PROTECTED_URL)
		self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

	def test_unexpected_verifier_error_fails_closed(self):
		with self._patch_verify(RuntimeError('something exploded')):
			response = self._get(self.PROTECTED_URL)
		self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

	def test_internal_error_detail_is_not_leaked(self):
		with self._patch_verify(RuntimeError('db password is hunter2')):
			response = self._get(self.PROTECTED_URL)
		self.assertNotIn('hunter2', str(response.data))

	def test_bad_token_is_rejected_even_on_a_public_endpoint(self):
		"""The old bug's real reach: AllowAny views accepted revoked tokens."""
		with self._patch_verify(firebase_auth.RevokedIdTokenError('revoked')):
			response = self._get(self.PUBLIC_URL)
		self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

	def test_firebase_outage_returns_503_not_401(self):
		"""A certificate-fetch failure is our outage, not a bad credential.

		401 would make the client sign a legitimately-authenticated user out
		over a transient network blip; 503 tells it to retry.
		"""
		with self._patch_verify(firebase_auth.CertificateFetchError('no network', cause=None)):
			response = self._get(self.PROTECTED_URL)
		self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

	def test_no_authorization_header_is_still_anonymous(self):
		"""Absent credentials stay anonymous — public pages must not need login."""
		response = self.client.get(self.PUBLIC_URL)
		self.assertEqual(response.status_code, status.HTTP_200_OK)

	def test_malformed_authorization_header_is_still_anonymous(self):
		"""Not a Bearer token at all: nothing was presented to reject."""
		response = self.client.get(self.PUBLIC_URL, HTTP_AUTHORIZATION='Basic abc123')
		self.assertEqual(response.status_code, status.HTTP_200_OK)

	def test_valid_token_still_authenticates(self):
		"""Failing closed must not break real sign-ins."""
		user = User.objects.create_user(
			username='fb-valid@example.com', email='fb-valid@example.com', password='x',
		)
		UserProfile.objects.create(user=user, firebase_uid='fb-valid-uid')

		with mock.patch(
			'ecommerce.middleware.verify_id_token',
			return_value={'uid': 'fb-valid-uid', 'email': 'fb-valid@example.com'},
		):
			response = self._get(self.PROTECTED_URL)

		self.assertEqual(response.status_code, status.HTTP_200_OK)


class RateLimitTests(APITestCase):
	"""Abuse-prone endpoints must stop answering after a burst.

	Rates are patched rather than taken from settings so the assertions stay
	stable if the configured limits are retuned — what is under test is that
	the throttle is wired to the endpoint at all, not the specific number.
	"""

	def setUp(self):
		# Throttle history lives in the cache and would otherwise leak between
		# tests (and in from the rest of the suite, which shares this process).
		cache.clear()
		self.addCleanup(cache.clear)

	def test_password_reset_is_throttled_by_ip(self):
		url = '/api/auth/send-password-reset/'
		with mock.patch.object(PasswordResetRateThrottle, 'get_rate', return_value='2/hour'):
			first = self.client.post(url, {'email': 'a@example.com'}, format='json')
			second = self.client.post(url, {'email': 'b@example.com'}, format='json')
			third = self.client.post(url, {'email': 'c@example.com'}, format='json')

		# The first two may succeed or fail on their own merits (no Firebase in
		# tests); what matters is that they were not throttled and the third was.
		self.assertNotEqual(first.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
		self.assertNotEqual(second.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
		self.assertEqual(third.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

	def test_staff_reset_request_is_throttled_by_ip(self):
		url = '/api/auth/staff-reset-request/'
		with mock.patch.object(PasswordResetRateThrottle, 'get_rate', return_value='2/hour'):
			self.client.post(url, {'email': 'a@example.com'}, format='json')
			self.client.post(url, {'email': 'b@example.com'}, format='json')
			third = self.client.post(url, {'email': 'c@example.com'}, format='json')

		self.assertEqual(third.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

	def test_coupon_preview_is_throttled_per_account(self):
		"""Coupon codes are short; the preview endpoint must not be a free oracle."""
		user = User.objects.create_user(
			username='coupon-guesser', email='guesser@example.com', password='x',
		)
		self.client.force_authenticate(user=user)

		with mock.patch.object(CouponRateThrottle, 'get_rate', return_value='2/min'):
			self.client.post('/api/coupons/preview/', {'code': 'GUESS1'}, format='json')
			self.client.post('/api/coupons/preview/', {'code': 'GUESS2'}, format='json')
			third = self.client.post('/api/coupons/preview/', {'code': 'GUESS3'}, format='json')

		self.assertEqual(third.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

	def test_throttling_is_scoped_per_user_not_global(self):
		"""One abusive account must not lock everyone else out."""
		noisy = User.objects.create_user(
			username='noisy', email='noisy@example.com', password='x',
		)
		quiet = User.objects.create_user(
			username='quiet', email='quiet@example.com', password='x',
		)

		with mock.patch.object(CouponRateThrottle, 'get_rate', return_value='2/min'):
			self.client.force_authenticate(user=noisy)
			for _ in range(3):
				self.client.post('/api/coupons/preview/', {'code': 'X'}, format='json')

			self.client.force_authenticate(user=quiet)
			response = self.client.post('/api/coupons/preview/', {'code': 'X'}, format='json')

		self.assertNotEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

	def test_ordinary_browsing_is_not_throttled(self):
		"""The global ceilings must not shape normal traffic."""
		for _ in range(25):
			response = self.client.get('/api/products/')
			self.assertEqual(response.status_code, status.HTTP_200_OK)


class AdminUserListAggregateTests(APITestCase):
    """_serialize_admin_user buckets prefetched orders/addresses in Python.

    Calling .filter()/.count() on a prefetched relation ignores the cache and
    re-queries, which cost roughly five queries per user in the list. These pin
    the aggregates so the rewrite cannot change what admins see.
    """

    def setUp(self):
        self.endpoint = '/api/admin/users/'
        self.admin = User.objects.create_user(
            username='aggadmin@example.com', email='aggadmin@example.com',
            password='x', is_staff=True, is_superuser=True)
        self.customer = User.objects.create_user(
            username='aggcust@example.com', email='aggcust@example.com', password='x')

    def _order(self, user, status_value, total):
        return Order.objects.create(
            user=user, status=status_value, subtotal=Decimal(total),
            shipping_cost=Decimal('0.00'), discount_amount=Decimal('0.00'),
            total=Decimal(total), shipping_recipient_name='R', shipping_phone='09',
            shipping_street_address='s', shipping_barangay='b', shipping_city='c',
            shipping_province='p', shipping_region='r', shipping_postal_code='1000',
            shipping_country='PH')

    def _address(self, user, city, is_default):
        return UserAddress.objects.create(
            user=user, label='home', recipient_name='R', phone='+639123456789',
            street_address='s', barangay='b', city=city, province='p', region='r',
            postal_code='1101', country='PH', is_default=is_default)

    def _customer_row(self):
        self.client.force_authenticate(user=self.admin)
        response = self.client.get(self.endpoint)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        rows = [r for r in response.data if r.get('email') == self.customer.email]
        self.assertEqual(len(rows), 1)
        return rows[0]

    def test_order_counts_are_bucketed_by_status(self):
        self._order(self.customer, 'delivered', '100.00')
        self._order(self.customer, 'delivered', '250.50')
        self._order(self.customer, 'cancelled', '999.00')
        self._order(self.customer, 'refunded', '10.00')
        self._order(self.customer, 'confirmed', '77.00')

        row = self._customer_row()
        self.assertEqual(row['totalOrders'], 5)
        self.assertEqual(row['completedOrders'], 2)
        self.assertEqual(row['cancelledOrders'], 2)

    def test_total_spent_counts_only_delivered_orders(self):
        self._order(self.customer, 'delivered', '100.00')
        self._order(self.customer, 'delivered', '250.50')
        self._order(self.customer, 'cancelled', '999.00')
        self._order(self.customer, 'confirmed', '77.00')

        self.assertAlmostEqual(self._customer_row()['totalSpent'], 350.50, places=2)

    def test_user_with_no_orders_reports_zeroes(self):
        row = self._customer_row()
        self.assertEqual(row['totalOrders'], 0)
        self.assertEqual(row['completedOrders'], 0)
        self.assertEqual(row['cancelledOrders'], 0)
        self.assertAlmostEqual(row['totalSpent'], 0.0, places=2)

    def test_default_address_is_preferred_over_the_first(self):
        self._address(self.customer, 'NotDefaultCity', is_default=False)
        self._address(self.customer, 'DefaultCity', is_default=True)

        self.assertEqual(self._customer_row()['address']['city'], 'DefaultCity')

    def test_falls_back_to_any_address_when_none_is_default(self):
        self._address(self.customer, 'OnlyCity', is_default=False)

        self.assertEqual(self._customer_row()['address']['city'], 'OnlyCity')

    def test_user_with_no_address_reports_blank_fields(self):
        self.assertEqual(self._customer_row()['address']['city'], '')

    def test_query_count_does_not_grow_with_user_count(self):
        """The N+1 guard for the admin user list."""
        for index in range(3):
            user = User.objects.create_user(
                username='bulk%d@example.com' % index,
                email='bulk%d@example.com' % index, password='x')
            self._order(user, 'delivered', '10.00')
            self._address(user, 'C', is_default=True)

        self.client.force_authenticate(user=self.admin)
        with CaptureQueriesContext(connection) as ctx:
            self.assertEqual(self.client.get(self.endpoint).status_code, status.HTTP_200_OK)
        baseline = len(ctx.captured_queries)

        for index in range(3, 12):
            user = User.objects.create_user(
                username='bulk%d@example.com' % index,
                email='bulk%d@example.com' % index, password='x')
            self._order(user, 'delivered', '10.00')
            self._address(user, 'C', is_default=True)

        with CaptureQueriesContext(connection) as ctx:
            self.assertEqual(self.client.get(self.endpoint).status_code, status.HTTP_200_OK)
        self.assertEqual(
            len(ctx.captured_queries), baseline,
            'query count grew with the number of users - a prefetched relation '
            'is being filtered or counted again',
        )
