# Admin & Staff Access Guide

How admin access is granted, what the five staff roles can do, and how to manage staff
accounts.

For installation see [`README.md`](README.md); for architecture see
[`PROJECT_DOCUMENTATION.md`](PROJECT_DOCUMENTATION.md).

**Accurate as of `master` @ `ffc8db9`, verified 2026-08-05.**

---

## How Authorization Works

There are two distinct layers, and it matters that you understand both:

| Layer | Mechanism | Enforced where |
| --- | --- | --- |
| **Are you staff at all?** | Django's `is_staff` flag, checked by DRF's `IsAdminUser` | **Backend** — real enforcement |
| **Which sections can you see?** | The five-role model in `AdminLayout.allowedSections` | **Client only** — cosmetic |

> ⚠️ **Roles are not enforced server-side.** Almost every admin endpoint checks
> `IsAdminUser` (i.e. `is_staff`) and nothing finer. A `warehouse-staff` account can call
> admin APIs whose UI its sidebar hides. Treat the role model as navigation, not as a
> security boundary, until per-role checks land in the views.

### The bootstrap path

Whichever account's synced email matches the `ADMIN_EMAIL` environment variable is granted
`is_staff = True` and `is_superuser = True`.

This check runs on **every** profile sync/fetch — not once at provisioning. Changing
`ADMIN_EMAIL` therefore retroactively promotes a different account the next time that person
loads their profile. The previous admin keeps their flags until you revoke them explicitly.

---

## First-Time Setup

### 1. Set the admin email

In `server/.env`:

```env
ADMIN_EMAIL=your-admin@gmail.com
```

Notes:

- Use the exact address on the Google account you will sign in with.
- It is lowercased and stripped automatically, so case and surrounding whitespace don't matter.
- Only **one** address is supported here. Additional staff are created through the admin panel
  or the CLI (below).

### 2. Restart Django

`.env` is read at startup only.

```bash
cd server
python manage.py runserver
```

### 3. Sign in

1. Go to **http://localhost:5173/admin/login**
2. Click **Sign in with Google**
3. Use the account matching `ADMIN_EMAIL`

On successful sign-in the client calls `POST /api/auth/sync-profile/`, which runs the
`ADMIN_EMAIL` check, sets the flags, and redirects you into the panel.

### 4. Verify

```bash
cd server
python manage.py shell
```

```python
from django.contrib.auth.models import User
from ecommerce.roles import get_role_for_user

user = User.objects.get(email="your-admin@gmail.com")
print(user.is_staff, user.is_superuser)   # True True
print(get_role_for_user(user))            # 'super-admin'
```

Or hit the API directly — `GET /api/admin/me/` returns your effective role and assigned
warehouses.

---

## The Five Staff Roles

Defined in `server/ecommerce/roles.py`, resolved by `get_role_for_user()`:

| Role | Backed by | Precedence |
| --- | --- | --- |
| `super-admin` | `is_superuser = True` | Wins over any group membership |
| `admin` | `is_staff = True`, no role group | Fallback for staff without a group |
| `warehouse-manager` | `is_staff` + Django group `warehouse-manager` | |
| `warehouse-staff` | `is_staff` + Django group `warehouse-staff` | |
| `graphic-designer` | `is_staff` + Django group `graphic-designer` | |
| `customer` | neither flag | Not staff |

Roles also drive **notification routing** — `orders.models.notify_admins` uses
`users_with_admin_roles()` so each staff member only receives alerts meant for their role.

### Section access matrix

From `client/src/pages/admin/AdminLayout.tsx`. ✅ = visible in the sidebar.

