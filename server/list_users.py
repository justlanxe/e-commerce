"""
List all users in Django database
Run with: python list_users.py
"""
import os
import sys
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'ecommerce.settings')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
django.setup()

from django.contrib.auth.models import User

users = User.objects.all()

print("\n" + "="*60)
print(f"USERS IN DATABASE: {users.count()}")
print("="*60)

if users.count() == 0:
    print("\n✅ Database is EMPTY - no users found")
else:
    for user in users:
        print(f"\n  Username: {user.username}")
        print(f"  Email: {user.email}")
        print(f"  Created: {user.date_joined}")
        print(f"  Last Login: {user.last_login}")

print("\n" + "="*60)
print("To delete all users, run:")
print("python manage.py shell -c \"from django.contrib.auth.models import User; User.objects.all().delete(); print('All deleted')\"")
print("="*60 + "\n")
