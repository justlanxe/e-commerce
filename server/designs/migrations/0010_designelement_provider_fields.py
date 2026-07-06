from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('designs', '0009_remove_category_from_designelement'),
    ]

    operations = [
        migrations.RenameField(
            model_name='designelement',
            old_name='iconify_icon',
            new_name='icon_ref',
        ),
        migrations.AlterField(
            model_name='designelement',
            name='icon_ref',
            field=models.CharField(
                max_length=255,
                help_text="Provider-specific icon identifier (e.g. 'mdi:heart' for Iconify, or another provider's icon ID)",
            ),
        ),
        migrations.AddField(
            model_name='designelement',
            name='source',
            field=models.CharField(
                choices=[('iconify', 'Iconify'), ('noun_project', 'The Noun Project'), ('flaticon', 'Flaticon')],
                default='iconify',
                help_text='Icon/graphic provider this element was sourced from',
                max_length=32,
            ),
        ),
        migrations.AddField(
            model_name='designelement',
            name='preview_url',
            field=models.URLField(
                blank=True,
                help_text='Snapshotted direct image URL used for rendering. Blank for Iconify, which is rendered on the fly.',
                max_length=500,
            ),
        ),
    ]
