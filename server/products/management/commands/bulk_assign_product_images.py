import csv
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from products.models import Product, ProductImage


class Command(BaseCommand):
    help = "Export/import product image URLs in bulk using CSV"

    def add_arguments(self, parser):
        parser.add_argument(
            "--export-template",
            type=str,
            help="Write a CSV template with product slugs and current image_url values",
        )
        parser.add_argument(
            "--csv",
            type=str,
            help="Path to CSV file with columns: slug,image_url",
        )
        parser.add_argument(
            "--update-blank-variants",
            action="store_true",
            help="Also set ProductVariant.image_url where blank to the same URL",
        )

    def handle(self, *args, **options):
        export_path = options.get("export_template")
        csv_path = options.get("csv")
        update_blank_variants = options.get("update_blank_variants", False)

        if not export_path and not csv_path:
            raise CommandError("Provide --export-template <path> or --csv <path>.")

        if export_path:
            self._export_template(Path(export_path))

        if csv_path:
            self._import_csv(Path(csv_path), update_blank_variants)

    def _export_template(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)

        products = Product.objects.order_by("name").only("slug", "name", "image_url")
        with path.open("w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=["slug", "name", "image_url"])
            writer.writeheader()
            for product in products:
                writer.writerow(
                    {
                        "slug": product.slug,
                        "name": product.name,
                        "image_url": product.image_url or "",
                    }
                )

        self.stdout.write(self.style.SUCCESS(f"Template written: {path}"))

    def _import_csv(self, path: Path, update_blank_variants: bool):
        if not path.exists():
            raise CommandError(f"CSV file not found: {path}")

        updated_products = 0
        skipped_empty_url = 0
        missing_products = 0
        updated_variants = 0

        with path.open("r", newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            if not reader.fieldnames or "slug" not in reader.fieldnames or "image_url" not in reader.fieldnames:
                raise CommandError("CSV must contain columns: slug,image_url")

            for row in reader:
                slug = (row.get("slug") or "").strip()
                image_url = (row.get("image_url") or "").strip()

                if not slug:
                    continue

                if not image_url:
                    skipped_empty_url += 1
                    continue

                try:
                    product = Product.objects.get(slug=slug)
                except Product.DoesNotExist:
                    missing_products += 1
                    self.stdout.write(self.style.WARNING(f"Missing product slug: {slug}"))
                    continue

                product.image_url = image_url
                product.save(update_fields=["image_url", "updated_at"])

                ProductImage.objects.filter(product=product).delete()
                ProductImage.objects.create(
                    product=product,
                    url=image_url,
                    is_primary=True,
                    display_order=0,
                )

                if update_blank_variants:
                    variants = product.variants.filter(image_url__in=["", None])
                    count = variants.update(image_url=image_url)
                    updated_variants += count

                updated_products += 1

        self.stdout.write(
            self.style.SUCCESS(
                "Bulk image assignment complete: "
                f"updated_products={updated_products}, "
                f"updated_blank_variants={updated_variants}, "
                f"skipped_empty_url={skipped_empty_url}, "
                f"missing_products={missing_products}"
            )
        )
