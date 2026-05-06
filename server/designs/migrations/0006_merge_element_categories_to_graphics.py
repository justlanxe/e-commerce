"""
Data migration: convert all DesignElement rows with category='icons' or 'badges'
to category='graphics', then alter the field choices to only allow 'graphics'.
"""

from django.db import migrations, models


def merge_categories_to_graphics(apps, schema_editor):
    DesignElement = apps.get_model('designs', 'DesignElement')
    DesignElement.objects.filter(category__in=['icons', 'badges']).update(category='graphics')


def noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('designs', '0005_systemfont'),
    ]

    operations = [
        migrations.RunPython(merge_categories_to_graphics, noop),
        migrations.AlterField(
            model_name='designelement',
            name='category',
            field=models.CharField(
                choices=[('graphics', 'Graphics')],
                default='graphics',
                help_text='Editor element grouping',
                max_length=32,
            ),
        ),
    ]
