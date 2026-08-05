"""
Firebase Authentication Middleware for Django REST Framework.

This middleware verifies Firebase ID tokens and attaches the Firebase user
information to the request object.
"""
import logging

from django.http import JsonResponse
from django.contrib.auth.models import User
from django.db import IntegrityError
from rest_framework import status
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import APIException, AuthenticationFailed
from firebase_admin import auth as firebase_auth
from .firebase import verify_id_token, get_firebase_app
from users.models import UserProfile

logger = logging.getLogger(__name__)


class FirebaseUnavailable(APIException):
    """Firebase itself could not be reached to verify a token.

    Distinct from AuthenticationFailed on purpose: the caller's credential may
    be perfectly good, so the client should retry rather than sign the user out.
    """
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = 'Unable to verify authentication right now. Please retry.'
    default_code = 'firebase_unavailable'


class FirebaseUser:
    """
    A simple user class to hold Firebase user data.
    Used when there's no corresponding Django user.
    """
    def __init__(self, decoded_token):
        self.uid = decoded_token.get('uid')
        self.email = decoded_token.get('email')
        self.name = decoded_token.get('name', '')
        self.picture = decoded_token.get('picture')
        self.phone_number = decoded_token.get('phone_number')
        self.email_verified = decoded_token.get('email_verified', False)
        self.firebase_claims = decoded_token
        self.is_authenticated = True
        self.is_anonymous = False
    
    def __str__(self):
        return self.email or self.phone_number or self.uid


