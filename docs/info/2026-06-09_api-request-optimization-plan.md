# API Request Optimization Plan

**Date**: 2026-06-09
**Scope**: Frontend → Backend API call cleanup, caching, deduplication, and request reduction

---

## Problem Overview

The frontend makes **37+ distinct API call sites** across pages, contexts, and admin panels. Only 3 of ~55 API methods have any caching or request deduplication. The result is excessive duplicate requests, N+1 patterns, and re-fetching on every navigation.

---

## Problem Inventory

### 🔴 CRITICAL (7 sites)

| # | Location | Endpoint(s) | Issue |
|---|---|---|---|
| 1 | `AdminLayout.tsx:694-695` | `admin.getAllProducts` + `admin.getDashboardStats` | **Triple-fetch**: `getDashboardStats` internally calls `GET /products/`, `GET /orders/admin/all/`, `GET /admin/users/` while `getAllProducts` separately fetches products again. Same data fetched 2x on mount. |
| 2 | `AdminLayout.tsx:714` | `admin.reviews.getAll` | No cache — re-fetches all reviews on every section switch |
| 3 | `AdminLayout.tsx:728` | `admin.orders.getAll` | No cache — re-fetches all orders on every section switch |
| 4 | `AdminLayout.tsx:742` | `admin.users.getAll` | No cache — re-fetches all users on every section switch |
| 5 | `AdminDashboard.tsx:139-144` | `admin.getAllProducts`, `admin.orders.getAll`, `admin.users.getAll`, `activities.getRecent` | **Duplicates AdminLayout fetches** — already fetched on admin mount, fetched again when dashboard modal opens |
| 6 | `Home.tsx:748-753` | `getProducts`, `getCategories`, `getTestimonials`, `reviews.getAll`, `getCustomizableProducts`, `getStorefrontSettings` (6 endpoints) | **Zero caching** (except categories). Every Home mount = 6 fresh requests. User navigates away and back = 6 more requests. |
| 7 | `CartContext.tsx:322` | `getProductById` per guest cart item | **N+1**: 10 cart items = 10 separate API calls. No cache. Also happens in `WishlistContext.tsx:86,195`. Need batch endpoint. |

### 🟡 HIGH (6 sites)

| # | Location | Endpoint(s) | Issue |
|---|---|---|---|
| 8 | `Purchases.tsx:78-82` | `getOrders` | **Polling (15s) + focus + visibilitychange** = triple trigger when returning to tab. Simultaneous duplicate requests. |
| 9 | `SearchResults.tsx:35-57` | `getProducts({search})` → fallback `getProducts({page_size:100})` | **Fallback double-fetch**: empty search results triggers full product list fetch for client-side filtering. On error, fetches all products AGAIN. |
| 10 | `Product.tsx:386-399` | `getProducts` (related products) | Try/catch fallback fires second API call when first fails |
| 11 | `AdminLayout.tsx:939,1136,1203` | `admin.getAllProducts` | Full list re-fetched after every product delete/update/save instead of local state mutation |
| 12 | `Checkout.tsx:629,648` | `getUserProfile` + `addresses.getAll` | No cache — every checkout visit = 2 fresh fetches |
| 13 | `Product.tsx:366,416` | `getProductById` + `reviews.getByProduct` | No cache — every product page visit = 2 fresh fetches. Same data also fetched in `ProductReviews.tsx:38-39`. |

### 🟢 MEDIUM (3 sites)

| # | Location | Endpoint(s) | Issue |
|---|---|---|---|
| 14 | `Editor.tsx:2420,3550,4604,4619` | `getCustomizableProducts`, `systemFonts.list`, `designTemplates.list`, `designElements.list` | No cache — re-fetches on every editor load |
| 15 | `Dashboard.tsx:143,187` | `designs.list` + `getOrders` | No cache — re-fetched on tab switch |
| 16 | `AdminUsers.tsx:73` | password reset requests | 60s polling — acceptable but could be event-driven |

---

## Current State: What Exists

### Caching (api.ts)

| Cache | TTL | Dedup | Scope |
|---|---|---|---|
| `productsCache` | 15s | ✅ | Product list queries only |
| `paginatedProductsCache` | 15s | ✅ | Paginated product queries only |
| `categoriesCache` | 60s | ✅ | All categories |
| Everything else | ❌ none | ❌ none | ~52+ methods have zero caching |

