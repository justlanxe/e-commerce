from django.core.management.base import BaseCommand
from products.models import Category


DEFAULT_CATEGORIES = [
    {
        "name": "Chopping Boards",
        "slug": "chopping-boards",
        "description": "Handcrafted cutting boards for kitchens, gifts, and personalized engraving.",
        "display_order": 1,
        "is_active": True,
    },
    {
        "name": "Cheese Boards and Tools",
        "slug": "cheese-boards-tools",
        "description": "Cheese boards, serving sets, and companion tools for premium hosting.",
        "display_order": 2,
        "is_active": True,
    },
    {
        "name": "Bottle Openers and Corkscrews",
        "slug": "bottle-openers-corkscrews",
        "description": "Durable bottle openers and corkscrews for daily use and gifting.",
        "display_order": 3,
        "is_active": True,
    },
    {
        "name": "Whiskey Gift Sets",
        "slug": "whiskey-gift-sets",
        "description": "Whiskey presentation sets and accessories for home bars and gifting.",
        "display_order": 4,
        "is_active": True,
    },
    {
        "name": "Drinkware",
        "slug": "drinkware",
        "description": "Mugs, tumblers, and glassware for daily use and special occasions.",
        "display_order": 5,
        "is_active": True,
    },
    {
        "name": "Wine Cases and Tools",
        "slug": "wine-cases-tools",
        "description": "Wine presentation cases and wine-related tool kits.",
        "display_order": 6,
        "is_active": True,
    },
    {
        "name": "Essential Oil Storage",
        "slug": "essential-oil-storage",
        "description": "Organized storage cases for essential oils and wellness kits.",
        "display_order": 7,
        "is_active": True,
    },
    {
        "name": "Home and Storage",
        "slug": "home-storage",
        "description": "Home organizers and decorative utility products.",
        "display_order": 8,
        "is_active": True,
    },
    {
        "name": "Wood and Slate Crafts",
        "slug": "wood-slate-crafts",
        "description": "Wooden and slate craft pieces suited for personalization and display.",
        "display_order": 9,
        "is_active": True,
    },
    {
        "name": "Kitchen Accessories",
        "slug": "kitchen-accessories",
        "description": "Supporting kitchen accessories and utility add-ons.",
        "display_order": 10,
        "is_active": True,
    },
    {
        "name": "Bags and Carry",
        "slug": "bags-and-carry",
        "description": "Carry products including tote and utility bag variants.",
        "display_order": 11,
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
