from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('reviews', '0005_rename_reviews_rev_show_on_0bb8c7_idx_reviews_rev_show_on_95d85c_idx_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='review',
            name='external_reviewer_name',
            field=models.CharField(
                blank=True,
                default='',
                help_text='Display name for externally imported reviews (overrides user.get_full_name)',
                max_length=200,
            ),
        ),
    ]
