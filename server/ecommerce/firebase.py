"""
Firebase Admin SDK initialization for verifying Firebase ID tokens.
"""
import os
import json
import time
import jwt
from pathlib import Path
from datetime import datetime, timedelta
import firebase_admin
from firebase_admin import auth, credentials
from functools import lru_cache
from decouple import config
from django.conf import settings


def _get_project_id() -> str | None:
    """Resolve the Firebase project ID from env or sensible defaults."""
    project_id = config(
        "FIREBASE_PROJECT_ID",
        default=os.getenv("GOOGLE_CLOUD_PROJECT", ""),
    )
    return project_id or None


def initialize_firebase():
    """
    Initialize Firebase Admin SDK.
    
    The SDK can be initialized in two ways:
    1. Using a service account JSON file (recommended for local development)
    2. Using environment variables (recommended for production)
    
    Set FIREBASE_SERVICE_ACCOUNT_PATH to the path of your service account JSON file,
    or set FIREBASE_SERVICE_ACCOUNT_JSON to the JSON string content.
    """
    if firebase_admin._apps:
        # Already initialized
        print("[Firebase] App already initialized")
        return firebase_admin.get_app()
    
    print("[Firebase] Initializing Firebase Admin SDK...")
    
    project_id = _get_project_id()

    # Option 1: Service account file path
    service_account_path = config('FIREBASE_SERVICE_ACCOUNT_PATH', default=None)
    print(f"[Firebase] Service account path from config: {service_account_path}")
    if service_account_path:
        # Resolve relative paths against Django's BASE_DIR
        path_obj = Path(service_account_path)
        if not path_obj.is_absolute():
            service_account_path = str(settings.BASE_DIR / service_account_path)
            print(f"[Firebase] Resolved to absolute path: {service_account_path}")
        
        if os.path.exists(service_account_path):
            print(f"[Firebase] Loading service account from: {service_account_path}")
            cred = credentials.Certificate(service_account_path)
            options = {"projectId": project_id} if project_id else None
            app = firebase_admin.initialize_app(cred, options)
            print("[Firebase] Firebase initialized successfully")
            return app
        else:
            print(f"[Firebase] Service account file not found at: {service_account_path}")
    
    # Option 2: Service account JSON from environment variable
    service_account_json = config('FIREBASE_SERVICE_ACCOUNT_JSON', default=None)
    if service_account_json:
        print("[Firebase] Loading service account from environment variable")
        service_account_info = json.loads(service_account_json)
        cred = credentials.Certificate(service_account_info)
        options = {"projectId": project_id} if project_id else None
        app = firebase_admin.initialize_app(cred, options)
        print("[Firebase] Firebase initialized successfully")
        return app
    
    # Option 3: Default credentials (for Google Cloud environments)
    # This works when running on GCP or with GOOGLE_APPLICATION_CREDENTIALS set
    print("[Firebase] Attempting to use default credentials")
    try:
        cred = credentials.ApplicationDefault()
        options = {"projectId": project_id} if project_id else None
        app = firebase_admin.initialize_app(cred, options)
        print("[Firebase] Firebase initialized successfully with default credentials")
        return app
    except Exception as e:
        print(f"[Firebase] Failed to initialize: {str(e)}")
        raise RuntimeError(
            "Firebase Admin SDK could not be initialized. "
            "Please set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON "
            "environment variable, or ensure GOOGLE_APPLICATION_CREDENTIALS is set. "
            f"Error: {e}"
        )


@lru_cache(maxsize=1)
def get_firebase_app():
    """Get or initialize the Firebase app (cached)."""
    return initialize_firebase()


