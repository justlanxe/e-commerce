from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0027_reconcile_seed_dependencies'),
    ]

    operations = [
        migrations.AddField(
            model_name='productvariant',
            name='image_url',
            field=models.URLField(
                blank=True,
                default='',
                help_text='Optional image URL specific to this variant (e.g., color-specific photo).',
                max_length=500,
            ),
        ),
    ]
