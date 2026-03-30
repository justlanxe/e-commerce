import logging

from django.contrib.auth.models import User
from django.db.models.signals import pre_delete
from django.dispatch import receiver

from .models import UserProfile

logger = logging.getLogger(__name__)


def _delete_firebase_user(firebase_uid: str) -> None:
    if not firebase_uid:
        return

    try:
        from firebase_admin import auth as firebase_auth
        from ecommerce.firebase import get_firebase_app

        # Ensure Firebase Admin is initialized before API calls.
        get_firebase_app()
        firebase_auth.delete_user(firebase_uid)
        logger.info("Deleted Firebase user for UID: %s", firebase_uid)
    except Exception as exc:
        # Do not block local deletion if Firebase cleanup fails.
        logger.warning(
            "Failed to delete Firebase user for UID %s: %s",
            firebase_uid,
            exc,
        )


@receiver(pre_delete, sender=User)
def delete_linked_firebase_user_on_user_delete(sender, instance: User, **kwargs):
    """
    When a Django user is deleted (including from Django admin), remove the
    linked Firebase account so it cannot authenticate and recreate itself.
    """
    try:
        profile = instance.profile
    except UserProfile.DoesNotExist:
        return

    _delete_firebase_user(profile.firebase_uid)


@receiver(pre_delete, sender=UserProfile)
def delete_linked_firebase_user_on_profile_delete(sender, instance: UserProfile, **kwargs):
    """
    Fallback for direct UserProfile deletions.
    """
    _delete_firebase_user(instance.firebase_uid)
