from django.core.management.base import BaseCommand
from products.models import Category


DEFAULT_CATEGORIES = [
    {
        "name": "Chopping Board",
        "slug": "chopping-boards",
        "description": "Handcrafted cutting boards for kitchens, gifts, and personalized engraving.",
        "display_order": 1,
        "is_active": True,
    },
    {
        "name": "Kitchen Knives",
        "slug": "kitchen-knives",
        "description": "Precision kitchen knives designed for daily cooking and chef workflows.",
        "display_order": 2,
        "is_active": True,
    },
    {
        "name": "Can Opener",
        "slug": "can-openers",
        "description": "Durable openers for can and bottle use, including custom-branded options.",
        "display_order": 3,
        "is_active": True,
    },
    {
        "name": "Cheese Tags",
        "slug": "cheese-tags",
        "description": "Display and serving tags for cheese boards, events, and premium sets.",
        "display_order": 4,
        "is_active": True,
    },
]


class Command(BaseCommand):
    help = "Seed default catalog category data used by customer-facing navigation and pages"

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Preview create/update operations without writing to the database",
        )

    def handle(self, *args, **options):
        dry_run = options["dry_run"]

        created_count = 0
        updated_count = 0

        for payload in DEFAULT_CATEGORIES:
            existing = Category.objects.filter(slug=payload["slug"]).first()

            if existing:
                changed_fields = []
                for field in ["name", "description", "is_active"]:
                    new_value = payload[field]
                    if getattr(existing, field) != new_value:
                        setattr(existing, field, new_value)
                        changed_fields.append(field)

                if changed_fields:
                    if not dry_run:
                        existing.save(update_fields=changed_fields + ["updated_at"])
                    updated_count += 1
                    self.stdout.write(
                        self.style.SUCCESS(
                            f"Updated category '{payload['slug']}' ({', '.join(changed_fields)})"
                        )
                    )
                else:
                    self.stdout.write(f"No changes for category '{payload['slug']}'")
            else:
                unique_display_order = payload["display_order"]
                while Category.objects.filter(display_order=unique_display_order).exists():
                    unique_display_order += 1

                create_payload = {**payload, "display_order": unique_display_order}
                if not dry_run:
                    Category.objects.create(**create_payload)
                created_count += 1
                self.stdout.write(
                    self.style.SUCCESS(
                        f"Created category '{payload['slug']}' with display_order={unique_display_order}"
                    )
                )

        summary = f"Seed complete: created={created_count}, updated={updated_count}, dry_run={dry_run}"
        self.stdout.write(self.style.SUCCESS(summary))
