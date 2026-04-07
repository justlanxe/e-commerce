from django.db import migrations
from django.db.models import F, Sum, IntegerField


def _available_total(queryset):
    aggregated = queryset.aggregate(
        total=Sum(F('quantity') - F('reserved_quantity'), output_field=IntegerField())
    )
    return max(int(aggregated.get('total') or 0), 0)


def sync_variant_stock_from_warehouse(apps, schema_editor):
    Product = apps.get_model('products', 'Product')
    ProductVariant = apps.get_model('products', 'ProductVariant')
    WarehouseInventory = apps.get_model('products', 'WarehouseInventory')

    for product in Product.objects.all().order_by('id'):
        inventory_rows = WarehouseInventory.objects.filter(product_id=product.id).exclude(
            status='discontinued'
        )
        total_available = _available_total(inventory_rows)

        variants = list(ProductVariant.objects.filter(product_id=product.id).order_by('id'))

        if not variants:
            if inventory_rows.exists():
                ProductVariant.objects.create(
                    product_id=product.id,
                    sku=f"P{product.id}-WH-DEF",
                    attributes={},
                    stock_quantity=total_available,
                    is_available=total_available > 0,
                )
            continue

        if not inventory_rows.exists():
            for variant in variants:
                variant.stock_quantity = 0
                variant.is_available = False
                variant.save(update_fields=['stock_quantity', 'is_available', 'updated_at'])
            continue

        sku_totals = {
            row['sku']: max(int(row['available'] or 0), 0)
            for row in inventory_rows.values('sku').annotate(
                available=Sum(
                    F('quantity') - F('reserved_quantity'),
                    output_field=IntegerField(),
                )
            )
        }
        has_sku_match = any(variant.sku in sku_totals for variant in variants)

        for index, variant in enumerate(variants):
            if has_sku_match:
                target_stock = sku_totals.get(variant.sku, 0)
            elif len(variants) == 1:
                target_stock = total_available
            else:
                target_stock = total_available if index == 0 else 0

            variant.stock_quantity = target_stock
            variant.is_available = target_stock > 0
            variant.save(update_fields=['stock_quantity', 'is_available', 'updated_at'])


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0034_product_preorder_fields'),
    ]

    operations = [
        migrations.RunPython(sync_variant_stock_from_warehouse, migrations.RunPython.noop),
    ]
