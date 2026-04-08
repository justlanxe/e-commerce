from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('reviews', '0003_review_show_on_landing'),
    ]

    operations = [
        migrations.AddField(
            model_name='review',
            name='image_urls',
            field=models.JSONField(
                blank=True,
                default=list,
                help_text='Optional list of up to 5 review photo URLs',
            ),
        ),
    ]
