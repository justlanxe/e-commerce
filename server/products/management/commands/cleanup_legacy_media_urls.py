from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from products.models import Product, ProductImage, ProductVariant


class Command(BaseCommand):
    help = "Normalize legacy media URLs to Cloudinary URLs for product, gallery, and variant image fields"

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Show what would change without writing to the database",
        )
        parser.add_argument(
            "--product-slug",
            type=str,
            default="",
            help="Optional single product slug to target",
        )

    @staticmethod
    def _is_cloudinary_url(value: str) -> bool:
        url = (value or "").strip().lower()
        return url.startswith("https://res.cloudinary.com/")

    @staticmethod
    def _is_legacy_media_url(value: str) -> bool:
        url = (value or "").strip().lower()
        if not url:
            return False

        return (
            url.startswith("/media/")
            or "localhost" in url
            or ("/media/" in url and not url.startswith("https://res.cloudinary.com/"))
        )

    @staticmethod
    def _unique_preserve_order(items):
        seen = set()
        ordered = []
        for item in items:
            normalized = (item or "").strip()
            if not normalized or normalized in seen:
                continue
            seen.add(normalized)
            ordered.append(normalized)
        return ordered

    def _build_product_cloudinary_candidates(self, product: Product):
        candidates = []
        if self._is_cloudinary_url(product.image_url):
            candidates.append(product.image_url.strip())

        gallery_urls = list(
            product.images.order_by("display_order", "created_at").values_list("url", flat=True)
        )
        for url in gallery_urls:
            if self._is_cloudinary_url(url):
                candidates.append(url.strip())

        return self._unique_preserve_order(candidates)

    def _clean_product(self, product: Product, dry_run: bool):
        changed_counts = {
            "product": 0,
            "product_images": 0,
            "variants": 0,
        }

        cloudinary_candidates = self._build_product_cloudinary_candidates(product)
        primary_cloudinary = cloudinary_candidates[0] if cloudinary_candidates else ""

        if primary_cloudinary and self._is_legacy_media_url(product.image_url):
            changed_counts["product"] += 1
            self.stdout.write(
                f"[product] {product.slug}: {product.image_url} -> {primary_cloudinary}"
            )
            if not dry_run:
                Product.objects.filter(pk=product.pk).update(
                    image_url=primary_cloudinary,
                    updated_at=timezone.now(),
                )

        for image in product.images.all().order_by("display_order", "created_at"):
            if primary_cloudinary and self._is_legacy_media_url(image.url):
                changed_counts["product_images"] += 1
                self.stdout.write(
                    f"[gallery] {product.slug} image#{image.id}: {image.url} -> {primary_cloudinary}"
                )
                if not dry_run:
                    ProductImage.objects.filter(pk=image.pk).update(url=primary_cloudinary)

        variants = product.variants.all().order_by("id")
        for variant in variants:
            raw_variant_urls = [str(url or "").strip() for url in (variant.image_urls or [])]
            variant_cloudinary = [url for url in raw_variant_urls if self._is_cloudinary_url(url)]
            if self._is_cloudinary_url(variant.image_url):
                variant_cloudinary.insert(0, variant.image_url.strip())

            fallback = (variant_cloudinary[0] if variant_cloudinary else primary_cloudinary)
            if not fallback:
                continue

            should_replace_image_url = (
                not (variant.image_url or "").strip()
                or self._is_legacy_media_url(variant.image_url)
            )

            next_image_url = variant.image_url.strip() if (variant.image_url or "").strip() else ""
            if should_replace_image_url:
                next_image_url = fallback

            next_image_urls = self._unique_preserve_order(
                [url for url in raw_variant_urls if not self._is_legacy_media_url(url)]
            )
            if not next_image_urls and next_image_url:
                next_image_urls = [next_image_url]

            variant_changed = (
                next_image_url != (variant.image_url or "").strip()
                or next_image_urls != self._unique_preserve_order(raw_variant_urls)
            )

            if variant_changed:
                changed_counts["variants"] += 1
                self.stdout.write(
                    f"[variant] {product.slug} variant#{variant.id}: image_url -> {next_image_url}"
                )
                if not dry_run:
                    ProductVariant.objects.filter(pk=variant.pk).update(
                        image_url=next_image_url,
                        image_urls=next_image_urls,
                        updated_at=timezone.now(),
                    )

        return changed_counts

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        product_slug = (options.get("product_slug") or "").strip()

        queryset = Product.objects.filter(is_active=True).order_by("name")
        if product_slug:
            queryset = queryset.filter(slug=product_slug)

        scanned = 0
        total_product_updates = 0
        total_gallery_updates = 0
        total_variant_updates = 0

        with transaction.atomic():
            for product in queryset:
                scanned += 1
                changed = self._clean_product(product, dry_run=dry_run)
                total_product_updates += changed["product"]
                total_gallery_updates += changed["product_images"]
                total_variant_updates += changed["variants"]

            if dry_run:
                transaction.set_rollback(True)

        self.stdout.write(
            self.style.SUCCESS(
                "Legacy image cleanup complete: "
                f"scanned={scanned}, "
                f"product_updates={total_product_updates}, "
                f"gallery_updates={total_gallery_updates}, "
                f"variant_updates={total_variant_updates}, "
                f"dry_run={dry_run}"
            )
        )
