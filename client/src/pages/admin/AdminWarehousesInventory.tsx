import AdminWarehouses from "./AdminWarehouses";
import { useLocation } from "react-router-dom";

interface AdminWarehousesInventoryRouteState {
  warehouseId?: string;
}

interface AdminWarehousesInventoryProps {
  canEditOperatingFlow: boolean;
  currentAdminRole?: string;
  assignedWarehouseIds?: string[];
  selectedWarehouseId?: string | null;
  onSelectedWarehouseChange?: (warehouseId: string | null) => void;
}

export default function AdminWarehousesInventory({
  canEditOperatingFlow,
  selectedWarehouseId,
  onSelectedWarehouseChange,
}: AdminWarehousesInventoryProps) {
  const location = useLocation();
  const routeWarehouseId =
    (location.state as AdminWarehousesInventoryRouteState | null)?.warehouseId;
  const effectiveWarehouseId = routeWarehouseId ?? selectedWarehouseId;

  return (
    <AdminWarehouses
      activePanel="inventory-management"
      selectedWarehouseId={effectiveWarehouseId}
      onSelectedWarehouseChange={onSelectedWarehouseChange}
      canEditOperatingFlow={canEditOperatingFlow}
    />
  );
}
