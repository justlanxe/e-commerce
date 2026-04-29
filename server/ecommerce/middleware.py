"""
Firebase Authentication Middleware for Django REST Framework.

This middleware verifies Firebase ID tokens and attaches the Firebase user
information to the request object.
"""
from django.http import JsonResponse
from django.conf import settings
from django.contrib.auth.models import User
from django.db import IntegrityError
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from firebase_admin import auth as firebase_auth
from .firebase import verify_id_token, get_firebase_app
from users.models import UserProfile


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
            print(f"[FirebaseAuth] No Authorization header found for {request.path}")
            return None
        
        # Check for Bearer token
        parts = auth_header.split()
        if len(parts) != 2 or parts[0].lower() != 'bearer':
            print(f"[FirebaseAuth] Invalid auth header format for {request.path}")
            return None
        
        id_token = parts[1]
        print(f"[FirebaseAuth] Attempting to verify token for {request.path}")
        print(f"[FirebaseAuth] Token (first 20 chars): {id_token[:20]}...")
        
        try:
            # Verify the Firebase ID token
            decoded_token = verify_id_token(id_token)
            print(f"[FirebaseAuth] Token verified successfully for user: {decoded_token.get('email') or decoded_token.get('uid')}")
            
            # Try to get or create the Django user
            user = self.get_or_create_user(decoded_token)
            
            # Attach the decoded token for additional user info
            request.firebase_user = decoded_token
            
            return (user, decoded_token)
            
        except firebase_auth.InvalidIdTokenError as e:
            print(f"[FirebaseAuth] Invalid token: {str(e)}")
            if getattr(settings, "FIREBASE_STRICT_AUTH", False):
                raise AuthenticationFailed("Invalid authentication token.")
            return None
        except firebase_auth.ExpiredIdTokenError as e:
            print(f"[FirebaseAuth] Expired token: {str(e)}")
            if getattr(settings, "FIREBASE_STRICT_AUTH", False):
                raise AuthenticationFailed("Authentication token has expired.")
            return None
        except firebase_auth.RevokedIdTokenError as e:
            print(f"[FirebaseAuth] Revoked token: {str(e)}")
            if getattr(settings, "FIREBASE_STRICT_AUTH", False):
                raise AuthenticationFailed("Authentication token has been revoked.")
            return None
        except Exception as e:
            print(f"[FirebaseAuth] Authentication error: {type(e).__name__}: {str(e)}")
            import traceback
            traceback.print_exc()
            if getattr(settings, "FIREBASE_STRICT_AUTH", False):
                raise AuthenticationFailed(f"Authentication failed: {str(e)}")
            return None
    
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
            
            print(f"[FirebaseAuth] Found existing user via UserProfile: {user.username}")
            return user
            
        except UserProfile.DoesNotExist:
            print(f"[FirebaseAuth] No UserProfile found for Firebase UID: {uid}")
            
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
                print(f"[FirebaseAuth] Found legacy user by username: {username}")
                
                # Create UserProfile to link Firebase UID
                try:
                    profile = UserProfile.objects.create(
                        user=user,
                        firebase_uid=uid,
                        phone_number=phone_number or '',
                        photo_url=picture or ''
                    )
                    print(f"[FirebaseAuth] Created UserProfile for existing user: {username}")
                except IntegrityError:
                    # Either created concurrently, or user already has a profile with an older UID.
                    profile = UserProfile.objects.filter(firebase_uid=uid).first()
                    if profile:
                        print(f"[FirebaseAuth] Reused existing UserProfile by Firebase UID for: {profile.user.username}")
                        return profile.user

                    profile = UserProfile.objects.filter(user=user).first()
                    if profile:
                        profile.firebase_uid = uid
                        if phone_number:
                            profile.phone_number = phone_number
                        if picture:
                            profile.photo_url = picture
                        profile.save()
                        print(f"[FirebaseAuth] Updated existing UserProfile UID for user: {username}")
                    else:
                        # Final fallback for rare race cases.
                        profile = UserProfile.objects.create(
                            user=user,
                            firebase_uid=uid,
                            phone_number=phone_number or '',
                            photo_url=picture or ''
                        )
                        print(f"[FirebaseAuth] Created UserProfile in fallback path for user: {username}")
                
                return user
                
            except User.DoesNotExist:
                # Step 3: Create new user and profile
                print(f"[FirebaseAuth] Creating new user for Firebase UID: {uid}")
                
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
                    
                    print(f"[FirebaseAuth] Created new Django user and profile: {username}")
                    return user
                    
                except IntegrityError as e:
                    # Handle concurrent creation attempts
                    print(f"[FirebaseAuth] IntegrityError during user creation: {e}")
                    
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
                            print(f"[FirebaseAuth] Created user with fallback username: firebase_{uid}")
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
            print(f"Warning: Firebase initialization failed: {e}")
    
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
