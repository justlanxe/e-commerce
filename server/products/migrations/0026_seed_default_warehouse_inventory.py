from decimal import Decimal, ROUND_HALF_UP

from django.db import migrations


SEEDED_PRODUCT_SLUGS = [
    "artisan-bamboo-chopping-board",
    "signature-chef-knife-handle",
    "eco-bamboo-mug-lid",
]

SEED_SUPPLIER = "Seeded Catalog"
SEED_EXTERNAL_PREFIX = "seed:"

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


def get_seed_target_warehouse(Warehouse):
    # Reuse an existing warehouse when one already exists in the environment.
    existing = Warehouse.objects.order_by("id").first()
    if existing:
        return existing

    warehouse, _ = Warehouse.objects.get_or_create(
        name=DEFAULT_WAREHOUSE["name"],
        defaults=DEFAULT_WAREHOUSE,
    )
    return warehouse


def seed_default_warehouse_inventory(apps, schema_editor):
    Product = apps.get_model("products", "Product")
    Warehouse = apps.get_model("products", "Warehouse")
    WarehouseInventory = apps.get_model("products", "WarehouseInventory")

    warehouse = get_seed_target_warehouse(Warehouse)
    products = Product.objects.filter(
        slug__in=SEEDED_PRODUCT_SLUGS,
        is_active=True,
    ).select_related("category")

    for product in products:
        base_price = product.base_price or Decimal("0.00")
        unit_cost = (base_price * Decimal("0.60")).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )

        WarehouseInventory.objects.get_or_create(
            warehouse=warehouse,
            sku=f"SEED-{product.id:05d}",
            defaults={
                "product": product,
                "external_product_id": f"{SEED_EXTERNAL_PREFIX}{product.slug}",
                "product_name": product.name,
                "category": product.category.name if product.category_id else "",
                "supplier": SEED_SUPPLIER,
                "quantity": 100,
                "reserved_quantity": 0,
                "reorder_point": 15,
                "max_stock": 500,
                "unit_cost": unit_cost,
                "status": "in-stock",
            },
        )


def unseed_default_warehouse_inventory(apps, schema_editor):
    WarehouseInventory = apps.get_model("products", "WarehouseInventory")
    WarehouseInventory.objects.filter(
        supplier=SEED_SUPPLIER,
        external_product_id__startswith=SEED_EXTERNAL_PREFIX,
    ).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0025_warehouse_warehouseinventory"),
    ]

    operations = [
        migrations.RunPython(
            seed_default_warehouse_inventory,
            unseed_default_warehouse_inventory,
        ),
    ]
