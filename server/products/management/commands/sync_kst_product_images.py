from pathlib import Path
import shutil

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db.models import Q

from products.models import Product, ProductImage


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}

FOLDER_NAME_OVERRIDES = {
    "kst-mug": "480mL Ceramic Mug with Bamboo Lid",
}


def _workspace_root() -> Path:
    return Path(__file__).resolve().parents[5]


def _normalize_spaces(value: str) -> str:
    return " ".join((value or "").strip().lower().split())


def _compact_key(value: str) -> str:
    return "".join(ch for ch in (value or "").lower() if ch.isalnum())


def _build_folder_indexes(kst_products_root: Path):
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


def _find_source_folder(product: Product, folders_by_normalized, folders_by_compact):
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


def _image_sort_key(path: Path):
    text = str(path).lower()
    png_priority = 0 if "png" in text else 1
    return (png_priority, path.name.lower())


def _collect_source_images(folder: Path):
    image_files = [
        candidate
        for candidate in folder.rglob("*")
        if candidate.is_file() and candidate.suffix.lower() in IMAGE_EXTENSIONS
    ]
    image_files.sort(key=_image_sort_key)
    return image_files[:5]


def _copy_images_to_media(product_slug: str, source_images):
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


class Command(BaseCommand):
    help = "Sync product images from KST Products folder into Product.image_url and ProductImage rows"

    def add_arguments(self, parser):
        parser.add_argument(
            "--force",
            action="store_true",
            help="Overwrite products even if they already have image_url and ProductImage rows",
        )

    def handle(self, *args, **options):
        force = options["force"]

        kst_products_root = _workspace_root() / "KST Products"
        folders_by_normalized, folders_by_compact = _build_folder_indexes(kst_products_root)

        if not folders_by_normalized and not folders_by_compact:
            self.stdout.write(self.style.ERROR("KST Products folder not found or empty."))
            return

        if force:
            queryset = Product.objects.filter(is_active=True).order_by("name")
        else:
            queryset = (
                Product.objects.filter(is_active=True)
                .filter(Q(image_url="") | Q(images__isnull=True))
                .distinct()
                .order_by("name")
            )

        scanned = 0
        updated = 0
        skipped_has_images = 0
        skipped_no_folder = 0
        skipped_no_files = 0

        for product in queryset:
            scanned += 1

            has_main_image = bool((product.image_url or "").strip())
            has_gallery = product.images.exists()
            if not force and has_main_image and has_gallery:
                skipped_has_images += 1
                continue

            source_folder = _find_source_folder(product, folders_by_normalized, folders_by_compact)
            if not source_folder:
                skipped_no_folder += 1
                continue

            source_images = _collect_source_images(source_folder)
            if not source_images:
                skipped_no_files += 1
                continue

            image_urls = _copy_images_to_media(product.slug, source_images)
            if not image_urls:
                skipped_no_files += 1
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
            product.save(update_fields=["image_url", "updated_at"])
            updated += 1

        self.stdout.write(
            self.style.SUCCESS(
                "Sync complete: "
                f"scanned={scanned}, updated={updated}, "
                f"skipped_has_images={skipped_has_images}, "
                f"skipped_no_folder={skipped_no_folder}, skipped_no_files={skipped_no_files}, "
                f"force={force}"
            )
        )
