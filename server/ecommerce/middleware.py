"""
Firebase Authentication Middleware for Django REST Framework.

This middleware verifies Firebase ID tokens and attaches the Firebase user
information to the request object.
"""
from django.http import JsonResponse
from django.contrib.auth.models import User
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from firebase_admin import auth as firebase_auth
from .firebase import verify_id_token, get_firebase_app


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
        
        if not auth_header:
            return None
        
        # Check for Bearer token
        parts = auth_header.split()
        if len(parts) != 2 or parts[0].lower() != 'bearer':
            return None
        
        id_token = parts[1]
        
        try:
            # Verify the Firebase ID token
            decoded_token = verify_id_token(id_token)
            
            # Try to get or create the Django user
            user = self.get_or_create_user(decoded_token)
            
            # Attach the decoded token for additional user info
            request.firebase_user = decoded_token
            
            return (user, decoded_token)
            
        except firebase_auth.InvalidIdTokenError:
            raise AuthenticationFailed('Invalid authentication token.')
        except firebase_auth.ExpiredIdTokenError:
            raise AuthenticationFailed('Authentication token has expired.')
        except firebase_auth.RevokedIdTokenError:
            raise AuthenticationFailed('Authentication token has been revoked.')
        except Exception as e:
            raise AuthenticationFailed(f'Authentication failed: {str(e)}')
    
    def get_or_create_user(self, decoded_token):
        """
        Get or create a Django User from Firebase token data.
        
        For email-based auth, we use the email as the username.
        For phone-based auth, we use the phone number as the username.
        """
        uid = decoded_token.get('uid')
        email = decoded_token.get('email')
        phone_number = decoded_token.get('phone_number')
        name = decoded_token.get('name', '')
        
        # Determine username (email or phone or uid)
        if email:
            username = email
        elif phone_number:
            username = phone_number
        else:
            username = uid
        
        # Split name into first and last
        name_parts = name.split(' ', 1) if name else ['', '']
        first_name = name_parts[0]
        last_name = name_parts[1] if len(name_parts) > 1 else ''
        
        try:
            # Try to get existing user by username
            user = User.objects.get(username=username)
            
            # Update user info if needed
            updated = False
            if email and user.email != email:
                user.email = email
                updated = True
            if first_name and user.first_name != first_name:
                user.first_name = first_name
                updated = True
            if last_name and user.last_name != last_name:
                user.last_name = last_name
                updated = True
            
            if updated:
                user.save()
                
        except User.DoesNotExist:
            # Create new user
            user = User.objects.create_user(
                username=username,
                email=email or '',
                first_name=first_name,
                last_name=last_name,
            )
            # Set unusable password since auth is via Firebase
            user.set_unusable_password()
            user.save()
        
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
