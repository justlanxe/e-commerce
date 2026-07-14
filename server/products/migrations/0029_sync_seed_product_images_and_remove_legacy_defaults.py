from pathlib import Path
import shutil

from django.conf import settings
from django.db import migrations


SEED_SUPPLIER = "Seeded Catalog"
SEED_EXTERNAL_PREFIX = "seed:"

LEGACY_TEST_PRODUCT_SLUGS = [
    "artisan-bamboo-chopping-board",
    "signature-chef-knife-handle",
    "eco-bamboo-mug-lid",
]

# Folder names are matched automatically against product names, but these keep
# known naming edge cases stable.
FOLDER_NAME_OVERRIDES = {
    "utensils-add-ons": "Utensils-Add ons",
}

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}


def _workspace_root():
    return Path(__file__).resolve().parents[3]


def _normalize_spaces(value):
    return " ".join((value or "").strip().lower().split())


def _compact_key(value):
    return "".join(ch for ch in (value or "").lower() if ch.isalnum())


def _build_folder_indexes(kst_products_root):
    folders_by_normalized = {}
    folders_by_compact = {}

    # is_dir(), not exists(): on Windows the "KST Products" git symlink checks
    # out as a plain file, which passes exists() but crashes iterdir().
    if not kst_products_root.is_dir():
        return folders_by_normalized, folders_by_compact

    for child in kst_products_root.iterdir():
        if not child.is_dir():
            continue
        folders_by_normalized[_normalize_spaces(child.name)] = child
        folders_by_compact[_compact_key(child.name)] = child

    return folders_by_normalized, folders_by_compact


def _find_source_folder(product, folders_by_normalized, folders_by_compact):
    candidates = [
        FOLDER_NAME_OVERRIDES.get(product.slug, ""),
        product.name,
        product.slug.replace("-", " "),
    ]

    for candidate in candidates:
        if not candidate:
            continue

        normalized_match = folders_by_normalized.get(_normalize_spaces(candidate))
        if normalized_match:
            return normalized_match

        compact_match = folders_by_compact.get(_compact_key(candidate))
        if compact_match:
            return compact_match

    return None


def _image_sort_key(path):
    text = str(path).lower()
    # Prefer files inside PNG folders first, then by stable filename ordering.
    png_priority = 0 if "png" in text else 1
    return (png_priority, path.name.lower())


def _collect_source_images(folder):
    image_files = [
        candidate
        for candidate in folder.rglob("*")
        if candidate.is_file() and candidate.suffix.lower() in IMAGE_EXTENSIONS
    ]
    image_files.sort(key=_image_sort_key)
    return image_files[:5]


def _copy_images_to_media(product_slug, source_images):
    media_root_setting = getattr(settings, "MEDIA_ROOT", "")
    if not media_root_setting:
        return []

    media_root = Path(media_root_setting)
    media_url = getattr(settings, "MEDIA_URL", "/media/").rstrip("/")

    destination_dir = media_root / "seed-products" / product_slug
    destination_dir.mkdir(parents=True, exist_ok=True)

    urls = []
    for index, source_image in enumerate(source_images, start=1):
        extension = source_image.suffix.lower() or ".jpg"
        destination_name = f"{index:02d}{extension}"
        destination_file = destination_dir / destination_name

        shutil.copy2(source_image, destination_file)
        urls.append(f"{media_url}/seed-products/{product_slug}/{destination_name}")

    return urls


def _remove_legacy_test_products(Product, WarehouseInventory):
    test_external_ids = {
        f"{SEED_EXTERNAL_PREFIX}{slug}"
        for slug in LEGACY_TEST_PRODUCT_SLUGS
    }

    WarehouseInventory.objects.filter(
        supplier=SEED_SUPPLIER,
        external_product_id__in=test_external_ids,
    ).delete()

    Product.objects.filter(slug__in=LEGACY_TEST_PRODUCT_SLUGS).delete()


def sync_seed_product_images_and_remove_legacy_defaults(apps, schema_editor):
    Product = apps.get_model("products", "Product")
    ProductImage = apps.get_model("products", "ProductImage")
    WarehouseInventory = apps.get_model("products", "WarehouseInventory")

    _remove_legacy_test_products(Product, WarehouseInventory)

    kst_products_root = _workspace_root() / "KST Products"
    folders_by_normalized, folders_by_compact = _build_folder_indexes(kst_products_root)

    if not folders_by_normalized and not folders_by_compact:
        return

    seeded_inventory = WarehouseInventory.objects.filter(
        supplier=SEED_SUPPLIER,
        external_product_id__startswith=SEED_EXTERNAL_PREFIX,
        product_id__isnull=False,
    ).select_related("product")

    seeded_product_ids = {
        row.product_id
        for row in seeded_inventory
        if row.product_id
    }

    for product in Product.objects.filter(id__in=seeded_product_ids).order_by("name"):
        source_folder = _find_source_folder(product, folders_by_normalized, folders_by_compact)
        if not source_folder:
            continue

        source_images = _collect_source_images(source_folder)
        if not source_images:
            continue

        # Only seed images when product has no explicit image setup yet.
        has_main_image = bool((product.image_url or "").strip())
        has_gallery = ProductImage.objects.filter(product=product).exists()
        if has_main_image and has_gallery:
            continue

        image_urls = _copy_images_to_media(product.slug, source_images)
        if not image_urls:
            continue

        ProductImage.objects.filter(product=product).delete()

        for order, image_url in enumerate(image_urls):
            ProductImage.objects.create(
                product=product,
                url=image_url,
                is_primary=(order == 0),
                display_order=order,
            )

        product.image_url = image_urls[0]
        product.save()


def reverse_sync_seed_product_images_and_remove_legacy_defaults(apps, schema_editor):
    ProductImage = apps.get_model("products", "ProductImage")

    ProductImage.objects.filter(url__contains="/seed-products/").delete()


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0028_sync_catalog_with_kst_product_folders"),
    ]

    operations = [
        migrations.RunPython(
            sync_seed_product_images_and_remove_legacy_defaults,
            reverse_sync_seed_product_images_and_remove_legacy_defaults,
        ),
    ]
