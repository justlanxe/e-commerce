# KST Merchandising — E-Commerce Platform

Full-stack e-commerce platform for customizable / personalized merchandise (chopping boards,
cheese boards, drinkware, knife handles, mug lids, apparel). Customers browse a catalog,
personalize products in a canvas-based design editor with live 3D preview, and check out
through PayMongo. Staff run the whole business — catalog, warehouses, orders, promotions,
storefront theming — from a built-in admin panel.

- **`server/`** — Django REST Framework API (Python)
- **`client/`** — React 19 + TypeScript + Vite SPA
- **`seed_data/`** — JSON image-URL mappings used by the catalog seed commands

> **New here? Read [Quick Start](#quick-start) top to bottom.** It is the shortest path from a
> fresh clone to a working local environment. Then skim
> [Known Issues](#known-issues--gotchas) — a few of them will bite you otherwise.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [Third-Party Services](#third-party-services)
- [Seeding Data](#seeding-data)
- [Admin Access](#admin-access)
- [Everyday Commands](#everyday-commands)
- [Repository Layout](#repository-layout)
- [Known Issues & Gotchas](#known-issues--gotchas)
- [Troubleshooting](#troubleshooting)
- [Further Documentation](#further-documentation)

---

## Tech Stack

### Backend (`server/`)

| Concern | Choice | Version in the working venv |
| --- | --- | --- |
| Framework | Django | **6.0** |
| API layer | Django REST Framework | 3.16.1 |
| Database (local) | SQLite | file `server/db.sqlite3` |
| Authentication | Firebase Admin SDK (ID-token verification) | firebase-admin 6.5.0 |
| CORS | django-cors-headers | 4.9.0 |
| Config | python-decouple (`.env`) | 3.8 |
| Images | Pillow + Cloudinary SDK | 12.1.0 / 1.44.0 |
| Payments | PayMongo Checkout Sessions (via `urllib`, no SDK) | — |
| Email | Django SMTP backend (Gmail app password) | — |

> ⚠️ `server/requirements.txt` currently pins `Django>=4.2,<5.0`, but the project is written
> for and running on **Django 6.0**. See [Known Issues](#known-issues--gotchas) — install
> Django 6.0 explicitly.

### Frontend (`client/`)

| Concern | Choice |
| --- | --- |
| UI | React 19 + TypeScript 5.9 |
| Build | Vite 7 |
| Styling | Tailwind CSS 3.4 (+ `clsx` / `tailwind-merge` / `class-variance-authority`) |
| Routing | react-router-dom 7 |
| Server state | @tanstack/react-query 5 |
| Client state | React Context (no Redux/Zustand) |
| HTTP | Axios 1.13 (one shared instance in `services/api.ts`) |
| Auth | Firebase JS SDK 12 |
| 3D preview | three.js + @react-three/fiber + @react-three/drei |
| Charts | Recharts 3 |
| Maps | Leaflet + react-leaflet (address pin picker) |
| Icons | lucide-react |
| Toasts | `sileo` |
| Animation | GSAP |

There is **no frontend test runner** configured. Verification is by running the dev server.

---

## Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Python | **3.12 or 3.13** | 3.13.7 is what the checked-in venv uses. Django 6.0 requires 3.12+. |
| Node.js | **20.19+ or 22.12+** | Vite 7 requirement. 22.20.0 is known-good here. |
| npm | 10+ | ships with Node 22 |
| Git | any recent | — |

You will also need access to (see [Third-Party Services](#third-party-services)):

- A **Firebase** project (web app config + service-account JSON) — **required**, the app cannot log anyone in without it.
- A **Gmail** account with an App Password — optional, for transactional email.
- A **PayMongo** test account — optional, checkout falls back to "pay later" without it.
- A **Cloudinary** account — optional, image uploads fall back to local `server/media/`.

---

## Quick Start

### 1. Clone and enter the repo

```bash
git clone <repo-url>
cd e-commerce
```

### 2. Backend

```bash
cd server
python -m venv venv
```

Activate the virtual environment:

```powershell
# Windows PowerShell
.\venv\Scripts\Activate.ps1
```

```bash
# macOS / Linux / Git Bash
source venv/bin/activate
```

Install dependencies. **Install Django 6.0 explicitly** — `requirements.txt` has a stale pin:

```bash
pip install -r requirements.txt
pip install "Django==6.0"
```

Create your `.env` from the template and fill it in
(see [Environment Variables](#environment-variables)):

```bash
cp .env.example .env       # PowerShell: Copy-Item .env.example .env
```

Drop your Firebase service-account JSON at `server/firebase-service-account.json`
(the path `FIREBASE_SERVICE_ACCOUNT_PATH` points at). It is gitignored.

Apply migrations and start the server:

```bash
python manage.py migrate
python manage.py runserver
```

The API is now at **http://localhost:8000**. Sanity-check it:

```bash
curl http://localhost:8000/api/health/
```

### 3. Frontend

In a second terminal:

```bash
cd client
npm install
cp .env.example .env       # PowerShell: Copy-Item .env.example .env
```

Fill in the `VITE_FIREBASE_*` values from your Firebase web-app config, then:

```bash
npm run dev
```

The app is now at **http://localhost:5173**.

> The dev server uses `strictPort: true` — if 5173 is taken, Vite **fails** rather than
> picking another port. Free the port or change it in `client/vite.config.ts` (and add the
> new origin to `CORS_ALLOWED_ORIGINS` in `server/ecommerce/settings.py`).

### 4. Seed a catalog

A fresh database has no products. See [Seeding Data](#seeding-data):

```bash
cd server
python manage.py seed_catalog_data                    # default categories
python manage.py seed_product_images --from-json --categories   # images from seed_data/
python manage.py sync_warehouse_inventory             # give every product a warehouse row
```

### 5. Grant yourself admin

Set `ADMIN_EMAIL` in `server/.env` to the Google account you will sign in with, restart the
Django server, then sign in at **http://localhost:5173/admin/login**. See
[Admin Access](#admin-access).

---

## Environment Variables

### `server/.env`

These are the variables the backend **actually reads**. Anything not in this table is inert
even if `.env.example` mentions it.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `ALLOWED_HOSTS` | no | long built-in list of localhost + LAN IPs | Django `ALLOWED_HOSTS`, comma-separated |
| `ADMIN_EMAIL` | **yes (for admin panel)** | `''` | Google email auto-granted `is_staff` + `is_superuser` on profile sync |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | one of these two | — | Path to service-account JSON, relative to `server/` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | one of these two | — | Raw service-account JSON string (preferred for hosting) |
| `FIREBASE_PROJECT_ID` | recommended | `$GOOGLE_CLOUD_PROJECT` | Firebase project id |
| `EMAIL_HOST` | no | `smtp.gmail.com` | SMTP host |
| `EMAIL_PORT` | no | `587` | SMTP port |
| `EMAIL_USE_TLS` | no | `True` | SMTP TLS |
| `EMAIL_HOST_USER` | no | `''` | SMTP username (your Gmail address) |
| `EMAIL_HOST_PASSWORD` | no | `''` | Gmail **App Password**, not your account password |
| `DEFAULT_FROM_EMAIL` | no | `EMAIL_HOST_USER` | `From:` on outbound mail |
| `EMAIL_ACTION_BASE_URL` | no | `''` | Public **backend** URL baked into email links (e.g. email-change confirmation) |
| `FRONTEND_BASE_URL` | no | `http://localhost:5173` | Public **frontend** URL for post-email redirects and PayMongo success/cancel URLs |
| `PAYMONGO_SECRET_KEY` | no | `''` | Enables PayMongo checkout. Blank ⇒ orders are created unpaid with no `checkout_url`. |
| `PAYMONGO_PUBLIC_KEY` | no | `''` | Currently read into settings but not used by any view |
| `PAYMONGO_WEBHOOK_SECRET` | no | `''` | Blank ⇒ webhook signature verification is **skipped** (dev convenience) |
| `CLOUDINARY_URL` | no | `''` | `cloudinary://key:secret@cloud`. Alternative to the three vars below. |
| `CLOUDINARY_CLOUD_NAME` | no | `''` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | no | `''` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | no | `''` | Cloudinary API secret |

**Variables that look configurable but are NOT read from `.env`:**

| Variable | Reality |
| --- | --- |
| `DEBUG` | Hardcoded `True` in `ecommerce/settings.py` |
| `SECRET_KEY` | Hardcoded dev key in `ecommerce/settings.py` |
| `DATABASE_URL` | Ignored — the database is a hardcoded SQLite path |
| `CORS_ALLOWED_ORIGINS` | Hardcoded Python list in `settings.py` |
| `CSRF_TRUSTED_ORIGINS` | Not configured at all |
| `SECURE_SSL_REDIRECT`, `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`, `SECURE_HSTS_*` | Not configured at all |

To add a new dev machine on the LAN you must edit **`server/ecommerce/settings.py`**, appending
to both `ALLOWED_HOSTS`' default and `CORS_ALLOWED_ORIGINS`. Extend the existing lists —
other developers rely on the entries already there.

### `client/.env`

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | **yes** | `http://localhost:8000/api` | API root. **Note the `/api` suffix.** |
| `VITE_FIREBASE_API_KEY` | **yes** | — | Firebase web config |
| `VITE_FIREBASE_AUTH_DOMAIN` | **yes** | — | Firebase web config |
| `VITE_FIREBASE_PROJECT_ID` | **yes** | — | Firebase web config |
| `VITE_FIREBASE_STORAGE_BUCKET` | **yes** | — | Firebase web config |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | **yes** | — | Firebase web config |
| `VITE_FIREBASE_APP_ID` | **yes** | — | Firebase web config |
| `VITE_FIREBASE_MEASUREMENT_ID` | no | — | Firebase Analytics |
| `VITE_API_TIMEOUT_MS` | no | `30000` | Axios timeout for normal requests |
| `VITE_UPLOAD_TIMEOUT_MS` | no | `90000` | Extended timeout for upload endpoints |
| `VITE_API_MAX_RETRIES` | no | `1` | Retries for idempotent GETs on 502/503/504 |

The six required `VITE_FIREBASE_*` keys are validated at module load — if any is missing the
app **throws on startup** with a clear message. If the API key is still a `your-...`
placeholder, Firebase initialization is skipped and auth is silently disabled (console warning).

> `VITE_API_URL` appears in older docs. It is **not** used anywhere in the codebase — only
> `VITE_API_BASE_URL` is.

---

## Third-Party Services

### Firebase Auth (required)

Handles all customer and staff identity. The client obtains a Firebase ID token; the backend
verifies it on every `/api/*` request via `ecommerce/middleware.FirebaseAuthentication` and
maps it to a Django `User` through `users.UserProfile.firebase_uid`.

Supported sign-in methods (enable the ones you want in the Firebase console):
email/password, Google, Facebook, phone OTP.

1. Create a project at <https://console.firebase.google.com>.
2. Add a **Web app** → copy the config into `client/.env` as `VITE_FIREBASE_*`.
3. **Authentication → Sign-in method** → enable Email/Password and Google (at minimum).
4. **Authentication → Settings → Authorized domains** → add `localhost`.
5. **Project settings → Service accounts → Generate new private key** → save the JSON as
   `server/firebase-service-account.json`.

### PayMongo (optional)

Checkout Session flow (`server/orders/paymongo.py`). Supported methods: `card`, `gcash`,
`grab_pay`, `paymaya`, `dob` (BPI), `dob_ubp` (UnionBank). All amounts in PHP centavos.

1. Sign up at <https://dashboard.paymongo.com/signup>, use **test** keys (`sk_test_…`).
2. Put `PAYMONGO_SECRET_KEY` in `server/.env`.
3. For webhooks, expose `POST /api/payments/webhook/` publicly (e.g. via a tunnel) and
   register it in the PayMongo dashboard, then set `PAYMONGO_WEBHOOK_SECRET`.

Without `PAYMONGO_SECRET_KEY`, order creation still succeeds — the response simply carries no
`checkout_url` and the order stays unpaid. Customers can retry later via
`POST /api/orders/{id}/pay-now/`. **Without `PAYMONGO_WEBHOOK_SECRET`, webhook signature
verification is skipped and any POST to the webhook endpoint is trusted** — fine locally,
never acceptable in production.

### Cloudinary (optional)

Target for admin image/asset uploads and the `--upload` seed flag. If unconfigured, uploads
fall back to local disk under `server/media/` (served by Django only while `DEBUG=True`).

### Gmail SMTP (optional)

Used for welcome mail, email-change confirmation, password-reset links and staff
notifications. Requires 2FA on the Google account plus an
[App Password](https://myaccount.google.com/apppasswords). `server/test_email.py` is a
standalone script for verifying the config.

---

## Seeding Data

All commands are run from `server/` with the venv active, and are **idempotent** — safe to
re-run.

### `seed_catalog_data`

Creates/updates the default customer-facing categories (Chopping Boards, Cheese Boards and
Tools, Bottle Openers and Corkscrews, Whiskey Gift Sets, Drinkware, …).

```bash
python manage.py seed_catalog_data
python manage.py seed_catalog_data --dry-run     # preview only
```

### `seed_product_images`

Populates product (and optionally category) images.

```bash
# From the pre-recorded URL mapping in seed_data/ — no local files needed. Best first run.
python manage.py seed_product_images --from-json --categories

# From local files in server/media/seed-products/
python manage.py seed_product_images --categories

# Upload local files to Cloudinary and record the URLs back into seed_data/
python manage.py seed_product_images --upload --categories

# Overwrite images that are already set
python manage.py seed_product_images --from-json --categories --force
```

| Flag | Effect |
| --- | --- |
| `--from-json` | Use URLs from `seed_data/*.json` instead of local files |
| `--categories` | Also seed category images (default: products only) |
| `--upload` | Upload to Cloudinary with stable public IDs, then persist the URLs to `seed_data/` |
| `--force` | Replace existing images rather than skipping them |

### `sync_warehouse_inventory`

Ensures every active product has a `WarehouseInventory` row in the primary warehouse. Run
after seeding, otherwise admin inventory screens look empty.

```bash
python manage.py sync_warehouse_inventory
python manage.py sync_warehouse_inventory --warehouse-id 2 --dry-run
```

### `sync_kst_product_images`

Copies product images out of the workspace `KST Products/` folder tree into `server/media/`
and attaches them. Only useful if you have that asset folder locally.

---

## Admin Access

Admin authorization is **email-based**, not a Django permission group. Whichever account's
synced email matches `ADMIN_EMAIL` is granted `is_staff` + `is_superuser`. The check re-runs
on every profile sync, so changing `ADMIN_EMAIL` retroactively promotes a different account
the next time they load their profile.

```bash
# 1. server/.env
ADMIN_EMAIL=your-admin@gmail.com

# 2. restart Django, then sign in with that Google account at:
#    http://localhost:5173/admin/login
```

Additional staff can be created from **Admin → Users → Staffs**, or from the CLI:

```bash
python manage.py set_admin someone@example.com
python manage.py unset_admin someone@example.com
```

There are five staff roles — `super-admin`, `admin`, `warehouse-manager`, `warehouse-staff`,
`graphic-designer` — mapped onto `is_superuser` / `is_staff` / Django groups
(`server/ecommerce/roles.py`). **Role-based section visibility is enforced in the client
only**; most backend endpoints check `IsAdminUser` (i.e. `is_staff`) and nothing finer. See
[`ADMIN_SETUP.md`](ADMIN_SETUP.md) for the full role matrix.

Django's own admin remains available at <http://localhost:8000/admin/> for a user with a
usable password (`python manage.py createsuperuser`).

---

## Everyday Commands

### Backend (`server/`, venv active)

```bash
python manage.py runserver                # http://localhost:8000
python manage.py runserver 0.0.0.0:8000   # reachable from phones on the same Wi-Fi
python manage.py makemigrations
python manage.py migrate
python manage.py shell
python manage.py createsuperuser

python manage.py test                     # all apps (~2.5 min, 238 tests, all passing)
python manage.py test orders              # one app
python manage.py test ecommerce.tests.AdminSalesAnalyticsApiTests            # one case
python manage.py test ecommerce.tests.AdminSalesAnalyticsApiTests.test_x     # one test
```

If migrations diverge after merging branches:

```bash
python manage.py makemigrations --merge --noinput
python manage.py migrate
```

### Frontend (`client/`)

```bash
npm run dev        # http://localhost:5173
npm run build      # tsc -b && vite build
npm run lint
npm run preview    # serve the production build
```

---

## Repository Layout

```
e-commerce/
├── README.md                     # this file — setup & onboarding
├── PROJECT_DOCUMENTATION.md      # architecture, data model, API reference
├── ADMIN_SETUP.md                # admin/staff roles and access
├── seed_data/                    # image-URL mappings for the seed commands
│   ├── category_images.json
│   └── product_images.json
│
├── server/                       # Django REST Framework API
│   ├── ecommerce/                # project config + cross-cutting code
│   │   ├── settings.py           # ⚠ DEBUG/SECRET_KEY/CORS hardcoded here
│   │   ├── urls.py               # single DRF DefaultRouter + explicit paths
│   │   ├── views.py              # auth sync, profile, admin users/stats/analytics
│   │   ├── serializers.py        # category/product/address serializers
│   │   ├── middleware.py         # FirebaseAuthentication + FirebaseAuthMiddleware
│   │   ├── firebase.py           # Firebase Admin SDK init + token verification
│   │   ├── roles.py              # staff role ↔ Django group mapping
│   │   ├── emails.py             # transactional email templates
│   │   └── pagination.py         # StandardPagination (page size 12)
│   ├── products/                 # catalog, variants, wishlist, warehouses, promotions
│   ├── orders/                   # cart, checkout, orders, coupons, activity, notifications, PayMongo
│   ├── reviews/                  # reviews, likes, moderation, testimonials
│   ├── users/                    # UserProfile, UserAddress, PasswordResetRequest
│   ├── designs/                  # SavedDesign, DesignTemplate, SystemFont, DesignElement
│   ├── media/                    # local upload target (gitignored)
│   ├── manage.py
│   └── requirements.txt
│
└── client/                       # React SPA
    ├── src/
    │   ├── App.tsx               # route table + provider nesting
    │   ├── pages/                # customer pages
    │   │   ├── Editor.tsx        # ~7.9k lines — the design editor
    │   │   ├── HomeV2.tsx        # the live landing page (Home.tsx is legacy)
    │   │   └── admin/            # admin panel (section-based, not nested routes)
    │   ├── components/           # shared UI + components/admin/*
    │   ├── context/              # Auth, Cart, Wishlist, Toast, AdminAnalyticsFilters
    │   ├── hooks/                # react-query hooks per domain
    │   ├── services/api.ts       # ~3.3k lines — the single Axios client
    │   ├── types/                # admin.ts, editor.ts
    │   ├── lib/ · utils/         # warp math, SVG helpers, formatting
    │   └── config/firebase.ts
    ├── vite.config.ts
    └── package.json
```

---

## Known Issues & Gotchas

Verified against `master` on 2026-08-05. Read this before you file a bug against your own setup.

### 1. `requirements.txt` pins the wrong Django

The file says `Django>=4.2,<5.0`; the project runs on **Django 6.0** and `settings.py` was
generated by it. A clean `pip install -r requirements.txt` gives you Django 4.2 and a
different runtime from everyone else's. Install `Django==6.0` explicitly until the pin is
fixed. `requirements.txt` also omits transitive-but-directly-imported packages (`PyJWT` is
imported by `ecommerce/firebase.py` and only arrives via `firebase-admin`).

### 2. Shipping is always ₱0

`orders/views.py` sets `shipping_cost = Decimal('0.00')`, so order totals are
`subtotal − discount`. This is a deliberate decision, not an unfinished TODO: fulfillment is
outsourced to third-party couriers and the rider collects the fee on arrival, so nothing is
charged through us. The `shipping_cost` column is kept rather than dropped so historical
orders stay accurate if a shipping charge is ever introduced. Courier bookings are recorded
separately on the `Delivery` model — see `POST /api/orders/{id}/admin/book-delivery/`.

### 3. Security posture is dev-only

`DEBUG = True` and a literal `django-insecure-…` `SECRET_KEY` are hardcoded in
`settings.py`; neither reads from `.env`. There is no HTTPS/HSTS/secure-cookie configuration.
`master` is a local-development branch — do not deploy it as-is.

### 4. `AllowAny` is the global default

`REST_FRAMEWORK.DEFAULT_PERMISSION_CLASSES` is `AllowAny`. **Every new endpoint is public
unless it explicitly sets `permission_classes`.** There is no safety net.

### 5. Client-side-only role enforcement

The five-role admin model is UI state in `client/src/pages/admin/AdminLayout.tsx`
(`allowedSections`). Most backend endpoints only check `IsAdminUser` (`is_staff`). A
warehouse-staff account can reach admin APIs its sidebar hides.

### 6. `@action(permission_classes=…)` is ignored when a ViewSet overrides `get_permissions()`

DRF resolves permissions through `get_permissions()`. If a class overrides that method, the
`permission_classes=` kwarg on its `@action` decorators is **dead code** — the override wins
and the decorator silently does nothing. This previously left every `/reviews/admin/*`
endpoint reachable by any signed-in customer despite each one being decorated
`permission_classes=[IsAdminUser]`.

`ReviewViewSet` now routes admin actions through an explicit `ADMIN_ACTIONS` set. When adding
an admin action to any ViewSet, check whether the class overrides `get_permissions()`; if it
does, the decorator alone will not protect it. `OrderViewSet` and `CouponViewSet` do not
override it, so their decorators do work.

### 7. Unused / stray dependencies

`client/package.json` lists `ci`, `gl-matrix`, `jspdf` and `html-to-image` with zero imports
in `src/`. The repo root has its own `package.json` with two dependencies and no scripts, and
`server/client/` contains a stray `package.json`/`package-lock.json` pair — all leftovers,
none load at runtime.

### 8. Two landing pages

`src/pages/Home.tsx` exists but is not routed. `HomeV2.tsx` is what `/` renders. Edit
`HomeV2.tsx`.

---

## Troubleshooting

| Symptom | Cause & fix |
| --- | --- |
| `Missing Firebase environment variables: …` thrown on app load | `client/.env` is missing one of the six required `VITE_FIREBASE_*` keys. Restart `npm run dev` after editing `.env` — Vite only reads it at startup. |
| `[Firebase] Skipping initialization — placeholder API key detected` | `VITE_FIREBASE_API_KEY` is still `your-firebase-api-key`. Auth is disabled until you set a real key. |
| Backend logs `Firebase initialization failed` and every login 401s | `server/firebase-service-account.json` is missing or `FIREBASE_SERVICE_ACCOUNT_PATH` points elsewhere. |
| CORS error in the browser console | Your origin is not in `CORS_ALLOWED_ORIGINS` in `settings.py`. Add it (append, don't replace) and restart Django. |
| `DisallowedHost at /api/…` | Add the host to `ALLOWED_HOSTS` in `server/.env` or to the default list in `settings.py`. |
| Vite exits with "Port 5173 is already in use" | `strictPort: true`. Kill the other process, or change the port in `vite.config.ts` **and** add the new origin to CORS. |
| `Conflicting migrations detected` after a merge | `python manage.py makemigrations --merge --noinput && python manage.py migrate` |
| Storefront renders but is empty | Seed the catalog — see [Seeding Data](#seeding-data). |
| Admin inventory screens show nothing | `python manage.py sync_warehouse_inventory` |
| `/admin/login` says Access Denied for the right email | `ADMIN_EMAIL` mismatch (check for typos/whitespace), Django not restarted after editing `.env`, or the profile has not re-synced — sign out and back in. |
| Testing from a phone: API calls fail | Run `python manage.py runserver 0.0.0.0:8000`, set `VITE_API_BASE_URL=http://<LAN-IP>:8000/api`, and add `<LAN-IP>` to `ALLOWED_HOSTS` plus `http://<LAN-IP>:5173` to `CORS_ALLOWED_ORIGINS`. |
| Checkout completes but no payment page appears | `PAYMONGO_SECRET_KEY` is unset — expected locally. The order is created unpaid; use "Pay now" from the orders list once keys are configured. |
| PayMongo webhook returns 503 and orders stay unpaid | `PAYMONGO_WEBHOOK_SECRET` is unset. The webhook fails closed by design, so an unsigned request is never trusted. Payments still confirm via the success-URL redirect (`verify_paymongo_payment`), which queries PayMongo directly. |
| `python manage.py test` errors on `test_serializer` | `server/test_serializer.py` is an ad-hoc script, not a test — it runs a DB query at import time and the runner collects it because the filename matches `test*.py`. It only succeeds where a migrated dev database already exists. |
| API calls start returning 429 | DRF throttling. Defaults are deliberately generous (`anon` 300/min, `user` 1000/min) with narrower scopes for password reset and coupon lookup — see `server/ecommerce/throttling.py`. |

---

## Further Documentation

| Document | Contents |
| --- | --- |
| [`PROJECT_DOCUMENTATION.md`](PROJECT_DOCUMENTATION.md) | Architecture, data model, full API reference, business rules, feature status |
| [`ADMIN_SETUP.md`](ADMIN_SETUP.md) | Admin bootstrap, the five staff roles, role/permission matrix |
| [`server/README.md`](server/README.md) | Backend app-by-app guide and conventions |
| [`client/README.md`](client/README.md) | Frontend structure, state model, conventions |

Changelog-style markdown files are **not** part of this repo's conventions — commit messages
are the change record.
