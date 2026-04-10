import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Building2, Package, X, Info } from "lucide-react";
import { CombinedWarehouseTable } from "../../components/admin/CombinedWarehouseTable";
import type { Warehouse, InventoryItem } from "../../types/admin";
import { apiService } from "../../services/api";

type ModalType = "warehouse" | "inventory" | null;

interface AdminWarehouseFormData {
  name?: string;
  type?: string;
  location?: string;
  manager?: string;
  phone?: string;
  email?: string;
  capacity?: string;
  productId?: string;
  productName?: string;
  sku?: string;
  warehouseId?: string;
  quantity?: string;
  reorderPoint?: string;
  maxStock?: string;
  unitPrice?: string;
  supplier?: string;
  category?: string;
}

export default function AdminWarehouses() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [formData, setFormData] = useState<AdminWarehouseFormData>({});
  const [editingWarehouseId, setEditingWarehouseId] = useState<string | null>(null);
  const [editingInventoryId, setEditingInventoryId] = useState<string | null>(null);

  const closeModal = () => {
    setActiveModal(null);
    setFormData({});
    setEditingWarehouseId(null);
    setEditingInventoryId(null);
  };

  const loadWarehouseData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [warehouseData, inventoryData] = await Promise.all([
        apiService.admin.warehouses.getAll(),
        apiService.admin.inventory.getAll(),
      ]);
      setWarehouses(warehouseData);
      setInventoryItems(inventoryData);
    } catch (loadError) {
      console.error("Failed to load warehouse data:", loadError);
      setError("Failed to load warehouse data. Please refresh and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadWarehouseData();
  }, []);

  const handleWarehouseView = (warehouse: Warehouse) => {
    window.alert(
      [
        `Warehouse: ${warehouse.name}`,
        `Type: ${warehouse.warehouseType || "storage"}`,
        `Location: ${warehouse.location.address}`,
        `Manager: ${warehouse.manager || "N/A"}`,
        `Capacity: ${warehouse.capacity.toLocaleString()} units`,
        `Utilization: ${warehouse.utilizationRate}%`,
      ].join("\n"),
    );
  };

  const handleWarehouseEdit = (warehouse: Warehouse) => {
    setEditingWarehouseId(warehouse.id);
    setEditingInventoryId(null);
    setFormData({
      name: warehouse.name,
      type: warehouse.warehouseType || "storage",
      location:
        warehouse.location.address ||
        [warehouse.location.city, warehouse.location.state, warehouse.location.country]
          .filter(Boolean)
          .join(", "),
      manager: warehouse.manager,
      phone: warehouse.phone,
      email: warehouse.email,
      capacity: String(warehouse.capacity || ""),
    });
    setActiveModal("warehouse");
  };

  const handleWarehouseDelete = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this warehouse?")) {
      try {
        await apiService.admin.warehouses.delete(id);
        setWarehouses((prev) => prev.filter((w) => w.id !== id));
        setInventoryItems((prev) => prev.filter((item) => item.warehouseId !== id));
      } catch (deleteError: any) {
        const message =
          deleteError?.response?.data?.error ||
          "Failed to delete warehouse. Remove its inventory first.";
        window.alert(message);
      }
    }
  };

  const handleInventoryView = (item: InventoryItem) => {
    window.alert(
      [
        `Product: ${item.productName}`,
        `SKU: ${item.sku}`,
        `Warehouse: ${item.warehouseName}`,
        `Quantity: ${item.quantity}`,
        `Available: ${item.availableQuantity}`,
        `Reorder Point: ${item.reorderPoint}`,
        `Unit Cost: $${item.unitCost}`,
      ].join("\n"),
    );
  };

  const handleInventoryEdit = (item: InventoryItem) => {
    setEditingInventoryId(item.id);
    setEditingWarehouseId(null);
    setFormData({
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      warehouseId: item.warehouseId,
      quantity: String(item.quantity),
      reorderPoint: String(item.reorderPoint || ""),
      maxStock: String(item.maxStock || ""),
      unitPrice: String(item.unitCost || ""),
      supplier: item.supplier,
      category: item.category,
    });
    setActiveModal("inventory");
  };

  const handleInventoryDelete = async (id: string) => {
    if (
      window.confirm("Are you sure you want to delete this inventory item?")
    ) {
      try {
        await apiService.admin.inventory.delete(id);
        setInventoryItems((prev) => prev.filter((item) => item.id !== id));
      } catch (deleteError) {
        console.error("Failed to delete inventory item:", deleteError);
        window.alert("Failed to delete inventory item. Please try again.");
      }
    }
  };

  const parseLocation = (value: string | undefined) => {
    const normalized = (value || "").trim();
    if (!normalized) {
      return { address: "", city: "", state: "", zip_code: "", country: "United States" };
    }

    const parts = normalized
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);

    const city = parts[0] || normalized;
    const state = parts[1] || "N/A";
    const country = parts[2] || "United States";

    return {
      address: normalized,
      city,
      state,
      zip_code: "",
      country,
    };
  };

  const handleWarehouseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const location = parseLocation(formData.location);
      const warehouseType: "mighty-mart" | "kst" | "storage" =
        formData.type === "mighty-mart" || formData.type === "kst"
          ? formData.type
          : "storage";
      const payload = {
        name: (formData.name || "").trim(),
        warehouse_type: warehouseType,
        address: location.address,
        city: location.city,
        state: location.state,
        zip_code: location.zip_code,
        country: location.country,
        manager: (formData.manager || "").trim(),
        phone: (formData.phone || "").trim(),
        email: (formData.email || "").trim(),
        capacity: parseInt(formData.capacity || "0", 10),
      };

      if (editingWarehouseId) {
        const updated = await apiService.admin.warehouses.update(
          editingWarehouseId,
          payload,
        );
        setWarehouses((prev) =>
          prev.map((warehouse) =>
            warehouse.id === updated.id ? updated : warehouse,
          ),
        );
      } else {
        const created = await apiService.admin.warehouses.create({
          ...payload,
          status: "active",
        });
        setWarehouses((prev) => [...prev, created]);
      }

      closeModal();
    } catch (createError: any) {
      console.error("Failed to create warehouse:", createError);
      const maybeErrors = createError?.response?.data;
      window.alert(
        maybeErrors?.error ||
          "Failed to create warehouse. Please check the form and try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInventorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const payload = {
        warehouse: formData.warehouseId || "",
        external_product_id: (formData.productId || "").trim(),
        product_name: (formData.productName || "").trim(),
        sku: (formData.sku || "").trim() || `SKU-${Date.now()}`,
        quantity: parseInt(formData.quantity || "0", 10),
        reserved_quantity: 0,
        reorder_point: parseInt(formData.reorderPoint || "0", 10) || 10,
        max_stock: parseInt(formData.maxStock || "0", 10) || 100,
        unit_cost: parseFloat(formData.unitPrice || "0"),
        supplier: (formData.supplier || "").trim(),
        category: (formData.category || "").trim(),
      };

      if (editingInventoryId) {
        const updated = await apiService.admin.inventory.update(
          editingInventoryId,
          payload,
        );
        setInventoryItems((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
      } else {
        const created = await apiService.admin.inventory.create(payload);
        setInventoryItems((prev) => [...prev, created]);
      }

      closeModal();
    } catch (createError: any) {
      console.error("Failed to create inventory item:", createError);
      window.alert(
        createError?.response?.data?.error ||
          "Failed to create inventory item. Please check the form and try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderModal = () => {
    if (!activeModal) return null;
    const isWarehouseModal = activeModal === "warehouse";
    const isEditMode = isWarehouseModal
      ? Boolean(editingWarehouseId)
      : Boolean(editingInventoryId);

    return (
      <div
        className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            closeModal();
          }
        }}
      >
        <div
          className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-6 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                {isWarehouseModal ? (
                  <Building2 className="w-5 h-5" />
                ) : (
                  <Package className="w-5 h-5" />
                )}
              </div>
              <h2 className="text-xl font-semibold text-foreground">
                {isWarehouseModal
                  ? isEditMode
                    ? "Edit Warehouse"
                    : "Add New Warehouse"
                  : isEditMode
                    ? "Edit Inventory Item"
                    : "Add Inventory Item"}
              </h2>
            </div>
            <button
              onClick={closeModal}
              title="Close modal"
              aria-label="Close modal"
              className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
            {isWarehouseModal ? (
              <form onSubmit={handleWarehouseSubmit} className="space-y-4">
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 mb-4">
                  <div className="flex items-start gap-3">
                    <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                    <div className="text-sm text-blue-900 dark:text-blue-100">
                      <p className="font-semibold mb-2">Warehouse Types:</p>
                      <ul className="space-y-1">
                        <li>
                          <strong>Mighty Mart:</strong> Storage facility where
                          products are received and placed by suppliers before
                          processing.
                        </li>
                        <li>
                          <strong>KST:</strong> Processing center where products
                          are unboxed, inspected, and prepared for selling to
                          customers.
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Warehouse Name *
                  </label>
                  <input
                    type="text"
                    required
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., Mighty Mart - North"
                    value={formData.name || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Type *
                  </label>
                  <select
                    required
                    aria-label="Warehouse type"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={formData.type || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, type: e.target.value })
                    }
                  >
                    <option value="">Select warehouse type</option>
                    <option value="mighty-mart">
                      Mighty Mart (Supplier Storage)
                    </option>
                    <option value="kst">KST (Ready for Selling)</option>
                    <option value="storage">General Storage</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Location *
                  </label>
                  <input
                    type="text"
                    required
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., Seoul, South Korea"
                    value={formData.location || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, location: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Capacity (units) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., 10000"
                    value={formData.capacity || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, capacity: e.target.value })
                    }
                  />
                </div>

                <div className="flex gap-3 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={closeModal}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="flex-1" disabled={isSubmitting}>
                    {isSubmitting
                      ? "Saving..."
                      : isEditMode
                        ? "Save Warehouse"
                        : "Add Warehouse"}
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleInventorySubmit} className="space-y-4">
                <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4 mb-4">
                  <div className="flex items-start gap-3">
                    <Info className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                    <div className="text-sm text-amber-900 dark:text-amber-100">
                      <p>
                        Add inventory to track products across your warehouse
                        locations. Inventory in <strong>Mighty Mart</strong>{" "}
                        represents supplier stock, while <strong>KST</strong>{" "}
                        inventory is ready for customer orders.
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., Bamboo Chopping Board"
                    value={formData.productName || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, productName: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Product ID/SKU *
                  </label>
                  <input
                    type="text"
                    required
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., CB-001"
                    value={formData.productId || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, productId: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Warehouse *
                  </label>
                  <select
                    required
                    aria-label="Inventory warehouse"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    value={formData.warehouseId || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, warehouseId: e.target.value })
                    }
                  >
                    <option value="">Select warehouse</option>
                    {warehouses.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.name} - {warehouse.location.address},{" "}
                        {warehouse.location.city}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Quantity *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="e.g., 100"
                      value={formData.quantity || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, quantity: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">
                      Unit Price *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                      placeholder="e.g., 25.00"
                      value={formData.unitPrice || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, unitPrice: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground mb-2">
                    Reorder Point
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="w-full px-4 py-2 border border-input rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/20"
                    placeholder="e.g., 10 (default)"
                    value={formData.reorderPoint || ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        reorderPoint: e.target.value,
                      })
                    }
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Alert when stock falls below this level
                  </p>
                </div>

                <div className="flex gap-3 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={closeModal}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="flex-1" disabled={isSubmitting}>
                    {isSubmitting
                      ? "Saving..."
                      : isEditMode
                        ? "Save Inventory"
                        : "Add Inventory"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Calculate summary stats
  const totalProducts = inventoryItems.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const totalValue = inventoryItems.reduce(
    (sum, item) => sum + item.quantity * (item.unitCost || 0),
    0,
  );
  const lowStockItems = inventoryItems.filter(
    (item) => item.quantity <= (item.reorderPoint || 0),
  ).length;

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {isLoading && (
        <div className="rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Loading warehouse data...
        </div>
      )}

      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
                <Building2 className="w-6 h-6 text-primary" />
                Warehouse Management
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Manage your warehouses and track inventory across all locations
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setEditingInventoryId(null);
                  setEditingWarehouseId(null);
                  setFormData({});
                  setActiveModal("inventory");
                }}
              >
                <Package className="h-4 w-4 mr-2" />
                Add Inventory
              </Button>
              <Button
                onClick={() => {
                  setEditingWarehouseId(null);
                  setEditingInventoryId(null);
                  setFormData({});
                  setActiveModal("warehouse");
                }}
              >
                <Building2 className="h-4 w-4 mr-2" />
                Add Warehouse
              </Button>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950/30 dark:to-purple-950/30 border border-blue-200 dark:border-blue-800 rounded-xl p-6">
            <div className="flex items-start gap-4">
              <div className="size-10 rounded-lg bg-blue-600 dark:bg-blue-500 flex items-center justify-center flex-shrink-0">
                <Info className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  Warehouse Flow System
                </h3>
                <div className="grid md:grid-cols-2 gap-4 text-sm">
                  <div className="bg-white/50 dark:bg-gray-900/50 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
                    <div className="flex items-center gap-2 mb-2">
                      <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <h4 className="font-semibold text-foreground">Mighty Mart</h4>
                    </div>
                    <p className="text-muted-foreground">
                      <strong>Purpose:</strong> Initial receiving warehouse where
                      products are delivered and stored by suppliers. Products here
                      are in their original packaging awaiting processing.
                    </p>
                  </div>
                  <div className="bg-white/50 dark:bg-gray-900/50 rounded-lg p-4 border border-purple-200 dark:border-purple-800">
                    <div className="flex items-center gap-2 mb-2">
                      <Package className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      <h4 className="font-semibold text-foreground">KST Warehouse</h4>
                    </div>
                    <p className="text-muted-foreground">
                      <strong>Purpose:</strong> Processing and fulfillment center
                      where products are unboxed, inspected, quality-checked, and
                      made ready for customer orders and shipping.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-card p-6 rounded-lg border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Total Warehouses
                  </p>
                  <p className="text-2xl font-bold">{warehouses.length}</p>
                </div>
                <Building2 className="h-8 w-8 text-blue-500" />
              </div>
            </div>

            <div className="bg-card p-6 rounded-lg border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Total Products
                  </p>
                  <p className="text-2xl font-bold">{totalProducts}</p>
                </div>
                <Package className="h-8 w-8 text-green-500" />
              </div>
            </div>

            <div className="bg-card p-6 rounded-lg border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    Inventory Value
                  </p>
                  <p className="text-2xl font-bold">${totalValue.toLocaleString()}</p>
                  {lowStockItems > 0 && (
                    <p className="text-sm text-yellow-600">
                      {lowStockItems} low stock alerts
                    </p>
                  )}
                </div>
                <div className="text-2xl">💰</div>
              </div>
            </div>
          </div>

          <CombinedWarehouseTable
            warehouses={warehouses}
            inventoryItems={inventoryItems}
            onWarehouseView={handleWarehouseView}
            onWarehouseEdit={handleWarehouseEdit}
            onWarehouseDelete={handleWarehouseDelete}
            onInventoryView={handleInventoryView}
            onInventoryEdit={handleInventoryEdit}
            onInventoryDelete={handleInventoryDelete}
          />
        </div>
      </section>

      {/* Add Modals */}
      {renderModal()}
    </div>
  );
}
