import { useEffect, useState, useCallback } from "react";
import {
  X,
  User,
  Shield,
  KeyRound,
  Warehouse as WarehouseIcon,
  BarChart3,
  Eye,
  EyeOff,
  Link2,
  Check,
  Loader2,
} from "lucide-react";
import type { User as UserType, UserFormData, Warehouse } from "../../types/admin";
import { apiService } from "../../services/api";
import {
  formatPhilippinePhoneDisplay,
  isValidPhilippineE164Phone,
  PHONE_PH_DISPLAY_MAX_LENGTH,
  PHONE_PH_ERROR,
  toPhilippineE164Phone,
} from "../../lib/phoneValidation";

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const STAFF_ROLES: UserType["role"][] = ["admin", "super-admin", "warehouse-manager", "warehouse-staff", "graphic-designer"];
const ALL_ROLES: UserType["role"][] = ["customer", ...STAFF_ROLES];
const STATUSES: UserType["status"][] = ["active", "inactive", "suspended"];

const COMPANY_DOMAIN = "kstmerchandising.net";
const DEFAULT_PASSWORD = "OPC1985!";

const ROLE_LABELS: Record<string, string> = {
  customer: "Customer",
  admin: "Admin",
  "super-admin": "Super Admin",
  "warehouse-manager": "Warehouse Manager",
  "warehouse-staff": "Warehouse Staff",
  "graphic-designer": "Graphic Designer",
};

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const generateCompanyEmail = (fullName: string): string => {
  const parts = fullName.trim().toLowerCase().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return "";
  const first = parts[0].replace(/[^a-z]/g, "");
  const last = parts.length > 1 ? parts[parts.length - 1].replace(/[^a-z]/g, "") : "";
  if (!first) return "";
  return last ? `${first}.${last}@${COMPANY_DOMAIN}` : `${first}@${COMPANY_DOMAIN}`;
};

/* ------------------------------------------------------------------ */
/*  Staff login URL copy box                                           */
/* ------------------------------------------------------------------ */