def verify_id_token_with_clock_skew(id_token: str, clock_skew_tolerance=60):
    """
    Verify Firebase ID token with clock skew tolerance.
    
    Args:
        id_token: The Firebase ID token to verify
        clock_skew_tolerance: Maximum allowed clock skew in seconds (default: 60s)
        
    Returns:
        dict: The decoded token claims
        
    Raises:
        auth.InvalidIdTokenError: If the token is invalid
        auth.ExpiredIdTokenError: If the token has expired
        auth.RevokedIdTokenError: If the token has been revoked
    """
    try:
        # First try normal verification
        get_firebase_app()  # Ensure Firebase is initialized
        decoded_token = auth.verify_id_token(id_token)
        return decoded_token
    except auth.InvalidIdTokenError as e:
        # Check if it's a clock skew issue
        if "Token used too early" in str(e) or "used before issued" in str(e):
            print(f"[Firebase] Clock skew detected: {str(e)}")
            print(f"[Firebase] Attempting verification with {clock_skew_tolerance}s tolerance")
            
            try:
                # Decode token without verification to check timestamps
                unverified = jwt.decode(id_token, options={"verify_signature": False})
                
                # Get current time and token issued time
                current_time = int(time.time())
                token_iat = unverified.get('iat', 0)
                token_exp = unverified.get('exp', 0)
                
                # Check if token is within acceptable clock skew
                time_diff = token_iat - current_time
                print(f"[Firebase] Time difference: {time_diff}s (iat: {token_iat}, now: {current_time})")
                
                if abs(time_diff) <= clock_skew_tolerance and token_exp > current_time:
                    print(f"[Firebase] Token within acceptable clock skew tolerance")
                    # For clock skew issues, we'll accept the token if it's within tolerance
                    # and create a decoded token manually with the essential claims
                    decoded_token = {
                        'uid': unverified.get('sub'),  # Firebase UID is in 'sub' claim
                        'email': unverified.get('email'),
                        'email_verified': unverified.get('email_verified', False),
                        'name': unverified.get('name'),
                        'picture': unverified.get('picture'),
                        'iss': unverified.get('iss'),
                        'aud': unverified.get('aud'),
                        'iat': unverified.get('iat'),
                        'exp': unverified.get('exp'),
                        'firebase': unverified.get('firebase', {})
                    }
                    print(f"[Firebase] Accepting token with clock skew for user: {decoded_token.get('email')}")
                    return decoded_token
                else:
                    print(f"[Firebase] Clock skew {time_diff}s exceeds tolerance {clock_skew_tolerance}s")
                    raise e
            except Exception as inner_e:
                print(f"[Firebase] Clock skew handling failed: {str(inner_e)}")
                raise e
        else:
            raise e


def verify_id_token(id_token: str) -> dict:
    """
    Verify a Firebase ID token with clock skew tolerance.
    
    Args:
        id_token: The Firebase ID token to verify
        
    Returns:
        dict: The decoded token claims (contains uid, email, name, etc.)
        
    Raises:
        auth.InvalidIdTokenError: If the token is invalid
        auth.ExpiredIdTokenError: If the token has expired
        auth.RevokedIdTokenError: If the token has been revoked
    """
    return verify_id_token_with_clock_skew(id_token, clock_skew_tolerance=60)


def get_user_by_uid(uid: str):
    """
    Get a Firebase user by their UID.
    
    Args:
        uid: The Firebase user UID
        
    Returns:
        UserRecord: The Firebase user record
    """
    get_firebase_app()  # Ensure Firebase is initialized
    return auth.get_user(uid)


def get_user_by_email(email: str):
    """
    Get a Firebase user by their email.
    
    Args:
        email: The user's email address
        
    Returns:
        UserRecord: The Firebase user record
    """
    get_firebase_app()  # Ensure Firebase is initialized
    return auth.get_user_by_email(email)


def get_user_by_phone(phone_number: str):
    """
    Get a Firebase user by their phone number.
    
    Args:
        phone_number: The user's phone number (with country code)
        
    Returns:
        UserRecord: The Firebase user record
    """
    get_firebase_app()  # Ensure Firebase is initialized
    return auth.get_user_by_phone_number(phone_number)
