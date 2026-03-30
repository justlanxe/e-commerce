import { useState, useEffect } from "react";
import {
  X,
  Warehouse as WarehouseIcon,
  MapPin,
  User,
  Phone,
  Mail,
  Building2,
} from "lucide-react";
import type { Warehouse, WarehouseFormData } from "../../types/admin";

interface WarehouseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: WarehouseFormData) => void;
  warehouse?: Warehouse | null;
  mode: "add" | "edit" | "view";
}

export function WarehouseModal({
  isOpen,
  onClose,
  onSubmit,
  warehouse,
  mode,
}: WarehouseModalProps) {
  const [formData, setFormData] = useState<WarehouseFormData>({
    name: "",
    location: {
      address: "",
      city: "",
      state: "",
      zipCode: "",
      country: "United States",
    },
    manager: "",
    phone: "",
    email: "",
    capacity: 0,
    status: "active",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (warehouse && (mode === "edit" || mode === "view")) {
      setFormData({
        name: warehouse.name,
        location: warehouse.location,
        manager: warehouse.manager,
        phone: warehouse.phone,
        email: warehouse.email,
        capacity: warehouse.capacity,
        status: warehouse.status,
      });
    } else {
      setFormData({
        name: "",
        location: {
          address: "",
          city: "",
          state: "",
          zipCode: "",
          country: "United States",
        },
        manager: "",
        phone: "",
        email: "",
        capacity: 0,
        status: "active",
      });
    }
    setErrors({});
  }, [warehouse, mode, isOpen]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) {
      newErrors.name = "Warehouse name is required";
    }

    if (!formData.location.address.trim()) {
      newErrors.address = "Address is required";
    }

    if (!formData.location.city.trim()) {
      newErrors.city = "City is required";
    }

    if (!formData.location.state.trim()) {
      newErrors.state = "State is required";
    }

    if (!formData.location.zipCode.trim()) {
      newErrors.zipCode = "ZIP code is required";
    } else if (!/^\d{5}(-\d{4})?$/.test(formData.location.zipCode)) {
      newErrors.zipCode = "Please enter a valid ZIP code";
    }

    if (!formData.manager.trim()) {
      newErrors.manager = "Manager name is required";
    }

    if (!formData.phone.trim()) {
      newErrors.phone = "Phone number is required";
    } else if (
      !/^\+?1?\s?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}$/.test(formData.phone)
    ) {
      newErrors.phone = "Please enter a valid phone number";
    }

    if (!formData.email.trim()) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address";
    }

    if (formData.capacity <= 0) {
      newErrors.capacity = "Capacity must be greater than 0";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "view") return;

    if (validateForm()) {
      onSubmit(formData);
      onClose();
    }
  };

  const handleInputChange = (field: string, value: any) => {
    if (field.startsWith("location.")) {
      const locationField = field.split(".")[1];
      setFormData((prev) => ({
        ...prev,
        location: {
          ...prev.location,
          [locationField]: value,
        },
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        [field]: value,
      }));
    }

    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({
        ...prev,
        [field]: "",
      }));
    }
  };

  if (!isOpen) return null;

  const isReadOnly = mode === "view";
  const title =
    mode === "add"
      ? "Add New Warehouse"
      : mode === "edit"
        ? "Edit Warehouse"
        : "Warehouse Details";

  return (
    <div className="fixed inset-0 !m-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-xl shadow-lg border border-border w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <WarehouseIcon className="w-5 h-5 text-primary" />
            </div>
            <h2 className="text-xl font-semibold text-foreground">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Basic Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
              <Building2 className="w-5 h-5 text-primary" />
              Basic Information
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Warehouse Name *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => handleInputChange("name", e.target.value)}
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.name ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                  placeholder="Enter warehouse name"
                />
                {errors.name && (
                  <p className="mt-1 text-xs text-red-600">{errors.name}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Capacity *
                </label>
                <input
                  type="number"
                  value={formData.capacity}
                  onChange={(e) =>
                    handleInputChange("capacity", parseInt(e.target.value) || 0)
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.capacity ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                  placeholder="Enter capacity"
                  min="1"
                />
                {errors.capacity && (
                  <p className="mt-1 text-xs text-red-600">{errors.capacity}</p>
                )}
              </div>
            </div>
          </div>

          {/* Location Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
              <MapPin className="w-5 h-5 text-primary" />
              Location Information
            </h3>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Street Address *
              </label>
              <input
                type="text"
                value={formData.location.address}
                onChange={(e) =>
                  handleInputChange("location.address", e.target.value)
                }
                disabled={isReadOnly}
                className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                  errors.address ? "border-red-500" : "border-input"
                } ${isReadOnly ? "bg-muted" : ""}`}
                placeholder="Enter street address"
              />
              {errors.address && (
                <p className="mt-1 text-xs text-red-600">{errors.address}</p>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  City *
                </label>
                <input
                  type="text"
                  value={formData.location.city}
                  onChange={(e) =>
                    handleInputChange("location.city", e.target.value)
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.city ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                  placeholder="City"
                />
                {errors.city && (
                  <p className="mt-1 text-xs text-red-600">{errors.city}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  State *
                </label>
                <input
                  type="text"
                  value={formData.location.state}
                  onChange={(e) =>
                    handleInputChange("location.state", e.target.value)
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.state ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                  placeholder="State"
                />
                {errors.state && (
                  <p className="mt-1 text-xs text-red-600">{errors.state}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  ZIP Code *
                </label>
                <input
                  type="text"
                  value={formData.location.zipCode}
                  onChange={(e) =>
                    handleInputChange("location.zipCode", e.target.value)
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.zipCode ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                  placeholder="ZIP"
                />
                {errors.zipCode && (
                  <p className="mt-1 text-xs text-red-600">{errors.zipCode}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Country
                </label>
                <input
                  type="text"
                  value={formData.location.country}
                  onChange={(e) =>
                    handleInputChange("location.country", e.target.value)
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    isReadOnly ? "bg-muted" : "border-input"
                  }`}
                  placeholder="Country"
                />
              </div>
            </div>
          </div>

          {/* Manager Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
              <User className="w-5 h-5 text-primary" />
              Manager Information
            </h3>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Manager Name *
              </label>
              <input
                type="text"
                value={formData.manager}
                onChange={(e) => handleInputChange("manager", e.target.value)}
                disabled={isReadOnly}
                className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                  errors.manager ? "border-red-500" : "border-input"
                } ${isReadOnly ? "bg-muted" : ""}`}
                placeholder="Enter manager name"
              />
              {errors.manager && (
                <p className="mt-1 text-xs text-red-600">{errors.manager}</p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Phone Number *
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => handleInputChange("phone", e.target.value)}
                    disabled={isReadOnly}
                    className={`w-full pl-10 pr-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                      errors.phone ? "border-red-500" : "border-input"
                    } ${isReadOnly ? "bg-muted" : ""}`}
                    placeholder="+1 (555) 123-4567"
                  />
                </div>
                {errors.phone && (
                  <p className="mt-1 text-xs text-red-600">{errors.phone}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Email Address *
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => handleInputChange("email", e.target.value)}
                    disabled={isReadOnly}
                    className={`w-full pl-10 pr-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                      errors.email ? "border-red-500" : "border-input"
                    } ${isReadOnly ? "bg-muted" : ""}`}
                    placeholder="manager@warehouse.com"
                  />
                </div>
                {errors.email && (
                  <p className="mt-1 text-xs text-red-600">{errors.email}</p>
                )}
              </div>
            </div>
          </div>

          {/* Additional Info for View Mode */}
          {mode === "view" && warehouse && (
            <div className="space-y-4 pt-4 border-t border-border">
              <h3 className="text-lg font-medium text-foreground">
                Warehouse Statistics
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-muted/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground">
                    Total Products
                  </p>
                  <p className="text-lg font-semibold text-foreground">
                    {warehouse.totalProducts}
                  </p>
                </div>
                <div className="bg-muted/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground">Total Value</p>
                  <p className="text-lg font-semibold text-foreground">
                    ${warehouse.totalValue.toLocaleString()}
                  </p>
                </div>
                <div className="bg-muted/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground">Utilization</p>
                  <p className="text-lg font-semibold text-foreground">
                    {warehouse.utilizationRate.toFixed(1)}%
                  </p>
                </div>
                <div className="bg-muted/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground">Status</p>
                  <p
                    className={`text-lg font-semibold capitalize ${
                      warehouse.status === "active"
                        ? "text-green-600"
                        : warehouse.status === "maintenance"
                          ? "text-yellow-600"
                          : "text-gray-600"
                    }`}
                  >
                    {warehouse.status}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          {!isReadOnly && (
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg transition-colors"
              >
                {mode === "add" ? "Add Warehouse" : "Save Changes"}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
