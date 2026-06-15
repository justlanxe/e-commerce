# Deployment Plan for Scalability

## Overview

This document outlines the recommended deployment strategy for the customized product e-commerce platform, designed for cost-effective scalability from $0/month to $30/month.

---

## Recommended Stack

### Current Architecture
- **Frontend:** React 19 + TypeScript + Vite + TailwindCSS + Fabric.js + Three.js
- **Backend:** Django 6.0 + DRF + Firebase Auth + PayMongo
- **Database:** SQLite (needs upgrade to PostgreSQL for production)
- **Storage:** Local Django media + optional Cloudinary + Firebase Storage

### Production Deployment Stack

| Service | Provider | Plan | Cost | Purpose |
|---------|----------|------|------|---------|
| **Frontend** | Vercel | Hobby | $0 | React SPA hosting with global CDN |
| **Backend** | Render | Free → Starter | $0 → $7 | Django API hosting |
| **Database** | Supabase | Free → Pro | $0 → $25 | PostgreSQL database |
| **Images** | Cloudinary | Free → Growth | $0 → $89 | All image storage (products + user designs) |
| **CDN** | Cloudflare | Free | $0 | Global CDN + DDoS protection |
| **Auth** | Firebase | Free Spark | $0 | User authentication |

---

## Cost Breakdown

### Phase 1: Starting ($0/month)
- All services on free tiers
- Suitable for 0-100 daily visitors
- No upfront costs

### Phase 2: Growth ($7/month)
- Upgrade Render to Starter plan
- Eliminates cold starts, always-on backend
- Suitable for 100-1,000 daily visitors

### Phase 3: Scaling ($32/month)
- Upgrade Supabase to Pro plan
- 8GB database storage, more connections
- Suitable for 1,000-10,000 daily visitors

### Phase 4: High Traffic ($50-120/month)
- Upgrade Cloudinary or migrate to S3
- Upgrade Vercel if needed
- Suitable for 10,000+ daily visitors

---

## Service Details

### Vercel (Frontend)
**Why Vercel:**
- Best-in-class React hosting
- Automatic SSL and global CDN
- Git-push deployment
- Excellent performance

**Free Tier Limits:**
- 100GB bandwidth/month
- Unlimited deployments
- 6,000 build minutes/month

**Upgrade Path:**
- Pro plan ($20/month) when hitting bandwidth limits
- Unlimited bandwidth, faster builds, analytics

---

### Render (Backend)
**Why Render:**
- Simple Django deployment from GitHub
- Automatic SSL
- Easy scaling

**Free Tier:**
- Spins down after 15min inactivity
- Cold start ~30 seconds
- Good for low traffic

**Starter Plan ($7/month):**
- Always running, no cold starts
- Better performance
- Upgrade when traffic is consistent

**Alternative:** DigitalOcean droplet ($4-8/month) for more control

---

### Supabase (Database)
**Why Supabase:**
- PostgreSQL (production-ready)
- Built-in authentication (can supplement Firebase)
- Real-time subscriptions
- Easy dashboard

**Free Tier:**
- 500MB database storage
- 2GB bandwidth
- 2 concurrent connections
- Sufficient for starting

**Pro Plan ($25/month):**
- 8GB storage
- 50GB bandwidth
- Unlimited connections
- Priority support

**Why PostgreSQL over SQLite:**
- Production-ready for concurrent writes
- JSONB fields for flexible design data
- Full-text search for products
- Better performance under load

---

### Cloudinary (Images)
**Why Cloudinary:**
- 25GB free storage (5x more than Firebase)
- Auto-optimization and transformations
- Built-in CDN
- Already configured in .env

**Free Tier:**
- **25GB storage (total, cumulative)** - This is your hard limit for total images stored
- **25GB bandwidth/month (resets monthly)** - This is for image delivery/viewing
- With high-res originals (5-10MB each): **2,500-5,000 total designs** (storage limited)

**Important: Storage vs Bandwidth:**
- **Storage limit (25GB):** Cumulative total of all images stored. Does NOT reset. When full, must delete images or upgrade.
- **Bandwidth limit (25GB/month):** Data transfer for image delivery. Resets every month. With Cloudflare caching, this is rarely the bottleneck.

**Growth Plan ($89/month):**
- Unlimited transformations
- More storage and bandwidth
- Upgrade when hitting 25GB

**⚠️ CRITICAL: Production Download Requirement**

**Graphic designers/admins need to download high-resolution images for engraving/production. This requires a dual storage strategy:**

