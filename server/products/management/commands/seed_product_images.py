import json
from datetime import datetime, timezone
from pathlib import Path

import cloudinary
import cloudinary.uploader
from decouple import config
from django.conf import settings
from django.core.management.base import BaseCommand

from products.models import Category, Product, ProductImage


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
PRODUCT_FOLDER = "seed-products"
CATEGORY_FOLDER = "seed-categories"

BASE_DIR = Path(__file__).resolve().parents[4]
SEED_DATA_DIR = BASE_DIR / "seed_data"
PRODUCT_JSON = SEED_DATA_DIR / "product_images.json"
CATEGORY_JSON = SEED_DATA_DIR / "category_images.json"


# ── Helpers ──

def _get_local_dir(subdir):
    root = getattr(settings, "MEDIA_ROOT", None)
    if not root:
        return None
    d = Path(root) / subdir
    return d if d.is_dir() else None


def _collect_images(dir_path):
    result = {}
    for folder in sorted(dir_path.iterdir()):
        if not folder.is_dir():
            continue
        images = sorted(
            [f for f in folder.iterdir() if f.is_file() and f.suffix.lower() in IMAGE_EXTENSIONS],
            key=lambda p: p.name.lower(),
        )
        if images:
            result[folder.name] = images
    return result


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
            str(file_path), public_id=public_id, overwrite=True, resource_type="image",
        )
        return result.get("secure_url") or None
    except Exception:
        return None


# ── Product helpers ──

def _load_product_json():
    if not PRODUCT_JSON.exists():
        return {}
    with open(PRODUCT_JSON) as f:
        return json.load(f).get("products", {})


def _save_product_json(mapping):
    SEED_DATA_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": 1, "source": "cloudinary",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "products": mapping,
    }
    with open(PRODUCT_JSON, "w") as f:
        json.dump(payload, f, indent=2)
    return PRODUCT_JSON


def _seed_product(product, urls, force):
    existing = ProductImage.objects.filter(product=product)
    if existing.exists() and not force:
        return False
    if force:
        existing.delete()
    for order, url in enumerate(urls):
        ProductImage.objects.create(
            product=product, url=url, is_primary=(order == 0), display_order=order,
        )
    product.image_url = urls[0]
    product.save(update_fields=["image_url", "updated_at"])
    return True


# ── Category helpers ──

def _load_category_json():
    if not CATEGORY_JSON.exists():
        return {}
    with open(CATEGORY_JSON) as f:
        return json.load(f).get("categories", {})


def _save_category_json(mapping):
    SEED_DATA_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": 1, "source": "cloudinary",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "categories": mapping,
    }
    with open(CATEGORY_JSON, "w") as f:
        json.dump(payload, f, indent=2)
    return CATEGORY_JSON


def _seed_category(category, url, force):
    if category.image_url and not force:
        return False
    Category.objects.filter(pk=category.pk).update(image_url=url)
    return True


# ── Command ──

