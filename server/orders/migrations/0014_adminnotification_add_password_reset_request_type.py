from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('orders', '0013_activity_add_warehouse_review_category_types'),
    ]

    operations = [
        migrations.AlterField(
            model_name='adminnotification',
            name='notification_type',
            field=models.CharField(
                choices=[
                    ('order_new', 'New Order'),
                    ('order_status', 'Order Status Changed'),
                    ('order_paid', 'Order Paid'),
                    ('order_cancelled', 'Order Cancelled'),
                    ('order_refunded', 'Order Refunded'),
                    ('low_stock', 'Low Stock Alert'),
                    ('out_of_stock', 'Out of Stock Alert'),
                    ('new_user', 'New User Registered'),
                    ('new_review', 'New Review'),
                    ('password_reset_request', 'Password Reset Request'),
                    ('system', 'System'),
                ],
                max_length=30,
            ),
        ),
    ]
