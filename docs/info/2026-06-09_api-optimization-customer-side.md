# API Optimization — Customer-Facing Side

**Scope**: All public pages + authenticated user pages (Home, Product, Cart, Checkout, Purchases, etc.)
**Goal**: Eliminate re-fetches on navigation, N+1 patterns, and double requests

---

## Problems by Page

### 1. Home Page (`Home.tsx`)

**Current**: Fires 6 API calls every mount (user navigates away and back = 6 more calls).

| Call | Cached? | Fix |
|---|---|---|
| `getProducts({page_size:50})` | ✅ 15s | Move to `useProducts` hook with 30s staleTime |
| `getCategories()` | ✅ 60s | Already fine, extend to 5min |
| `reviews.getTestimonials()` | ❌ | Move to `useTestimonials` hook with 5min staleTime |
| `reviews.getAll()` | ❌ | Used for review stats — move to `useAllReviews` with 60s staleTime |
| `getCustomizableProducts()` | ❌ | Move to `useCustomizableProducts` with 5min staleTime |
| `getStorefrontSettings()` | ❌ | Move to `useStorefrontSettings` with 5min staleTime |

### 2. Product Page (`Product.tsx`)

**Current**: 2 sequential `useEffect` blocks, plus a related-products fallback double-fetch.

| Call | Cached? | Fix |
|---|---|---|
| `getProductById(slug)` | ❌ | `useProductById(id)` with 30s staleTime |
| `reviews.getByProduct(slug)` | ❌ | `useReviewsByProduct(id)` with 30s staleTime |
| `getProducts({category})` fallback to `getProducts({page_size:5})` | ❌ | Single query — remove fallback or use broader params |

### 3. Category Page (`Category.tsx`)

| Call | Cached? | Fix |
|---|---|---|
| `getCategories()` | ✅ 60s | Already fine |
| `getProductsPaginated({category, page})` | ✅ 15s | Already fine, consider extending to 30s |

**Low priority** — already has cache + dedup.

### 4. Search Results (`SearchResults.tsx`)

**Current**: Double-fetch on empty results + triple-fetch on error.

| Call | Fix |
|---|---|
| `getProducts({search})` → if empty, `getProducts({page_size:100})` | Single `useProducts({search: query})`. Remove client-side fallback entirely. If backend search is weak, improve backend search instead. |
| On error: `getProducts({page_size:100})` again | Remove this fallback. Let error boundary handle it. |

### 5. Cart Context (`CartContext.tsx`)

**Current**: `refreshGuestCart()` calls `getProductById` once per cart item.

| Call | Count | Fix |
|---|---|---|
| `getProductById(item.productId)` | N per guest cart item | **Option A**: React Query dedup handles same product IDs (if 2 items = same product, only 1 call). **Option B (Better)**: Add batch endpoint `GET /api/products/batch/?ids=1,2,3` → 1 call total. |
| `getCart()` | 1 per mount | Acceptable, already single call |

### 6. Wishlist Context (`WishlistContext.tsx`)

Same N+1 pattern as cart for guest wishlist hydration.

| Call | Count | Fix |
|---|---|---|
| `getProductById(productId)` | N per guest hydration | Same batch endpoint fix as cart |
| `getWishlist()` | 1 per mount | Acceptable |

### 7. Checkout (`Checkout.tsx`)

**Current**: Fetches profile + addresses on every visit.

| Call | Cached? | Fix |
|---|---|---|
| `getUserProfile()` | ❌ | `useUserProfile()` with session-length staleTime (only changes on profile update) |
| `addresses.getAll()` | ❌ | `useAddresses()` with 60s staleTime |

### 8. Purchases / Orders (`Purchases.tsx`)

**Current**: Polling (15s) + focus + visibilitychange = triple trigger.

| Trigger | Fix |
|---|---|
| `setInterval(fetchOrders, 15000)` | Replace with `useQuery({ queryKey: ['orders'], refetchInterval: 15000 })` — single source, no duplicates |
| `window.addEventListener('focus', ...)` | Remove — React Query handles this via `refetchOnWindowFocus` |
| `document.addEventListener('visibilitychange', ...)` | Remove — React Query handles this |

### 9. Dashboard (`Dashboard.tsx`)

