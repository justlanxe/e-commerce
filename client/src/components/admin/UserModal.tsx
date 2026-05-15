import { useEffect, useState } from "react";
import { X, User, MapPin, Shield, Warehouse as WarehouseIcon } from "lucide-react";
import type { User as UserType, UserFormData, Warehouse } from "../../types/admin";
import { apiService } from "../../services/api";
import {
  formatPhilippinePhoneDisplay,
  isValidPhilippineE164Phone,
  PHONE_PH_DISPLAY_MAX_LENGTH,
  PHONE_PH_ERROR,
  toPhilippineE164Phone,
} from "../../lib/phoneValidation";

const emptyAddress = {
  street: "",
  city: "",
  state: "",
  zipCode: "",
  country: "",
};

interface UserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (userData: UserFormData) => void;
  user?: UserType;
  mode: "add" | "edit" | "view";
}

const defaultFormData: UserFormData = {
  name: "",
  email: "",
  avatar: "",
  status: "active",
  role: "customer",
  totalOrders: 0,
  completedOrders: 0,
  cancelledOrders: 0,
  totalSpent: 0,
  phoneNumber: "",
  address: emptyAddress,
  assignedWarehouseIds: [],
};

const buildFormData = (user?: UserType): UserFormData => {
  if (!user) {
    return {
      ...defaultFormData,
      address: { ...emptyAddress },
    };
  }

  return {
    name: user.name,
    email: user.email,
    avatar: user.avatar || "",
    status: user.status,
    role: user.role,
    totalOrders: user.totalOrders,
    completedOrders: user.completedOrders ?? 0,
    cancelledOrders: user.cancelledOrders ?? 0,
    totalSpent: user.totalSpent,
    phoneNumber: user.phoneNumber || "",
    address: user.address || { ...emptyAddress },
    assignedWarehouseIds: user.assignedWarehouseIds || [],
  };
};

