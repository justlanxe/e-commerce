from pathlib import Path
import shutil

from django.conf import settings
from django.db import migrations
from django.utils.text import slugify


CATEGORY_IMAGE_SOURCES = {
    "chopping-boards": "KST Products/Chopping Board/Chopping Board with Utencils.png",
    "cheese-boards-tools": "KST Products/Round Cheese Board with 3 Ceramic Bowls/PNG Files/Cheese board with 3 Ceramics_1.png",
    "bottle-openers-corkscrews": "KST Products/Corkscrew-Bottle Opener/Corkscrew-Bottle opener_2.png",
    "whiskey-gift-sets": "KST Products/Single Glass Whiskey Square Box/PNG file/Single Glass Whiskey Square Box_02.png",
    "drinkware": "KST Products/Ceramic Mugs with Bamboo Coaster & Lid/White Mugs_02.png",
    "wine-cases-tools": "KST Products/Wine Tools Chess Set/PNG Files/wine Tools Chess Set02.png",
    "essential-oil-storage": "KST Products/6 Slots Essential Oil Case/PNG Files/6 Slots Oil Box_03.png",
    "home-storage": "KST Products/6 Slots Essential Oil Case/PNG Files/6 Slots Oil Box_02.png",
    "mugs": "KST Products/480mL Ceramic Mug with Bamboo Lid/480ml Mug.png",
    "wood-slate-crafts": "KST Products/10x10 Slate Coaster/10x10 Slate Coardter.png",
    "kitchen-accessories": "KST Products/6 pcs Cheese Knives Set/6 Knives Set.png",
    "bags-and-carry": "KST Products/Burlap Tote Bag/PNG File/46x37x22_cm Tote Bag.png",
}


def _workspace_root():
    return Path(__file__).resolve().parents[3]


def _copy_seed_image(slug, source_file):
    media_root_setting = getattr(settings, "MEDIA_ROOT", "")
    if not media_root_setting:
        return ""

    media_root = Path(media_root_setting)
    media_url = getattr(settings, "MEDIA_URL", "/media/").rstrip("/")

    destination_dir = media_root / "seed-categories" / slug
    destination_dir.mkdir(parents=True, exist_ok=True)

    extension = source_file.suffix.lower() or ".png"
    file_stub = slugify(source_file.stem) or "cover"
    destination_name = f"{file_stub}{extension}"
    destination_file = destination_dir / destination_name

    shutil.copy2(source_file, destination_file)
    return f"{media_url}/seed-categories/{slug}/{destination_name}"


def seed_category_images(apps, schema_editor):
    Category = apps.get_model("products", "Category")

    workspace_root = _workspace_root()
    categories = Category.objects.filter(slug__in=CATEGORY_IMAGE_SOURCES.keys())
    categories_by_slug = {category.slug: category for category in categories}

    for slug, source_relative_path in CATEGORY_IMAGE_SOURCES.items():
        category = categories_by_slug.get(slug)
        if not category:
            continue

        source_file = workspace_root / source_relative_path
        if not source_file.exists() or not source_file.is_file():
            continue

        seeded_url = _copy_seed_image(slug, source_file)
        if not seeded_url:
            continue

        category.image_url = seeded_url
        category.save(update_fields=["image_url", "updated_at"])


def reverse_seed_category_images(apps, schema_editor):
    Category = apps.get_model("products", "Category")
    Category.objects.filter(image_url__contains="/seed-categories/").update(image_url="")


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0035_category_image_url"),
    ]

    operations = [
        migrations.RunPython(seed_category_images, reverse_seed_category_images),
    ]
