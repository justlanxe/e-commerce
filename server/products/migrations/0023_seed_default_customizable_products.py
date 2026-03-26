from django.db import migrations
from decimal import Decimal


DEFAULT_PRODUCTS = [
    {
        "slug": "artisan-bamboo-chopping-board",
        "name": "Artisan Bamboo Chopping Board",
        "description": "Premium bamboo chopping board crafted for custom engraving and everyday prep.",
        "base_price": "699.00",
        "category_slug": "chopping-boards",
        "customization_product_type": "chopping-board",
        "customization_display_name": "Chopping Board",
    },
    {
        "slug": "signature-chef-knife-handle",
        "name": "Signature Chef Knife Handle",
        "description": "Ergonomic knife handle built for personalization, balance, and premium kitchen styling.",
        "base_price": "899.00",
        "category_slug": "kitchen-knives",
        "customization_product_type": "knife-handle",
        "customization_display_name": "Knife Handle",
    },
    {
        "slug": "eco-bamboo-mug-lid",
        "name": "Eco Bamboo Mug Lid",
        "description": "Reusable bamboo mug lid with a clean engraving surface for names, logos, or short messages.",
        "base_price": "349.00",
        "category_slug": "mugs",
        "customization_product_type": "mug-lid",
        "customization_display_name": "Mug Lid",
    },
]


def seed_default_customizable_products(apps, schema_editor):
    Category = apps.get_model("products", "Category")
    Product = apps.get_model("products", "Product")

    for config in DEFAULT_PRODUCTS:
        category = Category.objects.filter(
            slug=config["category_slug"],
            is_active=True,
        ).first()

        if not category:
            continue

        product, created = Product.objects.get_or_create(
            slug=config["slug"],
            defaults={
                "slug": config["slug"],
                "description": config["description"],
                "base_price": Decimal(config["base_price"]),
                "name": config["name"],
                "category": category,
                "image_url": "",
                "is_active": True,
                "is_personalized": True,
                "minimum_quantity": 1,
                "maximum_quantity": 1,
                "variant_attributes": [],
                "is_customizable": True,
                "customization_product_type": config["customization_product_type"],
                "customization_display_name": config["customization_display_name"],
                "customization_preview_image_url": "",
                "customization_supports_3d": False,
                "customization_3d_model_url": "",
            },
        )

        if not created:
            product.name = config["name"]
            product.description = config["description"]
            product.base_price = Decimal(config["base_price"])
            product.category = category
            product.is_active = True
            product.is_personalized = True
            product.minimum_quantity = 1
            product.maximum_quantity = 1
            product.is_customizable = True
            product.customization_product_type = config["customization_product_type"]
            product.customization_display_name = config["customization_display_name"]
            product.save(
                update_fields=[
                    "name",
                    "description",
                    "base_price",
                    "category",
                    "is_active",
                    "is_personalized",
                    "minimum_quantity",
                    "maximum_quantity",
                    "is_customizable",
                    "customization_product_type",
                    "customization_display_name",
                    "updated_at",
                ]
            )


def unseed_default_customizable_products(apps, schema_editor):
    Product = apps.get_model("products", "Product")
    slugs = [item["slug"] for item in DEFAULT_PRODUCTS]
    Product.objects.filter(slug__in=slugs).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0022_product_customization_3d_model_url_and_more"),
    ]

    operations = [
        migrations.RunPython(
            seed_default_customizable_products,
            unseed_default_customizable_products,
        ),
    ]
