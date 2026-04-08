from decimal import Decimal, ROUND_HALF_UP

from django.db import migrations


TEAM_CATEGORIES = [
    {
        "name": "Tote Bags",
        "slug": "tote-bags",
        "description": "Carry your style everywhere",
        "display_order": 1,
        "is_active": True,
    },
    {
        "name": "Shirts",
        "slug": "shirts",
        "description": "Wear what makes you unique",
        "display_order": 2,
        "is_active": True,
    },
    {
        "name": "Hoodies",
        "slug": "hoodies",
        "description": "Stay cozy in style",
        "display_order": 3,
        "is_active": True,
    },
    {
        "name": "Hats",
        "slug": "hats",
        "description": "Top off your look",
        "display_order": 4,
        "is_active": True,
    },
    {
        "name": "Chopping Board",
        "slug": "chopping-boards",
        "description": "Handcrafted cutting boards for kitchens, gifts, and personalized engraving.",
        "display_order": 5,
        "is_active": True,
    },
    {
        "name": "Kitchen Knives",
        "slug": "kitchen-knives",
        "description": "Precision kitchen knives designed for daily cooking and chef workflows.",
        "display_order": 6,
        "is_active": True,
    },
    {
        "name": "Can Opener",
        "slug": "can-openers",
        "description": "Durable openers for can and bottle use, including custom-branded options.",
        "display_order": 7,
        "is_active": True,
    },
    {
        "name": "Cheese Tags",
        "slug": "cheese-tags",
        "description": "Display and serving tags for cheese boards, events, and premium sets.",
        "display_order": 8,
        "is_active": True,
    },
    {
        "name": "Mugs",
        "slug": "mugs",
        "description": "Start your day with personality",
        "display_order": 9,
        "is_active": True,
    },
    {
        "name": "Other",
        "slug": "other",
        "description": "Unique customizable items",
        "display_order": 10,
        "is_active": True,
    },
]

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

SEED_EXTERNAL_PREFIX = "seed:"
SEED_SUPPLIER = "Seeded Catalog"

DEFAULT_WAREHOUSE = {
    "name": "Seed Warehouse",
    "warehouse_type": "storage",
    "address": "Seed Inventory Hub",
    "city": "Manila",
    "state": "NCR",
    "zip_code": "1000",
    "country": "Philippines",
    "manager": "System Seeder",
    "phone": "",
    "email": "",
    "capacity": 5000,
    "status": "active",
}


def _stable_seed_sku(slug):
    return f"SEED-{slug.upper().replace('-', '_')}"


def _upsert_categories(Category):
    for payload in TEAM_CATEGORIES:
        Category.objects.update_or_create(
            slug=payload["slug"],
            defaults={
                "name": payload["name"],
                "description": payload["description"],
                "display_order": payload["display_order"],
                "is_active": payload["is_active"],
            },
        )


def _get_target_warehouse(Warehouse):
    preferred = Warehouse.objects.filter(name=DEFAULT_WAREHOUSE["name"]).first()
    if preferred:
        return preferred

    existing = Warehouse.objects.order_by("id").first()
    if existing:
        return existing

    return Warehouse.objects.create(**DEFAULT_WAREHOUSE)


def _upsert_products(Category, Product):
    products_by_slug = {}

    for config in DEFAULT_PRODUCTS:
        category = Category.objects.filter(slug=config["category_slug"], is_active=True).first()
        if not category:
            continue

        product, _ = Product.objects.update_or_create(
            slug=config["slug"],
            defaults={
                "name": config["name"],
                "description": config["description"],
                "base_price": Decimal(config["base_price"]),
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
        products_by_slug[config["slug"]] = product

    return products_by_slug


def reconcile_seed_dependencies(apps, schema_editor):
    Category = apps.get_model("products", "Category")
    Product = apps.get_model("products", "Product")
    Warehouse = apps.get_model("products", "Warehouse")
    WarehouseInventory = apps.get_model("products", "WarehouseInventory")

    _upsert_categories(Category)
    warehouse = _get_target_warehouse(Warehouse)
    products_by_slug = _upsert_products(Category, Product)

    valid_external_ids = set()

    for slug, product in products_by_slug.items():
        external_id = f"{SEED_EXTERNAL_PREFIX}{slug}"
        valid_external_ids.add(external_id)

        base_price = product.base_price or Decimal("0.00")
        unit_cost = (base_price * Decimal("0.60")).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )

        defaults = {
            "product": product,
            "external_product_id": external_id,
            "product_name": product.name,
            "sku": _stable_seed_sku(slug),
            "category": product.category.name if product.category_id else "",
            "supplier": SEED_SUPPLIER,
            "quantity": 100,
            "reserved_quantity": 0,
            "reorder_point": 15,
            "max_stock": 500,
            "unit_cost": unit_cost,
            "status": "in-stock",
        }

        existing = WarehouseInventory.objects.filter(
            warehouse=warehouse,
            external_product_id=external_id,
        ).first()

        if existing:
            existing.product = defaults["product"]
            existing.product_name = defaults["product_name"]
            existing.category = defaults["category"]
            existing.supplier = defaults["supplier"]
            existing.quantity = defaults["quantity"]
            existing.reserved_quantity = defaults["reserved_quantity"]
            existing.reorder_point = defaults["reorder_point"]
            existing.max_stock = defaults["max_stock"]
            existing.unit_cost = defaults["unit_cost"]
            existing.status = defaults["status"]
            if not existing.sku:
                existing.sku = defaults["sku"]
            existing.save()
            continue

        WarehouseInventory.objects.update_or_create(
            warehouse=warehouse,
            sku=defaults["sku"],
            defaults=defaults,
        )

    WarehouseInventory.objects.filter(
        warehouse=warehouse,
        external_product_id__startswith=SEED_EXTERNAL_PREFIX,
    ).exclude(external_product_id__in=valid_external_ids).delete()


def reverse_reconcile_seed_dependencies(apps, schema_editor):
    WarehouseInventory = apps.get_model("products", "WarehouseInventory")
    WarehouseInventory.objects.filter(
        supplier=SEED_SUPPLIER,
        external_product_id__startswith=SEED_EXTERNAL_PREFIX,
    ).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0026_seed_default_warehouse_inventory"),
    ]

    operations = [
        migrations.RunPython(
            reconcile_seed_dependencies,
            reverse_reconcile_seed_dependencies,
        ),
    ]
