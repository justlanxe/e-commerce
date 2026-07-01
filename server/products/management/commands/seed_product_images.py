import json
from datetime import datetime, timezone
from pathlib import Path

import cloudinary
import cloudinary.uploader
from decouple import config
from django.conf import settings
from django.core.management.base import BaseCommand

from products.models import Product, ProductImage


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
SEED_FOLDER_NAME = "seed-products"

BASE_DIR = Path(__file__).resolve().parents[4]
SEED_DATA_DIR = BASE_DIR / "seed_data"
JSON_PATH = SEED_DATA_DIR / "product_images.json"


def _get_media_seed_dir():
    media_root = getattr(settings, "MEDIA_ROOT", None)
    if not media_root:
        return None
    seed_dir = Path(media_root) / SEED_FOLDER_NAME
    return seed_dir if seed_dir.is_dir() else None


def _collect_local_images(seed_dir):
    products_map = {}
    for folder in sorted(seed_dir.iterdir()):
        if not folder.is_dir():
            continue
        images = sorted(
            [f for f in folder.iterdir() if f.is_file() and f.suffix.lower() in IMAGE_EXTENSIONS],
            key=lambda p: p.name.lower(),
        )
        if images:
            products_map[folder.name] = images
    return products_map


def _load_json_data():
    if not JSON_PATH.exists():
        return {}
    with open(JSON_PATH) as f:
        data = json.load(f)
    return data.get("products", {})


def _save_json_mapping(products_map):
    SEED_DATA_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": 1,
        "source": "cloudinary",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "products": products_map,
    }
    with open(JSON_PATH, "w") as f:
        json.dump(payload, f, indent=2)
    return JSON_PATH


def _configure_cloudinary():
    has_url = bool(config("CLOUDINARY_URL", default="").strip())
    cloud_name = config("CLOUDINARY_CLOUD_NAME", default="").strip()
    api_key = config("CLOUDINARY_API_KEY", default="").strip()
    api_secret = config("CLOUDINARY_API_SECRET", default="").strip()

    if has_url:
        cloudinary.config(secure=True)
        return True
    if cloud_name and api_key and api_secret:
        cloudinary.config(cloud_name=cloud_name, api_key=api_key, api_secret=api_secret, secure=True)
        return True
    return False


def _upload_image(file_path, public_id):
    try:
        result = cloudinary.uploader.upload(
            str(file_path),
            public_id=public_id,
            overwrite=True,
            resource_type="image",
        )
        return result.get("secure_url") or None
    except Exception:
        return None


def _seed_product_images(product, image_urls, force):
    existing = ProductImage.objects.filter(product=product)
    if existing.exists() and not force:
        return False
    if force:
        existing.delete()
    for order, url in enumerate(image_urls):
        ProductImage.objects.create(
            product=product,
            url=url,
            is_primary=(order == 0),
            display_order=order,
        )
    product.image_url = image_urls[0]
    product.save(update_fields=["image_url", "updated_at"])
    return True


