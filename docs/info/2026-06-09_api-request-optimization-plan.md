# API Request Optimization Plan

**Date**: 2026-06-09 (Updated 2026-06-11)
**Scope**: Frontend → Backend API call cleanup, caching, deduplication, and request reduction

---

## Problem Overview

The frontend makes **37+ distinct API call sites** across pages, contexts, and admin panels. Only 3 of ~55 API methods have any caching or request deduplication. The result is excessive duplicate requests, N+1 patterns, and re-fetching on every navigation.

---

## Problem Inventory — Updated Status

### 🔴 CRITICAL (7 sites)

| # | Location | Endpoint(s) | Issue | Status |
|---|---|---|---|---|
| 1 | ~~`AdminLayout.tsx`~~ | ~~`admin.getAllProducts` + `admin.getDashboardStats`~~ | **Triple-fetch**: removed blanket mount fetch entirely | ✅ Phase 2 |
| 2 | ~~`AdminLayout.tsx`~~ | ~~`admin.reviews.getAll`~~ | Re-fetches on section switch — moved to AdminReviews as internal hook | ✅ Phase 2 |
| 3 | ~~`AdminLayout.tsx`~~ | ~~`admin.orders.getAll`~~ | Re-fetches on section switch — moved to AdminOrders as internal hook | ✅ Phase 2 |
| 4 | ~~`AdminLayout.tsx`~~ | ~~`admin.users.getAll`~~ | Re-fetches on section switch — moved to AdminUsers as internal hook | ✅ Phase 2 |
| 5 | ~~`AdminDashboard.tsx`~~ | ~~`admin.getAllProducts`, `admin.orders.getAll`, `admin.users.getAll`, `activities.getRecent`~~ | **Duplicates AdminLayout fetches** — now self-contained with internal hooks | ✅ Phase 2 |
| 6 | ~~`Home.tsx:748-753`~~ | 6 endpoints | **Zero caching** (except categories) | ✅ Done |
| 7 | `CartContext.tsx` | `getProductById` per guest cart item | **N+1**: 10 cart items = 10 separate API calls → replaced with single `/products/batch/?ids=...` call | ✅ Done |

### 🟡 HIGH (6 sites)

| # | Location | Endpoint(s) | Issue | Status |
|---|---|---|---|---|
| 8 | ~~`Purchases.tsx:78-82`~~ | `getOrders` | **Polling (15s) + focus + visibilitychange** | ✅ Done |
| 9 | ~~`SearchResults.tsx:35-57`~~ | `getProducts({search})` → fallback `getProducts({page_size:100})` | **Fallback double-fetch** | ✅ Done |
| 10 | ~~`Product.tsx:386-399`~~ | `getProducts` (related products) | Try/catch fallback fires second API call | ✅ Done |
| 11 | ~~`AdminLayout.tsx`~~ | ~~`admin.getAllProducts`~~ | Full list re-fetched after every product delete/update/save — now invalidated via React Query cache | ✅ Phase 2 |
| 12 | ~~`Checkout.tsx:629,648`~~ | `getUserProfile` + `addresses.getAll` | No cache — every checkout visit = 2 fresh fetches | ✅ Done |
| 13 | ~~`Product.tsx:366,416`~~ | `getProductById` + `reviews.getByProduct` | No cache — re-fetched on every page visit | ✅ Done |

### 🟢 MEDIUM (3 sites)

| # | Location | Endpoint(s) | Issue | Status |
|---|---|---|---|---|
| 14 | ~~`Editor.tsx`~~ | `getCustomizableProducts`, `systemFonts.list`, `designTemplates.list`, `designElements.list` | No cache — re-fetches on every editor load | ✅ Done |
| 15 | ~~`Dashboard.tsx`~~ | `designs.list` + `getOrders` | No cache — re-fetched on tab switch | ✅ Done |
| 16 | ~~`AdminUsers.tsx:73`~~ | ~~password reset requests~~ | 60s polling via `useAdminPasswordResetRequests()` with refetchInterval | ✅ Phase 2 |

### Bonus Fixes (Not in Original Plan)

