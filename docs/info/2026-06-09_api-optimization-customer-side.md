# API Optimization — Customer-Facing Side

**Scope**: All public pages + authenticated user pages (Home, Product, Cart, Checkout, Purchases, etc.)
**Goal**: Eliminate re-fetches on navigation, N+1 patterns, and double requests
**Status**: ✅ Complete

---

## Problems by Page — Status

### 1. Home Page (`Home.tsx`) ✅

6 API calls on every mount → 6 React Query hooks. Done.

| Call | Fix | Status |
|---|---|---|
| `getProducts({page_size:50})` | `useProducts()` with 30s staleTime | ✅ |
| `getCategories()` | `useCategories()` with 5min staleTime | ✅ |
| `reviews.getTestimonials()` | `useTestimonials()` with 5min staleTime | ✅ |
| `reviews.getAll()` | `useAllReviews()` with 60s staleTime | ✅ |
| `getCustomizableProducts()` | `useCustomizableProducts()` with 5min staleTime | ✅ |
| `getStorefrontSettings()` | `useStorefrontSettings()` with 5min staleTime | ✅ |

### 2. Product Page (`Product.tsx`) ✅

Sequential effects + fallback double-fetch resolved.

| Call | Fix | Status |
|---|---|---|
| `getProductById(slug)` | `useProductById(id)` with 30s staleTime | ✅ |
| `reviews.getByProduct(slug)` | `useReviewsByProduct(id)` with 30s staleTime | ✅ |
| `getProducts({category})` fallback | Single query — cleaner fallback | ✅ |

### 3. Category Page (`Category.tsx`) ✅

Was already using cached methods; no migration needed.

### 4. Search Results (`SearchResults.tsx`) ✅

Double-fetch + error fallback eliminated.

| Call | Fix | Status |
|---|---|---|
| `getProducts({search})` → fallback `getProducts({page_size:100})` | Single `useProducts({search: query})`, removed fallback | ✅ |
| On error: `getProducts({page_size:100})` | Removed; error boundary handles it | ✅ |

### 5. Cart Context (`CartContext.tsx`) ✅

Guest cart N+1 fixed — replaced N parallel `getProductById` calls with single batch request.

| Call | Fix | Status |
|---|---|---|
| `getProductById(item.productId)` (N per guest item) | Single `getProductsByIds()` via `/products/batch/?ids=...` | ✅ Done |
| Cart merge 500 error (Python NameError) | Fixed backend `item` → `item_data` | ✅ Backend fixed |

### 6. Wishlist Context (`WishlistContext.tsx`) ✅

Same N+1 pattern as cart — replaced with single batch request.

| Call | Fix | Status |
|---|---|---|
| `getProductById(productId)` (N per guest hydration) | Single `getProductsByIds()` via `/products/batch/?ids=...` | ✅ Done |
| `getWishlist()` | 1 per mount, acceptable | ✅ |

### 7. Checkout (`Checkout.tsx`) ✅

Profile + addresses now cached via hooks.

| Call | Fix | Status |
|---|---|---|
| `getUserProfile()` | `useUserProfile()` with session staleTime | ✅ |
| `addresses.getAll()` | `useAddresses()` with 60s staleTime | ✅ |

### 8. Purchases / Orders (`Purchases.tsx`) ✅

Triple-trigger polling cleaned up.

| Trigger | Fix | Status |
|---|---|---|
| `setInterval(fetchOrders, 15000)` | `useQuery({ refetchInterval: 15000 })` | ✅ |
| `focus` listener | Removed — React Query handles via `refetchOnWindowFocus` | ✅ |
| `visibilitychange` listener | Removed | ✅ |

### 9. Dashboard (`Dashboard.tsx`) ✅

Designs + orders now via hooks; orders polling only active on orders tab.

| Call | Fix | Status |
|---|---|---|
| `designs.list()` | `useDesigns()` with 30s staleTime | ✅ |
| `getOrders()` | `useOrders()` with `enabled: activeTab === "orders"` | ✅ |

### 10. Product Reviews Page (`ProductReviews.tsx`) ✅

Shares cache with Product page.

| Call | Fix | Status |
|---|---|---|
| `reviews.getByProduct(slug)` | `useReviewsByProduct()` — shared cache with Product page | ✅ |
| `getProductById(slug)` | `useProductById()` — shared cache with Product page | ✅ |

### 11. Editor (`Editor.tsx`) ✅

4+ fetches on load → hooks with long staleTime.

