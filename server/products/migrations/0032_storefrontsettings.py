from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0031_remove_unused_legacy_categories'),
    ]

    operations = [
        migrations.CreateModel(
            name='StorefrontSettings',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                (
                    'hero_category_slugs',
                    models.JSONField(
                        blank=True,
                        default=list,
                        help_text='Ordered category slugs shown in the home hero panel.',
                    ),
                ),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'verbose_name': 'Storefront Settings',
                'verbose_name_plural': 'Storefront Settings',
            },
        ),
    ]