| Section | super-admin | admin | warehouse-manager | warehouse-staff | graphic-designer |
| --- | :-: | :-: | :-: | :-: | :-: |
| Dashboard | ✅ | ✅ | ✅ | ✅ | — |
| Sales analytics | ✅ | ✅ | ✅ | — | — |
| Orders | ✅ | ✅ | ✅ | ✅ | — |
| Preorders | ✅ | ✅ | ✅ | ✅ | — |
| Activities | ✅ | ✅ | — | — | — |
| Products | ✅ | ✅ | ✅ | ✅ | ✅ |
| Add product / Add variant | ✅ | ✅ | — | — | — |
| Recently deleted | ✅ | — | — | — | — |
| Categories | ✅ | ✅ | — | — | — |
| Designs | ✅ | ✅ | — | — | ✅ |
| User-uploaded designs | ✅ | ✅ | — | — | ✅ |
| Personalization layout | ✅ | ✅ | — | — | ✅ |
| System fonts | ✅ | ✅ | — | — | ✅ |
| Warehouses — overview | ✅ | ✅ | ✅ | ✅ | — |
| Warehouses — operating flow | ✅ | ✅ | ✅ | — | — |
| Warehouses — inventory | ✅ | ✅ | ✅ | ✅ | — |
| Warehouses — activity | ✅ | ✅ | ✅ | ✅ | — |
| Users / Customers / Staffs | ✅ | — | — | — | — |
| Reviews | ✅ | ✅ | — | — | — |
| Testimonials | ✅ | ✅ | — | — | — |
| Storefront | ✅ | — | — | — | — |
| Settings | ✅ | — | — | — | — |
| **Default landing section** | dashboard | dashboard | dashboard | dashboard | designs |

### Capability flags

Beyond section visibility, each role carries capability flags (also client-side):

| Flag | super-admin | admin | warehouse-manager | warehouse-staff | graphic-designer |
| --- | :-: | :-: | :-: | :-: | :-: |
| `canEditProducts` | ✅ | ✅ | — | — | — |
| `canDeleteProducts` | ✅ | — | — | — | — |
| `canEditCustomizableImages` | ✅ | ✅ | — | — | ✅ |
| `canAccessRecentlyDeleted` | ✅ | — | — | — | — |
| `canManageUsers` / `canAddUsers` / `canDeleteUsers` | ✅ | — | — | — | — |
| `canAccessActivities` | ✅ | ✅ | — | — | — |
| `canAccessSettings` | ✅ | — | — | — | — |
| `canViewSpendData` | ✅ | ✅ | ✅ | — | — |
| `canEditOperatingFlow` | ✅ | ✅ | — | — | — |

An unrecognized or unresolved role falls back to dashboard-only with every capability off.

---

## Managing Staff

### From the admin panel (recommended)

**Admin → Users → Staffs → Add staff.** Only `super-admin` sees this section.

Creating a staff account does several things at once (`POST /api/admin/users/`):

1. Creates a **Firebase** user with the supplied temporary password (default: `OPC1985!`),
   `email_verified=True`.
2. Creates the Django `User` with an unusable password (auth goes through Firebase).
3. Sets `is_staff` and, for the three group-backed roles, adds the Django group.
4. Optionally records assigned warehouses for warehouse roles.

The new staff member signs in at `/admin/login` with the temporary password and is routed
through `/change-password` on first login.

If Firebase user creation fails, the Django user is still created with a placeholder
`pending-admin-…` UID — the account works once Firebase is reachable, but they cannot sign in
until then. Watch the server log for `Firebase user creation failed`.

### From the CLI

```bash
cd server

python manage.py set_admin someone@example.com     # grants is_staff + is_superuser
python manage.py unset_admin someone@example.com   # revokes them
```

`set_admin` creates the Django user if it does not exist. It does **not** create a Firebase
user — that person still needs a Firebase account to sign in.

To assign one of the group-backed roles instead of super-admin:

```bash
python manage.py shell
```

```python
from django.contrib.auth.models import User, Group

user = User.objects.get(email="warehouse@example.com")
user.is_staff = True
user.is_superuser = False
user.save()

group, _ = Group.objects.get_or_create(name="warehouse-manager")
user.groups.add(group)
```

Valid group names: `warehouse-manager`, `warehouse-staff`, `graphic-designer`.

### Password resets

Two paths exist:

- **Staff-initiated** — `POST /api/auth/staff-reset-request/` files a `PasswordResetRequest`;
  a super-admin approves or denies it under **Admin → Users**
  (`GET/PATCH /api/admin/password-reset-requests/`).
- **Admin-initiated** — `POST /api/admin/users/{id}/reset-password/` resets the account's
  Firebase password directly and emails the new credentials.

---

## Admin-Protected Endpoints

