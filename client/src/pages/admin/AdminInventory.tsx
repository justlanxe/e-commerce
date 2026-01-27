import { useState } from "react";
import { InventoryTable } from "../../components/admin/InventoryTable";
import { InventoryModal } from "../../components/admin/InventoryModal";
import { mockInventoryItems, mockWarehouses } from "../../data/mockAdminData";
import type { InventoryItem, InventoryFormData } from "../../types/admin";

export default function AdminInventory() {
  const [inventoryItems, setInventoryItems] =
    useState<InventoryItem[]>(mockInventoryItems);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [modalMode, setModalMode] = useState<"add" | "edit" | "view">("add");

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

  const handleDeleteItem = (itemId: string) => {
    if (
      window.confirm(
        "Are you sure you want to delete this inventory item? This action cannot be undone.",
      )
    ) {
      setInventoryItems((prev) => prev.filter((item) => item.id !== itemId));
    }
  };

  const handleSubmitItem = (data: InventoryFormData) => {
    if (modalMode === "add") {
      // Calculate derived values
      const availableQuantity = data.quantity; // Assume no reserved initially
      const reservedQuantity = 0;
      const totalValue = data.quantity * data.unitCost;

      // Determine status based on quantity and reorder point
      let status: "in-stock" | "low-stock" | "out-of-stock" | "discontinued" =
        "in-stock";
      if (data.quantity === 0) {
        status = "out-of-stock";
      } else if (data.quantity <= data.reorderPoint) {
        status = "low-stock";
      }

      // Get warehouse name
      const warehouse = mockWarehouses.find((wh) => wh.id === data.warehouseId);
      const warehouseName = warehouse?.name || "Unknown";

      const newItem: InventoryItem = {
        id: `inv-${Date.now()}`,
        ...data,
        warehouseName,
        availableQuantity,
        reservedQuantity,
        totalValue,
        status,
        lastRestocked: new Date().toISOString(),
      };

      setInventoryItems((prev) => [...prev, newItem]);
    } else if (modalMode === "edit" && selectedItem) {
      setInventoryItems((prev) =>
        prev.map((item) =>
          item.id === selectedItem.id
            ? {
                ...item,
                ...data,
                availableQuantity: data.quantity - item.reservedQuantity,
                totalValue: data.quantity * data.unitCost,
                status:
                  data.quantity === 0
                    ? "out-of-stock"
                    : data.quantity <= data.reorderPoint
                      ? "low-stock"
                      : "in-stock",
              }
            : item,
        ),
      );
    }
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedItem(null);
  };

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
      />
    </div>
  );
}