### Axios Interceptors

- ✅ Auth token injection (Bearer token from Firebase)
- ✅ Automatic retry (1 retry for 502/503/504 on GET/HEAD/OPTIONS/upload)
- ✅ 401 → token refresh → logout if refresh fails
- ❌ No response-level caching

---

## Proposed Architecture

```
┌─────────────────────────────┐
│      React Components       │
│  (Pages, Contexts, Hooks)   │
└──────────┬──────────────────┘
           │ useQuery / useMutation
           ▼
┌─────────────────────────────┐
│    TanStack React Query     │
│  - Cache (staleTime/gcTime) │
│  - Request deduplication    │
│  - Background refetch       │
│  - Pagination / infinite    │
│  - Optimistic updates       │
└──────────┬──────────────────┘
           │ calls apiService methods
           ▼
┌─────────────────────────────┐
│      apiService (axios)     │
│  - HTTP transport layer     │
│  - Auth token injection     │
│  - Retry logic              │
│  - Data transformation      │
└──────────┬──────────────────┘
           │ HTTP
           ▼
┌─────────────────────────────┐
│    Django REST Backend      │
│  (Views, Serializers, DB)   │
└─────────────────────────────┘
```

**Key principle**: `apiService.ts` becomes a thin transport layer (no caching/dedup there). All caching, dedup, and stale-while-revalidate logic moves to React Query hooks.

---

## Implementation Plan

### Phase 1: Foundation — Install & Configure React Query

**Files to touch**: `client/package.json`, `main.tsx`, create `client/src/services/queryClient.ts`

- Install `@tanstack/react-query`
- Create QueryClient with global defaults:
  - `staleTime: 30_000` (30s — data considered fresh)
  - `gcTime: 300_000` (5min — keep in cache)
  - `refetchOnWindowFocus: true` (configurable per query)
  - `retry: 1`
- Wrap app in `QueryClientProvider`

### Phase 2: Create Query Hooks

**New file**: `client/src/hooks/useProducts.ts`, `useCategories.ts`, `useOrders.ts`, `useAddresses.ts`, `useReviews.ts`, `useDesigns.ts`, `useStorefront.ts`, `useAdmin.ts`

Each hook wraps an `apiService` call in `useQuery`/`useMutation` with appropriate `staleTime`.

Example:

```ts
// useProducts.ts
export function useProducts(params?: ProductQueryParams) {
  return useQuery({
    queryKey: ["products", params],
    queryFn: () => apiService.getProducts(params),
    staleTime: params?.search ? 10_000 : 30_000,
  });
}

export function useProductById(id: number | string) {
  return useQuery({
    queryKey: ["product", id],
    queryFn: () => apiService.getProductById(id),
    staleTime: 30_000,
  });
}
```

### Phase 3: Migrate Page Components (Replace useEffect + useState)

**Target order** (highest impact first):

| Order | File | Current | Replace With |
|---|---|---|---|
| 1 | `AdminLayout.tsx` | `useEffect` + manual fetch 5+ endpoints | Admin-level `useQuery` hooks. Each section fetches its own data. Remove blanket fetch. |
| 2 | `Home.tsx` | 6 endpoints in single `useEffect` | `useProducts()`, `useCategories()`, `useStorefrontSettings()`, `useTestimonials()`, `useCustomizableProducts()`. Each cached independently. |
| 3 | `Product.tsx` | 2 `useEffect` blocks | `useProductById(id)`, `useReviewsByProduct(id)`, `useRelatedProducts(id)` |
| 4 | `Checkout.tsx` | `useEffect` for profile + addresses | `useUserProfile()`, `useAddresses()` |
| 5 | `CartContext.tsx` | N+1 `getProductById` | `useProductById` per item (React Query dedup handles same ID) + batch endpoint |
| 6 | `WishlistContext.tsx` | N+1 `getProductById` | Same as cart — use batch endpoint or React Query dedup |
| 7 | `Purchases.tsx` | Polling + focus + visibility | `useQuery` with `refetchInterval: 15000`. Auto-deduplicates. Remove manual listeners. |
| 8 | `SearchResults.tsx` | Fallback double-fetch | Single `useProducts({search: query})` query. Remove client-side fallback or move to backend. |
| 9 | `Editor.tsx` | 4+ fetches on load | `useCustomizableProducts()`, `useSystemFonts()`, `useDesignTemplates()`, `useDesignElements()` |
| 10 | `Dashboard.tsx` | `useEffect` for designs + orders | `useDesigns()`, `useOrders()` |