class Command(BaseCommand):
    help = "Seed product images from local files or Cloudinary into the database."

    def add_arguments(self, parser):
        parser.add_argument(
            "--upload",
            action="store_true",
            help="Upload local images to Cloudinary and save URLs to seed_data/product_images.json",
        )
        parser.add_argument(
            "--from-json",
            action="store_true",
            help="Read image URLs from seed_data/product_images.json (ignore local files)",
        )
        parser.add_argument(
            "--force",
            action="store_true",
            help="Overwrite existing product images",
        )

    def handle(self, *args, **options):
        upload = options["upload"]
        from_json = options["from_json"]
        force = options["force"]

        seed_dir = _get_media_seed_dir()
        has_local = seed_dir is not None and any(seed_dir.iterdir())
        has_json = JSON_PATH.exists()

        if not has_local and not has_json:
            self.stdout.write(self.style.ERROR(
                "No seed images found.\n"
                "  Either place images in server/media/seed-products/ and re-run,\n"
                "  or provide a seed_data/product_images.json with pre-recorded URLs,\n"
                "  or run with --upload to push local images to Cloudinary."
            ))
            return

        if upload and not has_local:
            self.stdout.write(self.style.ERROR(
                "Cannot upload: server/media/seed-products/ is missing or empty."
            ))
            return

        products = {
            p.slug: p
            for p in Product.objects.filter(is_active=True)
            .only("id", "slug", "name", "image_url")
        }
        if not products:
            self.stdout.write(self.style.WARNING("No active products in the database."))
            return

        if upload:
            if not _configure_cloudinary():
                self.stdout.write(self.style.ERROR(
                    "Cloudinary not configured. Set CLOUDINARY_URL or "
                    "CLOUDINARY_CLOUD_NAME/CLOUDINARY_API_KEY/CLOUDINARY_API_SECRET in .env"
                ))
                return
            scanned, updated, skipped = self._upload_mode(seed_dir, products, force)
        elif from_json or not has_local:
            scanned, updated, skipped = self._json_mode(products, force)
        else:
            scanned, updated, skipped = self._local_mode(seed_dir, products, force)

        self.stdout.write(self.style.SUCCESS(
            f"Done: scanned={scanned}, updated={updated}, skipped={skipped}"
        ))

    def _local_mode(self, seed_dir, products, force):
        local_map = _collect_local_images(seed_dir)
        media_url = getattr(settings, "MEDIA_URL", "/media/").rstrip("/")
        scanned = updated = skipped = 0

        for slug, image_files in local_map.items():
            product = products.get(slug)
            if not product:
                skipped += 1
                continue
            scanned += 1
            urls = [f"{media_url}/seed-products/{slug}/{f.name}" for f in image_files]
            if _seed_product_images(product, urls, force):
                updated += 1
                self.stdout.write(f"  {slug}: {len(urls)} image(s)")
            else:
                skipped += 1
        return scanned, updated, skipped

    def _upload_mode(self, seed_dir, products, force):
        local_map = _collect_local_images(seed_dir)
        scanned = updated = skipped = 0
        json_products = {}

        for slug, image_files in local_map.items():
            product = products.get(slug)
            if not product:
                skipped += 1
                continue
            scanned += 1

            existing = ProductImage.objects.filter(product=product)
            if existing.exists() and not force:
                skipped += 1
                continue

            cloudinary_urls = []
            for idx, file_path in enumerate(image_files, start=1):
                ext = file_path.suffix.lower() or ".jpg"
                public_id = f"seed-products/{slug}/{idx:02d}"
                self.stdout.write(f"  Uploading {slug}/{idx:02d}{ext}... ", ending="")
                url = _upload_image(file_path, public_id)
                if url:
                    cloudinary_urls.append(url)
                    self.stdout.write(self.style.SUCCESS("OK"))
                else:
                    self.stdout.write(self.style.ERROR("FAILED"))

            if cloudinary_urls:
                if _seed_product_images(product, cloudinary_urls, force):
                    updated += 1
                json_products[slug] = {"urls": cloudinary_urls, "primary_index": 0}
            else:
                skipped += 1

        if json_products:
            path = _save_json_mapping(json_products)
            self.stdout.write(self.style.SUCCESS(f"\nCloudinary URLs saved to {path}"))
        return scanned, updated, skipped

    def _json_mode(self, products, force):
        json_products = _load_json_data()
        if not json_products:
            self.stdout.write(self.style.ERROR("seed_data/product_images.json is empty or missing."))
            return 0, 0, 0
        scanned = updated = skipped = 0

        for slug, data in json_products.items():
            product = products.get(slug)
            if not product:
                skipped += 1
                continue
            scanned += 1
            urls = data.get("urls", [])
            if _seed_product_images(product, urls, force):
                updated += 1
                self.stdout.write(f"  {slug}: {len(urls)} image(s)")
            else:
                skipped += 1
        return scanned, updated, skipped
