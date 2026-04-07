from decimal import Decimal, ROUND_HALF_UP

from django.db import migrations


TEAM_CATEGORIES = [
    {
        "name": "Chopping Boards",
        "slug": "chopping-boards",
        "description": "Handcrafted cutting boards for kitchens, gifts, and personalized engraving.",
        "display_order": 1,
        "is_active": True,
    },
    {
        "name": "Cheese Boards and Tools",
        "slug": "cheese-boards-tools",
        "description": "Cheese boards, serving sets, and companion tools for premium hosting.",
        "display_order": 2,
        "is_active": True,
    },
    {
        "name": "Bottle Openers and Corkscrews",
        "slug": "bottle-openers-corkscrews",
        "description": "Durable bottle openers and corkscrews for daily use and gifting.",
        "display_order": 3,
        "is_active": True,
    },
    {
        "name": "Whiskey Gift Sets",
        "slug": "whiskey-gift-sets",
        "description": "Whiskey presentation sets and accessories for home bars and gifting.",
        "display_order": 4,
        "is_active": True,
    },
    {
        "name": "Drinkware",
        "slug": "drinkware",
        "description": "Mugs, tumblers, and glassware for daily use and special occasions.",
        "display_order": 5,
        "is_active": True,
    },
    {
        "name": "Wine Cases and Tools",
        "slug": "wine-cases-tools",
        "description": "Wine presentation cases and wine-related tool kits.",
        "display_order": 6,
        "is_active": True,
    },
    {
        "name": "Essential Oil Storage",
        "slug": "essential-oil-storage",
        "description": "Organized storage cases for essential oils and wellness kits.",
        "display_order": 7,
        "is_active": True,
    },
    {
        "name": "Home and Storage",
        "slug": "home-storage",
        "description": "Home organizers and decorative utility products.",
        "display_order": 8,
        "is_active": True,
    },
    {
        "name": "Wood and Slate Crafts",
        "slug": "wood-slate-crafts",
        "description": "Wooden and slate craft pieces suited for personalization and display.",
        "display_order": 9,
        "is_active": True,
    },
    {
        "name": "Kitchen Accessories",
        "slug": "kitchen-accessories",
        "description": "Supporting kitchen accessories and utility add-ons.",
        "display_order": 10,
        "is_active": True,
    },
    {
        "name": "Bags and Carry",
        "slug": "bags-and-carry",
        "description": "Carry products including tote and utility bag variants.",
        "display_order": 11,
        "is_active": True,
    },
]

