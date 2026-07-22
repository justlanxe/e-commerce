from django.db import migrations


def banner_images_to_promotions(apps, schema_editor):
    """Carry existing banner images over as image-banner promotions.

    The old banners were bare base64 PNGs on the settings singleton with the
    promo copy baked in, so there is no message/CTA to recover — each one
    becomes an image-only banner targeted at category pages, matching where
    they used to render.
    """
    StorefrontSettings = apps.get_model('products', 'StorefrontSettings')
    Promotion = apps.get_model('products', 'Promotion')

    settings_obj = StorefrontSettings.objects.first()
    if not settings_obj:
        return

    images = settings_obj.banner_images or []
    for index, image in enumerate(images):
        if not isinstance(image, str) or not image.strip():
            continue
        Promotion.objects.create(
            name=f'Banner {index + 1} (imported)',
            kind='banner',
            image_url=image,
            placement='category',
            style='custom',
            category_slugs=[],
            is_active=True,
            dismissible=False,
            # Preserve the old carousel order: earlier images shown first.
            priority=len(images) - index,
        )


def promotions_to_banner_images(apps, schema_editor):
    StorefrontSettings = apps.get_model('products', 'StorefrontSettings')
    Promotion = apps.get_model('products', 'Promotion')

    settings_obj = StorefrontSettings.objects.first()
    if not settings_obj:
        return

    imported = Promotion.objects.filter(
        kind='banner',
        name__endswith='(imported)',
    ).order_by('-priority')
    settings_obj.banner_images = [promo.image_url for promo in imported if promo.image_url]
    settings_obj.save(update_fields=['banner_images'])
    imported.delete()


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0065_promotion'),
    ]

    operations = [
        migrations.RunPython(banner_images_to_promotions, promotions_to_banner_images),
    ]
