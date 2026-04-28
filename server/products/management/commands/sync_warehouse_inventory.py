"""
Management command to ensure every active product has at least one
WarehouseInventory record in the primary warehouse (first by id).

Safe to run repeatedly — uses get_or_create keyed on (warehouse, sku).
"""
from decimal import Decimal, ROUND_HALF_UP

from django.core.management.base import BaseCommand

from products.models import Product, Warehouse, WarehouseInventory


class Command(BaseCommand):
    help = (
        "Create WarehouseInventory records for active products that are "
        "missing from warehouse inventory. Idempotent and safe to re-run."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--warehouse-id",
            type=int,
            default=None,
            help="Target warehouse ID. Defaults to the first warehouse by id.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Preview what would be created without writing to the database.",
        )

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        warehouse_id = options["warehouse_id"]

        # Resolve target warehouse
        if warehouse_id:
            warehouse = Warehouse.objects.filter(pk=warehouse_id).first()
            if not warehouse:
                self.stderr.write(self.style.ERROR(f"Warehouse ID {warehouse_id} not found."))
                return
        else:
            warehouse = Warehouse.objects.order_by("id").first()
            if not warehouse:
                self.stderr.write(self.style.ERROR("No warehouses exist. Create one first."))
                return

        self.stdout.write(f"Target warehouse: {warehouse.name} (ID={warehouse.id})")

        # Find active products missing from this warehouse's inventory
        existing_product_ids = set(
            WarehouseInventory.objects.filter(warehouse=warehouse)
            .exclude(product=None)
            .values_list("product_id", flat=True)
        )

        missing_products = (
            Product.objects.filter(is_active=True)
            .exclude(id__in=existing_product_ids)
            .select_related("category")
            .order_by("id")
        )

        if not missing_products.exists():
            self.stdout.write(self.style.SUCCESS("All active products already have inventory records."))
            return

        created = 0
        for product in missing_products:
            base_price = product.base_price or Decimal("0.00")
            unit_cost = (base_price * Decimal("0.60")).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            sku = f"WH{warehouse.id}-{product.slug.upper().replace('-', '_')}"
            category_name = product.category.name if product.category_id else ""

            if dry_run:
                self.stdout.write(
                    f"  [DRY-RUN] Would create: {product.name} (ID={product.id}) "
                    f"sku={sku} qty=100 cost={unit_cost}"
                )
            else:
                _, was_created = WarehouseInventory.objects.get_or_create(
                    warehouse=warehouse,
                    sku=sku,
                    defaults={
                        "product": product,
                        "external_product_id": f"sync:{product.slug}",
                        "product_name": product.name,
                        "category": category_name,
                        "supplier": "Synced Catalog",
                        "quantity": 100,
                        "reserved_quantity": 0,
                        "reorder_point": 15,
                        "max_stock": 500,
                        "unit_cost": unit_cost,
                        "status": "in-stock",
                    },
                )
                if was_created:
                    self.stdout.write(
                        self.style.SUCCESS(
                            f"  Created: {product.name} (ID={product.id}) sku={sku}"
                        )
                    )
                else:
                    self.stdout.write(f"  Skipped (sku exists): {sku}")

            created += 1

        action = "would create" if dry_run else "created"
        self.stdout.write(
            self.style.SUCCESS(f"\nDone: {action} {created} inventory record(s). dry_run={dry_run}")
        )
