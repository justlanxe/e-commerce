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


def sync_team_categories(apps, schema_editor):
    Category = apps.get_model("products", "Category")

    for payload in TEAM_CATEGORIES:
        defaults = {
            "name": payload["name"],
            "description": payload["description"],
            "display_order": payload["display_order"],
            "is_active": payload["is_active"],
        }
        Category.objects.update_or_create(slug=payload["slug"], defaults=defaults)


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0020_fix_product_category_fk"),
    ]

    operations = [
        migrations.RunPython(sync_team_categories, migrations.RunPython.noop),
    ]
