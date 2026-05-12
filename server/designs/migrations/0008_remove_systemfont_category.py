from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('designs', '0007_saveddesign_product_and_more'),
    ]

    operations = [
        migrations.RemoveIndex(
            model_name='systemfont',
            name='designs_sys_categor_5f1abb_idx',
        ),
        migrations.RemoveField(
            model_name='systemfont',
            name='category',
        ),
    ]
