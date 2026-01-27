import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Building2, Package } from "lucide-react";
import { CombinedWarehouseTable } from "../../components/admin/CombinedWarehouseTable";
import { mockWarehouses, mockInventoryItems } from "../../data/mockAdminData";
import type { Warehouse, InventoryItem } from "../../types/admin";

export default function AdminWarehouses() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>(mockWarehouses);
  const [inventoryItems, setInventoryItems] =
    useState<InventoryItem[]>(mockInventoryItems);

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

  // Calculate summary stats
  const totalProducts = inventoryItems.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const totalValue = inventoryItems.reduce(
    (sum, item) => sum + item.quantity * (item.unitPrice || 0),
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
          <Button variant="outline">
            <Package className="h-4 w-4 mr-2" />
            Add Inventory
          </Button>
          <Button>
            <Building2 className="h-4 w-4 mr-2" />
            Add Warehouse
          </Button>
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
    </div>
  );
}
