from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("products", "0011_alter_productvariant_variation_type"),
    ]

    operations = [
        migrations.AddField(
            model_name="product",
            name="set_options",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="product",
            name="add_ons",
            field=models.JSONField(blank=True, default=list),
        ),
    ]