DEFAULT_PRODUCTS = [
    {
        "slug": "slate-coaster-10x10",
        "name": "10x10 Slate Coaster",
        "description": "Square slate coaster suitable for branding and personalized table settings.",
        "base_price": "249.00",
        "category_slug": "wood-slate-crafts",
    },
    {
        "slug": "essential-oil-case-3-slots",
        "name": "3 Slots Essential Oil Case",
        "description": "Compact essential oil case with three dedicated storage slots.",
        "base_price": "599.00",
        "category_slug": "essential-oil-storage",
    },
    {
        "slug": "ceramic-mug-480ml-bamboo-lid",
        "name": "480mL Ceramic Mug with Bamboo Lid",
        "description": "Ceramic mug with bamboo lid for premium beverage presentation.",
        "base_price": "499.00",
        "category_slug": "drinkware",
    },
    {
        "slug": "cheese-knives-set-6pcs",
        "name": "6 pcs Cheese Knives Set",
        "description": "Six-piece cheese knife set for serving boards and entertaining.",
        "base_price": "899.00",
        "category_slug": "cheese-boards-tools",
    },
    {
        "slug": "essential-oil-case-6-slots",
        "name": "6 Slots Essential Oil Case",
        "description": "Expanded essential oil storage case with six organized slots.",
        "base_price": "799.00",
        "category_slug": "essential-oil-storage",
    },
    {
        "slug": "bamboo-tumbler",
        "name": "Bamboo Tumbler",
        "description": "Bamboo-accented tumbler designed for daily hydration and gifting.",
        "base_price": "549.00",
        "category_slug": "drinkware",
    },
    {
        "slug": "beauty-care-set",
        "name": "Beauty Care Set",
        "description": "Organized beauty care set with gift-ready presentation.",
        "base_price": "899.00",
        "category_slug": "home-storage",
    },
    {
        "slug": "bread-box",
        "name": "Bread Box",
        "description": "Kitchen bread storage box balancing utility and countertop style.",
        "base_price": "1199.00",
        "category_slug": "home-storage",
    },
    {
        "slug": "bullet-crate-whiskey-set",
        "name": "Bullet Crate Whiskey Set",
        "description": "Whiskey gift crate set suited for premium bar-themed presentation.",
        "base_price": "1999.00",
        "category_slug": "whiskey-gift-sets",
    },
    {
        "slug": "burlap-storage-bag",
        "name": "Burlap Storage Bag",
        "description": "Burlap utility storage bag for rustic display and organization.",
        "base_price": "349.00",
        "category_slug": "bags-and-carry",
    },
    {
        "slug": "burlap-tote-bag",
        "name": "Burlap Tote Bag",
        "description": "Carry tote made with burlap texture for practical everyday use.",
        "base_price": "399.00",
        "category_slug": "bags-and-carry",
    },
    {
        "slug": "ceramic-mugs-with-bamboo-coaster-lid",
        "name": "Ceramic Mugs with Bamboo Coaster and Lid",
        "description": "Ceramic mug set paired with bamboo coaster and matching lid.",
        "base_price": "699.00",
        "category_slug": "drinkware",
    },
    {
        "slug": "chopping-board-classic",
        "name": "Chopping Board",
        "description": "Classic chopping board option for kitchen preparation and engraving.",
        "base_price": "899.00",
        "category_slug": "chopping-boards",
    },
    {
        "slug": "corkscrew-bottle-opener",
        "name": "Corkscrew-Bottle Opener",
        "description": "Dual-function opener for cork and bottle cap use.",
        "base_price": "299.00",
        "category_slug": "bottle-openers-corkscrews",
    },
    {
        "slug": "decanter-set",
        "name": "Decanter Set",
        "description": "Glass decanter set for serving whiskey and specialty beverages.",
        "base_price": "1799.00",
        "category_slug": "whiskey-gift-sets",
    },
    {
        "slug": "double-glass-whiskey-set-mountain",
        "name": "Double Glass Whiskey Set (Mountain)",
        "description": "Two-glass whiskey gift set with mountain-style presentation.",
        "base_price": "1499.00",
        "category_slug": "whiskey-gift-sets",
    },
    {
        "slug": "foldable-cheese-board",
        "name": "Foldable Cheese Board",
        "description": "Foldable serving board design for compact storage and hosting.",
        "base_price": "1299.00",
        "category_slug": "cheese-boards-tools",
    },
    {
        "slug": "mini-cheese-board",
        "name": "Mini Cheese Board",
        "description": "Compact cheese board for intimate hosting and snack presentation.",
        "base_price": "699.00",
        "category_slug": "cheese-boards-tools",
    },
    {
        "slug": "oval-bottle-opener",
        "name": "Oval Bottle Opener",
        "description": "Oval-shaped bottle opener suitable for branding and gifting.",
        "base_price": "249.00",
        "category_slug": "bottle-openers-corkscrews",
    },
    {
        "slug": "pinewood-slice",
        "name": "Pinewood Slice",
        "description": "Natural pinewood slice for crafts, serving, and personalization.",
        "base_price": "299.00",
        "category_slug": "wood-slate-crafts",
    },
    {
        "slug": "rectangular-cheeseboard-with-wine-opener",
        "name": "Rectangular Cheeseboard with Wine Opener",
        "description": "Rectangular cheese board bundle with integrated wine opener accessory.",
        "base_price": "1399.00",
        "category_slug": "cheese-boards-tools",
    },
    {
        "slug": "rotating-mirror",
        "name": "Rotating Mirror",
        "description": "Rotating mirror accessory for vanity and tabletop utility.",
        "base_price": "999.00",
        "category_slug": "home-storage",
    },
    {
        "slug": "round-bottle-opener",
        "name": "Round Bottle Opener",
        "description": "Round-format bottle opener designed for durable daily use.",
        "base_price": "249.00",
        "category_slug": "bottle-openers-corkscrews",
    },
    {
        "slug": "round-cheese-board-with-3-ceramic-bowls",
        "name": "Round Cheese Board with 3 Ceramic Bowls",
        "description": "Round serving board paired with three ceramic condiment bowls.",
        "base_price": "1599.00",
        "category_slug": "cheese-boards-tools",
    },
    {
        "slug": "round-cheeseboard-25cm",
        "name": "Round Cheeseboard 25cm",
        "description": "25cm round cheeseboard for compact serving setups.",
        "base_price": "899.00",
        "category_slug": "cheese-boards-tools",
    },
    {
        "slug": "round-cheeseboard-with-6-knives",
        "name": "Round Cheeseboard with 6 knives",
        "description": "Round cheeseboard package including six matching knives.",
        "base_price": "1699.00",
        "category_slug": "cheese-boards-tools",
    },
    {
        "slug": "shot-glass-set",
        "name": "Shot Glass Set",
        "description": "Shot glass set for tasting flights and social hosting.",
        "base_price": "599.00",
        "category_slug": "drinkware",
    },
    {
        "slug": "single-glass-whiskey-no-slate",
        "name": "Single Glass Whiskey No Slate",
        "description": "Single whiskey glass presentation set without slate tray.",
        "base_price": "899.00",
        "category_slug": "whiskey-gift-sets",
    },
    {
        "slug": "single-glass-whiskey-square-box",
        "name": "Single Glass Whiskey Square Box",
        "description": "Single whiskey glass gift set packaged in square box format.",
        "base_price": "999.00",
        "category_slug": "whiskey-gift-sets",
    },
    {
        "slug": "single-glass-whiskey-with-slate",
        "name": "Single Glass Whiskey With Slate",
        "description": "Single whiskey glass set paired with slate presentation base.",
        "base_price": "1099.00",
        "category_slug": "whiskey-gift-sets",
    },
    {
        "slug": "slate-tray-different-shapes",
        "name": "Slate Tray (Different Shapes)",
        "description": "Slate serving tray collection across multiple shape options.",
        "base_price": "799.00",
        "category_slug": "wood-slate-crafts",
    },
    {
        "slug": "utensils-add-ons",
        "name": "Utensils-Add ons",
        "description": "Kitchen utensil add-on bundle for board and hosting sets.",
        "base_price": "399.00",
        "category_slug": "kitchen-accessories",
    },
    {
        "slug": "white-ceramic-containers",
        "name": "White Ceramic Containers",
        "description": "Ceramic storage containers for condiments and kitchen organization.",
        "base_price": "899.00",
        "category_slug": "home-storage",
    },
    {
        "slug": "wine-case-double",
        "name": "Wine Case Double",
        "description": "Double-slot wine gift case for presentation and transport.",
        "base_price": "1299.00",
        "category_slug": "wine-cases-tools",
    },
    {
        "slug": "wine-case-single",
        "name": "Wine Case Single",
        "description": "Single-slot wine case for premium bottle gifting.",
        "base_price": "999.00",
        "category_slug": "wine-cases-tools",
    },
    {
        "slug": "wine-tools-chess-set",
        "name": "Wine Tools Chess Set",
        "description": "Wine tool set presented in chess-themed gift box format.",
        "base_price": "1599.00",
        "category_slug": "wine-cases-tools",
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
                "is_personalized": config.get("is_personalized", False),
                "minimum_quantity": config.get("minimum_quantity", 1),
                "maximum_quantity": config.get("maximum_quantity", 100),
                "variant_attributes": [],
                "is_customizable": config.get("is_customizable", False),
                "customization_product_type": config.get("customization_product_type", ""),
                "customization_display_name": config.get("customization_display_name", ""),
                "customization_preview_image_url": "",
                "customization_supports_3d": False,
                "customization_3d_model_url": "",
            },
        )
        products_by_slug[config["slug"]] = product

    return products_by_slug


def sync_catalog_with_kst_product_folders(apps, schema_editor):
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


def reverse_sync_catalog_with_kst_product_folders(apps, schema_editor):
    WarehouseInventory = apps.get_model("products", "WarehouseInventory")
    WarehouseInventory.objects.filter(
        supplier=SEED_SUPPLIER,
        external_product_id__startswith=SEED_EXTERNAL_PREFIX,
    ).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0027_reconcile_seed_dependencies"),
    ]

    operations = [
        migrations.RunPython(
            sync_catalog_with_kst_product_folders,
            reverse_sync_catalog_with_kst_product_folders,
        ),
    ]
