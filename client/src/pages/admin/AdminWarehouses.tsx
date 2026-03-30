import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Building2, Package, X, Info } from "lucide-react";
import { CombinedWarehouseTable } from "../../components/admin/CombinedWarehouseTable";
import { mockWarehouses, mockInventoryItems } from "../../data/mockAdminData";
import type { Warehouse, InventoryItem } from "../../types/admin";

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
  const [warehouses, setWarehouses] = useState<Warehouse[]>(mockWarehouses);
  const [inventoryItems, setInventoryItems] =
    useState<InventoryItem[]>(mockInventoryItems);
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [formData, setFormData] = useState<AdminWarehouseFormData>({});

  // Placeholder handlers (can be expanded later with modals)
  const handleWarehouseView = (warehouse: Warehouse) => {
    console.log("View warehouse:", warehouse);
  };

  const handleWarehouseEdit = (warehouse: Warehouse) => {
    console.log("Edit warehouse:", warehouse);
  };

  const handleWarehouseDelete = (id: string) => {
    if (window.confirm("Are you sure you want to delete this warehouse?")) {
      setWarehouses(warehouses.filter((w) => w.id !== id));
      setInventoryItems(
        inventoryItems.filter((item) => item.warehouseId !== id),
      );
    }
  };

  const handleInventoryView = (item: InventoryItem) => {
    console.log("View inventory:", item);
  };

  const handleInventoryEdit = (item: InventoryItem) => {
    console.log("Edit inventory:", item);
  };

  const handleInventoryDelete = (id: string) => {
    if (
      window.confirm("Are you sure you want to delete this inventory item?")
    ) {
      setInventoryItems(inventoryItems.filter((item) => item.id !== id));
    }
  };

  const handleAddWarehouse = (e: React.FormEvent) => {
    e.preventDefault();
    const locationText = formData.location || "";
    const newWarehouse: Warehouse = {
      id: Math.random().toString(36).substr(2, 9),
      name: formData.name || "",
      location: {
        address: locationText,
        city: locationText,
        state: "",
        zipCode: "",
        country: "",
      },
      manager: formData.manager || "",
      phone: formData.phone || "",
      email: formData.email || "",
      capacity: parseInt(formData.capacity || "0", 10),
      totalProducts: 0,
      totalValue: 0,
      utilizationRate: 0,
      status: "active",
      createdAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
    };
    setWarehouses([...warehouses, newWarehouse]);
    setActiveModal(null);
    setFormData({});
  };

  const handleAddInventory = (e: React.FormEvent) => {
    e.preventDefault();
    const newInventory: InventoryItem = {
      id: Math.random().toString(36).substr(2, 9),
      productId: formData.productId || "",
      productName: formData.productName || "",
      sku: formData.sku || `SKU-${Date.now()}`,
      warehouseId: formData.warehouseId || "",
      warehouseName:
        warehouses.find((w) => w.id === formData.warehouseId)?.name || "",
      quantity: parseInt(formData.quantity || "0", 10),
      reservedQuantity: 0,
      availableQuantity: parseInt(formData.quantity || "0", 10),
      reorderPoint: parseInt(formData.reorderPoint || "", 10) || 10,
      maxStock: parseInt(formData.maxStock || "", 10) || 100,
      unitCost: parseFloat(formData.unitPrice || "0"),
      totalValue:
        parseInt(formData.quantity || "0", 10) *
        parseFloat(formData.unitPrice || "0"),
      lastRestocked: new Date().toISOString(),
      supplier: formData.supplier || "",
      category: formData.category || "",
      status: "in-stock",
    };
    setInventoryItems([...inventoryItems, newInventory]);
    setActiveModal(null);
    setFormData({});
  };

  const renderModal = () => {
    if (!activeModal) return null;

    return (
      <div
        className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setActiveModal(null);
            setFormData({});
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
                {activeModal === "warehouse" ? (
                  <Building2 className="w-5 h-5" />
                ) : (
                  <Package className="w-5 h-5" />
                )}
              </div>
              <h2 className="text-xl font-semibold text-foreground">
                {activeModal === "warehouse"
                  ? "Add New Warehouse"
                  : "Add Inventory Item"}
              </h2>
            </div>
            <button
              onClick={() => {
                setActiveModal(null);
                setFormData({});
              }}
              className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
            {activeModal === "warehouse" ? (
              <form onSubmit={handleAddWarehouse} className="space-y-4">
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
                    onClick={() => {
                      setActiveModal(null);
                      setFormData({});
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="flex-1">
                    Add Warehouse
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAddInventory} className="space-y-4">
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
                    onClick={() => {
                      setActiveModal(null);
                      setFormData({});
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="flex-1">
                    Add Inventory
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center space-y-4 sm:space-y-0">
        <div>
          <h1 className="text-3xl font-bold">Warehouse Management</h1>
          <p className="text-muted-foreground mt-1">
            Manage your warehouses and track inventory across all locations
          </p>
        </div>
        <div className="flex space-x-2">
          <Button variant="outline" onClick={() => setActiveModal("inventory")}>
            <Package className="h-4 w-4 mr-2" />
            Add Inventory
          </Button>
          <Button onClick={() => setActiveModal("warehouse")}>
            <Building2 className="h-4 w-4 mr-2" />
            Add Warehouse
          </Button>
        </div>
      </div>

      {/* Information Banner */}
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
                  <h4 className="font-semibold text-foreground">
                    KST Warehouse
                  </h4>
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

      {/* Summary Cards */}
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
              <p className="text-2xl font-bold">
                ${totalValue.toLocaleString()}
              </p>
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

      {/* Combined Table */}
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

      {/* Add Modals */}
      {renderModal()}
    </div>
  );
}
