import { useState } from "react";
import {
  Plus,
  Edit,
  Trash2,
  Eye,
  Package,
  AlertTriangle,
  TrendingDown,
  CheckCircle,
  XCircle,
  Warehouse,
  Calendar,
} from "lucide-react";
import type { InventoryItem } from "../../types/admin";
import AdminSearchFilterBar from "./AdminSearchFilterBar";
import type { FilterRow } from "./AdminSearchFilterBar";
import AdminPagination from "./AdminPagination";

interface InventoryTableProps {
  inventoryItems: InventoryItem[];
  onEdit: (item: InventoryItem) => void;
  onDelete: (itemId: string) => void;
  onView: (item: InventoryItem) => void;
  onAddItem: () => void;
}

export function InventoryTable({
  inventoryItems,
  onEdit,
  onDelete,
  onView,
  onAddItem,
}: InventoryTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedWarehouse, setSelectedWarehouse] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const warehouses = [
    ...new Set(inventoryItems.map((item) => item.warehouseName)),
  ];
  const categories = [...new Set(inventoryItems.map((item) => item.category))];
  const statuses = ["in-stock", "low-stock", "out-of-stock", "discontinued"];

  const filteredItems = inventoryItems.filter((item) => {
    const matchesSearch =
      item.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.supplier.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesWarehouse =
      selectedWarehouse === "all" || item.warehouseName === selectedWarehouse;
    const matchesCategory =
      selectedCategory === "all" || item.category === selectedCategory;
    const matchesStatus =
      selectedStatus === "all" || item.status === selectedStatus;

    return (
      matchesSearch && matchesWarehouse && matchesCategory && matchesStatus
    );
  });

  // Pagination calculations
  const totalPages = Math.ceil(filteredItems.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedItems = filteredItems.slice(startIndex, endIndex);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const filterRows: FilterRow[] = [
    {
      key: "warehouse",
      label: "Warehouse",
      options: [
        { value: "all", label: "All Warehouses" },
        ...warehouses.map((w) => ({ value: w, label: w })),
      ],
      value: selectedWarehouse,
      onChange: (v) => { setSelectedWarehouse(v); setCurrentPage(1); },
      resetValue: "all",
    },
    {
      key: "category",
      label: "Category",
      options: [
        { value: "all", label: "All Categories" },
        ...categories.map((c) => ({ value: c, label: c })),
      ],
      value: selectedCategory,
      onChange: (v) => { setSelectedCategory(v); setCurrentPage(1); },
      resetValue: "all",
    },
    {
      key: "status",
      label: "Status",
      options: [
        { value: "all", label: "All Status" },
        ...statuses.map((s) => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1).replace("-", " ") })),
      ],
      value: selectedStatus,
      onChange: (v) => { setSelectedStatus(v); setCurrentPage(1); },
      resetValue: "all",
    },
  ];

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "in-stock":
        return <CheckCircle className="w-4 h-4 text-green-600" />;
      case "low-stock":
        return <AlertTriangle className="w-4 h-4 text-yellow-600" />;
      case "out-of-stock":
        return <XCircle className="w-4 h-4 text-red-600" />;
      case "discontinued":
        return <TrendingDown className="w-4 h-4 text-gray-600" />;
      default:
        return <Package className="w-4 h-4 text-gray-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "in-stock":
        return "bg-green-100 text-green-800 border-green-200";
      case "low-stock":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "out-of-stock":
        return "bg-red-100 text-red-800 border-red-200";
      case "discontinued":
        return "bg-gray-100 text-gray-800 border-gray-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  return (
    <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
      {/* Header */}
      <div className="p-6 border-b border-border">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <Package className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground">
                Inventory Management
              </h2>
              <p className="text-sm text-muted-foreground">
                Track and manage inventory across all warehouses
              </p>
            </div>
          </div>
          <button
            onClick={onAddItem}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Inventory
          </button>
        </div>

      </div>

      {/* Filters */}
      <AdminSearchFilterBar
        searchQuery={searchTerm}
        onSearchChange={(v) => { setSearchTerm(v); setCurrentPage(1); }}
        searchPlaceholder="Search products, SKU, or supplier…"
        title="All Inventory"
        titleIcon={<Package className="w-4 h-4 text-primary" />}
        countLabel={`${filteredItems.length} item${filteredItems.length !== 1 ? "s" : ""}`}
        filters={filterRows}
      />

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-muted/50 border-b border-border">
            <tr>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Product
              </th>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Warehouse
              </th>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Stock Status
              </th>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Inventory Levels
              </th>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Value
              </th>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Last Restocked
              </th>
              <th className="px-6 py-4 text-right text-sm font-medium text-muted-foreground">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedItems.map((item) => (
              <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary/10 rounded-lg">
                      <Package className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">
                        {item.productName}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        SKU: {item.sku} • {item.category}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Supplier: {item.supplier}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <Warehouse className="w-4 h-4 text-muted-foreground" />
                    <span className="text-sm text-foreground">
                      {item.warehouseName}
                    </span>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(
                      item.status,
                    )}`}
                  >
                    {getStatusIcon(item.status)}
                    {item.status.charAt(0).toUpperCase() +
                      item.status.slice(1).replace("-", " ")}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-foreground">
                        Available:
                      </span>
                      <span className="text-sm font-medium text-foreground">
                        {item.availableQuantity}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">
                        Reserved:
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.reservedQuantity}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">
                        Total:
                      </span>
                      <span className="text-xs font-medium text-foreground">
                        {item.quantity}
                      </span>
                    </div>
                    {item.quantity <= item.reorderPoint && (
                      <div className="flex items-center gap-1 text-xs text-yellow-600">
                        <AlertTriangle className="w-3 h-3" />
                        Below reorder point ({item.reorderPoint})
                      </div>
                    )}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1 text-sm text-foreground">
                      <span className="text-xs font-bold">₱</span>
                      <span className="font-medium">
                        {formatCurrency(item.totalValue)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Unit: {formatCurrency(item.unitCost)}
                    </p>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2 text-sm text-foreground">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                    <span>{formatDate(item.lastRestocked)}</span>
                  </div>
                </td>
                <td className="px-6 py-4 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => onView(item)}
                      className="p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                      title="View Details"
                    >
                      <Eye className="w-4 h-4 text-blue-600 group-hover:text-blue-700" />
                    </button>
                    <button
                      onClick={() => onEdit(item)}
                      className="p-2 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                      title="Edit Inventory"
                    >
                      <Edit className="w-4 h-4 text-amber-600 group-hover:text-amber-700" />
                    </button>
                    <button
                      onClick={async () => {
                        if (
                          window.confirm(
                            `Are you sure you want to delete inventory item "${item.productName}" from ${item.warehouseName}? This action cannot be undone.`,
                          )
                        ) {
                          try {
                            setDeletingId(item.id);
                            await onDelete(item.id);
                          } catch (error) {
                            console.error(
                              "Failed to delete inventory item:",
                              error,
                            );
                            alert(
                              "Failed to delete inventory item. Please try again.",
                            );
                          } finally {
                            setDeletingId(null);
                          }
                        }
                      }}
                      disabled={deletingId === item.id}
                      className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all duration-200 hover:scale-105 group disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                      title="Delete Inventory"
                    >
                      <Trash2
                        className={`w-4 h-4 text-red-500 group-hover:text-red-600 ${deletingId === item.id ? "animate-spin" : ""}`}
                      />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Empty State */}
      {paginatedItems.length === 0 && filteredItems.length === 0 && (
        <div className="p-12 text-center">
          <Package className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-foreground font-medium mb-1">
            No inventory items found
          </p>
          <p className="text-sm text-muted-foreground">
            {searchTerm ||
            selectedWarehouse !== "all" ||
            selectedCategory !== "all" ||
            selectedStatus !== "all"
              ? "Try adjusting your filters"
              : "Add your first inventory item to get started"}
          </p>
        </div>
      )}

      {/* Pagination */}
      <AdminPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={filteredItems.length}
        onPageChange={handlePageChange}
        itemsPerPage={itemsPerPage}
        noun="items"
      />
    </div>
  );
}