export function UserModal({
  isOpen,
  onClose,
  onSave,
  user,
  mode,
}: UserModalProps) {
  const [formData, setFormData] = useState<UserFormData>(buildFormData(user));
  const [phoneError, setPhoneError] = useState("");
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehousesLoading, setWarehousesLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const nextData = buildFormData(mode === "add" ? undefined : user);
    setFormData({
      ...nextData,
      phoneNumber: toPhilippineE164Phone(nextData.phoneNumber || ""),
    });
    setPhoneError("");

    // Load warehouses for assignment picker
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

  const isReadOnly = mode === "view";
  const roles = ["customer", "admin", "manager", "super-admin", "graphic-designer"];
  const statuses = ["active", "inactive", "suspended"];

  const isSuperAdmin = formData.role === "super-admin";
  const isManager = formData.role === "manager";

  const toggleWarehouseAssignment = (warehouseId: string) => {
    setFormData((prev) => {
      const current = prev.assignedWarehouseIds || [];
      if (current.includes(warehouseId)) {
        return { ...prev, assignedWarehouseIds: current.filter((id) => id !== warehouseId) };
      }
      // For manager, enforce exactly one
      if (isManager) {
        return { ...prev, assignedWarehouseIds: [warehouseId] };
      }
      return { ...prev, assignedWarehouseIds: [...current, warehouseId] };
    });
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedPhone = toPhilippineE164Phone(formData.phoneNumber || "");

    if (normalizedPhone && !isValidPhilippineE164Phone(normalizedPhone)) {
      setPhoneError(PHONE_PH_ERROR);
      return;
    }

    if (mode !== "view") {
      onSave({
        ...formData,
        phoneNumber: normalizedPhone,
      });
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 !m-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-card rounded-xl border border-border w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              {mode === "add" && "Add User"}
              {mode === "edit" && "Edit User"}
              {mode === "view" && "User Details"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {mode === "add" && "Create a new user account"}
              {mode === "edit" && "Update user information"}
              {mode === "view" && "View user information and statistics"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
            title="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-8">
          {/* Basic Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <User className="w-5 h-5 text-primary" />
              Basic Information
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  title="Full name"
                  required
                  readOnly={isReadOnly}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Email Address *
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, email: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  title="Email address"
                  required
                  readOnly={isReadOnly}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={formatPhilippinePhoneDisplay(formData.phoneNumber || "")}
                  onChange={(e) => {
                    setPhoneError("");
                    setFormData((prev) => ({
                      ...prev,
                      phoneNumber: toPhilippineE164Phone(e.target.value),
                    }));
                  }}
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  title="Phone number"
                  inputMode="tel"
                  maxLength={PHONE_PH_DISPLAY_MAX_LENGTH}
                  readOnly={isReadOnly}
                />
                {!isReadOnly && (
                  <p className={`mt-2 text-xs ${phoneError ? "text-red-500" : "text-muted-foreground"}`}>
                    {phoneError}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Avatar URL
                </label>
                <input
                  type="url"
                  value={formData.avatar}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, avatar: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  title="Avatar URL"
                  readOnly={isReadOnly}
                />
              </div>
            </div>
          </div>

          {/* Role & Status */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Shield className="w-5 h-5 text-primary" />
              Role & Status
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Role
                </label>
                <select
                  value={formData.role}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      role: e.target.value as UserType["role"],
                    }))
                  }
                  title="User role"
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  disabled={isReadOnly}
                >
                  {roles.map((role) => (
                    <option key={role} value={role}>
                      {role
                        .split("-")
                        .map(
                          (word) =>
                            word.charAt(0).toUpperCase() + word.slice(1),
                        )
                        .join(" ")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Status
                </label>
                <select
                  value={formData.status}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      status: e.target.value as UserType["status"],
                    }))
                  }
                  title="User status"
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  disabled={isReadOnly}
                >
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Address Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <MapPin className="w-5 h-5 text-primary" />
              Address Information
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-foreground mb-2">
                  Street Address
                </label>
                <input
                  type="text"
                  value={formData.address?.street || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      address: { ...prev.address!, street: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  title="Street address"
                  readOnly={isReadOnly}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  City
                </label>
                <input
                  type="text"
                  value={formData.address?.city || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      address: { ...prev.address!, city: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  title="City"
                  readOnly={isReadOnly}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  State
                </label>
                <input
                  type="text"
                  value={formData.address?.state || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      address: { ...prev.address!, state: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  title="State or province"
                  readOnly={isReadOnly}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  ZIP Code
                </label>
                <input
                  type="text"
                  value={formData.address?.zipCode || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      address: { ...prev.address!, zipCode: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  title="ZIP code"
                  readOnly={isReadOnly}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">
                  Country
                </label>
                <input
                  type="text"
                  value={formData.address?.country || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      address: { ...prev.address!, country: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
                  title="Country"
                  readOnly={isReadOnly}
                />
              </div>
            </div>
          </div>

          {/* Warehouse Assignments */}
          {!isReadOnly && formData.role !== "customer" && (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                <WarehouseIcon className="w-5 h-5 text-primary" />
                Warehouse Assignments
              </h3>
              <p className="text-sm text-muted-foreground">
                {isSuperAdmin
                  ? "Super-admins do not need warehouse assignments (they have access to all warehouses)."
                  : isManager
                    ? "Managers must be assigned to exactly one warehouse."
                    : "Select warehouses this user can create/edit inventory for. Leave empty to allow all warehouses."}
              </p>

              {warehousesLoading ? (
                <div className="text-sm text-muted-foreground">Loading warehouses...</div>
              ) : warehouses.length === 0 ? (
                <div className="text-sm text-destructive">
                  No warehouses configured. Create warehouses first.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {warehouses.map((wh) => {
                    const assigned = (formData.assignedWarehouseIds || []).includes(wh.id);
                    return (
                      <label
                        key={wh.id}
                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                          assigned
                            ? "border-primary bg-primary/5"
                            : "border-border hover:bg-muted/50"
                        } ${isSuperAdmin ? "opacity-50 cursor-not-allowed" : ""}`}
                      >
                        <input
                          type="checkbox"
                          className="size-4 rounded border-border text-primary focus:ring-primary"
                          checked={assigned}
                          disabled={isSuperAdmin}
                          onChange={() => toggleWarehouseAssignment(wh.id)}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {wh.name}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {wh.location?.city || "No location"}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Statistics (View only) */}
          {mode === "view" && (
            <div className="space-y-6 pt-6 border-t border-border">
              <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
                📊 User Statistics
              </h3>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Total Orders
                  </p>
                  <p className="text-2xl font-bold text-blue-600">
                    {formData.totalOrders}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Total Spent
                  </p>
                  <p className="text-2xl font-bold text-green-600">
                    ${formData.totalSpent.toFixed(2)}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Completed
                  </p>
                  <p className="text-2xl font-bold text-emerald-600">
                    {formData.completedOrders ?? 0}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Cancelled
                  </p>
                  <p className="text-2xl font-bold text-red-600">
                    {formData.cancelledOrders ?? 0}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Status
                  </p>
                  <p
                    className={`text-xl font-bold capitalize ${
                      formData.status === "active"
                        ? "text-green-600"
                        : formData.status === "suspended"
                          ? "text-red-600"
                          : "text-gray-600"
                    }`}
                  >
                    {formData.status}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Role
                  </p>
                  <p className="text-xl font-bold text-purple-600 capitalize">
                    {formData.role}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Average Order
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    $
                    {(formData.completedOrders ?? 0) > 0
                      ? (formData.totalSpent / (formData.completedOrders ?? 1)).toFixed(2)
                      : "0.00"}
                  </p>
                </div>
                <div className="bg-muted/20 p-4 rounded-lg border border-border/50">
                  <p className="text-sm font-medium text-muted-foreground mb-1">
                    Customer Type
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    {formData.totalSpent > 1000
                      ? "Premium"
                      : formData.totalSpent > 500
                        ? "Regular"
                        : "New"}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Form Actions */}
          <div className="flex justify-end gap-3 pt-6 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-border rounded-lg hover:bg-muted transition-colors"
            >
              {mode === "view" ? "Close" : "Cancel"}
            </button>
            {!isReadOnly && (
              <button
                type="submit"
                className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
              >
                {mode === "add" ? "Create User" : "Update User"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
