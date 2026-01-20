# Firebase Authentication Setup Guide

This guide explains how to set up Firebase Authentication for the KST Merchandising e-commerce platform.

## Prerequisites

1. A Firebase account (https://firebase.google.com/)
2. Node.js and npm installed
3. Python 3.x installed

## Firebase Console Setup

### 1. Create a Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project" and follow the wizard
3. Enable Google Analytics (optional)

### 2. Enable Authentication Providers

1. In Firebase Console, go to **Authentication** > **Sign-in method**
2. Enable the following providers:

#### Native Providers:

- **Email/Password**: Click to enable, then save
- **Phone**: Click to enable, then save

#### Additional Providers:

- **Google**:
  - Enable and configure OAuth consent screen
  - Add your domain to authorized domains
- **Facebook**:
  - Create a Facebook App at [developers.facebook.com](https://developers.facebook.com/)
  - Get App ID and App Secret
  - Add them to Firebase
  - In Facebook Developer Console:
    - Add "Facebook Login" product
    - Add OAuth Redirect URI from Firebase
    - Submit for App Review (required for production)

### 3. Get Firebase Configuration

1. Go to **Project Settings** > **General**
2. Scroll to "Your apps" section
3. Click the web icon (`</>`) to add a web app
4. Copy the configuration object

## Client Setup (React)

### 1. Create Environment File

Create `client/.env` with your Firebase config:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_API_BASE_URL=http://localhost:8000/api
```

### 2. Install Dependencies

```bash
cd client
npm install firebase
```

## Server Setup (Django)

### 1. Generate Service Account Key

1. Go to Firebase Console > **Project Settings** > **Service accounts**
2. Click "Generate new private key"
3. Save the JSON file as `server/firebase-service-account.json`
4. **IMPORTANT**: Never commit this file to version control!

### 2. Configure Environment

Option A - Using file path:

```bash
export FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json
```

Option B - Using JSON string (for production/CI):

```bash
export FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
```

### 3. Install Dependencies

```bash
cd server
pip install -r requirements.txt
```

### 4. Run Migrations

```bash
python manage.py migrate
```

## Testing the Setup

### 1. Start the Backend

```bash
cd server
python manage.py runserver
```

### 2. Start the Frontend

```bash
cd client
npm run dev
```

### 3. Test Authentication

1. Navigate to `http://localhost:5173/signup`
2. Try creating an account with email/password
3. Try Google sign-in
4. Check the Network tab for API calls to `/api/auth/sync-profile/`

## Phone Authentication Notes

- Firebase Phone Auth requires a reCAPTCHA verification
- This implementation uses invisible reCAPTCHA for better UX
- Phone auth may incur costs - check Firebase pricing
- Test numbers can be added in Firebase Console for development

## Facebook App Review

For production use with Facebook login:

1. Complete your Facebook App's privacy policy
2. Add app icon and configure app domains
3. Submit for "public_profile" and "email" permissions review
4. This process can take several days

## Security Best Practices

1. Never expose Firebase service account credentials
2. Use environment variables for all secrets
3. Enable email verification for email/password auth
4. Set up Firebase Security Rules
5. Enable App Check for additional security
6. Configure authorized domains in Firebase Console

## Troubleshooting

### "Firebase not initialized" error

- Check that environment variables are set correctly
- Verify the service account JSON is valid

### "Invalid token" error

- Token may have expired (1 hour lifetime)
- Check clock synchronization between client and server

### Phone auth not working

- Verify phone authentication is enabled in Firebase
- Check that the phone number format includes country code (+1234567890)
- reCAPTCHA may be blocked - check browser console

### OAuth popup blocked

- Ensure popups are allowed for your domain
- Try using redirect method as fallback

## API Endpoints

| Endpoint                  | Method | Auth Required | Description                  |
| ------------------------- | ------ | ------------- | ---------------------------- |
| `/api/auth/sync-profile/` | POST   | Yes           | Sync Firebase user to Django |
| `/api/auth/profile/`      | GET    | Yes           | Get current user profile     |
| `/api/products/`          | GET    | No            | Get all products             |
| `/api/categories/`        | GET    | No            | Get all categories           |

## Architecture Overview

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│                 │     │                  │     │                 │
│  React Client   │────▶│  Firebase Auth   │     │  Django API     │
│                 │     │                  │     │                 │
└────────┬────────┘     └──────────────────┘     └────────▲────────┘
         │                                                │
         │              ┌──────────────────┐              │
         └─────────────▶│  ID Token        │──────────────┘
                        │  (Bearer Auth)   │
                        └──────────────────┘
```

1. User authenticates via Firebase (email, phone, Google, Facebook)
2. Firebase returns an ID token
3. Client includes token in API requests (`Authorization: Bearer <token>`)
4. Django verifies token with Firebase Admin SDK
5. Django creates/syncs user and processes request
