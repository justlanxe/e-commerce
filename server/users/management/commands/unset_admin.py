from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = 'Revoke admin privileges by setting is_staff and is_superuser to False'

    def add_arguments(self, parser):
        parser.add_argument(
            'email',
            type=str,
            help='Email address or username of the user to demote'
        )

    def handle(self, *args, **options):
        email = options['email']

        user = User.objects.filter(username=email).first()
        if not user:
            user = User.objects.filter(email=email).first()

        if not user:
            raise CommandError(f'User with email/username "{email}" was not found.')

        user.is_staff = False
        user.is_superuser = False
        user.save(update_fields=['is_staff', 'is_superuser'])

        self.stdout.write(self.style.SUCCESS(f'Successfully removed admin privileges for: {email}'))
        self.stdout.write('')
        self.stdout.write('User details:')
        self.stdout.write(f'  Username: {user.username}')
        self.stdout.write(f'  Email: {user.email}')
        self.stdout.write(f'  is_staff: {user.is_staff}')
        self.stdout.write(f'  is_superuser: {user.is_superuser}')