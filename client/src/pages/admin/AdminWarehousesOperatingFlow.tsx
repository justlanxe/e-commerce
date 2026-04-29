import AdminWarehouses from "./AdminWarehouses";

interface AdminWarehousesOperatingFlowProps {
  canEditOperatingFlow: boolean;
  selectedWarehouseId?: string | null;
  onSelectedWarehouseChange?: (warehouseId: string | null) => void;
}

export default function AdminWarehousesOperatingFlow({
  canEditOperatingFlow,
  selectedWarehouseId,
  onSelectedWarehouseChange,
}: AdminWarehousesOperatingFlowProps) {
  return (
    <AdminWarehouses
      activePanel="operating-flow"
      selectedWarehouseId={selectedWarehouseId}
      onSelectedWarehouseChange={onSelectedWarehouseChange}
      canEditOperatingFlow={canEditOperatingFlow}
    />
  );
}
