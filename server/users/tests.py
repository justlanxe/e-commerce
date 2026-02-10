from django.test import TestCase
from django.contrib.auth.models import User
from .models import UserProfile


class UserProfileModelTest(TestCase):
    """Tests for UserProfile model"""
    
    def setUp(self):
        self.user = User.objects.create_user(
            username='testuser',
            email='test@example.com',
            password='testpass123'
        )
        self.firebase_uid = 'firebase_test_uid_12345'
    
    def test_create_user_profile(self):
        """Test creating a user profile with Firebase UID"""
        profile = UserProfile.objects.create(
            user=self.user,
            firebase_uid=self.firebase_uid
        )
        self.assertEqual(profile.user, self.user)
        self.assertEqual(profile.firebase_uid, self.firebase_uid)
        self.assertEqual(str(profile), f"{self.user.username} Profile (Firebase: {self.firebase_uid[:8]}...)")
    
    def test_firebase_uid_unique(self):
        """Test that Firebase UID must be unique"""
        UserProfile.objects.create(user=self.user, firebase_uid=self.firebase_uid)
        
        user2 = User.objects.create_user(username='testuser2', email='test2@example.com')
        
        with self.assertRaises(Exception):  # IntegrityError
            UserProfile.objects.create(user=user2, firebase_uid=self.firebase_uid)
    
    def test_one_profile_per_user(self):
        """Test that each user can have only one profile"""
        UserProfile.objects.create(user=self.user, firebase_uid=self.firebase_uid)
        
        with self.assertRaises(Exception):  # IntegrityError
            UserProfile.objects.create(user=self.user, firebase_uid='different_uid')
