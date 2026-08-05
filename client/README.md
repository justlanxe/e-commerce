# Frontend — React + TypeScript + Vite

The storefront, design editor and admin panel for the KST Merchandising e-commerce platform.

Setup instructions live in the [root README](../README.md). This file covers the client's own
structure and conventions.

**Accurate as of `master` @ `ffc8db9`, verified 2026-08-05.**

---

## Stack

| Concern | Choice |
| --- | --- |
| UI | React 19, TypeScript 5.9 |
| Build | Vite 7 (requires Node 20.19+ / 22.12+) |
| Styling | Tailwind CSS 3.4 + `clsx` / `tailwind-merge` / `class-variance-authority` |
| Routing | react-router-dom 7 |
| Server state | @tanstack/react-query 5 |
| Client state | React Context — no Redux/Zustand |
| HTTP | Axios 1.13, one shared instance |
| Auth | Firebase JS SDK 12 |
| 3D | three.js + @react-three/fiber + @react-three/drei |
| Charts | Recharts 3 |
| Maps | Leaflet + react-leaflet (address pin picker) |
| Icons | lucide-react |
| Toasts | `sileo` |
| Animation | GSAP |

---

## Commands

```bash
cd client
npm install
cp .env.example .env    # then fill in the VITE_FIREBASE_* values

npm run dev             # http://localhost:5173
npm run build           # tsc -b && vite build
npm run lint
npm run preview         # serve the production build
```

`vite.config.ts` sets `strictPort: true` and `host: true` — Vite **fails** rather than picking
another port if 5173 is taken, and binds to all interfaces so phones on the same Wi-Fi can
reach it.

`npm run build` succeeds on a clean tree. `npm run dev` does not type-check (Vite skips it),
so run the build before pushing anything that a production deploy will compile.

**There is no test runner.** Verify UI changes by running the dev server and exercising the
flow in a browser.

---

## Environment

Full table in the [root README](../README.md#clientenv). Two things to know:

- The six `VITE_FIREBASE_*` keys are **validated at module load** — a missing one throws on
  startup with a named error. A placeholder key (`your-...`) skips Firebase init entirely and
  silently disables auth with a console warning.
- `VITE_API_BASE_URL` must include the **`/api` suffix** (`http://localhost:8000/api`).
  `VITE_API_URL` appears in older docs and is not read anywhere.

Vite reads `.env` at startup only — restart the dev server after editing it.

---

## Layout

```
client/src/
├── App.tsx                 # provider nesting + flat route table
├── main.tsx
├── index.css               # Tailwind entry + global styles
│
├── pages/                  # customer-facing routes
│   ├── HomeV2.tsx          # ~2.8k lines — what "/" renders
│   ├── Home.tsx            # legacy, NOT routed
│   ├── Editor.tsx          # ~7.9k lines — the design editor
│   ├── Category.tsx · Product.tsx · ProductReviews.tsx · SearchResults.tsx
│   ├── Cart.tsx · Checkout.tsx · PaymentSuccess.tsx · PaymentCancelled.tsx
│   ├── Wishlist.tsx · Dashboard.tsx · Purchases.tsx
│   ├── Login.tsx · Signup.tsx · ForcePasswordChange.tsx
│   ├── ContactUs · ShippingInfo · Returns · FAQ · PrivacyPolicy · TermsOfService · NotFound
│   └── admin/              # 27 files — the admin panel
│       ├── AdminLayout.tsx # ~1.1k lines — section switching + role→permission map
│       ├── AdminLogin.tsx
│       └── Admin*.tsx      # dashboard, orders, products, warehouses, users, designs, …
│
├── components/             # shared UI
│   ├── ProtectedRoute.tsx  # + AdminProtectedRoute
│   ├── SessionManager.tsx  # idle timeout + auto-logout
│   ├── *3DPreview.tsx      # ChoppingBoard / Mug / Shirt / ToteBag (react-three-fiber)
│   ├── ReadyMadeRenderer.tsx · ReadyMadeCustomizer.tsx · MugPreviewRenderer.tsx
│   ├── ui/                 # primitives
│   ├── tutorial/           # onboarding tour
│   └── admin/              # 31 admin-only components (tables, modals, charts)
│
├── context/                # AuthContext, CartContext, WishlistContext,
│                           # ToastContext, AdminAnalyticsFiltersContext
├── hooks/                  # react-query hooks: useProducts, useOrders, useCategories,
│                           # useDesigns, useReviews, usePromotions, useStorefront,
│                           # useAdmin, useAddresses, useAutoCoupon, useSystemFonts,
│                           # useUserProfile, useIdleTimeout, usePageTitle
├── services/
│   ├── api.ts              # ~3.3k lines — the single Axios client + apiService
│   ├── psgc.ts             # Philippine region/province/city/barangay lookup
│   └── queryClient.ts
├── types/                  # admin.ts (472 lines), editor.ts
├── lib/                    # warpUtils, orderStatus, categoryDisplay, phoneValidation,
│                           # promotionStyles, promotionDismissal, utils
├── utils/                  # materialColors, readyMadeSvg
├── constants/elementPresets.ts
├── config/                 # firebase.ts, images.ts
└── data/                   # mockBrands.ts, mockTestimonials.ts (landing-page filler)
```

---

## Conventions

Follow these when adding frontend code.

### State

State is split **by kind**, not by feature:

- **Context** owns cross-cutting client state (auth, cart, wishlist, toasts, admin filters).
- **react-query hooks in `hooks/`** own all server-derived data.

Don't introduce a third pattern. `CartContext` / `WishlistContext` deliberately reach into
`useQueryClient()` for imperative cache reads and invalidation while keeping their own local
state — that hybrid is intentional, not a mistake to clean up.

### HTTP

**Every call goes through the `apiService` object in `services/api.ts`.** Extend it with new
methods, or a new nested namespace alongside the existing `admin.*`, `addresses.*`,
`reviews.*`, `designs.*`, `designTemplates.*`, `designElements.*`, `systemFonts.*`. Never
create a second Axios instance or call `axios` directly from a component or hook — the shared
interceptors are what attach the Firebase token, extend upload timeouts, strip `Content-Type`
for `FormData`, and retry idempotent GETs on 502/503/504.

### Normalization

Response payloads are normalized by per-entity `transform*` functions (`transformProduct`,
`transformOrder`, `transformCartItem`, …) that parse Decimal strings, coerce booleans and remap
field casing. Add a `transform*` for new entity types rather than parsing inline in a hook or
component.

### Routing

- `ProtectedRoute` wraps authenticated customer routes; `AdminProtectedRoute` gates `/admin/*`.
- **Admin sub-navigation is component state** (`AdminLayout`'s `activeSection`), not nested
  `<Route>`s. Add a new admin section by extending the section union and the role→permission
  map — don't introduce a nested router.
- Role-based section visibility is **client-side only**. It is navigation, not a security
  boundary — the backend checks `is_staff` and nothing finer. See
  [`../ADMIN_SETUP.md`](../ADMIN_SETUP.md).

### Performance

There is currently **no code-splitting**: no `React.lazy`, no route-level chunking, and
`React.memo` is unused. The only `Suspense` usage is inside the four `*3DPreview` components,
for three.js asset loading. `useMemo` / `useCallback` are used normally.

If you add splitting or memoization, do it consistently rather than as a one-off. `Editor.tsx`
and the admin panel are the two candidates that would actually pay for themselves — both are
large and currently bundled with everything else.

### Dead dependencies

`ci`, `gl-matrix`, `jspdf` and `html-to-image` are listed in `package.json` with zero imports
in `src/`. Don't take their presence as a signal that they're the house choice for anything.
