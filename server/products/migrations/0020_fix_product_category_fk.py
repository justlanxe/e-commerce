from django.db import migrations, models
import django.db.models.deletion


def migrate_legacy_category_to_fk(apps, schema_editor):
    Product = apps.get_model("products", "Product")
    Category = apps.get_model("products", "Category")

    # Map legacy string category values to current category slugs.
    slug_map = {
        "tote-bags": "tote-bags",
        "mugs": "mugs",
        "shirts": "shirts",
        "hoodies": "hoodies",
        "hats": "hats",
        "other": "other",
        "chopping-boards": "other",
        "kitchen-knives": "other",
        "can-openers": "other",
        "cheese-tags": "other",
    }

    other_category, _ = Category.objects.get_or_create(
        slug="other",
        defaults={
            "name": "Other",
            "description": "Fallback category",
            "display_order": 999,
            "is_active": True,
        },
    )

    for product in Product.objects.all():
        legacy_value = (product.category_legacy or "").strip().lower()

        slug = slug_map.get(legacy_value, legacy_value)
        category = Category.objects.filter(slug=slug).first() or other_category

        product.category = category
        product.save(update_fields=["category"])


def reverse_category_fk_to_legacy(apps, schema_editor):
    Product = apps.get_model("products", "Product")

    for product in Product.objects.select_related("category").all():
        product.category_legacy = product.category.slug if product.category_id else "other"
        product.save(update_fields=["category_legacy"])


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0019_merge_20260313_0946"),
    ]

    operations = [
        migrations.RunSQL(
            sql="DROP INDEX IF EXISTS products_pr_categor_9edb3d_idx;",
            reverse_sql="SELECT 1;",
        ),
        migrations.RenameField(
            model_name="product",
            old_name="category",
            new_name="category_legacy",
        ),
        migrations.AddField(
            model_name="product",
            name="category",
            field=models.ForeignKey(
                blank=True,
                help_text="Category for this product",
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="products",
                to="products.category",
            ),
        ),
        migrations.RunPython(migrate_legacy_category_to_fk, reverse_category_fk_to_legacy),
        migrations.RemoveField(
            model_name="product",
            name="category_legacy",
        ),
        migrations.AlterField(
            model_name="product",
            name="category",
            field=models.ForeignKey(
                help_text="Category for this product",
                on_delete=django.db.models.deletion.PROTECT,
                related_name="products",
                to="products.category",
            ),
        ),
        migrations.RunSQL(
            sql=(
                "CREATE INDEX IF NOT EXISTS products_pr_categor_9edb3d_idx "
                "ON products_product (category_id);"
            ),
            reverse_sql="DROP INDEX IF EXISTS products_pr_categor_9edb3d_idx;",
        ),
    ]
