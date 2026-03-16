# E-Commerce System Documentation

## 1) Project Overview

This project is a full-stack e-commerce platform for customizable products.

- Frontend: React + TypeScript (Vite, Tailwind)
- Backend: Django + Django REST Framework
- Authentication: Firebase Auth (email/password, Google, Facebook, phone OTP)
- Database: SQLite (current setup)
- Admin Access: Email-based admin authorization via `ADMIN_EMAIL`

The system supports a complete customer shopping journey (browse -> cart -> checkout -> order tracking -> review) and includes an admin panel with mixed maturity: some modules are production-ready, while others are currently mock/local-state implementations.

---

## 2) Current System Status

### Working Core Capabilities

- Public storefront with categories, product pages, and search
- Product variants, minimum quantity checks, personalization flags
- Firebase authentication and backend profile synchronization
- Cart management with guest local storage + merge on login
- Wishlist for authenticated users
- Address book management (create/update/delete/default)
- Checkout that creates orders from cart
- Order history and details
- Product reviews with verified purchase flow and admin moderation
- Category and product CRUD for admin users

### Current Readiness Summary

- Customer-side core commerce flow: mostly functional
- Admin-side operations: partially functional (hybrid of real API + mock modules)
- Automated test coverage: very limited
- Production hardening: not yet complete

---

## 3) High-Level Architecture

### Frontend (client)

- Route-based SPA via React Router
- Global context providers:
  - `AuthContext`: auth state, sign-in methods, session persistence
  - `CartContext`: guest/auth cart sync behavior
  - `WishlistContext`: authenticated wishlist operations
  - `ToastContext`: global notifications
- API integration through `apiService` with Axios interceptors
- Route guards:
  - `ProtectedRoute` for authenticated pages
  - `AdminProtectedRoute` for admin pages

### Backend (server)

- DRF router-based API in `ecommerce/urls.py`
- Apps:
  - `products`: categories, products, variants, wishlist, addresses
  - `orders`: cart, checkout/order creation, order status
  - `reviews`: review creation and moderation
  - `users`: user profile data
- Firebase middleware authenticates API requests using bearer tokens

---

## 4) Main Features

## Customer Features

- Account authentication (email, Google, Facebook, phone)
- Product browsing by category and search
- Product detail pages:
  - gallery
  - variant selection
  - review display
  - quantity controls and minimum quantity rules
- Personalized design editor interface
- Shopping cart with quantity management
- Wishlist management
- Address management in profile
- Checkout and order placement
- Dashboard with order tabs and review submission
- Session timeout warning + auto-logout on inactivity

## Admin Features

- Admin login with Google + backend admin email enforcement
- Product management (create/update/delete)
- Category management (create/update/delete with product-delete guard)
- Review moderation (approve/reject/delete)

## Admin Features (UI exists, not fully backend-driven yet)

- User management (local state)
- Testimonials management (mock-backed)
- Warehouses and inventory (mock-backed)
- Designs management (local state)
- Settings and coupons management (local state)
- Notifications and dashboard activity (mock-backed)

---

## 5) User Flow (End-to-End)

## A) Guest Shopper Flow

1. User lands on home page and browses featured products.
2. User opens category pages or searches products.
3. User opens product detail and selects options.
4. User adds product to cart.
5. Cart is stored in local storage while unauthenticated.
6. On login/signup, local cart is merged into backend cart.

## B) Authenticated Customer Flow

1. User signs in via Firebase.
2. Backend sync endpoint creates/updates Django user/profile.
3. User can manage addresses in dashboard profile.
4. User adds products to cart and proceeds to checkout.
5. Checkout requires a saved address.
6. Backend creates order from cart and snapshots shipping address fields.
7. Cart is cleared.
8. User tracks order status in dashboard tabs.
9. Once delivered, user can leave reviews for eligible items.

## C) Admin Flow

1. Admin signs in using Google account matching `ADMIN_EMAIL`.
2. Backend marks user as staff/superuser.
3. Admin accesses `/admin/*` guarded routes.
4. Admin manages products, categories, and review moderation.
5. Additional admin sections are currently UI-level or mock-driven.

---

## 6) User Guide

## Customer Guide

### Create Account / Login

- Go to Login or Signup page.
- Choose email/password, Google/Facebook, or phone OTP.

### Add Address

- Open Dashboard -> Profile.
- Add a new address using the address modal.
- Set default address as needed.

### Shop and Checkout

- Browse products and open a product detail page.
- Select variant/design type/quantity.
- Add to cart.
- Open cart and review items.
- Proceed to checkout.
- Confirm billing details and payment method.
- Place order.

### Track Orders and Reviews

- Open Dashboard -> Orders.
- Filter by status tabs.
- Open order details.
- Review delivered items that are still reviewable.

## Admin Guide

### Setup Admin Email

In backend `.env`:

```env
ADMIN_EMAIL=your-admin@gmail.com
```

Restart backend and sign in at `/admin/login` using the same Google account.

### Manage Catalog

- Admin -> Products: create/edit/delete products.
- Admin -> Categories: create/edit/delete categories.

### Moderate Reviews

- Admin -> Reviews: approve/reject/delete reviews.

---

## 7) API Overview

Main API base URL (frontend default): `http://localhost:8000/api`

## Public / Mixed Access

- `GET /api/health/`
- `GET /api/categories/`
- `GET /api/products/`
- `GET /api/products/{id_or_slug}/`
- `GET /api/reviews/?product_id={id_or_slug}`

