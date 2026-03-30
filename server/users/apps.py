from django.apps import AppConfig


class UsersConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'users'
    verbose_name = 'User Profiles'

    def ready(self):
        # Register signal handlers (e.g., delete linked Firebase auth users).
        from . import signals  # noqa: F401