| Location | Issue | Fix |
|---|---|---|
| `Header.tsx` | 15s `setInterval` calling `apiService.getOrders()` on every page | Removed interval — now event-driven (mount, focus, "orders-notification-updated" event) |
| `OrderTabs.tsx` | Separate 15s `setInterval` + manual fetch, bypassing React Query | Replaced with `useOrders()` hook + `useEffect` interval |
| `Dashboard.tsx` | `ordersQuery.refetch()` in event listener bypassed `enabled` flag | Guarded with `if (activeTab === "orders")` |
| `server/orders/views.py:385` | Cart merge 500 error (undefined `item` variable) | Fixed `item` → `item_data` |

---

## Current State

### Caching — All via React Query

`apiService.ts` is now a thin transport layer — no caching or dedup logic. All caching is handled by React Query hooks with per-endpoint staleTime configuration.

| Layer | Mechanism | Status |
|---|---|---|
| React Query hooks | `staleTime` per endpoint (30s, 60s, 5min) | ✅ Done |
| `apiService.ts` | No caching — pure HTTP calls | ✅ Cleaned up |

### React Query Hooks Created

| Hook | Status | Notes |
|---|---|---|
| `useProducts.ts` | ✅ Done | getProducts, getProductById, getProductsPaginated, useUploadProductAsset |
| `useCategories.ts` | ✅ Done | getCategories |
| `useOrders.ts` | ✅ Done | getOrders, getOrder, useCreateOrder, useMarkOrderDelivered, usePayOrderNow, useVerifyPaymongoPayment, useRequestOrderReturn, useConfirmOrderReceived, useUpdateOrderStatus |
| `useAddresses.ts` | ✅ Done | getAll, create, update, delete |
| `useReviews.ts` | ✅ Done | getByProduct, getAll, create, update, delete, getTestimonials |
| `useDesigns.ts` | ✅ Done | list, get, create, update, delete, designTemplates, designElements |
| `useStorefront.ts` | ✅ Done | getStorefrontSettings, getCustomizableProducts |
| `useUserProfile.ts` | ✅ Done | getUserProfile, updateUserProfile |
| `useSystemFonts.ts` | ✅ Done | list |
| `useAdmin.ts` | ✅ Done | Products CRUD, orders, users, reviews, warehouses, activities, notifications, dashboard stats |

---

## Proposed Architecture

```
Page/Context                             React Query Layer              Backend
├─ useProducts()          ──→            ├─ cache (30s stale)           ├─ GET /api/products/
├─ useCategories()        ──→            ├─ dedup (same key=1 call)     ├─ GET /api/categories/
├─ useOrders()            ──→            ├─ background refetch          ├─ GET /api/orders/
├─ useReviews()           ──→            ├─ refetchInterval (polling)   ├─ GET /api/reviews/
└─ useMutation()          ──→            └─ optimistic updates          └─ POST/PATCH/DELETE
```

**Key principle**: `apiService.ts` becomes a thin transport layer (no caching/dedup there). All caching, dedup, and stale-while-revalidate logic moves to React Query hooks.

---

## Phase Roadmap — Updated

### ✅ Phase 0: Foundation

Install React Query, create shared hooks.

| Step | What | Status |
|---|---|---|
| 0.1 | Install `@tanstack/react-query` | ✅ Done |
| 0.2 | Create QueryClient + wrap app | ✅ Done |
| 0.3 | Create shared query hooks (10 hook files) | ✅ Done |

### ✅ Phase 1: Customer-Side Migration

All customer-facing pages migrated to React Query hooks.

| Step | Page | Status |
|---|---|---|
| 1.1 | Home (6 calls → 6 hooks) | ✅ Done |
| 1.2 | Product (2 calls + fallback → 2 hooks) | ✅ Done |
| 1.3 | CartContext (N+1 → batch endpoint) | ✅ Done |
| 1.4 | WishlistContext (N+1 → hooks) | ✅ Done |
| 1.5 | Checkout (profile + addresses → hooks) | ✅ Done |
| 1.6 | Purchases (polling → refetchInterval) | ✅ Done |
| 1.7 | SearchResults (double-fetch → single query) | ✅ Done |
| 1.8 | Dashboard (designs + orders → hooks) | ✅ Done |
| 1.9 | ProductReviews (shared cache) | ✅ Done |
| 1.10 | Editor (4+ fetches → hooks) | ✅ Done |