## Authenticated Endpoints

- Auth:
  - `POST /api/auth/sync-profile/`
  - `GET /api/auth/profile/`
- Cart:
  - `GET /api/cart/`
  - `POST /api/cart/items/`
  - `PATCH /api/cart/items/{item_id}/`
  - `DELETE /api/cart/items/{item_id}/remove/`
  - `DELETE /api/cart/clear/`
  - `POST /api/cart/merge/`
- Orders:
  - `GET /api/orders/`
  - `GET /api/orders/{id}/`
  - `POST /api/orders/`
  - `POST /api/orders/{id}/mark-delivered/` (dev-only)
  - `POST /api/orders/{id}/update-status/` (dev-only)
- Wishlist:
  - `GET /api/wishlist/`
  - `POST /api/wishlist/items/`
  - `DELETE /api/wishlist/items/{item_id}/remove/`
- Addresses:
  - `GET /api/addresses/`
  - `POST /api/addresses/`
  - `PATCH /api/addresses/{id}/`
  - `DELETE /api/addresses/{id}/`
  - `POST /api/addresses/{id}/set-default/`
- Reviews:
  - `POST /api/reviews/`
  - `PUT /api/reviews/{id}/`
  - `DELETE /api/reviews/{id}/`
  - `GET /api/reviews/my-reviews/`
  - `GET /api/reviews/reviewable/`

## Admin Endpoints

- Products CRUD via `/api/products/`
- Categories CRUD via `/api/categories/`
- Review moderation:
  - `GET /api/reviews/admin/all/`
  - `POST /api/reviews/{id}/admin/approve/`
  - `POST /api/reviews/{id}/admin/reject/`

---

## 8) Local Development Setup

## Backend

```bash
cd server
python -m venv venv
# Windows PowerShell
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

If migration branch conflict appears:

```bash
python manage.py makemigrations --merge --noinput
python manage.py migrate
```

## Frontend

```bash
cd client
npm install
npm run dev
```

---

## 9) Gaps, Missing Features, and Fix List

This section is prioritized so you know what to fix first.

## Priority 1: Must Fix Before Production

1. Payment is not actually integrated.

- Current state: checkout stores selected payment method but no real gateway charge/verification.
- Impact: orders can be created without real payment collection.
- Needed: integrate payment provider flow (e.g., GCash gateway/Stripe/PayMongo), webhook verification, payment state transitions.

2. Security settings are dev defaults.

- Current state: `DEBUG=True`, hardcoded Django `SECRET_KEY`, permissive local-only assumptions.
- Impact: unsafe for production deployment.
- Needed: move secrets to environment variables, set `DEBUG=False`, configure `ALLOWED_HOSTS`, HTTPS, secure cookies, CSRF/cors review.

3. Automated tests are largely missing.

- Current state: most app test files are placeholders.
- Impact: high regression risk.
- Needed: add API tests for cart/order/review/auth/category/product flows.

4. Shipping logic is incomplete.

- Current state: backend has `shipping_cost = 0` TODO.
- Impact: totals are not realistic and may mismatch business rules.
- Needed: implement shipping computation policy (region/weight/flat-rate tiers).

## Priority 2: Important Functional Completion

1. Admin modules still rely on mock/local state.

- Areas: users, testimonials, settings, warehouses, inventory, designs, notifications/activity.
- Impact: admin panel appears complete but not fully persisted via backend.
- Needed: backend models + APIs + frontend integration.

2. Customer dashboard stats are hardcoded.

- Current state: profile statistics show static values.
- Impact: misleading data.
- Needed: compute from real order/design/user data.

3. Testimonials are mock-fed on landing page.

- Current state: homepage testimonials use static mock dataset.
- Needed: fetch approved testimonials from backend.

4. Design persistence is incomplete.

- Current state: user saved designs in dashboard are mock objects.
- Needed: save/load/delete customer designs via backend storage.

## Priority 3: Quality and Consistency Improvements

1. Currency and pricing consistency.

- Current state: UI uses peso symbols but some thresholds/labels appear generic.
- Needed: centralize currency config, formatting, and shipping thresholds.

2. Search/analytics enhancements.

- Current state: basic search/filtering.
- Needed: richer filters, relevance sorting, tracking events.

3. CI/CD and quality gates.

- Needed: lint/test/build checks in CI, migration checks, deployment validation.

4. Production database and scaling readiness.

- Current state: SQLite.
- Needed: migrate to PostgreSQL/MySQL for production.

---

## 10) Suggested Implementation Roadmap

## Phase 1

- Production security hardening
- Real payment integration
- Shipping computation
- Critical API/integration tests

## Phase 2

- Replace mock admin modules with real backend
- Persist design templates and customer saved designs
- Replace homepage mock testimonials with API

## Phase 3

- Analytics, reporting, and UX refinements
- CI/CD pipeline + deployment automation
- Performance tuning and scaling plan

---

## 11) Quick Health Checklist

Use this checklist each release:

- Migrations applied successfully
- Frontend builds without errors
- Backend starts and health endpoint returns OK
- Auth login/logout works
- Cart merge after login works
- Order placement works with address
- Review eligibility and submission works
- Admin product/category CRUD works
- Admin review moderation works
- No critical console/API errors

---

## 12) Notes

- This documentation reflects the current codebase behavior as of March 16, 2026.
- Some modules are intentionally scaffolded and should be treated as in-progress until backend persistence is added.
