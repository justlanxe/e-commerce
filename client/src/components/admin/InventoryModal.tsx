import { useState } from "react";
import {
  X,
  Package,
  Warehouse as WarehouseIcon,
  Tag,
  TrendingUp,
  Calendar,
  AlertCircle,
} from "lucide-react";
import type { InventoryItem, InventoryFormData, Warehouse as WarehouseType } from "../../types/admin";

interface InventoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: InventoryFormData) => void;
  inventoryItem?: InventoryItem | null;
  mode: "add" | "edit" | "view";
  warehouses?: WarehouseType[];
}

const categories = ["Mugs", "Bags", "Electronics", "Apparel", "Accessories"];
const suppliers = [
  "Ceramic Pro Ltd",
  "EcoTextile Co",
  "TechSupply Inc",
  "AudioTech Ltd",
  "Fashion Forward Inc",
  "OfficeSupply Plus",
  "HydroGear Co",
];

export function InventoryModal({
  isOpen,
  onClose,
  onSubmit,
  inventoryItem,
  mode,
  warehouses = [] as WarehouseType[],
}: InventoryModalProps) {
  const [formData, setFormData] = useState<InventoryFormData>({
    productId: "",
    productName: "",
    sku: "",
    warehouseId: "",
    quantity: 0,
    reservedQuantity: 0,
    reorderPoint: 0,
    maxStock: 0,
    unitCost: 0,
    supplier: "",
    category: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [prevSyncKey, setPrevSyncKey] = useState("");

  // Sync form data from props when modal state changes
  const syncKey = isOpen ? `${inventoryItem?.id ?? "new"}|${mode}` : "";
  if (syncKey && syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    if (inventoryItem && (mode === "edit" || mode === "view")) {
      setFormData({
        productId: inventoryItem.productId,
        productName: inventoryItem.productName,
        sku: inventoryItem.sku,
        warehouseId: inventoryItem.warehouseId,
        quantity: inventoryItem.quantity,
        reservedQuantity: inventoryItem.reservedQuantity,
        reorderPoint: inventoryItem.reorderPoint,
        maxStock: inventoryItem.maxStock,
        unitCost: inventoryItem.unitCost,
        supplier: inventoryItem.supplier,
        category: inventoryItem.category,
      });
    } else {
      setFormData({
        productId: "",
        productName: "",
        sku: "",
        warehouseId: "",
        quantity: 0,
        reservedQuantity: 0,
        reorderPoint: 0,
        maxStock: 0,
        unitCost: 0,
        supplier: "",
        category: "",
      });
    }
    setErrors({});
  }
  if (!isOpen && prevSyncKey) {
    setPrevSyncKey("");
  }

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.productName.trim()) {
      newErrors.productName = "Product name is required";
    }

    if (!formData.sku.trim()) {
      newErrors.sku = "SKU is required";
    }

    if (!formData.warehouseId) {
      newErrors.warehouseId = "Warehouse selection is required";
    }

    if (!formData.category) {
      newErrors.category = "Category is required";
    }

    if (!formData.supplier.trim()) {
      newErrors.supplier = "Supplier is required";
    }

    if (formData.quantity < 0) {
      newErrors.quantity = "Quantity cannot be negative";
    }

    if (formData.reorderPoint < 0) {
      newErrors.reorderPoint = "Reorder point cannot be negative";
    }

    if (formData.maxStock <= 0) {
      newErrors.maxStock = "Max stock must be greater than 0";
    }

    if (formData.reorderPoint >= formData.maxStock) {
      newErrors.reorderPoint = "Reorder point must be less than max stock";
    }

    if (formData.unitCost <= 0) {
      newErrors.unitCost = "Unit cost must be greater than 0";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "view") return;

    if (validateForm()) {
      // Generate productId and SKU if adding new item
      if (mode === "add") {
        const productId = `prod-${Date.now()}`;
        const skuPrefix = formData.category.slice(0, 3).toUpperCase();
        const skuNumber = String(Math.floor(Math.random() * 1000)).padStart(
          3,
          "0",
        );
        const sku = `${skuPrefix}-${skuNumber}`;

        onSubmit({
          ...formData,
          productId,
          sku,
        });
      } else {
        onSubmit(formData);
      }
      onClose();
    }
  };

  const handleInputChange = (field: string, value: string | number) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));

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
      ? "Add Inventory Item"
      : mode === "edit"
        ? "Edit Inventory Item"
        : "Inventory Details";

  const getStockStatus = () => {
    if (mode === "view" && inventoryItem) {
      if (inventoryItem.quantity === 0)
        return {
          status: "out-of-stock",
          color: "text-red-600",
          text: "Out of Stock",
        };
      if (inventoryItem.quantity <= inventoryItem.reorderPoint)
        return {
          status: "low-stock",
          color: "text-yellow-600",
          text: "Low Stock",
        };
      return { status: "in-stock", color: "text-green-600", text: "In Stock" };
    }
    return null;
  };

  const stockStatus = getStockStatus();

  return (
    <div className="fixed inset-0 !m-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-xl shadow-lg border border-border w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <Package className="w-5 h-5 text-primary" />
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
          {/* Product Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
              <Tag className="w-5 h-5 text-primary" />
              Product Information
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  value={formData.productName}
                  onChange={(e) =>
                    handleInputChange("productName", e.target.value)
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.productName ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                  placeholder="Enter product name"
                />
                {errors.productName && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.productName}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  SKU {mode === "add" ? "(Auto-generated)" : "*"}
                </label>
                <input
                  type="text"
                  value={formData.sku}
                  onChange={(e) => handleInputChange("sku", e.target.value)}
                  disabled={isReadOnly || mode === "add"}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.sku ? "border-red-500" : "border-input"
                  } ${isReadOnly || mode === "add" ? "bg-muted" : ""}`}
                  placeholder={
                    mode === "add"
                      ? "Will be generated automatically"
                      : "Enter SKU"
                  }
                />
                {errors.sku && (
                  <p className="mt-1 text-xs text-red-600">{errors.sku}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Category *
                </label>
                <select
                  value={formData.category}
                  onChange={(e) =>
                    handleInputChange("category", e.target.value)
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.category ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                >
                  <option value="">Select category</option>
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
                {errors.category && (
                  <p className="mt-1 text-xs text-red-600">{errors.category}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Supplier *
                </label>
                <select
                  value={formData.supplier}
                  onChange={(e) =>
                    handleInputChange("supplier", e.target.value)
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.supplier ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                >
                  <option value="">Select supplier</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier} value={supplier}>
                      {supplier}
                    </option>
                  ))}
                </select>
                {errors.supplier && (
                  <p className="mt-1 text-xs text-red-600">{errors.supplier}</p>
                )}
              </div>
            </div>
          </div>

          {/* Warehouse Information */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
              <WarehouseIcon className="w-5 h-5 text-primary" />
              Warehouse
            </h3>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Warehouse *
              </label>
              <select
                value={formData.warehouseId}
                onChange={(e) =>
                  handleInputChange("warehouseId", e.target.value)
                }
                disabled={isReadOnly}
                className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                  errors.warehouseId ? "border-red-500" : "border-input"
                } ${isReadOnly ? "bg-muted" : ""}`}
              >
                <option value="">Select warehouse</option>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name} - {warehouse.location.city},{" "}
                    {warehouse.location.state}
                  </option>
                ))}
              </select>
              {errors.warehouseId && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.warehouseId}
                </p>
              )}
            </div>
          </div>

          {/* Inventory Levels */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-primary" />
              Inventory Levels
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Current Quantity *
                </label>
                <input
                  type="number"
                  value={formData.quantity}
                  onChange={(e) =>
                    handleInputChange("quantity", parseInt(e.target.value) || 0)
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.quantity ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                  placeholder="0"
                  min="0"
                />
                {errors.quantity && (
                  <p className="mt-1 text-xs text-red-600">{errors.quantity}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Reorder Point *
                </label>
                <input
                  type="number"
                  value={formData.reorderPoint}
                  onChange={(e) =>
                    handleInputChange(
                      "reorderPoint",
                      parseInt(e.target.value) || 0,
                    )
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.reorderPoint ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                  placeholder="0"
                  min="0"
                />
                {errors.reorderPoint && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.reorderPoint}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">
                  Max Stock *
                </label>
                <input
                  type="number"
                  value={formData.maxStock}
                  onChange={(e) =>
                    handleInputChange("maxStock", parseInt(e.target.value) || 0)
                  }
                  disabled={isReadOnly}
                  className={`w-full px-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.maxStock ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                  placeholder="0"
                  min="1"
                />
                {errors.maxStock && (
                  <p className="mt-1 text-xs text-red-600">{errors.maxStock}</p>
                )}
              </div>
            </div>

            {formData.quantity > 0 &&
              formData.quantity <= formData.reorderPoint && (
                <div className="flex items-center gap-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <AlertCircle className="w-4 h-4 text-yellow-600" />
                  <p className="text-sm text-yellow-800">
                    Current quantity is at or below the reorder point. Consider
                    restocking soon.
                  </p>
                </div>
              )}
          </div>

          {/* Pricing */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
              <span className="text-lg font-bold text-primary">₱</span>
              Pricing
            </h3>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">
                Unit Cost *
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-sm font-bold text-muted-foreground">₱</span>
                <input
                  type="number"
                  step="0.01"
                  value={formData.unitCost}
                  onChange={(e) =>
                    handleInputChange(
                      "unitCost",
                      parseFloat(e.target.value) || 0,
                    )
                  }
                  disabled={isReadOnly}
                  className={`w-full pl-10 pr-3 py-2 border rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring ${
                    errors.unitCost ? "border-red-500" : "border-input"
                  } ${isReadOnly ? "bg-muted" : ""}`}
                  placeholder="0.00"
                  min="0.01"
                />
              </div>
              {errors.unitCost && (
                <p className="mt-1 text-xs text-red-600">{errors.unitCost}</p>
              )}
              {formData.unitCost > 0 && formData.quantity > 0 && (
                <p className="mt-1 text-sm text-muted-foreground">
                  Total value: $
                  {(formData.unitCost * formData.quantity).toFixed(2)}
                </p>
              )}
            </div>
          </div>

          {/* Additional Info for View Mode */}
          {mode === "view" && inventoryItem && (
            <div className="space-y-4 pt-4 border-t border-border">
              <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
                <Calendar className="w-5 h-5 text-primary" />
                Additional Information
              </h3>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-muted/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground">Status</p>
                  <p className={`text-sm font-semibold ${stockStatus?.color}`}>
                    {stockStatus?.text}
                  </p>
                </div>
                <div className="bg-muted/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground">Available</p>
                  <p className="text-sm font-semibold text-foreground">
                    {inventoryItem.availableQuantity}
                  </p>
                </div>
                <div className="bg-muted/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground">Reserved</p>
                  <p className="text-sm font-semibold text-foreground">
                    {inventoryItem.reservedQuantity}
                  </p>
                </div>
                <div className="bg-muted/30 p-3 rounded-lg">
                  <p className="text-xs text-muted-foreground">
                    Last Restocked
                  </p>
                  <p className="text-sm font-semibold text-foreground">
                    {new Date(inventoryItem.lastRestocked).toLocaleDateString()}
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
                {mode === "add" ? "Add Inventory Item" : "Save Changes"}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