| Call | Cached? | Fix |
|---|---|---|
| `designs.list()` | ❌ | `useDesigns()` with 30s staleTime |
| `getOrders()` | ❌ | `useOrders()` with 15s staleTime |
| `updateLinkedEmail()` | Mutation | Acceptable |

### 10. Product Reviews Page (`ProductReviews.tsx`)

| Call | Fix |
|---|---|
| `reviews.getByProduct(slug)` | Same hook as Product page (`useReviewsByProduct`) — cache is shared = no duplicate |
| `getProductById(slug)` | Same hook as Product page (`useProductById`) — cache is shared = no duplicate |

### 11. Editor (`Editor.tsx`)

| Call | Cached? | Fix |
|---|---|---|
| `getCustomizableProducts()` | ❌ | `useCustomizableProducts()` with 5min staleTime |
| `systemFonts.list()` | ❌ | `useSystemFonts()` with 5min staleTime |
| `designTemplates.list()` | ❌ | `useDesignTemplates()` with 5min staleTime |
| `designElements.list()` | ❌ | `useDesignElements()` with 5min staleTime |
| `getUserProfile()` | ❌ | `useUserProfile()` — shared with Checkout |

---

## Customer-Side Implementation Order

```
Phase C1: Install React Query + create query hooks
  ├─ client/package.json (add @tanstack/react-query)
  ├─ main.tsx (add QueryClientProvider)
  └─ Create hooks:
      ├─ useProducts.ts (getProducts, getProductById, getProductsPaginated)
      ├─ useCategories.ts
      ├─ useOrders.ts
      ├─ useAddresses.ts
      ├─ useReviews.ts
      ├─ useStorefront.ts (storefront settings, testimonials, customizable products)
      ├─ useDesigns.ts
      ├─ useSystemFonts.ts
      └─ useUserProfile.ts

Phase C2: Migrate high-traffic customer pages
  ├─ Home.tsx       ← 6 calls → 6 hooks, big win
  ├─ Product.tsx    ← 2 calls + fallback → 2 hooks + cleaner fallback
  └─ CartContext.tsx ← N+1 → batch endpoint + React Query dedup

Phase C3: Migrate remaining customer pages
  ├─ Checkout.tsx   ← profile + addresses → hooks
  ├─ Purchases.tsx  ← polling mess → useQuery refetchInterval
  ├─ SearchResults.tsx ← double-fetch → single useProducts
  ├─ Dashboard.tsx  ← designs + orders → hooks
  ├─ ProductReviews.tsx ← shares cache with Product page
  ├─ WishlistContext.tsx ← batch endpoint + hooks
  └─ Editor.tsx     ← 4 fetches → hooks with long staleTime

Phase C4: Add batch endpoint (backend)
  └─ GET /api/products/batch/?ids=1,2,3 → fixes N+1 for cart + wishlist

Phase C5: Cache tuning
  └─ Adjust staleTime per endpoint (see table below)
```

## Customer-Side Cache Strategy

| Endpoint | staleTime | gcTime | refetchOnWindowFocus |
|---|---|---|---|
| `getProducts` (list) | 30s | 5min | true |
| `getProductById` | 30s | 5min | true |
| `getProductsPaginated` | 30s | 5min | true |
| `getCategories` | 5min | 10min | false |
| `getStorefrontSettings` | 5min | 10min | false |
| `getCustomizableProducts` | 5min | 10min | false |
| `getTestimonials` | 5min | 10min | false |
| `getOrders` | 15s | 5min | true |
| `getUserProfile` | 5min | session | false |
| `addresses.getAll` | 60s | 5min | false |
| `reviews.getByProduct` | 30s | 5min | false |
| `reviews.getAll` | 60s | 5min | false |
| `designs.list` | 30s | 5min | false |
| `systemFonts.list` | 5min | 10min | false |
| `designTemplates.list` | 5min | 10min | false |
| `designElements.list` | 5min | 10min | false |
| Cart mutations | n/a | n/a | n/a (invalidate orders cache on success) |

## Effort: Customer Side

- **Files to create**: ~12 hook files
- **Files to modify**: ~12 page/context files + main.tsx + package.json
- **Backend**: 1 new endpoint (batch products)
- **Estimated time**: 6-10 hours
