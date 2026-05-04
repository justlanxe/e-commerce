from django.db import migrations, models


def backfill_warehouse_roles(apps, schema_editor):
    """Set warehouse_role based on warehouse_type for existing rows.
    mighty-mart  → supply
    everything else → fulfillment
    """
    Warehouse = apps.get_model('products', 'Warehouse')
    Warehouse.objects.filter(warehouse_type='mighty-mart').update(warehouse_role='supply')
    Warehouse.objects.exclude(warehouse_type='mighty-mart').update(warehouse_role='fulfillment')


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0044_remove_productpricehistory_products_pr_product_3d1ca5_idx_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='warehouse',
            name='warehouse_role',
            field=models.CharField(
                choices=[('supply', 'Supply Hub'), ('fulfillment', 'Fulfillment')],
                default='fulfillment',
                help_text='supply = primary storage hub that receives supplier stock; fulfillment = selling/dispatch point.',
                max_length=20,
            ),
        ),
        migrations.AddIndex(
            model_name='warehouse',
            index=models.Index(fields=['warehouse_role'], name='products_wa_warehou_role_idx'),
        ),
        migrations.RunPython(backfill_warehouse_roles, migrations.RunPython.noop),
    ]
