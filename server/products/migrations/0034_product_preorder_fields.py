from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0033_merge_20260407_0818'),
    ]

    operations = [
        migrations.AddField(
            model_name='product',
            name='allow_preorder',
            field=models.BooleanField(
                default=False,
                help_text='Allow cart checkout when inventory is depleted',
            ),
        ),
        migrations.AddField(
            model_name='product',
            name='preorder_message',
            field=models.CharField(
                blank=True,
                default='',
                help_text='Optional message shown when item is being pre-ordered',
                max_length=255,
            ),
        ),
    ]
