import { useState } from "react";
import {
  Search,
  Plus,
  Edit,
  Trash2,
  Eye,
  Warehouse as WarehouseIcon,
  MapPin,
  User,
  Phone,
  Mail,
  Package,
  PhilippinePeso,
  TrendingUp,
  Activity,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
} from "lucide-react";
import type { Warehouse } from "../../types/admin";

interface WarehouseTableProps {
  warehouses: Warehouse[];
  onEdit: (warehouse: Warehouse) => void;
  onDelete: (warehouseId: string) => void;
  onView: (warehouse: Warehouse) => void;
  onAddWarehouse: () => void;
}

export function WarehouseTable({
  warehouses,
  onEdit,
  onDelete,
  onView,
  onAddWarehouse,
}: WarehouseTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const statuses = ["active", "inactive", "maintenance"];

  const filteredWarehouses = warehouses.filter((warehouse) => {
    const matchesSearch =
      warehouse.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      warehouse.location.city
        .toLowerCase()
        .includes(searchTerm.toLowerCase()) ||
      warehouse.manager.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus =
      selectedStatus === "all" || warehouse.status === selectedStatus;
    return matchesSearch && matchesStatus;
  });

  // Pagination calculations
  const totalPages = Math.ceil(filteredWarehouses.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedWarehouses = filteredWarehouses.slice(startIndex, endIndex);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handleSearch = (term: string) => {
    setSearchTerm(term);
    setCurrentPage(1); // Reset to first page when searching
  };

  const handleStatusFilter = (status: string) => {
    setSelectedStatus(status);
    setCurrentPage(1); // Reset to first page when filtering
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "active":
        return <Activity className="w-4 h-4 text-green-600" />;
      case "inactive":
        return <Activity className="w-4 h-4 text-gray-400" />;
      case "maintenance":
        return <Activity className="w-4 h-4 text-yellow-600" />;
      default:
        return <Activity className="w-4 h-4 text-gray-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "bg-green-100 text-green-800 border-green-200";
      case "inactive":
        return "bg-gray-100 text-gray-800 border-gray-200";
      case "maintenance":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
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

  const formatPercentage = (value: number) => {
    return `${value.toFixed(1)}%`;
  };

  return (
    <div className="bg-card rounded-xl shadow-sm border border-border overflow-hidden">
      {/* Header */}
      <div className="p-6 border-b border-border">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <WarehouseIcon className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground">
                Warehouse Management
              </h2>
              <p className="text-sm text-muted-foreground">
                Manage your warehouse locations and inventory
              </p>
            </div>
          </div>
          <button
            onClick={onAddWarehouse}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Warehouse
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search warehouses..."
              value={searchTerm}
              onChange={(e) => handleSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-input rounded-lg bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <select
            value={selectedStatus}
            onChange={(e) => handleStatusFilter(e.target.value)}
            aria-label="Filter warehouses by status"
            title="Filter warehouses by status"
            className="px-3 py-2 border border-input rounded-lg bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All Status</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-muted/50 border-b border-border">
            <tr>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Warehouse
              </th>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Location
              </th>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Manager
              </th>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Capacity
              </th>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Inventory Value
              </th>
              <th className="px-6 py-4 text-left text-sm font-medium text-muted-foreground">
                Status
              </th>
              <th className="px-6 py-4 text-right text-sm font-medium text-muted-foreground">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedWarehouses.map((warehouse) => (
              <tr
                key={warehouse.id}
                className="hover:bg-muted/30 transition-colors"
              >
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary/10 rounded-lg">
                      <WarehouseIcon className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">
                        {warehouse.name}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {warehouse.totalProducts} products
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm text-foreground">
                        {warehouse.location.city}, {warehouse.location.state}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {warehouse.location.address}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div>
                    <p className="text-sm text-foreground flex items-center gap-2">
                      <User className="w-4 h-4 text-muted-foreground" />
                      {warehouse.manager}
                    </p>
                    <div className="flex items-center gap-3 mt-1">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        {warehouse.phone}
                      </p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Mail className="w-3 h-3" />
                        {warehouse.email}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-muted-foreground" />
                      <span className="text-sm text-foreground">
                        {warehouse.capacity} units
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <TrendingUp className="w-3 h-3 text-blue-600" />
                      <span className="text-xs text-blue-600">
                        {formatPercentage(warehouse.utilizationRate)} utilized
                      </span>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <PhilippinePeso className="w-4 h-4 text-green-600" />
                    <span className="text-sm font-medium text-foreground">
                      {formatCurrency(warehouse.totalValue)}
                    </span>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(
                      warehouse.status,
                    )}`}
                  >
                    {getStatusIcon(warehouse.status)}
                    {warehouse.status.charAt(0).toUpperCase() +
                      warehouse.status.slice(1)}
                  </span>
                </td>
                <td className="px-6 py-4 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => onView(warehouse)}
                      className="p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                      title="View Details"
                    >
                      <Eye className="w-4 h-4 text-blue-600 group-hover:text-blue-700" />
                    </button>
                    <button
                      onClick={() => onEdit(warehouse)}
                      className="p-2 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                      title="Edit Warehouse"
                    >
                      <Edit className="w-4 h-4 text-amber-600 group-hover:text-amber-700" />
                    </button>
                    <button
                      onClick={async () => {
                        if (
                          window.confirm(
                            `Are you sure you want to delete warehouse "${warehouse.name}"? This action cannot be undone and will affect all inventory in this warehouse.`,
                          )
                        ) {
                          try {
                            setDeletingId(warehouse.id);
                            await onDelete(warehouse.id);
                          } catch (error) {
                            console.error("Failed to delete warehouse:", error);
                            alert(
                              "Failed to delete warehouse. Please try again.",
                            );
                          } finally {
                            setDeletingId(null);
                          }
                        }
                      }}
                      disabled={deletingId === warehouse.id}
                      className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all duration-200 hover:scale-105 group disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                      title="Delete Warehouse"
                    >
                      <Trash2
                        className={`w-4 h-4 text-red-500 group-hover:text-red-600 ${deletingId === warehouse.id ? "animate-spin" : ""}`}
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
      {paginatedWarehouses.length === 0 && filteredWarehouses.length === 0 && (
        <div className="p-12 text-center">
          <WarehouseIcon className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-foreground font-medium mb-1">
            No warehouses found
          </p>
          <p className="text-sm text-muted-foreground">
            {searchTerm || selectedStatus !== "all"
              ? "Try adjusting your filters"
              : "Add your first warehouse to get started"}
          </p>
        </div>
      )}

      {/* Pagination */}
      {filteredWarehouses.length > 0 && (
        <div className="flex items-center justify-between px-6 py-4 border-t border-border">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>
              Showing {startIndex + 1} to{" "}
              {Math.min(endIndex, filteredWarehouses.length)} of{" "}
              {filteredWarehouses.length} warehouses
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
