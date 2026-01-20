"""
Firebase Admin SDK initialization for verifying Firebase ID tokens.
"""
import os
import json
import firebase_admin
from firebase_admin import auth, credentials
from functools import lru_cache
from decouple import config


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
    
    # Option 1: Service account file path
    service_account_path = config('FIREBASE_SERVICE_ACCOUNT_PATH', default=None)
    print(f"[Firebase] Service account path: {service_account_path}")
    if service_account_path and os.path.exists(service_account_path):
        print(f"[Firebase] Loading service account from: {service_account_path}")
        cred = credentials.Certificate(service_account_path)
        app = firebase_admin.initialize_app(cred)
        print("[Firebase] Firebase initialized successfully")
        return app
    
    # Option 2: Service account JSON from environment variable
    service_account_json = config('FIREBASE_SERVICE_ACCOUNT_JSON', default=None)
    if service_account_json:
        print("[Firebase] Loading service account from environment variable")
        service_account_info = json.loads(service_account_json)
        cred = credentials.Certificate(service_account_info)
        app = firebase_admin.initialize_app(cred)
        print("[Firebase] Firebase initialized successfully")
        return app
    
    # Option 3: Default credentials (for Google Cloud environments)
    # This works when running on GCP or with GOOGLE_APPLICATION_CREDENTIALS set
    print("[Firebase] Attempting to use default credentials")
    try:
        cred = credentials.ApplicationDefault()
        app = firebase_admin.initialize_app(cred)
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


def verify_id_token(id_token: str) -> dict:
    """
    Verify a Firebase ID token.
    
    Args:
        id_token: The Firebase ID token to verify
        
    Returns:
        dict: The decoded token claims (contains uid, email, name, etc.)
        
    Raises:
        auth.InvalidIdTokenError: If the token is invalid
        auth.ExpiredIdTokenError: If the token has expired
        auth.RevokedIdTokenError: If the token has been revoked
    """
    get_firebase_app()  # Ensure Firebase is initialized
    decoded_token = auth.verify_id_token(id_token)
    return decoded_token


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
