from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('reviews', '0002_reviewlike'),
    ]

    operations = [
        migrations.AddField(
            model_name='review',
            name='show_on_landing',
            field=models.BooleanField(
                default=False,
                help_text='If True, this approved review can appear in landing-page testimonials',
            ),
        ),
        migrations.AddIndex(
            model_name='review',
            index=models.Index(fields=['show_on_landing'], name='reviews_rev_show_on_0bb8c7_idx'),
        ),
    ]
