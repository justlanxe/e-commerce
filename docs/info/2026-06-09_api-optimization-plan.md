# API Optimization Plan — Main Roadmap

**Date**: 2026-06-09
**Scope**: Frontend → Backend API call cleanup across the entire application

---

## Documents in This Series

| Document | What It Covers |
|---|---|
| **← You are here** | Main roadmap — architecture, phases, dependencies, timeline |
| [Customer Side](2026-06-09_api-optimization-customer-side.md) | Home, Product, Cart, Checkout, Purchases, Search, Dashboard, Editor, Wishlist, Reviews |
| [Admin Side](2026-06-09_api-optimization-admin-side.md) | AdminLayout restructure, AdminDashboard, all admin CRUD pages |

---

## Architecture

### Current (problematic)

```
Page/Context                  Backend
├─ useEffect [mount]          ├─ GET /api/products/
│  ├─ apiService.getProducts()│  GET /api/categories/
│  ├─ apiService.get...()     │  GET /api/reviews/
│  └─ ... (6 calls raw)       │  GET /api/...
└─                            └─
  No cache (except 3 methods)    No dedup
  Re-fetches on every nav         N+1 for cart/wishlist
```

### Target

```
Page/Context                             React Query Layer              Backend
├─ useProducts()          ──→            ├─ cache (30s stale)           ├─ GET /api/products/
├─ useCategories()        ──→            ├─ dedup (same key=1 call)     ├─ GET /api/categories/
├─ useOrders()            ──→            ├─ background refetch          ├─ GET /api/orders/
├─ useReviews()           ──→            ├─ refetchInterval (polling)   ├─ GET /api/reviews/
└─ useMutation()          ──→            └─ optimistic updates          └─ POST/PATCH/DELETE
```

---

## Phase Roadmap

### Phase 0: Foundation (Shared — Both Tracks)

Install React Query, create shared hooks. **Everything depends on this.**

| Step | What | Files |
|---|---|---|
| 0.1 | Install `@tanstack/react-query` | `client/package.json` |
| 0.2 | Create QueryClient + wrap app | `client/src/main.tsx` |
| 0.3 | Create shared query hooks | `client/src/hooks/*.ts` |

**Shared hooks to create** (used by BOTH customer + admin):

| Hook | Wraps | Used By |
|---|---|---|
| `useProducts` | `getProducts`, `getProductsPaginated` | Home, Category, Search, AdminLayout |
| `useProductById` | `getProductById` | Product, Cart, Wishlist, Editor |
| `useCategories` | `getCategories` | Home, Category, AdminLayout |
| `useOrders` | `getOrders`, `admin.orders.getAll` | Purchases, Dashboard, AdminLayout |
| `useReviews` | `reviews.*` | Product, ProductReviews, AdminLayout |
| `useAddresses` | `addresses.*` | Checkout |
| `useUserProfile` | `getUserProfile`, `updateUserProfile` | Checkout, Editor, AuthContext |
| `useStorefront` | `getStorefrontSettings`, `getTestimonials`, `getCustomizableProducts` | Home, Editor |
| `useDesigns` | `designs.*` | Dashboard, Editor |
| `useSystemFonts` | `systemFonts.*` | Editor, Admin |

---

### Phase 1: Customer-Side Migration

**See full detail**: [Customer-Side Plan](2026-06-09_api-optimization-customer-side.md)

| Step | Page | Fixes | Impact | Status |
|---|---|---|---|---|---|
| 1.1 | **Home** | 6 raw calls → 6 cached hooks | Eliminates re-fetch on every navigation back | ✅ Done |
| 1.2 | **Product** | 2 calls + fallback → 2 hooks + cleaner fallback | Shares cache with ProductReviews page | ✅ Done |
| 1.3 | **CartContext** | N+1 `getProductById` → batch endpoint + React Query dedup | 10 items = 1 call instead of 10 | ✅ Done |
| 1.4 | **WishlistContext** | Same N+1 fix | Same improvement | ✅ Done |
| 1.5 | **Checkout** | profile + addresses → hooks | No re-fetch on every checkout visit | ✅ Done |
| 1.6 | **Purchases** | Polling + focus + visibility → `refetchInterval` | Eliminates double-fetch on tab return | ✅ Done |
| 1.7 | **SearchResults** | Double-fetch fallback → single query | No more cascade of requests | ✅ Done |
| 1.8 | **Dashboard** | designs + orders → hooks | Tab switch no longer re-fetches | ✅ Done |
| 1.9 | **ProductReviews** | Same hooks as Product page | Cache shared = zero duplicate calls | ✅ Done |
| 1.10 | **Editor** | 4+ fetches → hooks with long staleTime | Fast reloads | 🔜 Pending |

