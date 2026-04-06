from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0029_productvariant_variant_price'),
    ]

    operations = [
        migrations.AddField(
            model_name='productvariant',
            name='image_urls',
            field=models.JSONField(
                blank=True,
                default=list,
                help_text='Optional gallery URLs specific to this variant. First image is used as primary.',
            ),
        ),
    ]