**Storage Strategy:**
1. **Web-optimized previews** (Cloudinary)
   - Compressed images for customer viewing
   - Multiple sizes (thumbnail, small, medium)
   - Format: WebP/JPEG, 70-80% quality
   - Size: 200KB-1MB per image

2. **Print-ready originals** (Separate storage)
   - High-resolution uploads for production
   - No compression
   - Format: PNG/JPEG, 100% quality
   - Size: 5-10MB per image
   - **Downloadable by staff only**

**Recommended Dual Storage Setup:**

| Image Type | Storage | Format | Size | Purpose | Access |
|------------|---------|--------|------|---------|--------|
| **Web Preview** | Cloudinary | WebP | 200KB-1MB | Customer viewing | Public |
| **Print Original** | AWS S3 or Cloudinary | PNG/JPEG | 5-10MB | Production download | Staff only |

**Option A: Cloudinary for Both (Simpler)**
- Store both previews and originals in Cloudinary
- Use different folders/transformations
- **Pros:** Single service, already configured
- **Cons:** 25GB limit fills faster with high-res originals
- **Capacity:** ~2,500-5,000 user designs (with originals)

**Option B: Cloudinary + AWS S3 (Recommended for Scale)**
- Cloudinary: Web previews only (25GB free)
- AWS S3: Print-ready originals ($0.023/GB)
- **Pros:** Unlimited high-res storage, cheaper at scale
- **Cons:** More complex setup
- **Capacity:** Unlimited originals, 25GB previews

**Cost Comparison (with high-res originals):**

| Storage | Free Tier | Paid Tier | When to Upgrade |
|---------|-----------|-----------|-----------------|
| **Cloudinary only** | 2,500-5,000 designs | $89/month | Hit 25GB |
| **Cloudinary + S3** | 25GB previews + unlimited originals | S3: ~$5-10/month | Scale needs |

**Recommendation:**
- **Start with Cloudinary only** (simpler)
- Upgrade to Cloudinary + S3 when you hit 2,500+ designs
- At that point, revenue justifies the added complexity

---

### Cloudflare (CDN)
**Why Cloudflare:**
- Unlimited bandwidth (free)
- Global CDN with 200+ locations
- DDoS protection
- Automatic SSL
- Caching for static assets

**Free Tier:**
- Unlimited bandwidth
- DDoS protection
- SSL/TLS encryption
- Caching rules

**Setup:**
- Add domain to Cloudflare
- Change nameservers
- Configure caching rules
- 10-minute setup

---

### Firebase (Authentication)
**Why Firebase:**
- Already integrated in your system
- Excellent auth features
- Free tier sufficient

**Free Spark Plan:**
- Unlimited authentication
- Email/password, Google, social login
- Enough for your use case

**Note:** No longer using Firebase Storage for images - using Cloudinary instead

---

## Architecture Diagram

```
User → Cloudflare CDN → Vercel (React Frontend)
                     ↓
              Render (Django Backend)
                     ↓
              Supabase (PostgreSQL)
                     ↓
         Cloudinary (All Images)
```

**Flow:**
1. User visits site → Cloudflare serves cached static assets
2. React app loads from Vercel CDN
3. API requests go to Render Django backend
4. Django queries Supabase database
5. Images served from Cloudinary CDN

---

## Upgrade Path Strategy

### When to Upgrade Each Service

**Render Free → Starter ($7):**
- Trigger: Consistent daily traffic
- Sign: Cold starts become annoying
- Effort: Change plan in dashboard (5 minutes)

**Supabase Free → Pro ($25):**
- Trigger: Hit 500MB database storage
- Sign: Database performance issues
- Effort: Change plan in dashboard (2 minutes)

**Cloudinary Free → Growth ($89):**
- Trigger: Hit 25GB storage
- Sign: Thousands of products/designs
- Effort: Change plan OR migrate to S3

**Vercel Hobby → Pro ($20):**
- Trigger: Hit 100GB bandwidth
- Sign: High traffic, need edge functions
- Effort: Change plan in dashboard (2 minutes)

---

## Migration Steps

### Phase 1: Initial Setup ($0/month)

**1. Frontend Deployment (Vercel)**
```bash
# Connect GitHub repo to Vercel
# Configure build settings:
# - Framework: Vite
# - Build command: npm run build
# - Output directory: dist
# Set environment variables in Vercel dashboard
```

**2. Backend Deployment (Render)**
```bash
# Connect GitHub repo to Render
# Configure build settings:
# - Build command: pip install -r requirements.txt
# - Start command: gunicorn ecommerce.wsgi:application
# Set environment variables in Render dashboard
# Add PostgreSQL addon (Supabase connection string)
```

