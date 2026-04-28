# Role-Based Warehouse Scoping — Implementation Summary (Completed)

**Status:** Completed. Backend M2M field + API serialization + validation wired; frontend scope filtering + picker locking + admin user form multi-select implemented.

**Related work:** Steps 1, 2a, 2b of the product/inventory logic rework (see `docs/info/` latest work summaries and commit history around the `AdminWarehouses`, `AddProductForm`, and `ProductCreateSerializer` changes).

---

## 1. Goal

Make the **same UI flow** consistent across Super Admin, Admin, and Manager roles, while scoping what warehouses each user can write to:

| Role | Warehouse visibility | Warehouse editing |
|---|---|---|
| **Super Admin** | All warehouses | All warehouses |
| **Admin** | All warehouses (read) | Only warehouses assigned to them |
| **Manager** | Only warehouses assigned to them | Only warehouses assigned to them |

The **UI is identical for every role** — the only difference is the contents of the warehouse dropdown and whether the field is locked. This is the "standard flow" the user requested so that a Super Admin training staff demonstrates the exact same steps everyone else performs.

## 2. Why this is deferred

Currently, the backend has **no concept of "which warehouse an admin is assigned to"**. All admin users see every warehouse. To do real scoping we need a data model change + migration + API filtering. The frontend plumbing is ready to consume that data once it exists.

## 3. Scope of backend changes

### 3.1 Model

In `@/Users/mark/Desktop/ORACLE PROJECTS/e-commerce/server/products/models.py` (or wherever the admin user profile lives — currently the role is resolved via `apiService.admin.users.getAll()` so there is already an `AdminUser`-like record), add:

```python
class AdminUser(models.Model):
    # ... existing fields
    assigned_warehouses = models.ManyToManyField(
        Warehouse,
        blank=True,
        related_name="assigned_admins",
        help_text="Warehouses this admin can create/edit inventory for. Leave empty for super-admins.",
    )
```

Constraints (enforced in `clean()` or a signal):
- Super Admin: `assigned_warehouses` can be empty (treated as "all").
- Admin: may have 1+ warehouses.
- Manager: must have **exactly one** warehouse.

### 3.2 Migration

Standard `makemigrations` + `migrate`. Seed any existing Managers with a default warehouse so existing records don't break invariants.

### 3.3 API

- Extend `GET /api/admin/users/me/` (or whatever the current profile endpoint is) to return `assigned_warehouse_ids: number[]`.
- On `POST/PATCH /api/admin/inventory/` and `POST /api/products/` (with `initial_inventory`), validate on the server that the chosen `warehouse` is in the caller's `assigned_warehouses` (unless Super Admin).
- On `GET /api/admin/warehouses/`, optionally filter by `assigned_warehouses` for non-super-admin roles, or return all with a `can_edit: bool` flag per row.

### 3.4 Django admin

Add an inline on the admin user detail page for managing `assigned_warehouses`. Super Admin only.

## 4. Scope of frontend changes

All of these are **additive** to the current forms. No restructuring needed.

### 4.1 Propagate role + scope

Thread through from `AdminLayout`:

```tsx
<AdminWarehousesInventory
  currentAdminRole={currentAdminRole}
  scopedWarehouseIds={assignedWarehouseIds}  // null/[] for super-admin = show all
  ...
/>
```

Same for `AddProductForm` (add props or read from a small `AdminSessionContext`).

### 4.2 Warehouse picker behavior

In the inventory modal (`@/Users/mark/Desktop/ORACLE PROJECTS/e-commerce/client/src/pages/admin/AdminWarehouses.tsx`) and in `AddProductForm`'s Initial Stock section:

```tsx
const visibleWarehouses = useMemo(() => {
  if (currentAdminRole === "super-admin" || !scopedWarehouseIds?.length) {
    return warehouses;
  }
  return warehouses.filter((w) => scopedWarehouseIds.includes(w.id));
}, [warehouses, currentAdminRole, scopedWarehouseIds]);

const warehouseFieldDisabled =
  currentAdminRole === "manager" && visibleWarehouses.length === 1;
```

- Manager with exactly 1 assignment: warehouse auto-selected and `<select disabled>`.
- Admin with multiple assignments: visible list filtered, but picker remains enabled.
- Super Admin: full list, enabled.

### 4.3 "Add Product" button visibility

On the warehouse inventory panel header, the "Add Product" (catalog) button should be:
- Visible for Super Admin + Admin
- Hidden for Manager (managers shouldn't create catalog entries; they only allocate stock to existing catalog products)

Already have permissions infrastructure (`isSectionAllowed`) — just add a new key like `add-product` and gate the button.

### 4.4 Error messaging

Server will now reject inventory writes to unauthorized warehouses. The existing toast/alert plumbing (after Step 4 polish) will surface these as clean messages.

## 5. Rollout checklist

- [x] Model migration (`users.0005_userprofile_assigned_warehouses`)
- [x] API validation on `POST /api/admin/inventory/` and `POST /api/products/` (initial_inventory)
- [x] `_serialize_admin_user` returns `assignedWarehouseIds`
- [x] `admin_users` (POST) and `admin_user_detail` (PATCH) accept `assignedWarehouseIds`
- [x] Frontend `AdminLayout` resolves scope from user list and passes down via props
- [x] Warehouse picker uses `visibleWarehouses` + conditional `disabled` for single-warehouse managers
- [x] Admin user form multi-select for warehouse assignments
- [x] Django admin `UserProfileAdmin` exposes `assigned_warehouses` with `filter_horizontal`

> Note: "Gate Add Product catalog button for Manager role" is handled by existing `allowedSections` permissions in `AdminLayout` (managers already cannot access the products/add-product sections based on current permission map).

## 6. Open questions (answer before building)

1. **Can an Admin be assigned to zero warehouses?** (Suggested: no — create/edit inventory is disabled for them until an assignment is made. They can still browse.)
2. **What happens when a Manager's warehouse is deleted?** (Suggested: block warehouse deletion if any Manager is assigned, require reassignment first.)
3. **Do we want a `primary_warehouse` for Admins with multiple assignments?** (Nice-to-have: pre-selects the primary in the picker.)

---

## 7. Current state of adjacent code (already done)

- `AdminLayout` already resolves `currentAdminRole` on login and passes `canEditOperatingFlow` flags to sub-pages.
- The inventory create modal (Step 1) uses a `Catalog Product` picker that reads from an already-loaded products list — no change needed there for scoping.
- The `AddProductForm` Initial Stock section (Step 2b) reads warehouses via `apiService.admin.warehouses.getAll()` — this is the one call that will need to become scope-aware (either the endpoint filters server-side, or the frontend filters client-side using `scopedWarehouseIds`).

Pick this up by starting at section 3.1 (model) and working top-down.
