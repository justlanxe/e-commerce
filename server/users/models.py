from django.db import models
from django.contrib.auth.models import User


class UserAddress(models.Model):
    """User shipping addresses with PSGC support for Philippine locations"""
    
    LABEL_CHOICES = [
        ('home', 'Home'),
        ('work', 'Work'),
        ('office', 'Office'),
        ('other', 'Other'),
    ]
    
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='addresses')
    label = models.CharField(max_length=20, choices=LABEL_CHOICES, default='home')
    recipient_name = models.CharField(max_length=200)
    phone = models.CharField(max_length=20)
    
    # Address fields with PSGC structure
    street_address = models.CharField(max_length=500, help_text="House/Unit No., Street, Building")
    barangay = models.CharField(max_length=200)
    city = models.CharField(max_length=200, help_text="City or Municipality")
    province = models.CharField(max_length=200, blank=True, help_text="Province (not applicable for NCR)")
    region = models.CharField(max_length=200)
    postal_code = models.CharField(max_length=10)
    country = models.CharField(max_length=100, default='Philippines')
    
    # PSGC codes for reference (optional but useful)
    region_code = models.CharField(max_length=20, blank=True)
    province_code = models.CharField(max_length=20, blank=True)
    city_code = models.CharField(max_length=20, blank=True)
    barangay_code = models.CharField(max_length=20, blank=True)
    
    is_default = models.BooleanField(default=False)
    notes = models.TextField(blank=True, default='', help_text="Additional delivery instructions or notes")
    
    # Map pin coordinates (optional, set by user via map picker)
    latitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    longitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'products_useraddress'  # Keep existing table name to avoid data migration
        ordering = ['-is_default', '-created_at']
        indexes = [
            models.Index(fields=['user', 'is_default']),
        ]
        verbose_name = 'User Address'
        verbose_name_plural = 'User Addresses'
    
    def __str__(self):
        return f"{self.get_label_display()} - {self.recipient_name}"
    
    def save(self, *args, **kwargs):
        """Ensure only one default address per user"""
        if self.is_default:
            # Unset other default addresses for this user
            UserAddress.objects.filter(user=self.user, is_default=True).exclude(pk=self.pk).update(is_default=False)
        super().save(*args, **kwargs)
    
    @property
    def full_address(self):
        """Return formatted full address"""
        parts = [self.street_address, self.barangay, self.city]
        if self.province:
            parts.append(self.province)
        parts.extend([self.region, self.postal_code, self.country])
        return ', '.join(filter(None, parts))


class PasswordResetRequest(models.Model):
    """Tracks staff password-reset requests that require admin approval."""

    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('denied', 'Denied'),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='password_reset_requests')
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='pending')
    reason = models.TextField(blank=True, default='', help_text="Optional reason from the employee")
    admin_note = models.TextField(blank=True, default='', help_text="Note from admin when approving/denying")
    reviewed_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='reviewed_reset_requests',
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Password Reset Request'
        verbose_name_plural = 'Password Reset Requests'

    def __str__(self):
        return f"{self.user.email} — {self.status} ({self.created_at:%Y-%m-%d})"


class UserProfile(models.Model):
    """
    Extended user profile linked to Firebase authentication.
    This model stores the Firebase UID to reliably link Firebase users to Django users.
    """
    
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    firebase_uid = models.CharField(max_length=128, unique=True, db_index=True, 
                                    help_text="Firebase User ID for reliable cross-system identification")
    
    # Additional Firebase user info (optional, can be updated from Firebase)
    phone_number = models.CharField(max_length=20, blank=True, default='')
    photo_url = models.URLField(max_length=500, blank=True, default='')
    uploaded_fonts = models.JSONField(
        default=list,
        blank=True,
        help_text="Account-scoped custom fonts uploaded in the design editor",
    )
    uploaded_images = models.JSONField(
        default=list,
        blank=True,
        help_text="Account-scoped custom images uploaded in the design editor",
    )

    # Staff / organisational fields (optional — primarily for admin/manager accounts).
    job_title = models.CharField(max_length=120, blank=True, default='',
                                 help_text="Position title, e.g. Warehouse Supervisor")
    department = models.CharField(max_length=80, blank=True, default='',
                                  help_text="Department, e.g. Operations, Logistics")
    employee_id = models.CharField(max_length=50, blank=True, default='',
                                   help_text="Internal employee / staff ID")
    internal_notes = models.TextField(blank=True, default='',
                                      help_text="Admin-only notes — never shown to the user")
    must_change_password = models.BooleanField(
        default=False,
        help_text="When True, user is prompted to change their password on next login.",
    )

    # Warehouse scoping (admin/manager role-based access).
    # Empty = no restriction (treated as "all warehouses" for admins; super-admins ignore this entirely).
    # Non-empty = user can only create/edit inventory in these warehouses.
    assigned_warehouses = models.ManyToManyField(
        'products.Warehouse',
        blank=True,
        related_name='assigned_users',
        help_text=(
            "Warehouses this user can create/edit inventory for. "
            "Leave empty for super-admins or admins without scoping. "
            "Managers should be assigned exactly one warehouse."
        ),
    )

    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        verbose_name = 'User Profile'
        verbose_name_plural = 'User Profiles'
        indexes = [
            models.Index(fields=['firebase_uid']),
        ]
    
    def __str__(self):
        return f"{self.user.username} Profile (Firebase: {self.firebase_uid[:8]}...)"
