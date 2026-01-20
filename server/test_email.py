"""
Test script to diagnose email sending issues.
Run with: python test_email.py
"""
import os
import sys
import django

# Setup Django settings
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ecommerce.settings')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
django.setup()

from django.core.mail import send_mail
from django.conf import settings
from django.contrib.auth.models import User

def test_email_config():
    """Print current email configuration"""
    print("\n" + "="*60)
    print("EMAIL CONFIGURATION DIAGNOSTICS")
    print("="*60)
    
    print(f"\nEMAIL_BACKEND: {settings.EMAIL_BACKEND}")
    print(f"EMAIL_HOST: {settings.EMAIL_HOST}")
    print(f"EMAIL_PORT: {settings.EMAIL_PORT}")
    print(f"EMAIL_USE_TLS: {settings.EMAIL_USE_TLS}")
    print(f"EMAIL_HOST_USER: {settings.EMAIL_HOST_USER}")
    print(f"EMAIL_HOST_PASSWORD: {'*' * len(settings.EMAIL_HOST_PASSWORD)} ({len(settings.EMAIL_HOST_PASSWORD)} chars)")
    print(f"DEFAULT_FROM_EMAIL: {settings.DEFAULT_FROM_EMAIL}")
    
    # Check password format
    password = settings.EMAIL_HOST_PASSWORD
    if ' ' in password:
        print("\n⚠️  WARNING: Password contains spaces! Gmail App Passwords should NOT have spaces.")
    if len(password) != 16:
        print(f"\n⚠️  WARNING: Password is {len(password)} chars. Gmail App Passwords are exactly 16 characters.")
    else:
        print("\n✅ Password length is correct (16 chars)")
    
    if password.isalnum():
        print("✅ Password is alphanumeric (correct format)")
    else:
        print("⚠️  WARNING: Password contains non-alphanumeric characters")

def test_send_simple_email(recipient_email):
    """Test sending a simple email"""
    print("\n" + "="*60)
    print(f"SENDING TEST EMAIL TO: {recipient_email}")
    print("="*60)
    
    try:
        result = send_mail(
            subject='[TEST] KST Merchandising Email Test',
            message='This is a test email from KST Merchandising. If you receive this, email sending is working correctly!',
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient_email],
            fail_silently=False,
        )
        print(f"\n✅ SUCCESS! Email sent. Result: {result}")
        return True
    except Exception as e:
        print(f"\n❌ FAILED! Error: {type(e).__name__}")
        print(f"   Message: {str(e)}")
        import traceback
        traceback.print_exc()
        return False

def test_welcome_email(recipient_email):
    """Test the welcome email template"""
    print("\n" + "="*60)
    print(f"SENDING WELCOME EMAIL TO: {recipient_email}")
    print("="*60)
    
    from ecommerce.emails import send_welcome_email
    
    # Create a mock user object
    class MockUser:
        def __init__(self, email, first_name):
            self.email = email
            self.first_name = first_name
    
    mock_user = MockUser(recipient_email, "Test User")
    
    try:
        result = send_welcome_email(mock_user)
        print(f"\n✅ SUCCESS! Welcome email sent. Result: {result}")
        return True
    except Exception as e:
        print(f"\n❌ FAILED! Error: {type(e).__name__}")
        print(f"   Message: {str(e)}")
        import traceback
        traceback.print_exc()
        return False

def list_existing_users():
    """List all users in the database"""
    print("\n" + "="*60)
    print("EXISTING USERS IN DATABASE")
    print("="*60)
    
    users = User.objects.all()
    if not users:
        print("\nNo users found in database.")
    else:
        for user in users:
            print(f"  - {user.username} | {user.email} | Created: {user.date_joined}")
    print(f"\nTotal users: {users.count()}")

if __name__ == '__main__':
    # First, show config
    test_email_config()
    
    # List existing users
    list_existing_users()
    
    # Ask for test email
    print("\n" + "="*60)
    recipient = input("Enter email to send test to (or press Enter to skip): ").strip()
    
    if recipient:
        # Test simple email first
        simple_result = test_send_simple_email(recipient)
        
        if simple_result:
            # If simple email works, test welcome email
            welcome_result = test_welcome_email(recipient)
    else:
        print("\nSkipping email send test.")
    
    print("\n" + "="*60)
    print("DIAGNOSTICS COMPLETE")
    print("="*60)
