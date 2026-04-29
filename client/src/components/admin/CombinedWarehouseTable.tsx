import React, { useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  Edit,
  Trash2,
  Building2,
  Package,
  MapPin,
  User,
  AlertTriangle,
  ChevronLeft,
} from "lucide-react";
import type { Warehouse, InventoryItem } from "../../types/admin";

interface CombinedWarehouseTableProps {
  warehouses: Warehouse[];
  inventoryItems: InventoryItem[];
  onWarehouseView: (warehouse: Warehouse) => void;
  onWarehouseEdit: (warehouse: Warehouse) => void;
  onWarehouseDelete: (id: string) => void;
  onInventoryView: (item: InventoryItem) => void;
  onInventoryEdit: (item: InventoryItem) => void;
  onInventoryDelete: (id: string) => void;
}

export function CombinedWarehouseTable({
  warehouses,
  inventoryItems,
  onWarehouseView,
  onWarehouseEdit,
  onWarehouseDelete,
  onInventoryView,
  onInventoryEdit,
  onInventoryDelete,
}: CombinedWarehouseTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedWarehouses, setExpandedWarehouses] = useState<Set<string>>(
    new Set(),
  );
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  // Filter warehouses based on search
  const filteredWarehouses = warehouses.filter(
    (warehouse) =>
      warehouse.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      `${warehouse.location.city}, ${warehouse.location.state}`
        .toLowerCase()
        .includes(searchTerm.toLowerCase()),
  );

  // Pagination
  const totalPages = Math.ceil(filteredWarehouses.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedWarehouses = filteredWarehouses.slice(startIndex, endIndex);

  // Reset page when search changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  // Get inventory for a specific warehouse
  const getWarehouseInventory = (warehouseId: string) => {
    return inventoryItems.filter((item) => item.warehouseId === warehouseId);
  };

  // Toggle warehouse expansion
  const toggleWarehouse = (warehouseId: string) => {
    const newExpanded = new Set(expandedWarehouses);
    if (newExpanded.has(warehouseId)) {
      newExpanded.delete(warehouseId);
    } else {
      newExpanded.add(warehouseId);
    }
    setExpandedWarehouses(newExpanded);
  };

  const getStockStatus = (availableQuantity: number, reorderPoint: number) => {
    if (availableQuantity === 0)
      return { label: "Out of Stock", className: "bg-red-100 text-red-800" };
    if (availableQuantity <= reorderPoint)
      return { label: "Low Stock", className: "bg-yellow-100 text-yellow-800" };
    return { label: "In Stock", className: "bg-green-100 text-green-800" };
  };

  const getUtilizationColor = (utilization: number) => {
    if (utilization >= 90) return "text-red-500";
    if (utilization >= 70) return "text-yellow-500";
    return "text-green-500";
  };

  return (
    <div className="space-y-4">
      {/* Search and Filter */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Input
            placeholder="Search warehouses..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-64"
          />
        </div>
      </div>

      {/* Combined Table */}
      <div className="rounded-md border">
        <div className="overflow-x-auto">
          <table className="w-full caption-bottom text-sm">
            <thead className="[&_tr]:border-b">
              <tr className="border-b transition-colors hover:bg-muted/50">
                <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground w-12"></th>
                <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">
                  Warehouse / Product
                </th>
                <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">
                  Location / SKU
                </th>
                <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">
                  Manager / Category
                </th>
                <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">
                  Stock / Capacity
                </th>
                <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">
                  Utilization / Status
                </th>
                <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">
                  Value
                </th>
                <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="[&_tr:last-child]:border-0">
              {paginatedWarehouses.map((warehouse) => {
                const warehouseInventory = getWarehouseInventory(warehouse.id);
                const isExpanded = expandedWarehouses.has(warehouse.id);
                const totalWarehouseStock = warehouseInventory.reduce(
                  (sum, item) => sum + item.quantity,
                  0,
                );
                const totalValue = warehouseInventory.reduce(
                  (sum, item) => sum + (item.quantity * item.unitCost || 0),
                  0,
                );

                return (
                  <React.Fragment key={warehouse.id}>
                    {/* Warehouse Row */}
                    <tr className="border-b transition-colors hover:bg-muted/50 bg-muted/20 font-medium">
                      <td className="p-4 align-middle">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleWarehouse(warehouse.id)}
                          className="p-1 h-8 w-8"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </Button>
                      </td>
                      <td className="p-4 align-middle">
                        <div className="flex items-center space-x-2">
                          <Building2 className="h-4 w-4 text-blue-500" />
                          <div>
                            <div className="font-semibold">
                              {warehouse.name}
                            </div>
                            <div className="text-sm text-muted-foreground">
                              {warehouseInventory.length} products
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 align-middle">
                        <div className="flex items-center space-x-1">
                          <MapPin className="h-3 w-3 text-muted-foreground" />
                          <span className="text-sm">
                            {warehouse.location.city},{" "}
                            {warehouse.location.state}
                          </span>
                        </div>
                      </td>
                      <td className="p-4 align-middle">
                        <div className="flex items-center space-x-1">
                          <User className="h-3 w-3 text-muted-foreground" />
                          <span className="text-sm">{warehouse.manager}</span>
                        </div>
                      </td>
                      <td className="p-4 align-middle">
                        <div className="text-sm font-medium">
                          {totalWarehouseStock.toLocaleString()} / {warehouse.capacity?.toLocaleString() || 0} units
                        </div>
                        <div className="text-xs text-muted-foreground">
                          
                        </div>
                      </td>
                      <td className="p-4 align-middle">
                        <div
                          className={`text-sm font-medium ${getUtilizationColor(warehouse.utilizationRate || 0)}`}
                        >
                          {warehouse.utilizationRate || 0}%
                        </div>
                      </td>
                      <td className="p-4 align-middle">
                        <div className="font-semibold text-green-600">
                          ${totalValue.toLocaleString()}
                        </div>
                      </td>
                      <td className="p-4 align-middle text-right">
                        <div className="flex justify-end space-x-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onWarehouseView(warehouse)}
                            className="h-8 w-8 p-0 hover:bg-blue-100 hover:text-blue-600"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onWarehouseEdit(warehouse)}
                            className="h-8 w-8 p-0 hover:bg-amber-100 hover:text-amber-600"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onWarehouseDelete(warehouse.id)}
                            className="h-8 w-8 p-0 hover:bg-red-100 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>

                    {/* Inventory Rows */}
                    {isExpanded &&
                      warehouseInventory.map((item) => {
                        const availableQuantity =
                          typeof item.availableQuantity === "number"
                            ? item.availableQuantity
                            : Math.max(item.quantity - (item.reservedQuantity || 0), 0);
                        const stockStatus = getStockStatus(
                          availableQuantity,
                          item.reorderPoint || 0,
                        );
                        return (
                          <tr
                            key={item.id}
                            className="border-b transition-colors hover:bg-muted/50"
                          >
                            <td className="p-4 align-middle"></td>
                            <td className="p-4 align-middle">
                              <div className="flex items-center space-x-2 pl-4">
                                <Package className="h-4 w-4 text-muted-foreground" />
                                <div>
                                  <div className="font-medium">
                                    {item.productName}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    Last restocked:{" "}
                                    {new Date(
                                      item.lastRestocked || Date.now(),
                                    ).toLocaleDateString()}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="p-4 align-middle">
                              <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold font-mono">
                                {item.sku}
                              </span>
                            </td>
                            <td className="p-4 align-middle">
                              <span className="inline-flex items-center rounded-full bg-secondary text-secondary-foreground px-2.5 py-0.5 text-xs font-semibold">
                                {item.category || "General"}
                              </span>
                            </td>
                            <td className="p-4 align-middle">
                              <div className="flex items-center space-x-1">
                                <span className="font-medium">
                                  {availableQuantity}
                                </span>
                                {availableQuantity <= (item.reorderPoint || 0) && (
                                  <AlertTriangle className="h-3 w-3 text-yellow-500" />
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Total: {item.quantity} • Reorder at: {item.reorderPoint || 0}
                              </div>
                            </td>
                            <td className="p-4 align-middle">
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${stockStatus.className}`}
                              >
                                {stockStatus.label}
                              </span>
                            </td>
                            <td className="p-4 align-middle">
                              <div className="font-semibold">
                                $
                                {(
                                  item.quantity * (item.unitCost || 0)
                                ).toLocaleString()}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                @${item.unitCost || 0}/unit
                              </div>
                            </td>
                            <td className="p-4 align-middle text-right">
                              <div className="flex justify-end space-x-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => onInventoryView(item)}
                                  className="h-8 w-8 p-0 hover:bg-blue-100 hover:text-blue-600"
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => onInventoryEdit(item)}
                                  className="h-8 w-8 p-0 hover:bg-amber-100 hover:text-amber-600"
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => onInventoryDelete(item.id)}
                                  className="h-8 w-8 p-0 hover:bg-red-100 hover:text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {filteredWarehouses.length > 0 && totalPages > 1 && (
        <div className="flex items-center justify-between px-6 py-4 bg-card rounded-xl border border-border">
          <div className="text-sm text-muted-foreground">
            Showing{" "}
            <span className="font-medium text-foreground">
              {startIndex + 1}
            </span>{" "}
            to{" "}
            <span className="font-medium text-foreground">
              {Math.min(endIndex, filteredWarehouses.length)}
            </span>{" "}
            of{" "}
            <span className="font-medium text-foreground">
              {filteredWarehouses.length}
            </span>{" "}
            warehouses
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(currentPage - 1)}
              disabled={currentPage === 1}
              aria-label="Go to previous warehouse page"
              title="Previous page"
              className="p-2 rounded-lg border border-input bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                (page) => {
                  if (
                    totalPages > 7 &&
                    page > 2 &&
                    page < totalPages - 1 &&
                    Math.abs(currentPage - page) > 1
                  ) {
                    if (page === currentPage - 2 || page === currentPage + 2) {
                      return (
                        <span key={page} className="px-2 text-muted-foreground">
                          ...
                        </span>
                      );
                    }
                    return null;
                  }
                  return (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={`min-w-[2.5rem] h-10 px-3 rounded-lg border transition-all ${
                        currentPage === page
                          ? "bg-primary text-primary-foreground border-primary shadow-md"
                          : "bg-background border-input hover:bg-muted"
                      }`}
                    >
                      {page}
                    </button>
                  );
                },
              )}
            </div>

            <button
              onClick={() => setCurrentPage(currentPage + 1)}
              disabled={currentPage === totalPages}
              aria-label="Go to next warehouse page"
              title="Next page"
              className="p-2 rounded-lg border border-input bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {filteredWarehouses.length === 0 && (
        <div className="text-center py-12">
          <Building2 className="mx-auto h-12 w-12 text-muted-foreground" />
          <h3 className="mt-4 text-lg font-semibold">No warehouses found</h3>
          <p className="text-muted-foreground">
            {searchTerm
              ? "No warehouses match your search."
              : "Get started by adding a warehouse."}
          </p>
        </div>
      )}
    </div>
  );
}
