from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0003_useraddress_notes'),
    ]

    operations = [
        migrations.AddField(
            model_name='userprofile',
            name='uploaded_fonts',
            field=models.JSONField(
                blank=True,
                default=list,
                help_text='Account-scoped custom fonts uploaded in the design editor',
            ),
        ),
    ]
