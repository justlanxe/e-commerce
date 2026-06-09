# API Optimization — Admin Side

**Scope**: All admin panel pages under `/admin/*`
**Goal**: Eliminate blanket fetches, stop re-fetching on section navigation, deduplicate with customer hooks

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

## Admin-Side Implementation Order

```
Phase A1: Move admin API methods to shared hooks
  ├─ useProducts.ts       ← shared with customer (admin just uses longer staleTime?)
  ├─ useOrders.ts         ← shared with customer
  ├─ useReviews.ts        ← shared with customer
  ├─ useUsers.ts          ← admin-only
  ├─ useWarehouses.ts     ← admin-only
  ├─ useAdminActivities.ts ← admin-only
  └─ useAdminNotifications.ts ← admin-only

Phase A2: Restructure AdminLayout data fetching
  └─ REMOVE blanket mount fetch (lines 687-708)
  └─ CREATE per-section data loading:
     ├─ AdminDashboard → fetches its own stats via useQuery
     ├─ AdminOrders    → fetches its own orders via useQuery
     ├─ AdminProducts  → fetches its own products via useQuery
     ├─ AdminUsers     → fetches its own users via useQuery
     └─ AdminReviews   → fetches its own reviews via useQuery

Phase A3: Fix getDashboardStats triple-fetch
  ├─ Option A: Create dedicated GET /api/admin/dashboard-stats/ endpoint
  │   Returns { productCount, orderSummary, userCount } in 1 call
  └─ Option B: Reuse existing cache in apiService
      └─ If products/orders/users already cached, don't re-fetch

Phase A4: Optimistic updates for admin mutations
  ├─ Product delete → remove from cache immediately, undo on error
  ├─ Product update → update cache immediately, undo on error
  └─ Product create → add to cache immediately, undo on error

Phase A5: Add pagination to admin list endpoints (future)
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

## Effort: Admin Side

- **Files to create**: ~6 hook files (`useUsers`, `useWarehouses`, `useAdminActivities`, `useAdminNotifications`, etc.)
- **Files to modify**: `AdminLayout.tsx` (major restructure), `AdminDashboard.tsx`, ~10 admin page files
- **Backend**: 1 new endpoint (optional — `GET /api/admin/dashboard-stats/`)
- **Estimated time**: 5-8 hours
