import { useState } from "react";
import {
  Search,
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
  DollarSign,
  Calendar,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
} from "lucide-react";
import type { InventoryItem } from "../../types/admin";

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
  const [itemsPerPage, _setItemsPerPage] = useState(10);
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

  const handleSearch = (term: string) => {
    setSearchTerm(term);
    setCurrentPage(1);
  };

  const handleWarehouseFilter = (warehouse: string) => {
    setSelectedWarehouse(warehouse);
    setCurrentPage(1);
  };

  const handleCategoryFilter = (category: string) => {
    setSelectedCategory(category);
    setCurrentPage(1);
  };

  const handleStatusFilter = (status: string) => {
    setSelectedStatus(status);
    setCurrentPage(1);
  };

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
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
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

        {/* Filters */}
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search products, SKU, or supplier..."
              value={searchTerm}
              onChange={(e) => handleSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-input rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={selectedWarehouse}
              onChange={(e) => handleWarehouseFilter(e.target.value)}
              className="px-3 py-2 border border-input rounded-lg bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All Warehouses</option>
              {warehouses.map((warehouse) => (
                <option key={warehouse} value={warehouse}>
                  {warehouse}
                </option>
              ))}
            </select>

            <select
              value={selectedCategory}
              onChange={(e) => handleCategoryFilter(e.target.value)}
              className="px-3 py-2 border border-input rounded-lg bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All Categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => handleStatusFilter(e.target.value)}
              className="px-3 py-2 border border-input rounded-lg bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All Status</option>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {status.charAt(0).toUpperCase() +
                    status.slice(1).replace("-", " ")}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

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
                      <DollarSign className="w-3 h-3" />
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
      {filteredItems.length > 0 && (
        <div className="flex items-center justify-between px-6 py-4 border-t border-border">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>
              Showing {startIndex + 1} to{" "}
              {Math.min(endIndex, filteredItems.length)} of{" "}
              {filteredItems.length} items
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="flex items-center gap-2 px-3 py-2 text-sm border border-input rounded-lg hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((page) => {
                  const showPage =
                    page === 1 ||
                    page === totalPages ||
                    (page >= currentPage - 1 && page <= currentPage + 1);
                  return showPage;
                })
                .map((page, index, array) => {
                  const prevPage = array[index - 1];
                  const showEllipsis = prevPage && page - prevPage > 1;

                  return (
                    <div key={page} className="flex items-center">
                      {showEllipsis && (
                        <span className="px-2 py-2 text-sm text-muted-foreground">
                          <MoreHorizontal className="w-4 h-4" />
                        </span>
                      )}
                      <button
                        onClick={() => handlePageChange(page)}
                        className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                          currentPage === page
                            ? "bg-primary text-primary-foreground"
                            : "hover:bg-muted"
                        }`}
                      >
                        {page}
                      </button>
                    </div>
                  );
                })}
            </div>

            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="flex items-center gap-2 px-3 py-2 text-sm border border-input rounded-lg hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
