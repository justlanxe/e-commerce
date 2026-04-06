from django.db import migrations


LEGACY_UNUSED_CATEGORY_SLUGS = [
    "tote-bags",
    "shirts",
    "hoodies",
    "hats",
    "kitchen-knives",
    "can-openers",
    "cheese-tags",
    "other",
]


def remove_unused_legacy_categories(apps, schema_editor):
    Category = apps.get_model("products", "Category")

    # Only delete categories that are truly unused to avoid accidental data loss.
    Category.objects.filter(slug__in=LEGACY_UNUSED_CATEGORY_SLUGS).filter(products__isnull=True).delete()


def noop_reverse(apps, schema_editor):
    # Intentionally noop: removed legacy categories can be recreated via seed command if needed.
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0030_backfill_missing_product_images_from_kst"),
    ]

    operations = [
        migrations.RunPython(remove_unused_legacy_categories, noop_reverse),
    ]