Everything below requires `IsAdminUser` (`is_staff`). This is the complete admin surface;
see [`PROJECT_DOCUMENTATION.md` §6](PROJECT_DOCUMENTATION.md#6-api-reference) for parameters.

**Catalog** — write operations on `/api/products/`, `/api/categories/`, `/api/variants/`,
`/api/promotions/`, plus `/api/products/{id}/pricing-history/`,
`/api/categories/{slug}/manage-products/`, and the `upload-image` / `upload-asset` actions.

**Orders** — `GET /api/orders/admin/all/`, `POST /api/orders/{id}/admin/update-status/`,
`POST /api/orders/{id}/admin/book-delivery/`.

**Reviews** — `GET /api/reviews/admin/all/` plus the `admin/approve`, `admin/reject`,
`admin/toggle-landing` and `admin/create-external` actions. These are gated by
`ReviewViewSet.ADMIN_ACTIONS`, **not** by the `permission_classes=` kwarg on their `@action`
decorators: because the class overrides `get_permissions()`, DRF ignores that kwarg entirely.
Any new admin action here must be added to `ADMIN_ACTIONS` or it will be reachable by any
signed-in customer.

**Coupons** — full CRUD on `/api/coupons/` (the `preview` / `auto` / `available` actions are
customer-facing).

**Warehouses** — all of `/api/warehouses/`, `/api/warehouse-inventory/`,
`/api/warehouse-product-movements/`.

**Reviews** — `/api/reviews/admin/all/`, `/api/reviews/{id}/admin/approve/`,
`/api/reviews/{id}/admin/reject/`, `/api/reviews/admin/create-external/`,
`/api/reviews/{id}/toggle-landing/`.

**Designs** — write operations on `/api/design-templates/`, `/api/design-elements/`,
`/api/system-fonts/`.

**Storefront** — `PATCH /api/storefront-settings/`, `/api/storefront-settings/revisions/`,
`/api/storefront-settings/revisions/{id}/restore/`.

**Users & ops** — `/api/admin/me/`, `/api/admin/users/`, `/api/admin/users/{id}/`,
`/api/admin/dashboard-stats/`, `/api/admin/password-reset-requests/`,
`/api/admin/users/{id}/reset-password/`, `/api/activities/`, `/api/admin-notifications/`.

**Analytics** — `GET /api/admin/analytics/sales/`, staff-gated, taking `start_date`,
`end_date`, `granularity`, `week_start`, `timezone` and `compare`.

Django's built-in admin site remains at **http://localhost:8000/admin/**, but it needs a
usable Django password (`python manage.py createsuperuser`) — staff accounts created through
the panel have `set_unusable_password()` and authenticate via Firebase only.

---

## Troubleshooting

| Symptom | Cause & fix |
| --- | --- |
| "Access Denied" with the correct email | Check `ADMIN_EMAIL` for typos/extra whitespace; restart Django after editing `.env`; sign out fully and back in so the profile re-syncs. |
| Flags not updating after changing `ADMIN_EMAIL` | The check runs on profile sync. Sign out, clear the Firebase session, sign back in. |
| New staff member can't sign in | Firebase user creation may have failed — look for `Firebase user creation failed` in the server log and for a `pending-admin-…` UID on their `UserProfile`. Create the Firebase user manually and repair the UID. |
| Sidebar is missing sections you expect | Your effective role is not what you think. Check `GET /api/admin/me/`, then the [matrix](#section-access-matrix). |
| Role reverts to `super-admin` unexpectedly | `is_superuser` wins over group membership in `get_role_for_user()`. Clear `is_superuser` before assigning a group-backed role. |
| Sales analytics screen is empty or errors | Known backend bug, not your account. See above. |
| Can't reach Django's `/admin/` | Staff created via the panel have no usable Django password. Use `python manage.py createsuperuser`. |

---

## Production Notes

The security items below are **not** currently addressed on `master` — this branch is
local-development only (see
[`PROJECT_DOCUMENTATION.md` §12](PROJECT_DOCUMENTATION.md#12-known-gaps--technical-debt)).

1. Set `ADMIN_EMAIL` through the host's environment settings, never a committed file.
2. Never commit `.env` or `firebase-service-account.json` (both are gitignored).
3. Replace the hardcoded `SECRET_KEY` and set `DEBUG = False` — today both are literals in
   `settings.py` and are not read from the environment.
4. Serve admin routes over HTTPS with secure cookies and HSTS.
5. **Add server-side role checks.** Until then, every staff account effectively has full admin
   API access regardless of its assigned role.
6. Consider IP allowlisting for `/admin/*`.
7. `Activity` already provides an audit trail — make sure it is retained and reviewed.
