from pathlib import Path

import cloudinary
import cloudinary.uploader
from decouple import config
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from products.models import Product, ProductImage


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}


def _configure_cloudinary() -> None:
    cloud_name = config("CLOUDINARY_CLOUD_NAME", default="").strip()
    api_key = config("CLOUDINARY_API_KEY", default="").strip()
    api_secret = config("CLOUDINARY_API_SECRET", default="").strip()
    cloudinary_url = config("CLOUDINARY_URL", default="").strip()

    if cloudinary_url:
        cloudinary.config(cloudinary_url=cloudinary_url)
        return

    if cloud_name and api_key and api_secret:
        cloudinary.config(
            cloud_name=cloud_name,
            api_key=api_key,
            api_secret=api_secret,
            secure=True,
        )
        return

    raise CommandError(
        "Cloudinary credentials are missing. Set CLOUDINARY_URL or "
        "CLOUDINARY_CLOUD_NAME/CLOUDINARY_API_KEY/CLOUDINARY_API_SECRET."
    )


def _collect_images(product_dir: Path):
    images = [
        path for path in product_dir.rglob("*")
        if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS
    ]
    images.sort(key=lambda p: p.name.lower())
    return images[:5]


class Command(BaseCommand):
    help = "Upload local product images to Cloudinary and store secure URLs in DB"

    def add_arguments(self, parser):
        parser.add_argument(
            "--source-root",
            type=str,
            default=str(Path(settings.MEDIA_ROOT) / "seed-products"),
            help="Directory containing subfolders named by product slug",
        )
        parser.add_argument(
            "--force",
            action="store_true",
            help="Reupload and overwrite products even if they already have image_url",
        )
        parser.add_argument(
            "--limit",
            type=int,
            default=0,
            help="Process only first N products (0 = all)",
        )
        parser.add_argument(
            "--update-blank-variants",
            action="store_true",
            help="Also set ProductVariant.image_url where blank to the product primary image",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Preview matching and upload targets without writing DB changes",
        )

    def handle(self, *args, **options):
        _configure_cloudinary()

        source_root = Path(options["source_root"]).resolve()
        force = options["force"]
        limit = options["limit"]
        update_blank_variants = options["update_blank_variants"]
        dry_run = options["dry_run"]

        if not source_root.exists():
            raise CommandError(f"Source root not found: {source_root}")

        queryset = Product.objects.filter(is_active=True).order_by("name")
        if not force:
            queryset = queryset.filter(image_url="")
        if limit and limit > 0:
            queryset = queryset[:limit]

        scanned = 0
        updated_products = 0
        updated_variants = 0
        skipped_no_folder = 0
        skipped_no_images = 0

        for product in queryset:
            scanned += 1
            product_dir = source_root / product.slug
            if not product_dir.exists():
                skipped_no_folder += 1
                continue

            source_images = _collect_images(product_dir)
            if not source_images:
                skipped_no_images += 1
                continue

            upload_urls = []
            for index, image_path in enumerate(source_images, start=1):
                public_id = f"products/{product.slug}/{index:02d}"
                if dry_run:
                    upload_urls.append(f"dry-run://{public_id}")
                    continue

                result = cloudinary.uploader.upload(
                    str(image_path),
                    public_id=public_id,
                    overwrite=True,
                    resource_type="image",
                    folder=None,
                )
                secure_url = (result or {}).get("secure_url", "").strip()
                if secure_url:
                    upload_urls.append(secure_url)

            if not upload_urls:
                skipped_no_images += 1
                continue

            if dry_run:
                self.stdout.write(
                    f"[DRY-RUN] {product.slug}: {len(upload_urls)} images would be uploaded"
                )
                continue

            product.image_url = upload_urls[0]
            product.save(update_fields=["image_url", "updated_at"])

            ProductImage.objects.filter(product=product).delete()
            for order, url in enumerate(upload_urls):
                ProductImage.objects.create(
                    product=product,
                    url=url,
                    is_primary=(order == 0),
                    display_order=order,
                )

            if update_blank_variants:
                count = product.variants.filter(image_url__in=["", None]).update(image_url=upload_urls[0])
                updated_variants += count

            updated_products += 1

        self.stdout.write(
            self.style.SUCCESS(
                "Cloudinary sync complete: "
                f"scanned={scanned}, "
                f"updated_products={updated_products}, "
                f"updated_blank_variants={updated_variants}, "
                f"skipped_no_folder={skipped_no_folder}, "
                f"skipped_no_images={skipped_no_images}, "
                f"dry_run={dry_run}"
            )
        )
