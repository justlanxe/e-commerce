"""
Data migration to populate the new dynamic variant_attributes (Product) and
attributes (ProductVariant) JSON fields from the existing color, size, and
variation_type columns.
"""
from django.db import migrations


def populate_attributes(apps, schema_editor):
    Product = apps.get_model('products', 'Product')
    ProductVariant = apps.get_model('products', 'ProductVariant')

    for product in Product.objects.all():
        variants = product.variants.all()

        # Collect distinct values per attribute from this product's variants
        colors = sorted({v.color for v in variants if v.color})
        sizes_set = {v.size for v in variants if v.size}
        variation_types = sorted(
            {v.variation_type for v in variants if v.variation_type and v.variation_type != 'standard'}
        )

        # Maintain a sensible size ordering
        size_order = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'One Size']
        sizes = sorted(sizes_set, key=lambda x: size_order.index(x) if x in size_order else 999)

        # Build variant_attributes definition for this product
        attr_defs = []
        if colors:
            attr_defs.append({'name': 'Color', 'values': colors})
        if sizes:
            attr_defs.append({'name': 'Size', 'values': sizes})
        if variation_types:
            attr_defs.append({'name': 'Variation Type', 'values': variation_types})

        product.variant_attributes = attr_defs
        product.save(update_fields=['variant_attributes'])

        # Populate per-variant attributes dict
        for variant in variants:
            attrs = {}
            if variant.color:
                attrs['Color'] = variant.color
            if variant.size:
                attrs['Size'] = variant.size
            if variant.variation_type and variant.variation_type != 'standard':
                attrs['Variation Type'] = variant.variation_type
            variant.attributes = attrs
            variant.save(update_fields=['attributes'])


def reverse_populate(apps, schema_editor):
    """No-op reverse – the old columns still exist at this point."""
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0016_add_dynamic_variant_attributes'),
    ]

    operations = [
        migrations.RunPython(populate_attributes, reverse_populate),
    ]