function StaffLoginCopyBox() {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/admin/login`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 border border-border">
      <Link2 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
      <span className="text-xs text-muted-foreground truncate flex-1" title={url}>
        {url}
      </span>
      <button
        type="button"
        onClick={() => void handleCopy()}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium border border-border bg-card hover:bg-muted transition-colors flex-shrink-0"
        title="Copy staff login URL"
      >
        {copied ? (
          <>
            <Check className="w-3 h-3 text-emerald-500" />
            <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
          </>
        ) : (
          "Copy URL"
        )}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface UserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (userData: UserFormData) => void | Promise<void>;
  user?: UserType;
  mode: "add" | "edit" | "view";
}

/* ------------------------------------------------------------------ */
/*  Default / builder                                                  */
/* ------------------------------------------------------------------ */

const defaultFormData: UserFormData = {
  name: "",
  email: "",
  avatar: "",
  status: "active",
  role: "admin",
  phoneNumber: "",
  jobTitle: "",
  department: "",
  employeeId: "",
  internalNotes: "",
  assignedWarehouseIds: [],
  temporaryPassword: DEFAULT_PASSWORD,
  totalOrders: 0,
  completedOrders: 0,
  cancelledOrders: 0,
  totalSpent: 0,
};

const buildFormData = (user?: UserType): UserFormData => {
  if (!user) return { ...defaultFormData };

  return {
    name: user.name,
    email: user.email,
    avatar: user.avatar || "",
    status: user.status,
    role: user.role,
    phoneNumber: user.phoneNumber || "",
    jobTitle: user.jobTitle || "",
    department: user.department || "",
    employeeId: user.employeeId || "",
    internalNotes: user.internalNotes || "",
    assignedWarehouseIds: user.assignedWarehouseIds || [],
    temporaryPassword: DEFAULT_PASSWORD,
    totalOrders: user.totalOrders,
    completedOrders: user.completedOrders ?? 0,
    cancelledOrders: user.cancelledOrders ?? 0,
    totalSpent: user.totalSpent,
  };
};

/* ------------------------------------------------------------------ */
/*  Shared input class                                                 */
/* ------------------------------------------------------------------ */

const inputCls =
  "w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50";

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function UserModal({ isOpen, onClose, onSave, user, mode }: UserModalProps) {
  const [formData, setFormData] = useState<UserFormData>(buildFormData(user));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [phoneError, setPhoneError] = useState("");
  const [apiError, setApiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehousesLoading, setWarehousesLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  /* ---- Reset on open ---- */
  useEffect(() => {
    if (!isOpen) return;
    const nextData = buildFormData(mode === "add" ? undefined : user);
    setFormData({
      ...nextData,
      phoneNumber: toPhilippineE164Phone(nextData.phoneNumber || ""),
    });
    setPhoneError("");
    setShowPassword(false);

    let cancelled = false;
    const loadWarehouses = async () => {
      setWarehousesLoading(true);
      try {
        const data = await apiService.admin.warehouses.getAll();
        if (!cancelled) setWarehouses(data);
      } catch {
        if (!cancelled) setWarehouses([]);
      } finally {
        if (!cancelled) setWarehousesLoading(false);
      }
    };
    void loadWarehouses();
    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, user]);

  /* ---- Derived ---- */
  const isReadOnly = mode === "view";
  const isStaffRole = formData.role !== "customer";
  const isWarehouseStaff = formData.role === "warehouse-staff";
  const isWarehouseManager = formData.role === "warehouse-manager";
  const showWarehouseSection = isWarehouseStaff || isWarehouseManager;

  /* ---- Field setter shorthand ---- */
  const set = useCallback(
    <K extends keyof UserFormData>(key: K, value: UserFormData[K]) =>
      setFormData((prev) => ({ ...prev, [key]: value })),
    [],
  );

  /* ---- Warehouse toggle (only used for warehouse-staff, single select) ---- */
  const toggleWarehouse = (id: string) => {
    setFormData((prev) => {
      const cur = prev.assignedWarehouseIds || [];
      if (cur.includes(id)) return { ...prev, assignedWarehouseIds: cur.filter((x) => x !== id) };
      // warehouse-staff: exactly one
      return { ...prev, assignedWarehouseIds: [id] };
    });
  };

  /* ---- Auto-assign all warehouses when role is warehouse-manager ---- */
  useEffect(() => {
    if (isWarehouseManager && !warehousesLoading && warehouses.length > 0) {
      setFormData((prev) => ({
        ...prev,
        assignedWarehouseIds: warehouses.map((wh) => wh.id),
      }));
    }
  }, [isWarehouseManager, warehousesLoading, warehouses]);

  /* ---- Submit ---- */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    setFieldErrors({});
    setPhoneError("");

    if (mode === "view") return;

    // Validate fields
    const errors: Record<string, string> = {};
    if (!formData.name.trim()) errors.name = "Name is required";
    if (!formData.email.trim()) errors.email = "Email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim()))
      errors.email = "Invalid email format";
    if (!formData.role) errors.role = "Role is required";
    if (mode === "add" && !formData.temporaryPassword?.trim()) errors.password = "Password is required";

    const normalizedPhone = toPhilippineE164Phone(formData.phoneNumber || "");
    if (normalizedPhone && !isValidPhilippineE164Phone(normalizedPhone)) {
      setPhoneError(PHONE_PH_ERROR);
      if (!errors.phone) errors.phone = PHONE_PH_ERROR;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSaving(true);
    try {
      await onSave({ ...formData, phoneNumber: normalizedPhone });
      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message :
        (err as Record<string, unknown>)?.message ? String((err as Record<string, unknown>).message) :
        "Failed to save user";
      setApiError(msg);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  /* ================================================================ */
  /*  Render                                                           */
  /* ================================================================ */
  return (
    <div className="fixed inset-0 !m-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-xl border border-border w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        {/* ---- Header ---- */}
        <div className="flex items-center justify-between p-6 border-b border-border sticky top-0 bg-card z-10">
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              {mode === "add" && "Create Account"}
              {mode === "edit" && "Edit User"}
              {mode === "view" && "User Details"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {mode === "add" && "Set up a new user account"}
              {mode === "edit" && "Update user information"}
              {mode === "view" && "View user information and statistics"}
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-muted rounded-lg transition-colors" title="Close modal">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-8">

          {apiError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-destructive text-sm">
              {apiError}
            </div>
          ) : null}

          {/* ============================================================ */}
          {/*  SECTION 1 — Identity                                        */}
          {/* ============================================================ */}
          <section className="space-y-4">
            <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
              <User className="w-4 h-4 text-primary" />
              Identity
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Full Name */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Full Name *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => {
                    setFieldErrors((prev) => ({ ...prev, name: "" }));
                    const newName = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      name: newName,
                      ...(mode === "add" ? { email: generateCompanyEmail(newName) } : {}),
                    }));
                  }}
                  className={inputCls}
                  placeholder="e.g. Juan Dela Cruz"
                  required
                  readOnly={isReadOnly}
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-destructive">{fieldErrors.name}</p>
                )}
              </div>

              {/* Email */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">
                  Email Address *
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => {
                    setFieldErrors((prev) => ({ ...prev, email: "" }));
                    set("email", e.target.value);
                  }}
                  className={inputCls}
                  placeholder={mode === "add" ? `first.last@${COMPANY_DOMAIN}` : "user@example.com"}
                  required
                  readOnly={isReadOnly}
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-destructive">{fieldErrors.email}</p>
                )}
              </div>

              {/* Phone Number — edit/view only, customers only */}
              {mode !== "add" && !isStaffRole && (
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={formatPhilippinePhoneDisplay(formData.phoneNumber || "")}
                    onChange={(e) => {
                      setPhoneError("");
                      set("phoneNumber", toPhilippineE164Phone(e.target.value));
                    }}
                    className={inputCls}
                    placeholder="+63 9XX XXX XXXX"
                    inputMode="tel"
                    maxLength={PHONE_PH_DISPLAY_MAX_LENGTH}
                    readOnly={isReadOnly}
                  />
                  {!isReadOnly && phoneError && (
                    <p className="mt-1 text-xs text-destructive">{phoneError}</p>
                  )}
                </div>
              )}

              {/* Avatar URL — edit/view only, customers only */}
              {mode !== "add" && !isStaffRole && (
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">Avatar URL</label>
                  <input
                    type="url"
                    value={formData.avatar}
                    onChange={(e) => set("avatar", e.target.value)}
                    className={inputCls}
                    readOnly={isReadOnly}
                  />
                </div>
              )}
            </div>
          </section>

          {/* ============================================================ */}
          {/*  SECTION 2 — Role & Scope                                    */}
          {/* ============================================================ */}
          <section className="space-y-4">
            <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Shield className="w-4 h-4 text-primary" />
              Role &amp; Access
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Role */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Role *</label>
                <select
                  value={formData.role}
                  onChange={(e) => {
                    setFieldErrors((prev) => ({ ...prev, role: "" }));
                    const newRole = e.target.value as UserType["role"];
                    setFormData((prev) => ({
                      ...prev,
                      role: newRole,
                      assignedWarehouseIds:
                        newRole === "warehouse-manager"
                          ? prev.assignedWarehouseIds
                          : [],
                    }));
                  }}
                  className={inputCls}
                  disabled={isReadOnly}
                >
                  <option value="">Select a role</option>
                  {(mode === "add" ? STAFF_ROLES : ALL_ROLES).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r] || r}
                    </option>
                  ))}
                </select>
                {fieldErrors.role && (
                  <p className="mt-1 text-xs text-destructive">{fieldErrors.role}</p>
                )}
                {!isReadOnly && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formData.role === "customer" && "Regular shopper account."}
                    {formData.role === "admin" && "Content & operations management. No user management."}
                    {formData.role === "super-admin" && "Full system control including user management."}
                    {formData.role === "warehouse-manager" && "Supervises all warehouses. Read-heavy access."}
                    {formData.role === "warehouse-staff" && "Scoped to exactly one warehouse. Inventory & orders."}
                    {formData.role === "graphic-designer" && "Designs, fonts, and personalization only."}
                  </p>
                )}
              </div>

              {/* Status */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Status</label>
                <select
                  value={formData.status}
                  onChange={(e) => set("status", e.target.value as UserType["status"])}
                  className={inputCls}
                  disabled={isReadOnly}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* ============================================================ */}
          {/*  SECTION 3 — Warehouse Assignments                           */}
          {/* ============================================================ */}
          {showWarehouseSection && (
            <section className="space-y-4">
              <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                <WarehouseIcon className="w-4 h-4 text-primary" />
                Warehouse Assignment{isWarehouseStaff ? "" : "s"}
              </h3>

              {isWarehouseManager && (
                <p className="text-xs text-muted-foreground">
                  Warehouse managers are automatically assigned to all warehouses.
                </p>
              )}

              {isWarehouseStaff && (
                <p className="text-xs text-muted-foreground">
                  Warehouse staff must be assigned to exactly one warehouse.
                </p>
              )}

              {warehousesLoading ? (
                <p className="text-sm text-muted-foreground animate-pulse">Loading warehouses...</p>
              ) : warehouses.length === 0 ? (
                <p className="text-sm text-destructive">No warehouses found. Create warehouses first.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {warehouses.map((wh) => {
                    const assigned = (formData.assignedWarehouseIds || []).includes(wh.id);
                    return (
                      <label
                        key={wh.id}
                        className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                          assigned ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
                        } ${
                          isReadOnly || isWarehouseManager
                            ? "pointer-events-none opacity-70"
                            : "cursor-pointer"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="size-4 rounded border-border text-primary focus:ring-primary"
                          checked={assigned}
                          disabled={isReadOnly || isWarehouseManager}
                          onChange={() => toggleWarehouse(wh.id)}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{wh.name}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {wh.location?.city || "No location"}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ============================================================ */}
          {/*  SECTION 5 — Default Credentials (add mode only)             */}
          {/* ============================================================ */}
          {mode === "add" && (
            <section className="space-y-4">
              <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-primary" />
                Credentials
              </h3>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">Password *</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={formData.temporaryPassword || ""}
                    onChange={(e) => {
                      setFieldErrors((prev) => ({ ...prev, password: "" }));
                      set("temporaryPassword", e.target.value);
                    }}
                    className={`${inputCls} pr-10`}
                    placeholder="Enter password"
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-destructive">{fieldErrors.password}</p>
                )}
              </div>

              {/* Staff login URL — copy to share with new staff */}
              <StaffLoginCopyBox />
            </section>
          )}

          {/* ============================================================ */}
          {/*  SECTION 6 — Statistics (view only)                          */}
          {/* ============================================================ */}
          {mode === "view" && (
            <section className="space-y-4 pt-4 border-t border-border">
              <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" />
                User Statistics
              </h3>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: "Total Orders", value: formData.totalOrders ?? 0, color: "text-blue-600" },
                  {
                    label: "Total Spent",
                    value: `$${(formData.totalSpent ?? 0).toFixed(2)}`,
                    color: "text-green-600",
                  },
                  { label: "Completed", value: formData.completedOrders ?? 0, color: "text-emerald-600" },
                  { label: "Cancelled", value: formData.cancelledOrders ?? 0, color: "text-red-600" },
                ].map((stat) => (
                  <div key={stat.label} className="bg-muted/20 p-3 rounded-lg border border-border/50">
                    <p className="text-xs font-medium text-muted-foreground mb-1">{stat.label}</p>
                    <p className={`text-xl font-bold ${stat.color}`}>{stat.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-muted/20 p-3 rounded-lg border border-border/50">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Status</p>
                  <p
                    className={`text-lg font-bold capitalize ${
                      formData.status === "active" ? "text-green-600" : "text-gray-500"
                    }`}
                  >
                    {formData.status}
                  </p>
                </div>
                <div className="bg-muted/20 p-3 rounded-lg border border-border/50">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Role</p>
                  <p className="text-lg font-bold text-purple-600">{ROLE_LABELS[formData.role] || formData.role}</p>
                </div>
                <div className="bg-muted/20 p-3 rounded-lg border border-border/50">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Avg Order</p>
                  <p className="text-lg font-semibold text-foreground">
                    ${(formData.completedOrders ?? 0) > 0
                      ? ((formData.totalSpent ?? 0) / (formData.completedOrders ?? 1)).toFixed(2)
                      : "0.00"}
                  </p>
                </div>
                <div className="bg-muted/20 p-3 rounded-lg border border-border/50">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Type</p>
                  <p className="text-lg font-semibold text-foreground">
                    {(formData.totalSpent ?? 0) > 1000
                      ? "Premium"
                      : (formData.totalSpent ?? 0) > 500
                        ? "Regular"
                        : "New"}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* ============================================================ */}
          {/*  Actions                                                     */}
          {/* ============================================================ */}
          <div className="flex justify-end gap-3 pt-6 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-border rounded-lg hover:bg-muted transition-colors text-sm"
            >
              {isReadOnly ? "Close" : "Cancel"}
            </button>
            {!isReadOnly && (
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium disabled:opacity-50 inline-flex items-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {saving ? "Saving..." : mode === "add" ? "Create Account" : "Save Changes"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