**3. Database Setup (Supabase)**
```bash
# Create Supabase project
# Get connection string
# Update Django settings:
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': env('DB_NAME'),
        'USER': env('DB_USER'),
        'PASSWORD': env('DB_PASSWORD'),
        'HOST': env('DB_HOST'),
        'PORT': env('DB_PORT'),
    }
}
# Run migrations
```

**4. Cloudinary Configuration**
```bash
# Already configured in .env
# Ensure CLOUDINARY_URL is set in production
# Test image uploads
```

**5. Cloudflare Setup**
```bash
# Add domain to Cloudflare
# Change nameservers at domain registrar
# Configure page rules for caching
# Enable auto SSL
```

---

### Phase 2: Database Migration (SQLite → PostgreSQL)

**1. Export SQLite Data**
```bash
python manage.py dumpdata > backup.json
```

**2. Update Django Settings**
```python
# In settings.py
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': config('DB_NAME'),
        'USER': config('DB_USER'),
        'PASSWORD': config('DB_PASSWORD'),
        'HOST': config('DB_HOST'),
        'PORT': config('DB_PORT'),
    }
}
```

**3. Run Migrations on PostgreSQL**
```bash
python manage.py migrate
```

**4. Import Data (if needed)**
```bash
python manage.py loaddata backup.json
```

---

## Environment Variables

### Production .env Variables

```bash
# Django Settings
DEBUG=False
SECRET_KEY=your-production-secret-key
ALLOWED_HOSTS=yourdomain.com,www.yourdomain.com

# Database (Supabase)
DB_NAME=postgres
DB_USER=your-db-user
DB_PASSWORD=your-db-password
DB_HOST=your-db-host.supabase.co
DB_PORT=5432

# CORS
CORS_ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
CSRF_TRUSTED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com

# Email
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=your-email@gmail.com
EMAIL_HOST_PASSWORD=your-app-password
DEFAULT_FROM_EMAIL=your-email@gmail.com

# Public URLs
EMAIL_ACTION_BASE_URL=https://api.yourdomain.com
FRONTEND_BASE_URL=https://yourdomain.com

# Firebase
FIREBASE_PROJECT_ID=kst-merchandising-ecom-app
FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account",...}

# Cloudinary
CLOUDINARY_URL=cloudinary://api_key:api_secret@cloud_name

# PayMongo
PAYMONGO_SECRET_KEY=sk_live_your_secret_key
PAYMONGO_PUBLIC_KEY=pk_live_your_public_key
PAYMONGO_WEBHOOK_SECRET=whsk_live_your_webhook_secret
```

### Frontend Environment Variables

```bash
VITE_API_BASE_URL=https://api.yourdomain.com/api
VITE_FIREBASE_API_KEY=your-firebase-api-key
VITE_FIREBASE_AUTH_DOMAIN=kst-merchandising-ecom-app.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=kst-merchandising-ecom-app
VITE_FIREBASE_STORAGE_BUCKET=kst-merchandising-ecom-app.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456
```

---

## Security Considerations

### ⚠️ CRITICAL: Current Security Status

**The current codebase is NOT production-ready due to critical security vulnerabilities:**

1. **Hardcoded SECRET_KEY** - Exposed in settings.py
2. **DEBUG = True** - Exposes sensitive information
3. **AllowAny permissions** - No authentication required for API
4. **Hardcoded CORS origins** - Only localhost configured
5. **Missing security headers** - No HTTPS enforcement, no secure cookies

**These MUST be fixed before production deployment.**

---

### Production Security Checklist

#### Critical (Must Fix Before Deploy)
- [ ] Set DEBUG=False in production
- [ ] Move SECRET_KEY to environment variable
- [ ] Change DEFAULT_PERMISSION_CLASSES from AllowAny to IsAuthenticated
- [ ] Configure CORS_ALLOWED_ORIGINS from environment variable
- [ ] Add production security headers (SSL, HSTS, secure cookies)
- [ ] Configure ALLOWED_HOSTS from environment variable
- [ ] Enable rate limiting on API endpoints
- [ ] Add file upload validation (type, size limits)
- [ ] Verify PayMongo webhook signature verification
- [ ] Add API authentication for admin endpoints

#### Important (Should Fix Soon)
- [ ] Implement role-based access control (RBAC)
- [ ] Add request logging and monitoring
- [ ] Set up intrusion detection (Sentry)
- [ ] Configure database row-level security
- [ ] Add content security policy (CSP) headers
- [ ] Implement API key rotation policy
- [ ] Add input validation and sanitization
- [ ] Configure database connection encryption

