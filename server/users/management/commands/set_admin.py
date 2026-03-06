from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from users.models import UserProfile


class Command(BaseCommand):
    help = 'Designate a user as an admin by setting is_staff and is_superuser flags'

    def add_arguments(self, parser):
        parser.add_argument(
            'email',
            type=str,
            help='Email address of the user to designate as admin'
        )

    def handle(self, *args, **options):
        email = options['email']
        
        try:
            # Try to find existing user by username (which is typically the email)
            user = User.objects.filter(username=email).first()
            
            if not user:
                # Try to find by email field
                user = User.objects.filter(email=email).first()
            
            if not user:
                # Create a new user if not found
                self.stdout.write(
                    self.style.WARNING(f'User with email "{email}" not found. Creating new user...')
                )
                user = User.objects.create_user(
                    username=email,
                    email=email,
                    is_staff=True,
                    is_superuser=True
                )
                self.stdout.write(
                    self.style.SUCCESS(f'Successfully created admin user: {email}')
                )
            else:
                # Update existing user
                user.is_staff = True
                user.is_superuser = True
                user.save()
                self.stdout.write(
                    self.style.SUCCESS(f'Successfully set admin privileges for user: {email}')
                )
            
            # Ensure UserProfile exists (will be created automatically on first Firebase login)
            profile, created = UserProfile.objects.get_or_create(user=user)
            
            # Display current status
            self.stdout.write('')
            self.stdout.write('User details:')
            self.stdout.write(f'  Username: {user.username}')
            self.stdout.write(f'  Email: {user.email}')
            self.stdout.write(f'  is_staff: {user.is_staff}')
            self.stdout.write(f'  is_superuser: {user.is_superuser}')
            self.stdout.write(f'  Firebase UID: {profile.firebase_uid or "(not set - will be set on first login)"}')
            
        except Exception as e:
            self.stdout.write(
                self.style.ERROR(f'Error setting admin privileges: {str(e)}')
            )
            raise
