import React, { useState } from "react";
import {
  Search,
  Plus,
  Edit,
  Trash2,
  Eye,
  Palette,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { Design } from "../../types/admin";

interface DesignTableProps {
  designs: Design[];
  onEdit: (design: Design) => void;
  onDelete: (designId: string) => void;
  onView: (design: Design) => void;
  onAddDesign: () => void;
}

export function DesignTable({
  designs,
  onEdit,
  onDelete,
  onView,
  onAddDesign,
}: DesignTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const statuses = ["active", "inactive"];

  const filteredDesigns = designs.filter((design) => {
    const matchesSearch = design.name
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    const matchesStatus =
      selectedStatus === "all" || design.status === selectedStatus;

    return matchesSearch && matchesStatus;
  });

  // Pagination
  const totalPages = Math.ceil(filteredDesigns.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedDesigns = filteredDesigns.slice(startIndex, endIndex);

  // Reset page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedStatus]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return (
          <span className="px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-400">
            Active
          </span>
        );
      case "inactive":
        return (
          <span className="px-2 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-700 dark:bg-gray-900/20 dark:text-gray-400">
            Inactive
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
      {/* Header */}
      <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
        <div className="flex flex-col lg:flex-row gap-6 items-start lg:items-center justify-between">
          <div className="space-y-2">
            <h3 className="text-2xl font-bold text-foreground flex items-center gap-3">
              <Palette className="w-6 h-6 text-primary" />
              Designs Management
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Manage your universal pre-made design templates
            </p>
          </div>
          <button
            onClick={onAddDesign}
            className="flex items-center gap-3 px-6 py-3 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-semibold transition-all duration-200 hover:scale-105 hover:shadow-lg"
          >
            <Plus className="w-5 h-5" />
            Add New Design
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="p-6 border-b border-border bg-muted/30">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search designs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-input rounded-lg bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3 py-2 border border-input rounded-lg bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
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
          <thead className="bg-muted/30 border-b border-border">
            <tr>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Design
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Description
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Status
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Created
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedDesigns.map((design) => (
              <tr
                key={design.id}
                className="hover:bg-muted/30 transition-colors"
              >
                <td className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-lg overflow-hidden bg-muted">
                      {design.image ? (
                        <img
                          src={design.image}
                          alt={design.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Palette className="w-5 h-5 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="font-medium text-foreground">
                        {design.name}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="p-4">
                  <span className="text-sm text-muted-foreground line-clamp-2">
                    {design.description || "—"}
                  </span>
                </td>
                <td className="p-4">{getStatusBadge(design.status)}</td>
                <td className="p-4">
                  <span className="text-sm text-muted-foreground">
                    {new Date(design.createdAt).toLocaleDateString()}
                  </span>
                </td>
                <td className="p-4">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onView(design)}
                      className="p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                      title="View design"
                    >
                      <Eye className="w-4 h-4 text-blue-600 group-hover:text-blue-700" />
                    </button>
                    <button
                      onClick={() => onEdit(design)}
                      className="p-2 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg transition-all duration-200 hover:scale-105 group"
                      title="Edit design"
                    >
                      <Edit className="w-4 h-4 text-amber-600 group-hover:text-amber-700" />
                    </button>
                    <button
                      onClick={async () => {
                        if (
                          window.confirm(
                            `Are you sure you want to delete "${design.name}"? This action cannot be undone.`,
                          )
                        ) {
                          try {
                            setDeletingId(design.id);
                            await onDelete(design.id);
                          } catch (error) {
                            console.error("Failed to delete design:", error);
                            alert("Failed to delete design. Please try again.");
                          } finally {
                            setDeletingId(null);
                          }
                        }
                      }}
                      disabled={deletingId === design.id}
                      className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all duration-200 hover:scale-105 group disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                      title="Delete design"
                    >
                      <Trash2
                        className={`w-4 h-4 text-red-500 group-hover:text-red-600 ${deletingId === design.id ? "animate-spin" : ""}`}
                      />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filteredDesigns.length === 0 && (
        <div className="p-12 text-center">
          <Palette className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-foreground font-medium mb-1">No designs found</p>
          <p className="text-sm text-muted-foreground">
            {searchTerm || selectedStatus !== "all"
              ? "Try adjusting your filters"
              : "Add your first design template to get started"}
          </p>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-6 py-4 border-t border-border bg-muted/30">
          <div className="text-sm text-muted-foreground">
            Showing{" "}
            <span className="font-medium text-foreground">
              {startIndex + 1}
            </span>{" "}
            to{" "}
            <span className="font-medium text-foreground">
              {Math.min(endIndex, filteredDesigns.length)}
            </span>{" "}
            of{" "}
            <span className="font-medium text-foreground">
              {filteredDesigns.length}
            </span>{" "}
            designs
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(currentPage - 1)}
              disabled={currentPage === 1}
              className="p-2 rounded-lg border border-input bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((page) => {
                  return (
                    page === 1 ||
                    page === totalPages ||
                    Math.abs(currentPage - page) <= 1
                  );
                })
                .map((page) => (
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
                ))}
            </div>

            <button
              onClick={() => setCurrentPage(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg border border-input bg-background hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
