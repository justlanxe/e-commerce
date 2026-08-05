# System Documentation

Architecture, data model, API reference and business rules for the KST Merchandising
e-commerce platform.

For installation and environment setup, see [`README.md`](README.md).
For admin roles and access, see [`ADMIN_SETUP.md`](ADMIN_SETUP.md).

**Accurate as of `master` @ `ffc8db9`, verified 2026-08-05.**

---

## Table of Contents

1. [What This System Is](#1-what-this-system-is)
2. [Architecture](#2-architecture)
3. [Authentication & Authorization](#3-authentication--authorization)
4. [Data Model](#4-data-model)
5. [Business Rules](#5-business-rules)
6. [API Reference](#6-api-reference)
7. [Frontend Structure](#7-frontend-structure)
8. [The Design Editor](#8-the-design-editor)
9. [Design Patterns in Use](#9-design-patterns-in-use)
10. [Feature Status](#10-feature-status)
11. [Testing](#11-testing)
12. [Known Gaps & Technical Debt](#12-known-gaps--technical-debt)

---

## 1. What This System Is

A single-tenant e-commerce platform selling customizable merchandise in the Philippines
(prices in PHP, PSGC-aligned addresses, PayMongo payments).

Three surfaces share one Django backend:

| Surface | Who | Where |
| --- | --- | --- |
| **Storefront** | Customers & guests | `/`, `/category/:slug`, `/product/:slug`, `/cart`, `/checkout`, `/dashboard` |
| **Design editor** | Customers | `/design` — canvas editor with 3D preview |
| **Admin panel** | Staff (5 roles) | `/admin/*` — section-based SPA |

Product lines: chopping & cheese boards, bottle openers/corkscrews, whiskey gift sets,
drinkware (mugs with bamboo lids), knife handles, tote bags, apparel.

---

## 2. Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│  Browser                                                         │
│  ┌────────────────────────┐    ┌───────────────────────────────┐ │
│  │ React SPA (Vite)       │    │ Firebase JS SDK               │ │
│  │  Context + react-query │◄──►│  email/pw · Google · FB · OTP │ │
│  │  services/api.ts       │    └──────────────┬────────────────┘ │
│  └───────────┬────────────┘                   │ ID token         │
└──────────────┼────────────────────────────────┼──────────────────┘
               │ Axios + Bearer <ID token>      │
               ▼                                ▼
┌──────────────────────────────────────┐   ┌─────────────────────┐
│  Django REST Framework               │   │ Firebase Auth       │
│  ┌────────────────────────────────┐  │   └─────────────────────┘
│  │ FirebaseAuthentication         │──┼──────► verify ID token
│  │  → Django User via UserProfile │  │
│  └────────────────────────────────┘  │
│  apps: products · orders · reviews   │
│        users · designs               │   ┌─────────────────────┐
│  ecommerce/ (config + shared views)  │──►│ PayMongo Checkout   │
└──────────────┬───────────────────────┘   ├─────────────────────┤
               │                           │ Cloudinary (assets) │
               ▼                           ├─────────────────────┤
        SQLite (db.sqlite3)                │ Gmail SMTP          │
                                           └─────────────────────┘
```

### Backend apps

| App | Responsibility | Models |
| --- | --- | --- |
| `products` | Catalog, variants, wishlist, storefront settings, warehouses/inventory, promotions. Largest models file (~1,290 lines). | `Category`, `Product`, `ProductImage`, `ProductVariant`, `StorefrontSettings`, `StorefrontSettingsRevision`, `Wishlist`, `WishlistItem`, `Warehouse`, `WarehouseInventory`, `WarehouseInventoryMovement`, `Promotion` |
| `orders` | Cart, checkout, order lifecycle, coupons, audit trail, staff notifications, PayMongo. | `Cart`, `CartItem`, `Order`, `OrderItem`, `Activity`, `AdminNotification`, `AdminNotificationRecipient`, `Coupon`, `CouponRedemption` |
| `reviews` | Product reviews with verified-purchase gating, likes, moderation, landing-page testimonials. | `Review`, `ReviewLike` |
| `users` | Firebase↔Django identity link, address book, password-reset workflow. | `UserProfile`, `UserAddress`, `PasswordResetRequest` |
| `designs` | Backs the design editor. | `SavedDesign`, `DesignTemplate`, `SystemFont`, `DesignElement` |

`ecommerce/` is the Django project package, and also hosts cross-cutting code: auth
middleware, Firebase SDK wrapper, role helpers, email templates, shared serializers, and the
auth/admin function-based views.

### Cross-cutting backend pieces

- **`ecommerce/urls.py`** — one DRF `DefaultRouter` registers 19 viewsets under `/api/`;
  everything else is an explicit `path()`.
- **`ecommerce/pagination.py`** — `StandardPagination`, page size 12, applied globally.
  `ProductViewSet` and the designs viewsets override it with their own paginators.
- **`ecommerce/middleware.py`** — see [Authentication](#3-authentication--authorization).
- **`ecommerce/roles.py`** — maps staff roles to `is_superuser` / `is_staff` / Django groups.
- **`orders/signals.py`, `reviews/signals.py`, `users/signals.py`** — audit-trail entries and
  staff notifications fired on model changes (notably low/out-of-stock alerts from
  `ProductVariant.save()`).
- **Media** — local `server/media/` in dev (`DEBUG=True` only); Cloudinary when configured.

### Frontend

Route-based SPA. `App.tsx` nests providers
`ToastProvider → AuthProvider → CartProvider → WishlistProvider → Router` and declares a flat
route table. `/admin/*` renders a single `AdminLayout` that switches sections from component
state, **not** nested routes.

---

## 3. Authentication & Authorization

### Token flow

1. Client signs in through the Firebase JS SDK (email/password, Google, Facebook, phone OTP).
2. Every Axios request attaches `Authorization: Bearer <firebase_id_token>`.
3. `FirebaseAuthentication` (the sole entry in `DEFAULT_AUTHENTICATION_CLASSES`) verifies the
   token with the Firebase Admin SDK, tolerating up to 60s of clock skew.
4. `get_or_create_user()` resolves a Django `User`:
   - by `UserProfile.firebase_uid` (primary path), else
   - by `username` matching the email/phone (legacy migration path) — creating the missing
     `UserProfile`, else
   - creates a new `User` + `UserProfile`.

   All three branches have `IntegrityError` fallbacks for concurrent first-requests. **Read
   this method before changing user-linking logic.**
5. `POST /api/auth/sync-profile/` is called by the client after sign-in to reconcile
   name/avatar/phone and to run the admin-email check.

`FirebaseAuthMiddleware` also exists but **skips all `/api/*` paths** to avoid double
verification; it only matters to the handful of legacy template views.

### Permission model

`REST_FRAMEWORK.DEFAULT_PERMISSION_CLASSES` is **`AllowAny`**. Every endpoint is public
unless it explicitly declares `permission_classes`. Two levels are actually used:

- `IsAuthenticated` — customer-owned data (cart, orders, wishlist, addresses, saved designs).
- `IsAuthenticated, IsAdminUser` (or bare `IsAdminUser`) — admin operations. `IsAdminUser`
  checks Django's `is_staff` flag only.

### Staff roles

Five roles live in `ecommerce/roles.py`:

| Role | Backed by |
| --- | --- |
| `super-admin` | `is_superuser` |
| `admin` | `is_staff`, no role group |
| `warehouse-manager` | `is_staff` + group `warehouse-manager` |
| `warehouse-staff` | `is_staff` + group `warehouse-staff` |
| `graphic-designer` | `is_staff` + group `graphic-designer` |

Roles drive **client-side** section visibility (`AdminLayout.allowedSections`) and
notification routing (`orders.models.notify_admins`). They are **not** enforced per-endpoint —
most admin views accept any `is_staff` user. See
[Known Gaps](#12-known-gaps--technical-debt).

### Admin bootstrap

The account whose synced email matches `ADMIN_EMAIL` is granted `is_staff` + `is_superuser`.
This runs on **every** profile sync/fetch, so changing `ADMIN_EMAIL` retroactively promotes a
different account rather than being a one-time provisioning step.

---

## 4. Data Model

### Catalog

**`Category`** — `name` (unique), auto-`slug`, `description`, `image_url`, `is_active`,
`display_order`. `product_count` counts `status='active'` products. Non-staff callers only
ever see active categories.

**`Product`** — `name`, `slug`, `description`, `base_price`, plus scheduled sale pricing
(`sale_price`, `sale_starts_at`, `sale_ends_at`). `base_price` is never overwritten by a sale,
so the struck-through "was" price stays honest. `status` ∈ `active` / `inactive` / `deleted` /
`permanently_deleted` — **`status` is the canonical live flag**, and `deleted` powers the
admin "Recently Deleted" recovery screen. `material` ∈ `wood` / `slate` / `glass`.
FK to `Category` with `PROTECT`.

**`ProductImage`** — ordered gallery rows per product.

**`ProductVariant`** — `sku` (unique), `attributes` as a free-form JSON dict
(`{"Color": "Red", "Size": "M"}`), optional variant-specific `image_url` / `image_urls`,
`price_adjustment` (may be negative), `stock_quantity`, `reserved_stock`, `is_available`.
`variant.price` derives from the product's *effective* price, so an active sale flows through
to cart and checkout automatically.

**`Promotion`** — structured promotional content replacing the old baked-into-a-PNG banner
approach. `kind` ∈ `announcement` / `banner`; `placement` ∈ `global` / `home` / `category`;
`style` ∈ `sale` / `info` / `success` / `holiday` / `custom`; plus schedule and CTA fields.

**`StorefrontSettings`** — DB-backed **singleton** fetched with `get_solo()`. Holds hero
category slugs (max 4), trust-stat overrides, and landing-page theme scheduling.
`StorefrontSettingsRevision` snapshots changes so the admin can restore a prior version.

### Orders

**`Cart` / `CartItem`** — one cart per user; items carry variant, quantity, preorder flag and
the personalization payload for custom-design lines.

**`Order`** — `order_number` (`ORD-YYYYMMDD-XXXXXXXX`), `status` (see
[Business Rules](#5-business-rules)), money fields (`subtotal`, `shipping_cost`,
`discount_amount`, `total`), snapshotted `coupon_code`, PSGC-aligned shipping-address
snapshot (recipient, phone, street, barangay, city, province, region, postal code, country,
lat/long), payment fields (`payment_method`, `payment_id`), customer/admin notes, and
lifecycle timestamps (`paid_at`, `shipped_at`, `delivered_at`).

The FK to `UserAddress` is `SET_NULL` — the **snapshot** is the source of truth for history.

**`OrderItem`** — snapshots `product_name`, `product_image`, `variant_info`, `sku`,
`is_personalized` and pricing at purchase time. Carries the preorder flag/queue position and
the COGS snapshot (`cogs_unit_snapshot`, `cogs_total_snapshot`, `cogs_locked_at`).

**`Coupon`** — `code` (stored uppercase, matched case-insensitively), `discount_type`
(`percentage` / `fixed`), `value`, `min_order_amount`, `max_discount_amount`, `max_uses`,
`max_uses_per_customer`, `used_count`, validity window, `is_active`, and `show_on_products`
(advertise an "after voucher" price on product cards — off by default, since showing a price
commits you to honouring it). Redemption rules live on the model
(`availability_error()` / `discount_for()`) so checkout and the preview endpoint cannot drift.
**`CouponRedemption`** records each use.

**`Activity`** — append-only audit trail. **`AdminNotification`** + **`AdminNotificationRecipient`** —
notifications fanned out per staff user at creation time, so read state is per-user and each
user only sees what was routed to their role.

### Warehouses

**`Warehouse`** — `flow_position` orders warehouses in the fulfillment chain;
retire/reorder operations are exposed as admin actions.

**`WarehouseInventory`** — per `(warehouse, sku)` quantity plus `unit_cost`. Receipts
recompute a **weighted-average** unit cost (`calculate_weighted_unit_cost`). This is the COGS
source.

**`WarehouseInventoryMovement`** — immutable ledger of receipts, adjustments, transfers and
issues, each stamped with the `unit_cost_applied` at the time.

### Users

**`UserProfile`** — links `firebase_uid` → Django `User`; carries `phone_number`, `photo_url`
and profile flags. **`UserAddress`** — PSGC-aligned address book with default-address support
and optional map coordinates. **`PasswordResetRequest`** — staff-initiated reset workflow with
admin approval.

### Designs

**`SavedDesign`** — a customer's design: name, slug, preview image, the editor
`design_payload` JSON, `is_draft`, optional product FK.

**`DesignTemplate`** — admin-managed template library. `template_kind` ∈ `kst-design` /
`kst-pre-design` / `kst-ready-made`; `is_editable` is derived on save
(`kst-design` and `kst-ready-made` are customer-editable, `kst-pre-design` is not).

**`SystemFont`** — admin-uploaded fonts stored as base64 `font_data`. List responses omit the
blob for performance; `GET /api/system-fonts/{id}/font-data/` lazy-loads it.

**`DesignElement`** — graphic elements sourced from icon providers (Iconify et al.), keyed by
`source` + `icon_ref`. Seeds a default set on first access when the table is empty.

---

## 5. Business Rules

### Order status flow

```
pending → confirmed → paid → processing → shipped → delivered
                                                       │
              cancelled ◄──────────────────────────────┤
              refunded  ◄──────────────────────────────┘
```

`confirmed` is the **default** status on creation. `cancelled` and `refunded` are side states.

> ⚠️ `refunded` currently doubles as "return requested" — there is no dedicated status. Check
> `orders/views.py` → `request_return` before assuming status names map 1:1 to what the
> customer sees.

### Checkout

1. Cart lines are validated against **live, row-locked** stock (`select_for_update()`).
2. Each line splits into an immediate-fulfillment quantity and a **preorder** quantity.
3. Invalid lines are skipped and returned as `skipped_items`; they stay in the cart.
4. A coupon is applied — either the code the customer typed, or the best *advertised*
   (`show_on_products`) coupon if none was typed.
5. `shipping_cost` is `0.00` by policy — couriers collect their fee on arrival — so
   `total = subtotal − discount`.
6. Purchased lines are deleted from the cart; skipped lines remain.
7. If `PAYMONGO_SECRET_KEY` is configured, a Checkout Session is created and `checkout_url` /
   `checkout_session_id` are added to the response. Failures are non-fatal — the response
   carries `payment_error` and the order can be paid later via `pay-now`.

### Payments

PayMongo **Checkout Session** flow: backend creates the session → client redirects to the
PayMongo-hosted page → PayMongo fires the webhook → backend marks the order `paid` → customer
lands back on `/payment/success?session_id=…`, where the client also calls
`POST /api/payments/verify/` as a belt-and-braces reconciliation.

Accepted methods: `card`, `gcash`, `grab_pay`, `paymaya`, `dob` (BPI), `dob_ubp` (UnionBank).
Amounts are converted to integer centavos. There is **no cash-on-delivery path**.

Webhook signatures use the `Paymongo-Signature` header (`t=…,te=…,li=…`) with an HMAC-SHA256
of `<timestamp>.<raw_body>`. **When `PAYMONGO_WEBHOOK_SECRET` is blank, verification is
skipped and the payload is trusted.**

### Preorders (FCFS queue)

Preorder `OrderItem`s carry a queue position and are fulfilled in first-come-first-served
order as stock arrives. `ProductVariantViewSet._fulfill_preorders_fcfs` back-fills the queue
automatically when an admin restocks a variant. Queue position counts **orders**, not units.

### Fulfillment & COGS

Stock is allocated across warehouses in `flow_position` order. COGS is computed from the
weighted-average `unit_cost` and **snapshotted onto the order item at delivery / confirm-received
time** — not at order creation.

### Cart merge on login

Guest cart lives in `localStorage`. On sign-in it is revalidated against live stock and merged
into the backend cart in one batch call. Personalized lines are deduplicated by a **design
signature** (name + preview + payload), not by product/variant id — so two different designs
on the same product remain separate line items.

### Reviews

Creation requires a **verified purchase**: the reviewer must have a delivered order containing
that product. Reviews are moderated (approve/reject) by staff. Approved reviews can be
flagged for the landing-page testimonial carousel. Admins can also author external
testimonials via `admin/create-external`.

### Landing theme scheduling

`StorefrontSettings.get_active_theme()` returns a scheduled theme (christmas / new-year /
anniversary / custom) when its configured date matches today, otherwise falls back to the
manually-set `landing_theme`.

### Stock notifications

Low-stock and out-of-stock `AdminNotification`s are fired from `ProductVariant.save()`.
Bulk queryset `.update()` calls bypass the signal — always go through `save()` (or re-fire the
signal deliberately) when mutating stock.

---

## 6. API Reference

Base URL: `http://localhost:8000/api`

Auth header on every protected call: `Authorization: Bearer <firebase_id_token>`.

**Permission legend** — 🌐 public · 🔒 authenticated · 🛡️ admin (`is_staff`).

Paginated list endpoints return `{count, next, previous, results}` with a default page size of
12 (`?page=`, `?page_size=`). Most list endpoints also accept `?search=` and `?ordering=`.

### Health & storefront

| Method | Path | | Notes |
| --- | --- | --- | --- |
| GET | `/health/` | 🌐 | Liveness check |
| GET | `/storefront-settings/` | 🌐 | Singleton settings incl. resolved active theme |
| PATCH | `/storefront-settings/` | 🛡️ | Update settings |
| GET | `/storefront-settings/revisions/` | 🛡️ | Revision history |
| POST | `/storefront-settings/revisions/{id}/restore/` | 🛡️ | Restore a revision |

### Categories — `/categories/` (lookup: **slug**)

| Method | Path | | Notes |
| --- | --- | --- | --- |
| GET | `/categories/` | 🌐 | Non-staff see active only. `?search=`, `?ordering=` |
| GET | `/categories/{slug}/` | 🌐 | |
| POST · PATCH · DELETE | `/categories/` · `/categories/{slug}/` | 🛡️ | Delete is guarded when products reference the category |
| GET | `/categories/{slug}/products/` | 🌐 | Products in a category |
| POST | `/categories/manage-products/` → `/categories/{slug}/manage-products/` | 🛡️ | Bulk assign/unassign products |
| POST | `/categories/upload-image/` | 🛡️ | Cloudinary or local media |

### Products — `/products/` (lookup: **pk or slug**)

| Method | Path | | Notes |
| --- | --- | --- | --- |
| GET | `/products/` | 🌐 | `?search=`, `?ordering=base_price\|created_at\|rating\|name\|total_sold` |
| GET | `/products/{pk\|slug}/` | 🌐 | |
| GET | `/products/batch/?ids=1,2,3` | 🌐 | Fetch many by id in one call |
| GET | `/products/customizable/` | 🌐 | Products usable in the design editor |
| POST · PUT · PATCH · DELETE | `/products/` · `/products/{id}/` | 🛡️ | Delete is a soft delete (`status='deleted'`) |
| GET | `/products/{id}/pricing-history/` | 🛡️ | |
| POST | `/products/upload-image/` | 🛡️ | |
| POST | `/products/upload-asset/` | 🛡️ | Editor/personalization assets |

### Variants — `/variants/`

| Method | Path | | Notes |
| --- | --- | --- | --- |
| GET | `/variants/?product={id}` | 🌐 | |
| GET | `/variants/{id}/` | 🌐 | |
| POST · PATCH · DELETE | `/variants/` · `/variants/{id}/` | 🛡️ | Restocking triggers FCFS preorder back-fill |
| POST | `/variants/upload-image/` | 🛡️ | |

### Promotions — `/promotions/`

| Method | Path | | Notes |
| --- | --- | --- | --- |
| GET | `/promotions/active/?placement=global\|home\|category&category={slug}` | 🌐 | Live promotions for a placement |
| GET · POST · PATCH · DELETE | `/promotions/` · `/promotions/{id}/` | 🛡️ | Unpaginated |
| POST | `/promotions/upload-image/` | 🛡️ | |

### Cart — `/cart/` 🔒

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/cart/` | Current cart |
| POST | `/cart/items/` | Add item (validates live stock, splits preorder) |
| PATCH | `/cart/items/{item_id}/` | Update quantity |
| DELETE | `/cart/items/{item_id}/remove/` | |
| DELETE | `/cart/clear/` | |
| POST | `/cart/merge/` | Merge the guest localStorage cart |

### Orders — `/orders/` 🔒

| Method | Path | | Notes |
| --- | --- | --- | --- |
| GET | `/orders/` | 🔒 | Caller's orders |
| GET | `/orders/{id}/` | 🔒 | |
| POST | `/orders/` | 🔒 | Checkout. Returns the order plus optional `checkout_url`, `skipped_items`, `preorder_confirmation`, `payment_error` |
| POST | `/orders/{id}/pay-now/` | 🔒 | New PayMongo session for an unpaid order |
| POST | `/orders/{id}/request-return/` | 🔒 | Currently transitions to `refunded` |
| POST | `/orders/{id}/confirm-received/` | 🔒 | Customer confirmation; locks COGS |
| POST | `/orders/{id}/mark-delivered/` | 🔒 | |
| GET | `/orders/admin/all/` | 🛡️ | All orders |
| POST | `/orders/{id}/admin/update-status/` | 🛡️ | Staff status transition |
| POST | `/orders/{id}/admin/book-delivery/` | 🛡️ | Record a third-party courier booking; moves the order to `shipped` |

There is deliberately **no** customer-facing `update-status` endpoint. One existed, gated only
by `settings.DEBUG`, which let any signed-in customer mark their own order `paid` or
`delivered` without paying. It was removed rather than re-gated; `admin/update-status` is the
supported path.

### Payments

| Method | Path | | Notes |
| --- | --- | --- | --- |
| POST | `/payments/webhook/` | 🌐 | PayMongo webhook. **Fails closed** — returns 503 when `PAYMONGO_WEBHOOK_SECRET` is unset, 401 on a bad/stale signature. Never trusts an unverifiable request |
| POST | `/payments/verify/` | 🔒 | Reconcile a checkout session after redirect |

### Coupons — `/coupons/`

| Method | Path | | Notes |
| --- | --- | --- | --- |
| POST | `/coupons/preview/` | 🔒 | Check a code against the caller's cart; returns the discount |
| POST | `/coupons/auto/` | 🔒 | Best automatically-applicable coupon |
| POST | `/coupons/available/` | 🔒 | All vouchers the caller could use |
| GET · POST · PATCH · DELETE | `/coupons/` · `/coupons/{id}/` | 🛡️ | Admin CRUD, unpaginated |

### Wishlist — `/wishlist/` 🔒

`GET /wishlist/` · `POST /wishlist/items/` · `DELETE /wishlist/items/{item_id}/remove/` ·
`DELETE /wishlist/items/by-product/{product_id}/remove/` · `DELETE /wishlist/clear/` ·
`POST /wishlist/merge/`

### Addresses — `/addresses/` 🔒

`GET /addresses/` · `GET /addresses/{id}/` · `POST /addresses/` · `PATCH /addresses/{id}/` ·
`DELETE /addresses/{id}/` · `POST /addresses/{id}/set-default/`

### Reviews — `/reviews/`

| Method | Path | | Notes |
| --- | --- | --- | --- |
| GET | `/reviews/?product_id={id\|slug}` | 🌐 | |
| GET | `/reviews/{id}/` | 🌐 | |
| GET | `/reviews/testimonials/` | 🌐 | Landing-page carousel feed |
| POST | `/reviews/` | 🔒 | Requires a verified purchase |
| PUT · DELETE | `/reviews/{id}/` | 🔒 | Author only |
| GET | `/reviews/my-reviews/` | 🔒 | |
| GET | `/reviews/reviewable/` | 🔒 | Delivered items still eligible for a review |
| POST | `/reviews/{id}/like/` | 🔒 | Toggle helpful |
| POST | `/reviews/upload-image/` | 🔒 | |
| GET | `/reviews/admin/all/` | 🛡️ | |
| POST | `/reviews/{id}/admin/approve/` · `/admin/reject/` | 🛡️ | |
| POST | `/reviews/admin/create-external/` | 🛡️ | Author an off-platform testimonial |
| POST | `/reviews/{id}/toggle-landing/` | 🛡️ | Feature on the landing page |

### Designs — `/designs/` 🔒

`GET /designs/?product={id}` · `GET /designs/{id}/` · `POST /designs/` ·
`PATCH /designs/{id}/` · `DELETE /designs/{id}/` ·
`GET /designs/drafts/` · `GET /designs/published/` ·
`POST /designs/{id}/publish/` · `POST /designs/{id}/unpublish/`

### Design templates — `/design-templates/`

`GET` list/retrieve are 🌐 (`?template_kind=`, `?include_inactive=1` for staff);
`POST` / `PATCH` / `DELETE` are 🛡️.

### Design elements — `/design-elements/`

`GET` list/retrieve 🌐 · `GET /design-elements/providers/` · `GET /design-elements/search/?provider=&q=`
(proxies an icon provider) · write operations 🛡️.

### System fonts — `/system-fonts/`

`GET /system-fonts/?include_data=1` 🌐 (metadata only by default) ·
`GET /system-fonts/{id}/` 🌐 · `GET /system-fonts/{id}/font-data/` 🌐 (lazy blob) ·
write operations 🛡️.

### Warehouses & inventory 🛡️

| Method | Path | Notes |
| --- | --- | --- |
| GET · POST · PATCH · DELETE | `/warehouses/` · `/warehouses/{id}/` | |
| POST | `/warehouses/{id}/retire/` | |
| POST | `/warehouses/reorder-flow/` | Reorder the fulfillment chain |
| GET · POST · PATCH | `/warehouse-inventory/` · `/warehouse-inventory/{id}/` | `?warehouse=`, `?status=`, `?category=` |
| GET | `/warehouse-inventory/summary/` | Aggregate KPIs |
| GET | `/warehouse-inventory/movements/` | Ledger |
| POST | `/warehouse-inventory/{id}/receive/` | Recomputes weighted-average unit cost |
| POST | `/warehouse-inventory/{id}/adjust/` | |
| POST | `/warehouse-inventory/{id}/transfer/` | |
| GET · POST · PATCH | `/warehouse-product-movements/` | Multi-step transfer workflow |
| POST | `/warehouse-product-movements/{id}/{submit\|approve\|reject\|ship\|receive\|complete\|cancel}/` | Workflow transitions |

### Activity & notifications 🛡️

`GET /activities/?type=` · `GET /activities/recent/` ·
`GET /admin-notifications/` · `POST /admin-notifications/{id}/mark-read/` ·
`POST /admin-notifications/mark-all-read/` · `GET /admin-notifications/unread-count/`

### Auth & profile

| Method | Path | | Notes |
| --- | --- | --- | --- |
| POST | `/auth/sync-profile/` | 🔒 | Called after sign-in; runs the `ADMIN_EMAIL` check |
| GET · PATCH | `/auth/profile/` | 🔒 | |
| POST | `/auth/profile/avatar/` | 🔒 | |
| POST | `/auth/check-email-availability/` | 🔒 | |
| POST | `/auth/email-change/request/` | 🔒 | Emails a confirmation link |
| GET | `/auth/email-change/confirm/` | 🌐 | Link target; redirects to `FRONTEND_BASE_URL` |
| POST | `/auth/verify-email/` | 🔒 | |
| POST | `/auth/update-linked-email/` | 🔒 | |
| POST | `/auth/acknowledge-password-change/` | 🔒 | |
| POST | `/auth/send-password-reset/` | 🌐 | |
| POST | `/auth/staff-reset-request/` | 🌐 | Staff-initiated reset request |

### Admin

| Method | Path | | Notes |
| --- | --- | --- | --- |
| GET | `/admin/me/` | 🛡️ | Effective role + assigned warehouses |
| GET · POST | `/admin/users/` | 🛡️ | List / create staff |
| PATCH · DELETE | `/admin/users/{id}/` | 🛡️ | |
| GET | `/admin/dashboard-stats/` | 🛡️ | Totals + month-over-month growth |
| GET | `/admin/analytics/sales/` | 🛡️ | Bucketed sales aggregates; `start_date`, `end_date`, `granularity`, `week_start`, `timezone`, `compare` |
| GET · PATCH | `/admin/password-reset-requests/` | 🛡️ | |
| POST | `/admin/users/{id}/reset-password/` | 🛡️ | |

### Legacy template views

`/login/`, `/home/`, `/category/`, `/product/` render server-side templates and predate the
SPA. They are not part of the API surface. Django's own admin is at `/admin/`.

---

## 7. Frontend Structure

### State model

State is split **by kind**, not by feature:

| Kind | Owner |
| --- | --- |
| Cross-cutting client state | React Context — `AuthContext`, `CartContext`, `WishlistContext`, `ToastContext`, `AdminAnalyticsFiltersContext` |
| Server-derived data | `@tanstack/react-query` hooks in `src/hooks/` |

`CartContext` / `WishlistContext` deliberately reach into `useQueryClient()` for imperative
cache reads and invalidation while keeping their own local state — an intentional hybrid.

### `services/api.ts`

One ~3,300-line module exporting a single `apiService` object and one Axios instance. The
interceptors centralize:

- attaching the Firebase ID token per request,
- extending the timeout for upload endpoints (`UPLOAD_URL_PATTERN`),
- stripping `Content-Type` for `FormData` bodies,
- retrying idempotent GETs on 502/503/504 (`RETRYABLE_STATUS_CODES`).

Payloads are normalized by per-entity `transform*` functions (`transformProduct`,
`transformOrder`, `transformCartItem`, …) that parse Decimal strings, coerce booleans and
remap field casing. Admin calls live under the nested `apiService.admin.*` namespace, with
further namespaces for `addresses`, `reviews`, `designs`, `designTemplates`, `designElements`
and `systemFonts`.

### Route guards

- `ProtectedRoute` — authenticated customer routes (`/dashboard`, `/purchases`).
- `AdminProtectedRoute` — gates `/admin/*` on admin status.
- `SessionManager` — idle-timeout warning and auto-logout.

### Customer pages

`HomeV2` (the live landing page), `Category`, `Product`, `ProductReviews`, `SearchResults`,
`Cart`, `Checkout`, `PaymentSuccess`, `PaymentCancelled`, `Wishlist`, `Dashboard`,
`Purchases`, `Login`, `Signup`, `ForcePasswordChange`, plus static pages (`ContactUs`,
`ShippingInfo`, `Returns`, `FAQ`, `PrivacyPolicy`, `TermsOfService`, `NotFound`).

> `Home.tsx` is a legacy landing page that is **not routed**. `/` renders `HomeV2.tsx`.

### Admin panel

`AdminLayout.tsx` (~1,065 lines) owns section switching and the role→permission map, rendering
one of: dashboard, sales-analytics, orders, preorders, activities, products, add-product,
add-variant, recently-deleted, categories, designs, user-uploaded-designs,
personalization-layout, system-fonts, warehouses (overview / operating-flow / inventory /
activity), users (customers / staffs), reviews, testimonials, storefront, settings.

Sub-navigation is component state, not nested `<Route>`s.

### Conventions

- All HTTP goes through `apiService` — never call `axios` directly from a component or hook.
- Add new entity normalization as a `transform*` function rather than parsing inline.
- No code-splitting anywhere: there is no `React.lazy` and no route-level chunking. The only
  `Suspense` usage is inside the four `*3DPreview` components, for three.js asset loading.
  `React.memo` is likewise unused; `useMemo`/`useCallback` are used normally. If you introduce
  splitting or memoization, do it consistently — `Editor.tsx` and the admin panel are the two
  candidates that would actually pay for themselves.

---

## 8. The Design Editor

`src/pages/Editor.tsx` (~7,900 lines) is the largest and most complex file in the client. It
implements a canvas-based personalization editor: text and graphic layers, font selection from
the `SystemFont` library, Iconify-backed `DesignElement` graphics, warp effects, and live 3D
preview.

Supporting modules:

| File | Role |
| --- | --- |
| `components/ChoppingBoard3DPreview.tsx`, `Mug3DPreview.tsx`, `Shirt3DPreview.tsx`, `ToteBag3DPreview.tsx` | react-three-fiber previews per product type |
| `components/MugPreviewRenderer.tsx`, `ReadyMadeRenderer.tsx`, `ReadyMadeCustomizer.tsx` | 2D render paths |
| `lib/warpUtils.ts` | Text/path warp math |
| `utils/readyMadeSvg.ts` | Ready-made SVG template handling |
| `utils/materialColors.ts` | Material→colour mapping |
| `constants/elementPresets.ts` | Built-in element presets |
| `components/admin/ReadyMadeTemplateBuilder.tsx`, `pages/admin/AdminPersonalizationLayout.tsx` | Admin-side builders that emit the same payload format the editor consumes |
| `types/editor.ts` | Editor-specific types |

The editor payload format is shared: what the editor produces is what
`DesignTemplate.design_payload` and `SavedDesign.design_payload` store, and what the cart line
carries for a personalized item. Changing the shape means changing all three.

---

## 9. Design Patterns in Use

| Pattern | Where | Why |
| --- | --- | --- |
| **Singleton settings row** | `StorefrontSettings.get_solo()` | One settings object fetched via classmethod rather than a fixed-PK lookup |
| **Snapshot** | `Order` / `OrderItem` copy address, price, product name/SKU, COGS at write time | Historical orders stay accurate after catalog, address or user changes |
| **FCFS queue** | Preorder `OrderItem`s carry a queue position | Fair fulfillment as stock arrives |
| **Interceptor** | Single Axios instance in `api.ts` | Auth, retry and timeout logic in one place instead of per call site |
| **Context + react-query hybrid** | `CartContext` / `WishlistContext` | Local state plus direct `queryClient` access — intentional, not an accident |
| **Row locking** | `select_for_update()` on cart/order/inventory writes | Prevents oversell under concurrency |
| **Signal-driven notifications** | `ProductVariant.save()` → low/out-of-stock alerts | Keeps alerting out of view code |
| **Per-recipient fan-out** | `AdminNotificationRecipient` | Per-user read state and role-scoped visibility |

### Backend conventions

- Function-based views (`@api_view`) for standalone endpoints; `ViewSet`s only for
  router-registered resources.
- Handled failures return `Response({'error': '...'}, status=...)`; unexpected exceptions are
  caught and logged via `logger.exception` / `logger.warning`. (A few legacy `print()` calls
  survive in `firebase.py` and `sync_user_profile` — don't copy them.)
- Every new endpoint must set `permission_classes` explicitly. The global default is
  `AllowAny`.
- Prefer Cloudinary for new asset storage; avoid new base64-blob-in-`TextField` patterns even
  though `StorefrontSettings` and `SystemFont` still use them.
- Extend `ALLOWED_HOSTS` / `CORS_ALLOWED_ORIGINS` — never replace. Other developers depend on
  the entries already there.

---

## 10. Feature Status

### Fully backend-driven

Catalog & categories · product variants & attributes · sale pricing with scheduling ·
promotions & announcement bars · storefront settings with revision history & theme scheduling ·
Firebase auth & profile sync · address book (PSGC) · cart with guest merge · wishlist ·
checkout with stock locking · preorder FCFS queue · coupons & vouchers · PayMongo checkout &
webhooks · order lifecycle & status transitions · returns request · warehouses, inventory,
movements, transfers · weighted-average COGS · reviews with verified-purchase gating &
moderation · landing testimonials · saved designs · design templates · system fonts · design
elements · staff user management · activity audit trail · role-routed admin notifications ·
password-reset workflow · admin dashboard stats.

### Partial or known-incomplete

| Area | State |
| --- | --- |
| Sales analytics | Endpoint is **broken** (HTTP 500) — the client screen cannot load real data |
| Shipping | Hardcoded ₱0; no shipping policy exists |
| Role enforcement | Client-side only; backend checks `is_staff` |
| Production config | `DEBUG`/`SECRET_KEY`/CORS hardcoded; SQLite only |
| Frontend tests | None |

---

## 11. Testing

Backend tests use Django's runner with DRF `APITestCase`, one `tests.py` per app.

```bash
cd server
python manage.py test
```

Current state: **238 tests, all passing** (~2.5 min).

A 239th collected item, `test_serializer`, may error: `server/test_serializer.py` is an ad-hoc
script rather than a test. It calls `django.setup()` and queries the database at import time,
and the runner picks it up only because the filename matches `test*.py`. It succeeds wherever a
migrated dev database already exists and errors where one does not.

| App | Coverage |
| --- | --- |
| `orders` (2,101 lines) | Checkout, stock locking, preorder FCFS, coupons, status transitions, notifications, webhook signature/replay, courier booking — the strongest suite |
| `products` (1,386 lines) | Catalog, variants, warehouses, inventory, COGS |
| `ecommerce` (581 lines) | Auth sync, admin users, dashboard stats, sales analytics, token-rejection behaviour, rate limiting |
| `reviews` (219 lines) | Verified purchase, moderation, admin-endpoint authorization |
| `users` (41 lines) | Profile linking |
| `designs` (2 lines) | Placeholder — no coverage |

Treat `orders` and `products` as the quality bar for new backend work. Match the existing
style: one `APITestCase` subclass per behavior area, not one giant class per app.

There is **no frontend test runner**. Verify UI changes by running the dev server.

---

## 12. Known Gaps & Technical Debt

Ordered by how much they should worry you. Setup-blocking issues are covered in
[`README.md` → Known Issues](README.md#known-issues--gotchas).

### Priority 1 — correctness / security

1. **Dev-only security posture on `master`.** `DEBUG = True` and a literal `django-insecure-…`
   `SECRET_KEY` are hardcoded in `settings.py` and cannot be overridden from `.env`. This is
   `master` only — the deployment branch reads `DEBUG`, `SECRET_KEY`, `DATABASE_URL` and
   `CSRF_TRUSTED_ORIGINS` from the environment. Both **default to insecure values**, so a
   deploy that does not explicitly set `DEBUG=False` and a real `SECRET_KEY` runs with Django
   debug pages and a publicly-known signing key.
2. **Role enforcement is cosmetic.** The five-role model exists only in
   `AdminLayout.allowedSections`. Backend admin endpoints check `IsAdminUser` (`is_staff`), so
   a warehouse-staff account can call admin APIs its sidebar hides.
3. **`AllowAny` global default.** Any endpoint added without explicit `permission_classes` is
   public. Compounding this: when a ViewSet overrides `get_permissions()`, DRF ignores the
   `permission_classes=` kwarg on its `@action` decorators entirely — a decorated admin action
   on such a class is unprotected. `ReviewViewSet` uses an explicit `ADMIN_ACTIONS` set for
   this reason.
4. **Throttle counters are per-process.** DRF throttling counts through `CACHES`, which is
   `LocMemCache`. With several web workers the effective limit is roughly (rate × workers) and
   counters reset on redeploy. Adequate to blunt abuse; not a precise global limit. Point
   `CACHES` at Redis/Memcached if one is needed.

### Priority 2 — functional completeness

1. **Shipping is always ₱0.** Deliberate: fulfillment is outsourced and couriers collect the
   fee on arrival, so nothing is charged through us. The `shipping_cost` column is retained so
   historical orders stay accurate if that ever changes.
2. **`refunded` doubles as "return requested."** No dedicated status; customer-facing meaning
   diverges from the stored value.
3. **`designs` has no test coverage** (`designs/tests.py` is a placeholder) despite backing the
   most complex feature in the product.
4. **SQLite on `master`.** The deployment branch parses `DATABASE_URL` via `dj-database-url`
   and runs PostgreSQL; `master` is SQLite-only.

### Priority 3 — build & hygiene

1. **`master`'s `requirements.txt` pins `Django>=4.2,<5.0`; the project runs on Django 6.0.**
   It also omits `PyJWT`, which `ecommerce/firebase.py` imports directly and which only arrives
   transitively via `firebase-admin`. The deployment branch's copy is correct (`Django>=6.0,<6.1`
   plus `dj-database-url`, `psycopg`, `gunicorn`, `whitenoise`), so this is local-dev friction
   rather than a deploy risk.
2. **`test_serializer.py` is collected by the test runner.** It matches `test*.py` but is an
   ad-hoc script that runs a DB query at import time, so it errors on any machine without a
   migrated dev database. Renaming it would remove the trap.
3. **Dead dependencies.** `ci`, `gl-matrix`, `jspdf` and `html-to-image` are in
   `client/package.json` with zero imports. The repo root has a stray two-dependency
   `package.json`, and `server/client/` holds an orphaned `package.json`/`package-lock.json`.
4. **Dead code.** `Home.tsx` is unrouted; `server/` contains loose scripts
   (`delete_test_user.py`, `list_users.py`, `patch_models.py`, `test_serializer.py`,
   `test_email.py`) and stale artifacts (`db.sqlite3.backup`, `prod-products-backup.json`,
   `NEW MUG EDIT MODULE.txt`).
5. **No CI.** No lint/test/build gate, no migration check.
6. **Very large files.** `Editor.tsx` (~7.9k lines), `api.ts` (~3.3k), `HomeV2.tsx` (~2.8k),
   `products/views.py` (~2.3k), `ecommerce/views.py` (~2.0k) — all past the point where
   splitting would help.
7. **`server/CATEGORY_MIGRATION_README.md`** is a historical implementation summary from the
   category migration. The changelog-doc convention it belongs to has been retired; commit
   messages are the change record.

### Release checklist

- [ ] Migrations apply cleanly (`python manage.py migrate`)
- [ ] `python manage.py test` — 238 passing, no new failures
- [ ] `npm run build` succeeds
- [ ] `DEBUG=False` and a real `SECRET_KEY` are set in the deploy environment (both default to
      insecure values)
- [ ] `PAYMONGO_WEBHOOK_SECRET` is set — the webhook fails closed without it
- [ ] `GET /api/health/` returns OK
- [ ] Sign-in / sign-out works on every enabled provider
- [ ] Guest cart merges on login
- [ ] Checkout creates an order and reaches PayMongo
- [ ] Webhook marks the order paid
- [ ] Preorder queue back-fills on restock
- [ ] Review eligibility and submission work
- [ ] Admin catalog CRUD and review moderation work
- [ ] Each staff role sees only its permitted sections
- [ ] No unexpected console or API errors
