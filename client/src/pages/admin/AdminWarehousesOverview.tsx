import AdminWarehouses from "./AdminWarehouses";

interface AdminWarehousesOverviewProps {
  canEditOperatingFlow: boolean;
  selectedWarehouseId?: string | null;
  onSelectedWarehouseChange?: (warehouseId: string | null) => void;
}

export default function AdminWarehousesOverview({
  canEditOperatingFlow,
  selectedWarehouseId,
  onSelectedWarehouseChange,
}: AdminWarehousesOverviewProps) {
  return (
    <AdminWarehouses
      activePanel="overview"
      selectedWarehouseId={selectedWarehouseId}
      onSelectedWarehouseChange={onSelectedWarehouseChange}
      canEditOperatingFlow={canEditOperatingFlow}
    />
  );
}