### Phase 4: Add Batch Endpoint (Fix N+1)

**Backend**: Add `GET /api/products/batch/?ids=1,2,3` to return multiple products in one response.

**Frontend**: Create `apiService.getProductsByIds(ids: number[])` → single network call.

**Impact**: Eliminates N+1 in `CartContext.refreshGuestCart()` and `WishlistContext` guest hydration.

### Phase 5: Fix Admin Dashboard Triple-Fetch

**Option A (Recommended)**: Create dedicated `GET /api/admin/dashboard-stats/` endpoint that returns all 3 datasets (product count, order summary, user count) in a single response. Update `getDashboardStats` to use it.

**Option B (Lighter)**: In `getDashboardStats`, reuse existing cache. If products were just fetched by `getAllProducts`, use cached data instead of fetching again.

### Phase 6: Optimistic Updates for Admin Mutations

After product CRUD in `AdminLayout.tsx`:

| Current | Better |
|---|---|
| `admin.deleteProduct(id)` → re-fetch ALL products | `useMutation` with `onMutate`: remove from cache immediately, undo on error |
| `admin.updateProduct(id, data)` → re-fetch ALL products | `useMutation` with `onMutate`: update cache immediately, undo on error |

### Phase 7: Cache Tuning & Polish

| Endpoint | Recommended `staleTime` | Notes |
|---|---|---|
| Categories | 5 min | Very rarely changes |
| Storefront settings | 5 min | Only changed via admin |
| Customizable products | 5 min | Only changed via admin |
| Testimonials | 5 min | Only changed via admin |
| Products list | 30s | Acceptable staleness |
| Product detail | 30s | Acceptable staleness |
| Reviews (by product) | 30s | Acceptable staleness |
| Orders | 15s | Needs freshness for status updates |
| Addresses | 60s | Moderate staleness OK |
| Designs list | 30s | Session-based |
| Fonts / Templates / Elements | 5 min | Very rarely changes |
| Admin: products | 30s | |
| Admin: orders | 30s | |
| Admin: users | 60s | |
| Admin: reviews | 60s | |

### Phase 8: Backend Redis Caching (Future)

If scaling becomes a concern:

- Cache `GET /api/categories/` in Redis (TTL: 5 min, invalidate on category CRUD)
- Cache `GET /api/storefront-settings/` (TTL: 5 min, invalidate on settings update)
- Cache `GET /api/products/` paginated results (TTL: 30s, invalidate on product CRUD)
- Rate limiting middleware via Redis

---

## Effort Estimate

| Phase | Description | Files Changed | Estimated Effort |
|---|---|---|---|
| 1 | Install + configure React Query | 3 | 30 min |
| 2 | Create query hooks library | ~12 files | 2-3 hours |
| 3 | Migrate page components (10 pages) | ~12 files | 4-6 hours |
| 4 | Add batch endpoint (backend + frontend) | 3 files | 1-2 hours |
| 5 | Fix admin dashboard triple-fetch | 2 files | 1 hour |
| 6 | Optimistic updates for admin mutations | 1 file | 1-2 hours |
| 7 | Cache tuning | 1 file | 30 min |
| 8 | Redis (optional, future) | varies | 1-2 days |

**Total core work (Phases 1-7)**: ~10-15 hours

---

## Risk & Mitigation

| Risk | Mitigation |
|---|---|
| React Query adds bundle size (~12KB gzipped) | Acceptable for the caching/UX benefits; tree-shakable |
| Existing `useEffect` + `useState` patterns may conflict | Migrate incrementally — old and new patterns can coexist |
| Stale data shown briefly during background refetch | `staleTime` controls this; set conservative values initially |
| Admin panel data freshness critical | Keep `staleTime` low (15-30s) for admin endpoints; use `refetchInterval` for orders |
| Guest cart validation needs fresh stock data | `staleTime: 0` for guest cart product queries or use batch endpoint with no cache |
