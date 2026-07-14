from pathlib import Path
import shutil

from django.conf import settings
from django.db import migrations
from django.db.models import Q


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}

# Explicit mapping for legacy products whose names/slugs do not match KST folder names.
FOLDER_NAME_OVERRIDES = {
    "kst-mug": "480mL Ceramic Mug with Bamboo Lid",
}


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


def backfill_missing_product_images_from_kst(apps, schema_editor):
    Product = apps.get_model("products", "Product")
    ProductImage = apps.get_model("products", "ProductImage")

    kst_products_root = _workspace_root() / "KST Products"
    folders_by_normalized, folders_by_compact = _build_folder_indexes(kst_products_root)

    if not folders_by_normalized and not folders_by_compact:
        return

    target_products = (
        Product.objects.filter(is_active=True)
        .filter(Q(image_url="") | Q(images__isnull=True))
        .distinct()
        .order_by("name")
    )

    for product in target_products:
        source_folder = _find_source_folder(product, folders_by_normalized, folders_by_compact)
        if not source_folder:
            continue

        source_images = _collect_source_images(source_folder)
        if not source_images:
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


def reverse_backfill_missing_product_images_from_kst(apps, schema_editor):
    ProductImage = apps.get_model("products", "ProductImage")
    ProductImage.objects.filter(url__contains="/seed-products/").delete()


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0029_sync_seed_product_images_and_remove_legacy_defaults"),
    ]

    operations = [
        migrations.RunPython(
            backfill_missing_product_images_from_kst,
            reverse_backfill_missing_product_images_from_kst,
        ),
    ]
