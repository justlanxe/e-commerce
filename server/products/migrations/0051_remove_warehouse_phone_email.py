from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0050_add_trust_stats_overrides_to_storefrontsettings'),
        ('products', '0030_remove_min_max_quantity'),
    ]

    operations = [
        migrations.RemoveField(
            model_name='warehouse',
            name='phone',
        ),
        migrations.RemoveField(
            model_name='warehouse',
            name='email',
        ),
    ]