#### Recommended (Best Practices)
- [ ] Regular security audits
- [ ] Dependency vulnerability scanning
- [ ] Automated security testing in CI/CD
- [ ] GDPR/privacy policy compliance
- [ ] Data retention policies
- [ ] User data export/deletion tools
- [ ] Two-factor authentication for admin
- [ ] IP whitelisting for admin access

---

### Django Security Settings

**Create `settings_production.py` for production-specific security:**

```python
# In settings_production.py
import os
from decouple import config

# Security
DEBUG = False
SECRET_KEY = config('SECRET_KEY')  # From environment variable
ALLOWED_HOSTS = config('ALLOWED_HOSTS', cast=Csv())

# SSL/HTTPS
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 31536000  # 1 year
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True

# Security headers
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_BROWSER_XSS_FILTER = True
X_FRAME_OPTIONS = 'DENY'

# CORS
CORS_ALLOWED_ORIGINS = config('CORS_ALLOWED_ORIGINS', cast=Csv())
CSRF_TRUSTED_ORIGINS = config('CSRF_TRUSTED_ORIGINS', cast=Csv())

# REST Framework Security
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'ecommerce.middleware.FirebaseAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',  # Changed from AllowAny
    ],
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle'
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon': '100/day',
        'user': '1000/day'
    },
    'DEFAULT_PAGINATION_CLASS': 'ecommerce.pagination.StandardPagination',
    'PAGE_SIZE': 12,
}
```

**Update `settings.py` to use environment variables:**

```python
# In settings.py
SECRET_KEY = config('SECRET_KEY', default='django-insecure-dev-key-only')
DEBUG = config('DEBUG', default=True, cast=bool)
ALLOWED_HOSTS = config('ALLOWED_HOSTS', default='localhost,127.0.0.1', cast=Csv())

# CORS
CORS_ALLOWED_ORIGINS = config('CORS_ALLOWED_ORIGINS', default='http://localhost:5173', cast=Csv())
CSRF_TRUSTED_ORIGINS = config('CSRF_TRUSTED_ORIGINS', default='http://localhost:5173', cast=Csv())
```

---

### File Upload Security

**Add file upload validation in Django settings:**

```python
# File upload settings
FILE_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024  # 10MB
DATA_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024  # 10MB
DATA_UPLOAD_MAX_NUMBER_FIELDS = 1000

# Allowed file types
ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp']
MAX_IMAGE_SIZE = 5 * 1024 * 1024  # 5MB
```

**Add validation in upload views:**

```python
import os
from django.core.exceptions import ValidationError

def validate_image_extension(value):
    ext = os.path.splitext(value.name)[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise ValidationError('Only JPG, PNG, and WebP images are allowed.')

def validate_image_size(value):
    if value.size > MAX_IMAGE_SIZE:
        raise ValidationError('Image size must be less than 5MB.')
```

---

### API Rate Limiting

**Install django-ratelimit:**

```bash
pip install django-ratelimit
```

**Add to settings.py:**

```python
INSTALLED_APPS = [
    # ...
    'django_ratelimit',
]

MIDDLEWARE = [
    # ...
    'django_ratelimit.middleware.RatelimitMiddleware',
]
```

**Apply to views:**

```python
from django_ratelimit.decorators import ratelimit

@ratelimit(key='ip', rate='100/h', block=True)
def upload_design(request):
    # Your view logic
    pass
```

---

### PayMongo Webhook Security

**Verify webhook signatures:**

```python
import hmac
import hashlib

def verify_webhook_signature(payload, signature, secret):
    expected_signature = hmac.new(
        secret.encode('utf-8'),
        payload,
        hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected_signature, signature)
```

---

### Environment Variables Security

**Never commit .env files to git:**

```bash
# Add to .gitignore
.env
.env.local
.env.production
firebase-service-account.json
```

**Use secrets management in production:**
- Render: Environment variables in dashboard
- Vercel: Environment variables in project settings
- Supabase: Project settings API keys

---

### Security Monitoring

**Free security tools:**
- **Sentry:** Error tracking and security alerts (free tier)
- **Dependabot:** Automated dependency updates (GitHub)
- **Snyk:** Vulnerability scanning (free tier)
- **UptimeRobot:** Uptime monitoring (free)
- **LogRocket:** Session replay for security incidents (free tier)

---

### Common Attack Vectors and Mitigations

| Attack | Risk | Mitigation |
|--------|------|------------|
| **SQL Injection** | High | Django ORM prevents this |
| **XSS** | Medium | Django template escaping |
| **CSRF** | Medium | Django CSRF tokens + secure cookies |
| **Session Hijacking** | High | Secure SECRET_KEY + HTTPS |
| **DDoS** | Medium | Cloudflare protection |
| **Brute Force** | Medium | Rate limiting |
| **File Upload** | High | File type + size validation |
| **API Abuse** | High | Authentication + rate limiting |
| **Data Breach** | High | Encryption + access control |

