from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0045_warehouse_warehouse_role'),
    ]

    operations = [
        migrations.RemoveIndex(
            model_name='warehouse',
            name='products_wa_warehou_567b2f_idx',
        ),
        migrations.RemoveField(
            model_name='warehouse',
            name='warehouse_type',
        ),
    ]
