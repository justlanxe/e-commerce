from django.db import migrations, models


def infer_template_kind(apps, schema_editor):
    DesignTemplate = apps.get_model('designs', 'DesignTemplate')

    for template in DesignTemplate.objects.all():
        payload = template.design_payload if isinstance(template.design_payload, dict) else {}
        if payload:
            template.template_kind = 'kst-design'
            template.is_editable = True
        else:
            template.template_kind = 'kst-pre-design'
            template.is_editable = False
        template.save(update_fields=['template_kind', 'is_editable'])


class Migration(migrations.Migration):

    dependencies = [
        ('designs', '0002_designtemplate'),
    ]

    operations = [
        migrations.AddField(
            model_name='designtemplate',
            name='template_kind',
            field=models.CharField(
                choices=[
                    ('kst-design', 'KST Design'),
                    ('kst-pre-design', 'KST Pre-Design'),
                ],
                default='kst-pre-design',
                help_text='Template source type used for customer filtering',
                max_length=32,
            ),
        ),
        migrations.AddField(
            model_name='designtemplate',
            name='is_editable',
            field=models.BooleanField(
                default=False,
                help_text='Whether customers can load and edit this template in the canvas editor',
            ),
        ),
        migrations.RunPython(infer_template_kind, migrations.RunPython.noop),
    ]