---

### Security Testing Checklist

Before production deployment:

- [ ] Run `python manage.py check --deploy` (Django deployment check)
- [ ] Test with DEBUG=False
- [ ] Verify all endpoints require authentication
- [ ] Test file upload validation
- [ ] Verify rate limiting works
- [ ] Test webhook signature verification
- [ ] Run dependency vulnerability scan
- [ ] Test SSL certificate
- [ ] Verify security headers are present
- [ ] Test CORS configuration
- [ ] Perform penetration testing (optional but recommended)

---

## Backup Strategy

### Database Backups (Supabase)
- Automatic daily backups (included in free tier)
- Point-in-time recovery (Pro plan)
- Manual backup before major changes

### Image Backups (Cloudinary)
- Cloudinary has built-in redundancy
- Optional: Sync to AWS S3 as backup
- Export design metadata regularly

### Code Backups
- Git repository (GitHub/GitLab)
- Environment variables stored securely
- Deployment configuration in version control

---

## Monitoring and Logging

### Free Monitoring Tools
- **UptimeRobot:** Monitor uptime (free)
- **Sentry:** Error tracking (free tier)
- **Vercel Analytics:** Performance metrics (free)
- **Render Logs:** Application logs (free)
- **Supabase Dashboard:** Database metrics (free)

### Key Metrics to Monitor
- Server uptime
- Response times
- Error rates
- Database query performance
- Image loading times
- Traffic patterns

---

## Performance Optimization

### Database Optimization
- Use database indexes for frequently queried fields
- Optimize N+1 queries with select_related/prefetch_related
- Use connection pooling (PgBouncer)
- Enable query caching

### Image Optimization
- Compress images before upload
- Use Cloudinary transformations for thumbnails
- Lazy load images in frontend
- Use WebP format when possible

### Caching Strategy
- Redis cache for frequently accessed data
- Cloudflare CDN for static assets
- Cloudinary CDN for images
- Browser caching headers

---

## Disaster Recovery

### If Cloudinary Goes Down
- Fallback: Serve images from backup S3 bucket
- Mitigation: Display placeholder images
- Recovery: Cloudinary has 99.9% uptime SLA

### If Supabase Goes Down
- Fallback: Read-only mode with cached data
- Mitigation: Supabase has automatic failover
- Recovery: Point-in-time recovery available

### If Render Goes Down
- Fallback: Automatic redeployment
- Mitigation: Render has health checks
- Recovery: Usually resolves within minutes

---

## Cost Optimization Tips

### Stay on Free Tiers Longer
- Optimize images to reduce storage
- Use database indexes to reduce query time
- Implement caching to reduce load
- Clean up unused data regularly

### When to Upgrade
- Only upgrade when hitting limits
- Monitor usage before upgrading
- Compare alternatives before upgrading
- Consider S3 instead of Cloudinary Growth plan

### Cost-Saving Alternatives
- AWS S3 + CloudFront instead of Cloudinary Growth
- DigitalOcean PostgreSQL instead of Supabase Pro
- Self-hosted Redis instead of managed

---

## Summary

### Recommended Starting Stack ($0/month)
- Vercel (Frontend)
- Render Free (Backend)
- Supabase Free (Database)
- Cloudinary Free (Images)
- Cloudflare Free (CDN)
- Firebase Free (Auth)

### Upgrade Path
1. **$7/month** - Render Starter (consistent traffic)
2. **$32/month** - Supabase Pro (database growth)
3. **$50-120/month** - Image storage upgrade (scale)

### Key Benefits
- ✅ Zero initial cost
- ✅ Production-ready architecture
- ✅ Easy upgrade path
- ✅ Managed services (low maintenance)
- ✅ Built for scalability
- ✅ Suitable for your customization platform

### Next Steps
1. Set up accounts for all services
2. Configure environment variables
3. Deploy frontend to Vercel
4. Deploy backend to Render
5. Migrate database to Supabase
6. Configure Cloudinary for all images
7. Set up Cloudflare CDN
8. Test end-to-end functionality
9. Configure monitoring
10. Set up backups

---

## Contact and Support

For deployment issues:
- Vercel: https://vercel.com/support
- Render: https://render.com/support
- Supabase: https://supabase.com/support
- Cloudinary: https://cloudinary.com/support
- Cloudflare: https://cloudflare.com/support

---

*Last updated: May 2026*
