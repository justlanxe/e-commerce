from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0028_productvariant_image_url'),
    ]

    operations = [
        migrations.AddField(
            model_name='productvariant',
            name='variant_price',
            field=models.DecimalField(
                blank=True,
                decimal_places=2,
                help_text='Absolute selling price for this variant. Leave blank to fall back to base price plus adjustment.',
                max_digits=10,
                null=True,
            ),
        ),
    ]
