import { useState, useEffect, useCallback } from "react";
import { InventoryTable } from "../../components/admin/InventoryTable";
import { InventoryModal } from "../../components/admin/InventoryModal";
import { apiService } from "../../services/api";
import type { InventoryItem, InventoryFormData, Warehouse } from "../../types/admin";

export default function AdminInventory() {
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [modalMode, setModalMode] = useState<"add" | "edit" | "view">("add");

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [items, warehouseData] = await Promise.all([
        apiService.admin.inventory.getAll(),
        apiService.admin.warehouses.getAll(),
      ]);
      setInventoryItems(items);
      setWarehouses(warehouseData);
    } catch (error) {
      console.error("Failed to load inventory data:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddItem = () => {
    setSelectedItem(null);
    setModalMode("add");
    setIsModalOpen(true);
  };

  const handleEditItem = (item: InventoryItem) => {
    setSelectedItem(item);
    setModalMode("edit");
    setIsModalOpen(true);
  };

  const handleViewItem = (item: InventoryItem) => {
    setSelectedItem(item);
    setModalMode("view");
    setIsModalOpen(true);
  };

  const handleDeleteItem = async (itemId: string) => {
    if (
      window.confirm(
        "Are you sure you want to delete this inventory item? This action cannot be undone.",
      )
    ) {
      try {
        await apiService.admin.inventory.delete(itemId);
        setInventoryItems((prev) => prev.filter((item) => item.id !== itemId));
      } catch (error) {
        console.error("Failed to delete inventory item:", error);
      }
    }
  };

  const handleSubmitItem = async (data: InventoryFormData) => {
    try {
      if (modalMode === "add") {
        const payload = {
          warehouse: Number(data.warehouseId),
          product_name: data.productName,
          sku: data.sku || "",
          quantity: data.quantity,
          reserved_quantity: data.reservedQuantity || 0,
          reorder_point: data.reorderPoint,
          max_stock: data.maxStock,
          unit_cost: data.unitCost,
          supplier: data.supplier,
          category: data.category,
        };
        const newItem = await apiService.admin.inventory.create(payload);
        setInventoryItems((prev) => [...prev, newItem]);
      } else if (modalMode === "edit" && selectedItem) {
        const payload = {
          product_name: data.productName,
          sku: data.sku,
          quantity: data.quantity,
          reserved_quantity: data.reservedQuantity || 0,
          reorder_point: data.reorderPoint,
          max_stock: data.maxStock,
          unit_cost: data.unitCost,
          supplier: data.supplier,
          category: data.category,
        };
        const updatedItem = await apiService.admin.inventory.update(
          selectedItem.id,
          payload,
        );
        setInventoryItems((prev) =>
          prev.map((item) => (item.id === selectedItem.id ? updatedItem : item)),
        );
      }
    } catch (error) {
      console.error("Failed to save inventory item:", error);
    }
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedItem(null);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <InventoryTable
        inventoryItems={inventoryItems}
        onEdit={handleEditItem}
        onDelete={handleDeleteItem}
        onView={handleViewItem}
        onAddItem={handleAddItem}
      />

      <InventoryModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        onSubmit={handleSubmitItem}
        inventoryItem={selectedItem}
        mode={modalMode}
        warehouses={warehouses}
      />
    </div>
  );
}
