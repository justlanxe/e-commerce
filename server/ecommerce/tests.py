from django.contrib.auth.models import User
from datetime import datetime, timezone as dt_timezone
from decimal import Decimal
from rest_framework import status
from rest_framework.test import APITestCase
from orders.models import Order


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
