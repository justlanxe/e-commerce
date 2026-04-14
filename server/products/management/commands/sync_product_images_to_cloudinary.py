from pathlib import Path

import cloudinary
import cloudinary.uploader
from decouple import config
from django.core.management.base import BaseCommand, CommandError
from django.db import close_old_connections
from django.db import OperationalError
from django.db.models import Q

from products.models import Product, ProductImage


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}


def _normalize_spaces(value: str) -> str:
    return " ".join((value or "").strip().lower().split())


def _compact_key(value: str) -> str:
    return "".join(ch for ch in (value or "").lower() if ch.isalnum())


def _build_folder_indexes(root: Path):
    folders_by_normalized = {}
    folders_by_compact = {}

    if not root.exists():
        return folders_by_normalized, folders_by_compact

    for child in root.iterdir():
        if not child.is_dir():
            continue
        folders_by_normalized[_normalize_spaces(child.name)] = child
        folders_by_compact[_compact_key(child.name)] = child

    return folders_by_normalized, folders_by_compact


def _find_source_folder(product: Product, root: Path, folders_by_normalized, folders_by_compact):
    # First try slug folder convention (best for media/seed-products style roots)
    slug_folder = root / product.slug
    if slug_folder.exists() and slug_folder.is_dir():
        return slug_folder

    candidates = [
        product.name,
        product.slug.replace("-", " "),
    ]

    for candidate in candidates:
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


def _collect_source_images(folder: Path, max_images: int):
    image_files = [
        candidate
        for candidate in folder.rglob("*")
        if candidate.is_file() and candidate.suffix.lower() in IMAGE_EXTENSIONS
    ]
    image_files.sort(key=_image_sort_key)
    return image_files[:max_images]


class Command(BaseCommand):
    help = "Upload product images to Cloudinary and update Product/ProductImage URLs"

    def add_arguments(self, parser):
        parser.add_argument(
            "--source-root",
            type=str,
            default="",
            help="Folder containing product image folders. Default: server/media/seed-products",
        )
        parser.add_argument(
            "--max-images",
            type=int,
            default=5,
            help="Max images to upload per product (default: 5)",
        )
        parser.add_argument(
            "--folder-prefix",
            type=str,
            default="products",
            help="Cloudinary folder prefix (default: products)",
        )
        parser.add_argument(
            "--force",
            action="store_true",
            help="Overwrite products even if image_url and gallery already exist",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Show what would be uploaded without writing DB changes",
        )

    def _resolve_source_root(self, raw_source_root: str) -> Path:
        if raw_source_root:
            source_root = Path(raw_source_root)
            if not source_root.is_absolute():
                source_root = (Path.cwd() / source_root).resolve()
            return source_root

        return (Path.cwd() / "media" / "seed-products").resolve()

    def _configure_cloudinary(self):
        cloud_name = config("CLOUDINARY_CLOUD_NAME", default="").strip()
        api_key = config("CLOUDINARY_API_KEY", default="").strip()
        api_secret = config("CLOUDINARY_API_SECRET", default="").strip()

        has_url = bool(config("CLOUDINARY_URL", default="").strip())
        if has_url:
            cloudinary.config(secure=True)
            return

        if not (cloud_name and api_key and api_secret):
            raise CommandError(
                "Cloudinary credentials missing. Set CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME/CLOUDINARY_API_KEY/CLOUDINARY_API_SECRET."
            )

        cloudinary.config(
            cloud_name=cloud_name,
            api_key=api_key,
            api_secret=api_secret,
            secure=True,
        )

    def _persist_product_images(self, product: Product, secure_urls):
        ProductImage.objects.filter(product=product).delete()
        for order, image_url in enumerate(secure_urls):
            ProductImage.objects.create(
                product=product,
                url=image_url,
                is_primary=(order == 0),
                display_order=order,
            )

        product.image_url = secure_urls[0]
        product.save(update_fields=["image_url", "updated_at"])

        product.variants.filter(image_url__in=["", None]).update(image_url=secure_urls[0])

    def handle(self, *args, **options):
        max_images = max(1, options["max_images"])
        folder_prefix = options["folder_prefix"].strip().strip("/") or "products"
        force = options["force"]
        dry_run = options["dry_run"]

        source_root = self._resolve_source_root(options["source_root"])
        if not source_root.exists():
            raise CommandError(f"Source root does not exist: {source_root}")

        if not dry_run:
            self._configure_cloudinary()

        folders_by_normalized, folders_by_compact = _build_folder_indexes(source_root)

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
        upload_errors = 0
        db_write_errors = 0
        db_read_errors = 0

        for product in queryset:
            close_old_connections()
            scanned += 1

            try:
                has_main_image = bool((product.image_url or "").strip())
                has_gallery = product.images.exists()
            except OperationalError as exc:
                db_read_errors += 1
                self.stdout.write(
                    self.style.WARNING(
                        f"DB read failed for {product.slug}; retrying with fresh connection: {exc}"
                    )
                )
                close_old_connections()
                try:
                    has_main_image = bool((product.image_url or "").strip())
                    has_gallery = product.images.exists()
                except OperationalError as second_exc:
                    self.stdout.write(
                        self.style.WARNING(
                            f"DB read failed again for {product.slug}: {second_exc}"
                        )
                    )
                    continue

            if not force and has_main_image and has_gallery:
                skipped_has_images += 1
                continue

            source_folder = _find_source_folder(product, source_root, folders_by_normalized, folders_by_compact)
            if not source_folder:
                skipped_no_folder += 1
                continue

            source_images = _collect_source_images(source_folder, max_images)
            if not source_images:
                skipped_no_files += 1
                continue

            secure_urls = []
            for order, source_image in enumerate(source_images, start=1):
                public_id = f"{folder_prefix}/{product.slug}/{order:02d}"

                if dry_run:
                    secure_urls.append(f"dry-run://{public_id}")
                    continue

                try:
                    result = cloudinary.uploader.upload(
                        str(source_image),
                        public_id=public_id,
                        overwrite=True,
                        resource_type="image",
                    )
                    secure_url = (result.get("secure_url") or "").strip()
                    if secure_url:
                        secure_urls.append(secure_url)
                except Exception as exc:
                    upload_errors += 1
                    self.stdout.write(
                        self.style.WARNING(
                            f"Upload failed for {product.slug} image {source_image.name}: {exc}"
                        )
                    )

            if not secure_urls:
                continue

            if not dry_run:
                try:
                    self._persist_product_images(product, secure_urls)
                except OperationalError:
                    # Neon connections can close during long upload loops; reconnect and retry once.
                    close_old_connections()
                    try:
                        self._persist_product_images(product, secure_urls)
                    except OperationalError as exc:
                        db_write_errors += 1
                        self.stdout.write(
                            self.style.WARNING(
                                f"DB write failed for {product.slug} after reconnect: {exc}"
                            )
                        )
                        continue

            updated += 1

        self.stdout.write(
            self.style.SUCCESS(
                "Cloudinary sync complete: "
                f"scanned={scanned}, updated={updated}, "
                f"skipped_has_images={skipped_has_images}, "
                f"skipped_no_folder={skipped_no_folder}, skipped_no_files={skipped_no_files}, "
                f"upload_errors={upload_errors}, db_read_errors={db_read_errors}, db_write_errors={db_write_errors}, "
                f"dry_run={dry_run}, source_root={source_root}"
            )
        )