| Call | Fix | Status |
|---|---|---|
| `getCustomizableProducts()` | `useCustomizableProducts()` with 5min staleTime | ✅ |
| `systemFonts.list()` | `useSystemFonts()` with 5min staleTime | ✅ |
| `designTemplates.list()` | `useDesignTemplates()` with 5min staleTime | ✅ |
| `designElements.list()` | `useDesignElements()` with 5min staleTime | ✅ |
| `getUserProfile()` | `useUserProfile()` — shared with Checkout | ✅ |

### Bonus: Header.tsx 15s Orders Polling ✅

Root cause of `/api/orders/` being called every 15 seconds on every page.

| Issue | Fix |
|---|---|
| `setInterval(syncUnreadOrders, 15000)` calling `apiService.getOrders()` directly on every page render | Removed interval. Orders badge now updates on mount, window focus, visibility change, and dispatched `"orders-notification-updated"` event |

### Bonus: OrderTabs.tsx Separate Polling ✅

Second source of 15s orders calls.

| Issue | Fix |
|---|---|
| Manual `fetchOrders()` + `setInterval(..., 15000)` with direct API call, bypassing React Query | Replaced with `useOrders()` hook + `useEffect`-managed `setInterval(() => refetch(), 15000)` with cleanup |

---

## Implementation Phases — Actual Status

```
Phase C1: Install React Query + create query hooks          ✅ Done
  ├─ client/package.json (add @tanstack/react-query)
  ├─ main.tsx (add QueryClientProvider)
  └─ Created hooks:
      ├─ useProducts.ts (getProducts, getProductById, getProductsPaginated, useUploadProductAsset)
      ├─ useCategories.ts
      ├─ useOrders.ts
      ├─ useAddresses.ts
      ├─ useReviews.ts
      ├─ useStorefront.ts (storefront settings, customizable products)
      ├─ useDesigns.ts
      ├─ useSystemFonts.ts
      ├─ useUserProfile.ts
      └─ useAdmin.ts (bonus — created early, used in Phase 2)

Phase C2: Migrate high-traffic customer pages               ✅ Done
  ├─ Home.tsx       ← 6 calls → 6 hooks
  ├─ Product.tsx    ← 2 calls + fallback → 2 hooks + cleaner fallback
  └─ CartContext.tsx ← N+1 → React Query dedup (batch endpoint pending)

Phase C3: Migrate remaining customer pages                   ✅ Done
  ├─ Checkout.tsx   ← profile + addresses → hooks
  ├─ Purchases.tsx  ← polling mess → useQuery refetchInterval
  ├─ SearchResults.tsx ← double-fetch → single useProducts
  ├─ Dashboard.tsx  ← designs + orders → hooks
  ├─ ProductReviews.tsx ← shares cache with Product page
  ├─ WishlistContext.tsx ← hooks
  └─ Editor.tsx     ← 4 fetches → hooks with long staleTime

Phase C4: Add batch endpoint (backend)                       ✅ Done (Phase 3)
  └─ GET /api/products/batch/?ids=1,2,3 → fixes N+1 for cart + wishlist

Phase C5: Cache tuning                                       ✅ Done (Phase 4)
  └─ staleTime set per endpoint in hooks (30s, 60s, 5min)
```

---

## Cache Strategy

All staleTime values are set in the React Query hooks (not in `apiService.ts` which is now a thin transport layer).

| Endpoint | staleTime | Status |
|---|---|---|
| `getProducts` (list) | 30s (10s when searching) | ✅ Done |
| `getProductById` | 30s | ✅ Done |
| `getProductsPaginated` | 30s | ✅ Done |
| `getCategories` | 5 min | ✅ Done |
| `getStorefrontSettings` | 5 min | ✅ Done |
| `getCustomizableProducts` | 5 min | ✅ Done |
| `getTestimonials` | 5 min | ✅ Done |
| `getOrders` | 30s | ✅ Done |
| `getOrder` | 15s | ✅ Done |
| `getUserProfile` | 5 min | ✅ Done |
| `addresses.getAll` | 60s | ✅ Done |
| `reviews.getByProduct` | 30s | ✅ Done |
| `reviews.getAll` | 60s | ✅ Done |
| `designs.list` | 30s | ✅ Done |
| `systemFonts.list` | 5 min | ✅ Done |
| `designTemplates.list` | 5 min | ✅ Done |
| `designElements.list` | 5 min | ✅ Done |

---

## Total Effort

- **Hook files created**: 10
- **Page/context files modified**: ~15
- **Backend changes**: 1 bug fix (cart merge 500)
- **Estimated time spent**: ~8-10 hours
- **Outstanding**: None