class FirebaseAuthentication(BaseAuthentication):
    """
    Firebase ID Token authentication for Django REST Framework.
    
    Clients should authenticate by passing the Firebase ID token in the
    Authorization header using Bearer authentication:
    
        Authorization: Bearer <firebase_id_token>
    """
    
    def authenticate(self, request):
        """
        Authenticate the request using Firebase ID token.
        
        Returns:
            tuple: (user, decoded_token) if authentication succeeded
            None: if no authentication was attempted
            
        Raises:
            AuthenticationFailed: if authentication failed
        """
        auth_header = request.META.get('HTTP_AUTHORIZATION', '')

        # Reuse token decoded by middleware when available.
        existing_decoded = getattr(request, 'firebase_user', None)
        if existing_decoded and isinstance(existing_decoded, dict) and existing_decoded.get('uid'):
            user = self.get_or_create_user(existing_decoded)
            return (user, existing_decoded)
        
        if not auth_header:
            logger.debug("No Authorization header for %s", request.path)
            return None
        
        # Check for Bearer token
        parts = auth_header.split()
        if len(parts) != 2 or parts[0].lower() != 'bearer':
            logger.debug("Invalid auth header format for %s", request.path)
            return None
        
        id_token = parts[1]
        logger.debug("Verifying token for %s", request.path)
        
        try:
            # Verify the Firebase ID token
            decoded_token = verify_id_token(id_token)
            logger.debug("Token verified for %s", decoded_token.get('email') or decoded_token.get('uid'))
            
            # Try to get or create the Django user
            user = self.get_or_create_user(decoded_token)
            
            # Attach the decoded token for additional user info
            request.firebase_user = decoded_token
            
            return (user, decoded_token)
            
        # A presented-but-unusable token is rejected, never downgraded to
        # anonymous. These used to be gated behind a FIREBASE_STRICT_AUTH
        # setting that was never defined anywhere, so it read as False forever
        # and every bad token silently became an anonymous request — which, with
        # DEFAULT_PERMISSION_CLASSES = AllowAny, meant a revoked token still
        # reached every endpoint that had not set its own permission_classes.
        # Security must not depend on a flag nobody set, so the flag is gone.
        except firebase_auth.ExpiredIdTokenError as e:
            logger.info("Expired token for %s: %s", request.path, e)
            raise AuthenticationFailed("Authentication token has expired.")
        except firebase_auth.RevokedIdTokenError as e:
            logger.warning("Revoked token for %s: %s", request.path, e)
            raise AuthenticationFailed("Authentication token has been revoked.")
        except firebase_auth.UserDisabledError as e:
            logger.warning("Disabled user for %s: %s", request.path, e)
            raise AuthenticationFailed("This account has been disabled.")
        except firebase_auth.InvalidIdTokenError as e:
            logger.warning("Invalid token for %s: %s", request.path, e)
            raise AuthenticationFailed("Invalid authentication token.")
        except firebase_auth.CertificateFetchError as e:
            # We could not reach Google to fetch the signing certificates. That
            # is our outage, not a bad credential: answering 401 would make the
            # client sign a legitimately-authenticated user out over a transient
            # network blip. 503 tells it to retry instead.
            logger.error("Could not fetch Firebase certificates: %s", e)
            raise FirebaseUnavailable()
        except AuthenticationFailed:
            raise
        except Exception as e:
            # Unknown failure. Fail closed rather than fall through to
            # anonymous, but do not leak the internal error to the caller.
            logger.exception("Unexpected authentication error for %s: %s", request.path, e)
            raise AuthenticationFailed("Could not verify authentication token.")
    
    def get_or_create_user(self, decoded_token):
        """
        Get or create a Django User from Firebase token using UserProfile.
        
        This method uses firebase_uid as the primary identifier for reliable
        user linking across Firebase and Django systems.
        
        Always returns a proper Django User object.
        """
        uid = decoded_token.get('uid')
        email = decoded_token.get('email')
        phone_number = decoded_token.get('phone_number')
        name = decoded_token.get('name', '')
        picture = decoded_token.get('picture', '')
        
        # Step 1: Try to get user by Firebase UID (most reliable)
        try:
            profile = UserProfile.objects.select_related('user').get(firebase_uid=uid)
            user = profile.user
            
            # Update profile info from Firebase token
            updated = False
            if phone_number and profile.phone_number != phone_number:
                profile.phone_number = phone_number
                updated = True
            if picture and profile.photo_url != picture:
                profile.photo_url = picture
                updated = True
            if updated:
                profile.save()
            
            logger.debug("Found user via UserProfile: %s", user.username)
            return user
            
        except UserProfile.DoesNotExist:
            logger.debug("No UserProfile for UID %s", uid)
            
            # Step 2: Try to find existing Django user by username (migration path)
            # Determine username (email or phone or uid)
            if email:
                username = email
            elif phone_number:
                username = phone_number
            else:
                username = uid
            
            try:
                user = User.objects.get(username=username)
                logger.debug("Found legacy user: %s", username)
                
                # Create UserProfile to link Firebase UID
                try:
                    profile = UserProfile.objects.create(
                        user=user,
                        firebase_uid=uid,
                        phone_number=phone_number or '',
                        photo_url=picture or ''
                    )
                    logger.debug("Created UserProfile for: %s", username)
                except IntegrityError:
                    # Either created concurrently, or user already has a profile with an older UID.
                    profile = UserProfile.objects.filter(firebase_uid=uid).first()
                    if profile:
                        logger.debug("Reused UserProfile for: %s", profile.user.username)
                        return profile.user

                    profile = UserProfile.objects.filter(user=user).first()
                    if profile:
                        profile.firebase_uid = uid
                        if phone_number:
                            profile.phone_number = phone_number
                        if picture:
                            profile.photo_url = picture
                        profile.save()
                        logger.debug("Updated UserProfile UID for: %s", username)
                    else:
                        # Final fallback for rare race cases.
                        profile = UserProfile.objects.create(
                            user=user,
                            firebase_uid=uid,
                            phone_number=phone_number or '',
                            photo_url=picture or ''
                        )
                        logger.debug("Created UserProfile (fallback) for: %s", username)
                
                return user
                
            except User.DoesNotExist:
                # Step 3: Create new user and profile
                logger.info("Creating new user for Firebase UID: %s", uid)
                
                try:
                    # Create Django user
                    user = User.objects.create_user(
                        username=username,
                        email=email or '',
                        first_name=name.split()[0] if name and ' ' in name else name,
                        last_name=' '.join(name.split()[1:]) if name and ' ' in name else '',
                    )
                    
                    # Create UserProfile
                    profile = UserProfile.objects.create(
                        user=user,
                        firebase_uid=uid,
                        phone_number=phone_number or '',
                        photo_url=picture or ''
                    )
                    
                    logger.info("Created new user and profile: %s", username)
                    return user
                    
                except IntegrityError as e:
                    # Handle concurrent creation attempts
                    logger.warning("IntegrityError during user creation: %s", e)
                    
                    # Try to get the user that was created concurrently
                    try:
                        profile = UserProfile.objects.select_related('user').get(firebase_uid=uid)
                        return profile.user
                    except UserProfile.DoesNotExist:
                        # Last resort: try by username
                        try:
                            user = User.objects.get(username=username)
                            # Create profile if missing
                            profile, created = UserProfile.objects.get_or_create(
                                user=user,
                                defaults={
                                    'firebase_uid': uid,
                                    'phone_number': phone_number or '',
                                    'photo_url': picture or ''
                                }
                            )
                            if not created and profile.firebase_uid != uid:
                                profile.firebase_uid = uid
                                if phone_number:
                                    profile.phone_number = phone_number
                                if picture:
                                    profile.photo_url = picture
                                profile.save()
                            return user
                        except User.DoesNotExist:
                            # Fallback: create with UID-based username
                            user = User.objects.create_user(
                                username=f"firebase_{uid}",
                                email=email or '',
                                first_name=name.split()[0] if name and ' ' in name else name,
                                last_name=' '.join(name.split()[1:]) if name and ' ' in name else '',
                            )
                            profile = UserProfile.objects.create(
                                user=user,
                                firebase_uid=uid,
                                phone_number=phone_number or '',
                                photo_url=picture or ''
                            )
                            logger.info("Created user with fallback username: firebase_%s", uid)
                            return user
    
    def authenticate_header(self, request):
        """
        Return a string to be used as the value of the WWW-Authenticate
        header in a 401 Unauthenticated response.
        """
        return 'Bearer realm="Firebase"'


class FirebaseAuthMiddleware:
    """
    Django middleware to optionally authenticate requests using Firebase.
    
    This middleware doesn't block unauthenticated requests, but if a valid
    Firebase token is provided, it attaches the user info to the request.
    
    Use Django REST Framework's FirebaseAuthentication for actual
    permission enforcement on views that require authentication.
    """
    
    def __init__(self, get_response):
        self.get_response = get_response
        # Initialize Firebase on startup
        try:
            get_firebase_app()
        except Exception as e:
            logger.warning("Firebase initialization failed: %s", e)
    
    def __call__(self, request):
        # API requests are authenticated by DRF's FirebaseAuthentication.
        # Skipping middleware verification prevents duplicate token checks per request.
        if request.path.startswith('/api/'):
            request.firebase_user = None
            return self.get_response(request)

        # Try to authenticate if Authorization header is present
        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        
        if auth_header.startswith('Bearer '):
            id_token = auth_header[7:]  # Remove 'Bearer ' prefix
            
            try:
                decoded_token = verify_id_token(id_token)
                request.firebase_user = decoded_token
            except Exception:
                # Invalid token - clear firebase_user
                request.firebase_user = None
        else:
            request.firebase_user = None
        
        response = self.get_response(request)
        return response