class Command(BaseCommand):
    help = "Seed product and category images from local files or Cloudinary."

    def add_arguments(self, parser):
        parser.add_argument("--upload", action="store_true",
                            help="Upload local images to Cloudinary and save URL mapping to JSON")
        parser.add_argument("--from-json", action="store_true",
                            help="Read URLs from JSON (ignore local files)")
        parser.add_argument("--force", action="store_true",
                            help="Overwrite existing images")
        parser.add_argument("--categories", action="store_true",
                            help="Also seed category images")

    def handle(self, *args, **options):
        upload = options["upload"]
        from_json = options["from_json"]
        force = options["force"]
        include_categories = options["categories"]

        product_dir = _get_local_dir(PRODUCT_FOLDER)
        cat_dir = _get_local_dir(CATEGORY_FOLDER)
        has_product_local = product_dir is not None and any(product_dir.iterdir())
        has_cat_local = cat_dir is not None and any(cat_dir.iterdir())
        has_product_json = PRODUCT_JSON.exists()
        has_cat_json = CATEGORY_JSON.exists()

        if not has_product_local and not has_product_json:
            self.stdout.write(self.style.ERROR(
                "No product seed images found.\n"
                "  Place images in server/media/seed-products/, or\n"
                "  provide seed_data/product_images.json, or\n"
                "  run --upload to push local images to Cloudinary."
            ))
            return

        if upload:
            if not _configure_cloudinary():
                self.stdout.write(self.style.ERROR(
                    "Cloudinary not configured. Set CLOUDINARY_URL or "
                    "CLOUDINARY_CLOUD_NAME/CLOUDINARY_API_KEY/CLOUDINARY_API_SECRET in .env"
                ))
                return

        media_url = getattr(settings, "MEDIA_URL", "/media/").rstrip("/")

        # ── Products ──
        products = {
            p.slug: p for p in Product.objects.filter(is_active=True)
            .only("id", "slug", "name", "image_url")
        }
        if products:
            if upload:
                if not has_product_local:
                    self.stdout.write(self.style.WARNING("No local product images to upload."))
                else:
                    self._upload_products(product_dir, products, force, media_url)
            elif from_json or not has_product_local:
                self._json_products(products, force)
            else:
                self._local_products(product_dir, products, force, media_url)
        else:
            self.stdout.write(self.style.WARNING("No active products found."))

        # ── Categories ──
        if include_categories:
            categories = {c.slug: c for c in Category.objects.all().only("slug", "image_url")}
            if not categories:
                self.stdout.write(self.style.WARNING("No categories found."))
            elif upload:
                if not has_cat_local:
                    self.stdout.write(self.style.WARNING("No local category images to upload."))
                else:
                    self._upload_categories(cat_dir, categories, force, media_url)
            elif from_json or not has_cat_local:
                self._json_categories(categories, force)
            else:
                self._local_categories(cat_dir, categories, force, media_url)

        self.stdout.write(self.style.SUCCESS("Done."))

    # ── Product modes ──

    def _local_products(self, seed_dir, products, force, media_url):
        local_map = _collect_images(seed_dir)
        updated = 0
        for slug, files in local_map.items():
            product = products.get(slug)
            if not product:
                continue
            urls = [f"{media_url}/{PRODUCT_FOLDER}/{slug}/{f.name}" for f in files]
            if _seed_product(product, urls, force):
                updated += 1
                self.stdout.write(f"  product/{slug}: {len(urls)} image(s)")
        self.stdout.write(self.style.SUCCESS(f"Products updated: {updated}"))

    def _upload_products(self, seed_dir, products, force, media_url):
        local_map = _collect_images(seed_dir)
        updated = 0
        json_data = {}
        for slug, files in local_map.items():
            product = products.get(slug)
            if not product:
                continue
            existing = ProductImage.objects.filter(product=product)
            if existing.exists() and not force:
                continue
            urls = []
            for idx, f in enumerate(files, start=1):
                public_id = f"{PRODUCT_FOLDER}/{slug}/{idx:02d}"
                self.stdout.write(f"  Uploading {slug}/{idx:02d}{f.suffix}... ", ending="")
                url = _upload_image(f, public_id)
                if url:
                    urls.append(url)
                    self.stdout.write(self.style.SUCCESS("OK"))
                else:
                    self.stdout.write(self.style.ERROR("FAILED"))
            if urls and _seed_product(product, urls, force):
                updated += 1
                json_data[slug] = {"urls": urls, "primary_index": 0}
        if json_data:
            path = _save_product_json(json_data)
            self.stdout.write(self.style.SUCCESS(f"Products updated: {updated}, mapping saved to {path}"))

    def _json_products(self, products, force):
        data = _load_product_json()
        if not data:
            self.stdout.write(self.style.WARNING("product_images.json is empty."))
            return
        updated = 0
        for slug, entry in data.items():
            product = products.get(slug)
            if not product:
                continue
            if _seed_product(product, entry.get("urls", []), force):
                updated += 1
                self.stdout.write(f"  product/{slug}: {len(entry.get('urls', []))} image(s)")
        self.stdout.write(self.style.SUCCESS(f"Products updated: {updated}"))

    # ── Category modes ──

    def _local_categories(self, cat_dir, categories, force, media_url):
        local_map = _collect_images(cat_dir)
        updated = 0
        for slug, files in local_map.items():
            cat = categories.get(slug)
            if not cat:
                continue
            url = f"{media_url}/{CATEGORY_FOLDER}/{slug}/{files[0].name}"
            if _seed_category(cat, url, force):
                updated += 1
                self.stdout.write(f"  category/{slug}: 1 image(s)")
        self.stdout.write(self.style.SUCCESS(f"Categories updated: {updated}"))

    def _upload_categories(self, cat_dir, categories, force, media_url):
        local_map = _collect_images(cat_dir)
        updated = 0
        json_data = {}
        for slug, files in local_map.items():
            cat = categories.get(slug)
            if not cat:
                continue
            if cat.image_url and not force:
                continue
            f = files[0]
            public_id = f"{CATEGORY_FOLDER}/{slug}"
            self.stdout.write(f"  Uploading category/{slug}{f.suffix}... ", ending="")
            url = _upload_image(f, public_id)
            if url and _seed_category(cat, url, force):
                updated += 1
                json_data[slug] = {"url": url}
                self.stdout.write(self.style.SUCCESS("OK"))
            else:
                self.stdout.write(self.style.ERROR("FAILED"))
        if json_data:
            path = _save_category_json(json_data)
            self.stdout.write(self.style.SUCCESS(f"Categories updated: {updated}, mapping saved to {path}"))

    def _json_categories(self, categories, force):
        data = _load_category_json()
        if not data:
            self.stdout.write(self.style.WARNING("category_images.json is empty."))
            return
        updated = 0
        for slug, entry in data.items():
            cat = categories.get(slug)
            if not cat:
                continue
            if _seed_category(cat, entry.get("url", ""), force):
                updated += 1
                self.stdout.write(f"  category/{slug}: 1 image(s)")
        self.stdout.write(self.style.SUCCESS(f"Categories updated: {updated}"))
