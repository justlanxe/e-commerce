from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0050_add_trust_stats_overrides_to_storefrontsettings'),
    ]

    operations = [
        migrations.RemoveField(
            model_name='product',
            name='minimum_quantity',
        ),
        migrations.RemoveField(
            model_name='product',
            name='maximum_quantity',
        ),
    ]
