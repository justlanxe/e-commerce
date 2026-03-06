# Generated migration for dynamic categories

from django.db import migrations, models
import django.db.models.deletion


def create_initial_categories(apps, schema_editor):
    """Create initial categories from the old CATEGORY_CHOICES"""
    Category = apps.get_model('products', 'Category')
    
    initial_categories = [
        {'name': 'Tote Bags', 'slug': 'tote-bags', 'description': 'Carry your style everywhere', 'display_order': 1},
        {'name': 'Mugs', 'slug': 'mugs', 'description': 'Start your day with personality', 'display_order': 2},
        {'name': 'Shirts', 'slug': 'shirts', 'description': 'Wear what makes you unique', 'display_order': 3},
        {'name': 'Hoodies', 'slug': 'hoodies', 'description': 'Stay cozy in style', 'display_order': 4},
        {'name': 'Hats', 'slug': 'hats', 'description': 'Top off your look', 'display_order': 5},
        {'name': 'Other', 'slug': 'other', 'description': 'Unique customizable items', 'display_order': 6},
    ]
    
    for cat_data in initial_categories:
        Category.objects.create(**cat_data)


def migrate_product_categories(apps, schema_editor):
    """Migrate existing products to use the new Category foreign key"""
    Product = apps.get_model('products', 'Product')
    Category = apps.get_model('products', 'Category')
    
    # Mapping of old category choice values to new category slugs
    category_mapping = {
        'tote-bags': 'tote-bags',
        'mugs': 'mugs',
        'shirts': 'shirts',
        'hoodies': 'hoodies',
        'hats': 'hats',
        'other': 'other',
    }
    
    # Get the "Other" category as a fallback
    other_category = Category.objects.get(slug='other')
    
    for product in Product.objects.all():
        old_category_value = product.category_old
        
        # Try to find matching category
        category_slug = category_mapping.get(old_category_value, 'other')
        try:
            category = Category.objects.get(slug=category_slug)
        except Category.DoesNotExist:
            category = other_category
        
        # Set the new foreign key
        product.category = category
        product.save()


def reverse_migration(apps, schema_editor):
    """Reverse the migration - not fully reversible"""
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('products', '0012_product_set_options_add_ons'),
    ]

    operations = [
        # Step 1: Create the Category model
        migrations.CreateModel(
            name='Category',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=100, unique=True)),
                ('slug', models.SlugField(blank=True, max_length=100, unique=True)),
                ('description', models.TextField(blank=True, default='')),
                ('is_active', models.BooleanField(default=True)),
                ('display_order', models.IntegerField(default=0, help_text='Order in which categories are displayed')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'verbose_name_plural': 'Categories',
                'ordering': ['display_order', 'name'],
            },
        ),
        
        # Step 2: Add indexes to Category
        migrations.AddIndex(
            model_name='category',
            index=models.Index(fields=['slug'], name='products_ca_slug_da4386_idx'),
        ),
        migrations.AddIndex(
            model_name='category',
            index=models.Index(fields=['is_active'], name='products_ca_is_acti_a2d000_idx'),
        ),
        
        # Step 3: Rename the old category field to category_old (temporary)
        migrations.RenameField(
            model_name='product',
            old_name='category',
            new_name='category_old',
        ),
        
        # Step 4: Create initial categories
        migrations.RunPython(create_initial_categories, reverse_migration),
        
        # Step 5: Add the new category ForeignKey field (nullable temporarily)
        migrations.AddField(
            model_name='product',
            name='category',
            field=models.ForeignKey(
                null=True,
                blank=True,
                help_text='Category for this product',
                on_delete=django.db.models.deletion.PROTECT,
                related_name='products',
                to='products.category'
            ),
        ),
        
        # Step 6: Migrate data from old category to new category
        migrations.RunPython(migrate_product_categories, reverse_migration),
        
        # Step 7: Make category field non-nullable
        migrations.AlterField(
            model_name='product',
            name='category',
            field=models.ForeignKey(
                help_text='Category for this product',
                on_delete=django.db.models.deletion.PROTECT,
                related_name='products',
                to='products.category'
            ),
        ),
        
        # Step 8: Remove the old category_old field
        migrations.RemoveField(
            model_name='product',
            name='category_old',
        ),
        
        # Step 9: Update the category index
        migrations.RemoveIndex(
            model_name='product',
            name='products_pr_categor_14b9c0_idx',
        ),
        migrations.AddIndex(
            model_name='product',
            index=models.Index(fields=['category'], name='products_pr_categor_9edb3d_idx'),
        ),
    ]