**Effort**: ~6-10 hours

---

### Phase 2: Admin-Side Migration

**See full detail**: [Admin-Side Plan](2026-06-09_api-optimization-admin-side.md)

| Step | Page | Fixes | Impact |
|---|---|---|---|
| 2.1 | **AdminLayout** | Remove blanket mount fetch | Eliminates 9+ calls on every admin load |
| 2.2 | **AdminDashboard** | Remove redundant re-fetches | Shares cache with AdminLayout |
| 2.3 | **Per-section loading** | Each section fetches own data via hooks | No re-fetch on section switch |
| 2.4 | **Admin CRUD** | Optimistic updates instead of full re-fetch | Instant UI, 1 network call instead of full list re-fetch |
| 2.5 | **Admin auth/role** | Keep `admin.me()` — move to hook | Minor cleanup |

**Effort**: ~5-8 hours

---

### Phase 3: Backend Improvements (Enables Both Tracks)

| Step | What | Enables |
|---|---|---|
| 3.1 | `GET /api/products/batch/?ids=1,2,3` | N+1 fix in CartContext + WishlistContext |
| 3.2 | (Optional) `GET /api/admin/dashboard-stats/` | Single-call stats for admin dashboard |

**Effort**: ~1-3 hours

---

### Phase 4: Polish (Both Tracks)

| Step | What |
|---|---|
| 4.1 | Tune staleTime per endpoint |
| 4.2 | Add loading skeletons where queries are fetching |
| 4.3 | Remove old `useEffect` + `useState` patterns |
| 4.4 | Clean up old cache maps in `apiService.ts` (productsCache, categoriesCache) |

**Effort**: ~1-2 hours

---

## Dependency Flow

```
Phase 0: Foundation
├── Install React Query
├── Create QueryClient
└── Create shared hooks
      │
      ├──────────────────────────────────┐
      ▼                                  ▼
Phase 1: Customer Side           Phase 2: Admin Side
├── Home                          ├── AdminLayout restructure
├── Product                       ├── AdminDashboard cleanup
├── Cart/Wishlist (needs Phase 3) ├── Admin CRUD optimistic updates
├── Checkout                      ├── Per-section hooks
├── Purchases                     └──
├── SearchResults
├── Dashboard
└── Editor
      │                              │
      └──────────┬───────────────────┘
                 ▼
          Phase 3: Backend
          ├── Batch endpoint
          └── Dashboard stats endpoint
                 │
                 ▼
          Phase 4: Polish
          ├── Cache tuning
          ├── Loading states
          └── Dead code cleanup
```

**Phases 1 and 2 can run in parallel** after Phase 0 is done. They share hooks but touch different files.

---

## Summary Timeline

| Phase | Description | Dependencies | Effort | Parallelizable |
|---|---|---|---|---|
| 0 | Foundation (React Query + hooks) | None | 2-3h | No |
| 1 | Customer-side migration | Phase 0 | 6-10h | ✅ With Phase 2 |
| 2 | Admin-side migration | Phase 0 | 5-8h | ✅ With Phase 1 |
| 3 | Backend improvements | None (can start anytime) | 1-3h | ✅ With Phase 1/2 |
| 4 | Polish & tuning | Phase 1, 2, 3 | 1-2h | No |
| **Total** | | | **~15-26h** | |

---

## Risk & Mitigation

| Risk | Mitigation |
|---|---|
| React Query adds bundle size (~12KB gzipped) | Acceptable for caching/UX benefits |
| Old `useEffect` patterns conflict with new hooks | Migrate incrementally — both can coexist |
| Stale data during background refetch | Conservative `staleTime` values |
| Admin needs fresh data | Short `staleTime` (15-30s) for admin queries |
| Guest cart needs current stock | `staleTime: 0` for guest product queries |
| Guest checkout not supported | Current checkout requires saved address → auth. Backend needs inline shipping + order creation without auth. See note below. |

## Notes / Edge Cases

### Guest Checkout (Not Yet Supported)
Checkout currently requires authentication because:
1. `POST /api/addresses/` creates a saved address tied to a user account
2. `POST /api/orders/` requires `address_id` referencing a saved address + authenticated user

To support guest checkout, the backend would need:
- Accept inline shipping details in the order payload (no saved address required)
- Allow order creation without auth (or auto-create guest account)
- PayMongo webhook can handle post-payment account creation

**Left as future work** — not blocking the React Query migration.
