# Admin Account Setup Guide

This guide explains how to configure and access the admin panel using a designated Google account.

## Overview

The admin system uses email-based authorization. Only the Google email address specified in the `ADMIN_EMAIL` environment variable will have admin privileges.

## Setup Instructions

### 1. Configure Admin Email

Edit your `.env` file in the `server/` directory and add your admin Google email:

```env
# Admin Configuration
ADMIN_EMAIL=your-admin@gmail.com
```

**Important Notes:**
- Use the exact email address associated with your Google account
- The email is case-insensitive (automatically converted to lowercase)
- Only ONE email address is supported as admin
- This must be a valid Gmail/Google Workspace account

### 2. Restart Django Server

After updating the `.env` file, restart the Django development server:

```bash
cd server
python manage.py runserver
```

### 3. Login as Admin

1. Navigate to: `http://localhost:5173/admin/login`
2. Click "Sign in with Google"
3. Sign in with the Google account matching your `ADMIN_EMAIL`
4. You'll be automatically granted admin privileges and redirected to the admin panel

### 4. Verify Admin Status

You can verify admin privileges by checking:

```bash
cd server
python manage.py shell
```

Then in the Python shell:

```python
from django.contrib.auth.models import User

# Replace with your admin email
admin_email = "your-admin@gmail.com"

user = User.objects.get(email=admin_email)
print(f"is_staff: {user.is_staff}")
print(f"is_superuser: {user.is_superuser}")
# Both should be True
```

## How It Works

1. **Automatic Privilege Grant**: When a user logs in via Google, the backend checks if their email matches `ADMIN_EMAIL`
2. **On Match**: The system automatically sets `is_staff=True` and `is_superuser=True`
3. **Admin Routes**: The frontend only allows users with admin privileges to access `/admin/*` routes
4. **API Protection**: All admin API endpoints require `IsAdminUser` permission

## Security Features

- **Google OAuth Only**: Admin login exclusively uses Google sign-in
- **Single Source of Truth**: `ADMIN_EMAIL` environment variable controls access
- **Automatic Updates**: Admin status is checked/updated on every login
- **Access Denied UI**: Non-admin users see a clear "Access Denied" message
- **Backend Enforcement**: API endpoints verify admin permissions independently

## Changing Admin Email

To change the admin email:

1. Update `ADMIN_EMAIL` in `.env`
2. Restart the Django server
3. The new email will have admin access on next login
4. The previous admin will retain privileges until manually revoked via Django admin

## Manual Admin Management (Alternative)

If you prefer using the management command instead of environment variables:

```bash
cd server
python manage.py set_admin your-admin@gmail.com
```

**Note**: Environment variable (ADMIN_EMAIL) takes precedence and will auto-grant on login.

## Troubleshooting

### "Access Denied" for Correct Email

1. Verify `ADMIN_EMAIL` in `.env` matches exactly (including domain)
2. Check for typos or extra spaces
3. Restart Django server after changing `.env`
4. Sign out and sign in again with Google

### Admin Status Not Updating

1. Clear browser cache and cookies
2. Sign out completely from Google
3. Sign in again through admin login page
4. Check Django logs for any errors

### Multiple Admins

The current system supports only one admin email via `ADMIN_EMAIL`. For multiple admins:

**Option 1**: Use the management command for additional admins:
```bash
python manage.py set_admin second-admin@gmail.com
```

**Option 2**: Use Django admin interface:
1. Login as the primary admin
2. Visit Django admin at `/admin`
3. Edit user accounts manually

## Environment Variables Reference

```env
# Admin email (required for automatic admin grant)
ADMIN_EMAIL=admin@gmail.com

# Email configuration (required for welcome emails)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=your-email@gmail.com
EMAIL_HOST_PASSWORD=your-app-password
DEFAULT_FROM_EMAIL=your-email@gmail.com
```

## Production Deployment

For production environments:

1. Set `ADMIN_EMAIL` via your hosting platform's environment variables
2. Never commit `.env` to version control
3. Use strong, unique secret keys
4. Enable HTTPS/SSL for all admin routes
5. Consider adding IP allowlisting for admin access
6. Enable audit logging for admin actions

## API Endpoints Protected

The following API endpoints require admin privileges:

- `POST /api/products/` - Create product
- `PUT/PATCH /api/products/:id/` - Update product
- `DELETE /api/products/:id/` - Delete product
- `POST /api/categories/` - Create category
- `PUT/PATCH /api/categories/:slug/` - Update category
- `DELETE /api/categories/:slug/` - Delete category
- `POST /api/variants/` - Create product variant
- `PUT/PATCH /api/variants/:id/` - Update variant
- `DELETE /api/variants/:id/` - Delete variant

Public (read-only) endpoints remain accessible to all users.
