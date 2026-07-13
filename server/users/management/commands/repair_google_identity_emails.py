import re

from django.core.management.base import BaseCommand
from django.contrib.auth.models import User

EMAIL_RE = re.compile(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
DIGIT_RE = re.compile(r'^\d{10,}$')


class Command(BaseCommand):
    help = (
        "Repairs User.email fields that were corrupted by a sync_user_profile bug "
        "which mistook Google's numeric provider UID (firebase.identities['google.com']) "
        "for an email address. Restores email from username where username is a valid "
        "email and the current email is a long digit string."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show what would change without saving.',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        candidates = [
            user for user in User.objects.all()
            if DIGIT_RE.match(user.email or '') and EMAIL_RE.match(user.username or '')
        ]

        if not candidates:
            self.stdout.write(self.style.SUCCESS('No corrupted email fields found.'))
            return

        for user in candidates:
            self.stdout.write(
                f'User #{user.id}: email "{user.email}" -> "{user.username}"'
            )
            if not dry_run:
                user.email = user.username
                user.save(update_fields=['email'])

        verb = 'Would repair' if dry_run else 'Repaired'
        self.stdout.write(self.style.SUCCESS(f'{verb} {len(candidates)} user(s).'))
