# API Optimization — Admin Side

**Scope**: All admin panel pages under `/admin/*`
**Goal**: Eliminate blanket fetches, stop re-fetching on section navigation, deduplicate with customer hooks
**Status**: ✅ Complete (Phase A1-A3 done; A4 deferred to Phase 3/4)

---

## Problems by Page

### 1. Admin Layout (`AdminLayout.tsx`) — THE BIGGEST PROBLEM

**Current architecture**: `AdminLayout` wraps ALL admin pages and fetches everything upfront on mount, then re-fetches per section.

#### Over-fetch tree:

```
AdminLayout Mount
├─ admin.me()                           ← 1 call (acceptable)
├─ useEffect [mount]:
│  ├─ admin.getAllProducts()            ← 1 call (all products, page_size=1000)
│  └─ admin.getDashboardStats()         ← 3 internal calls:
│     ├─ GET /products/                 ← REDUNDANT (same as getAllProducts)
│     ├─ GET /orders/admin/all/         ← REDUNDANT (fetched again below)
│     └─ GET /admin/users/             ← REDUNDANT (fetched again below)
├─ useEffect [activeSection]:
│  ├─ reviews → admin.reviews.getAll()  ← 1 call (all reviews)
│  ├─ orders  → admin.orders.getAll()   ← 1 call (all orders)
│  └─ users   → admin.users.getAll()    ← 1 call (all users)
├─ useEffect [dashboard]:
│  └─ refreshDashboardStats()           ← 3 calls again
```

**Result**: 9+ API calls on initial admin load, most fetching **all records** (page_size=1000).

### 2. Admin Dashboard (`AdminDashboard.tsx`)

**Current**: Modal opens and re-fetches same data already loaded by AdminLayout.

| Call | Problem |
|---|---|
| `admin.getAllProducts()` | Already fetched in AdminLayout |
| `admin.orders.getAll()` | Already fetched in AdminLayout |
| `admin.users.getAll()` | Already fetched in AdminLayout |
| `admin.activities.getRecent()` | Only unique call — keep |

### 3. Admin CRUD Operations (AdminLayout.tsx)

**Current**: After any mutation (create/update/delete product), the ENTIRE product list is re-fetched.

| Mutation | After |
|---|---|
| `admin.deleteProduct(id)` | `admin.getAllProducts()` — full re-fetch |
| `admin.updateProduct(id, data)` | `admin.getAllProducts()` — full re-fetch |
| `admin.createProduct(data)` | `admin.getAllProducts()` — full re-fetch |

---

## Admin-Specific Challenges

| Challenge | Why |
|---|---|
| **Data freshness critical** | Admin needs to see latest orders, stock changes immediately |
| **Large datasets** | Orders, products, users all fetched with `page_size=1000` |
| **Shared data with customer side** | Products, orders, reviews are same data — hooks should be shared |
| **Role-based access** | Some sections hidden per role — data fetching should respect permissions |

---

## Admin-Side Implementation Order — Status

```
Phase A1: Move admin API methods to shared hooks  ✅ DONE
  ├─ useAdmin.ts         ← single file with all admin hooks (products, orders,
  │                        users, reviews, warehouses, activities, notifications)
  ├─ useProducts.ts      ← shared with customer
  ├─ useOrders.ts        ← shared with customer
  ├─ useReviews.ts       ← shared with customer
  └─ Other customer hooks (addresses, designs, etc.)

Phase A2: Restructure AdminLayout data fetching  ✅ DONE
  └─ REMOVED blanket mount fetch (was 9+ calls on load)
  └─ CREATED per-section data loading via internal React Query hooks:
     ├─ AdminDashboard → useAdminDashboardStats(), useAdminAllProducts(),
     │                   useAdminOrders(), useAdminUsers(), useAdminRecentActivities()
     ├─ AdminOrders    → useAdminOrders(), useAdminUpdateOrderStatus()
     ├─ AdminProducts  → useAdminAllProducts(), useAdminCreateProduct(),
     │                   useAdminUpdateProduct() + onDeleteProduct callback for localStorage
     ├─ AdminUsers     → useAdminUsers(), mutations, password reset hooks
     ├─ AdminReviews   → useAdminReviews(), useAdminAllProducts(), mutations
     ├─ AdminTestimonials → useAdminReviews(), useAdminToggleLandingReview(), mutations
     └─ AdminSalesAnalytics → useAdminOrders(), useQueryClient()

Phase A3: Fix getDashboardStats triple-fetch  ✅ DONE
  └─ New backend endpoint GET /api/admin/dashboard-stats/ returns all stats
     from SQL aggregations; frontend now makes 1 call instead of 3

Phase A4: Optimistic updates for admin mutations  ⚠️ DEFERRED (future)
  ├─ Product delete → onSuccess invalidates cache (not optimistic)
  ├─ Product update → onSuccess invalidates cache (not optimistic)
  └─ Optimistic updates are a nice-to-have, not a blocker

Phase A5: Add pagination to admin list endpoints (future) ❌ NOT STARTED
  └─ Admin shouldn't fetch ALL 1000 records
  └─ Add real pagination with search/filter params
```

## Admin-Side Cache Strategy

| Endpoint | staleTime | Notes |
|---|---|---|
| `admin.me()` | 5min | Role rarely changes during session |
| `admin.getAllProducts()` | 30s | Invalidate on CRUD |
| `admin.orders.getAll()` | 15s | Needs freshness — short staleTime |
| `admin.users.getAll()` | 60s | |
| `admin.reviews.getAll()` | 60s | |
| `admin.activities.*` | 30s | |
| `admin.notifications.*` | 15s | Needs freshness |
| `admin.warehouses.*` | 60s | |
| `admin.inventory.*` | 30s | |
| `admin.storefrontSettings.*` | 5min | Only changed by admin |

## Admin Layout Restructure — Suggested Pattern

Instead of:

```tsx
// AdminLayout.tsx (current — broken)
function AdminLayout() {
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  // ...8 more states

  useEffect(() => {
    // Fetch ALL data on mount
    Promise.all([getAllProducts(), getDashboardStats()])
  }, []);

  // Render active section, pass ALL data as props
  return <AdminProducts products={products} />;
}
```

Do:

```tsx
// AdminLayout.tsx (fixed — slim)
function AdminLayout() {
  // Only layout state (sidebar, search, theme)
  // NO data fetching

  return (
    <div>
      <AdminSidebar />
      <main>
        {activeSection === 'products' && <AdminProducts />}
        {activeSection === 'orders' && <AdminOrders />}
        {activeSection === 'users' && <AdminUsers />}
        {/* Each child fetches its own data */}
      </main>
    </div>
  );
}
```

## What AdminLayout Should Still Own

- Admin role/permission resolution (`admin.me()`)
- Global search state (but not data fetching — pass down to children)
- Recently deleted products (local state, no API)
- Sidebar navigation
- Theme/dark mode toggle

## Effort: Admin Side — ✅ Complete

- **Files to create**: `useAdmin.ts` (single file with all admin hooks)
- **Files modified**: `AdminLayout.tsx` (major restructure), `AdminDashboard.tsx`, `AdminProducts.tsx`, `AdminOrders.tsx`, `AdminUsers.tsx`, `AdminReviews.tsx`, `AdminTestimonials.tsx`, `AdminSalesAnalytics.tsx`
- **Backend fixes**: `server/orders/views.py:385` — cart merge NameError (`item` → `item_data`)
- **Actual time**: ~6-8 hours
- **Remaining work**: None (optimistic updates deferred — nice-to-have)
