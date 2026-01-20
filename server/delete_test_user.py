#!/usr/bin/env python
"""
Quick script to delete test users for email testing.
Run with: python delete_test_user.py
"""
import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ecommerce.settings')
django.setup()

from django.contrib.auth.models import User

# Delete test users
test_emails = [
    'mdlng.ppl.dummy@gmail.com',
    'oracleinterns@gmail.com',
]

for email in test_emails:
    deleted_count = User.objects.filter(username=email).delete()[0]
    if deleted_count > 0:
        print(f"✓ Deleted user: {email}")
    else:
        print(f"- User not found: {email}")

print("\nDone! You can now sign in with Google to test email sending.")
