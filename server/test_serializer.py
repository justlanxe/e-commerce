import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "ecommerce.settings")
django.setup()

from designs.models import SavedDesign
from designs.serializers import SavedDesignListSerializer

d = SavedDesign.objects.first()
if d:
    print(d.name)
    print(d.design_payload)
    s = SavedDesignListSerializer(d)
    print(s.data.get('price'))
else:
    print("No designs found")