### ✅ Phase 2: Admin-Side Migration

All admin pages migrated to internal React Query hooks. AdminLayout restructured — removed blanket mount fetch, per-section re-fetches, and prop drilling.

| Step | Page | Status |
|---|---|---|
| 2.1 | AdminLayout restructure — removed all data fetching, state, CRUD handlers; kept permissions, recently-deleted, search, sidebar, theme | ✅ Done |
| 2.2 | AdminDashboard — self-contained with internal hooks (stats, products, orders, users, activities) | ✅ Done |
| 2.3 | AdminProducts — internal hooks + soft-delete callback for recently-deleted system | ✅ Done |
| 2.4 | AdminOrders — internal hooks + order status mutation | ✅ Done |
| 2.5 | AdminUsers — internal hooks + password reset + RBAC | ✅ Done |
| 2.6 | AdminReviews — internal hooks + create/approve/reject/delete mutations | ✅ Done |
| 2.7 | AdminTestimonials — internal hooks + landing page toggle | ✅ Done |
| 2.8 | AdminSalesAnalytics — internal `useAdminOrders()` + `useQueryClient()` | ✅ Done |

### ✅ Phase 3: Backend Improvements

| Step | What | Status |
|---|---|---|
| 3.1 | `GET /api/products/batch/?ids=1,2,3` (N+1 fix) | ✅ Done |
| 3.2 | `GET /api/admin/dashboard-stats/` | ✅ Done |

### ✅ Phase 4: Polish

| Step | What | Status |
|---|---|---|
| 4.1 | Tune staleTime per endpoint | ✅ Done (already configured in hooks) |
| 4.2 | Remove old cache maps in apiService.ts | ✅ Done |

---

## Dependency Flow

```
Phase 0: Foundation (DONE)
├── Install React Query
├── Create QueryClient
└── Create shared hooks
      │
      ├──────────────────────────────────┐
      ▼                                  ▼
Phase 1: Customer Side (DONE)    Phase 2: Admin Side (DONE)
├── Home                          ├── AdminLayout restructure
├── Product                       ├── AdminDashboard cleanup
├── Cart/Wishlist                 ├── AdminProducts cleanup
├── Checkout                      ├── AdminOrders cleanup
├── Purchases                     ├── AdminUsers cleanup
├── SearchResults                 ├── AdminReviews cleanup
├── Dashboard                     ├── AdminTestimonials cleanup
└── Editor                        └── AdminSalesAnalytics cleanup
      │                              │
      └──────────┬───────────────────┘
                 ▼
           Phase 3: Backend (DONE)
           ├── Batch endpoint
           └── Dashboard stats endpoint
                  │
                  ▼
           Phase 4: Polish (DONE)
           ├── Cache tuning
           ├── Loading states
           └── Dead code cleanup
```

---

## Summary Timeline

| Phase | Description | Effort | Status |
|---|---|---|---|---|
| 0 | Foundation (React Query + hooks) | 2-3h | ✅ Done |
| 1 | Customer-side migration | 6-10h | ✅ Done |
| **2** | **Admin-side migration** | **5-8h** | **✅ Done** |
| 3 | Backend improvements | 1-3h | ✅ Done |
| 4 | Polish & tuning | 1-2h | ✅ Done |
| **Total remaining** | | **~0h** | 🎉 Complete |

---

## Risk & Mitigation

| Risk | Mitigation |
|---|---|
| React Query adds bundle size (~12KB gzipped) | Acceptable for caching/UX benefits |
| Old `useEffect` patterns conflict with new hooks | Migrate incrementally — both can coexist |
| Stale data during background refetch | Conservative `staleTime` values |
| Admin needs fresh data | Short `staleTime` (15-30s) for admin queries |
| Guest cart needs current stock | `staleTime: 0` for guest product queries |
