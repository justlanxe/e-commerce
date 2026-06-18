import React, { useState } from "react";
import {
  Package,
  AlertCircle,
  AlertTriangle,
  X,
} from "lucide-react";
import { useToast } from "../../context/ToastContext";
import type { Product } from "../../types/admin";
import AdminSearchFilterBar from "./AdminSearchFilterBar";
import type { FilterRow } from "./AdminSearchFilterBar";
import AdminPagination from "./AdminPagination";
import AdminActionButton from "./AdminActionButton";

interface ProductTableProps {
  products: Product[];
  onEdit: (product: Product) => void;
  onDelete: (productId: string) => Promise<void>;
  onView: (product: Product) => void;
  onTogglePersonalized: (productId: string, isPersonalized: boolean) => void;
  canDelete?: boolean;
  canEdit?: boolean;
}

export function ProductTable({
  products,
  onEdit,
  onDelete,
  onView,
  onTogglePersonalized,
  canDelete = true,
  canEdit = true,
}: ProductTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedCustomizable, setSelectedCustomizable] = useState("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const { addToast } = useToast();
  const itemsPerPage = 8;

  const categories = Array.from(new Set(products.map((p) => p.category)));
  const statuses = ["active", "inactive", "deleted", "permanently_deleted", "out-of-stock"];

  const filteredProducts = products.filter((product) => {
    const matchesSearch =
      product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      product.sku.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory =
      selectedCategory === "all" || product.category === selectedCategory;
    const matchesStatus =
      selectedStatus === "all" || product.status === selectedStatus;
    const matchesCustomizable =
      selectedCustomizable === "all" ||
      (selectedCustomizable === "yes" && product.isPersonalized) ||
      (selectedCustomizable === "no" && !product.isPersonalized);

    return matchesSearch && matchesCategory && matchesStatus && matchesCustomizable;
  });

  // Pagination
  const totalPages = Math.ceil(filteredProducts.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedProducts = filteredProducts.slice(startIndex, endIndex);

  // Reset page when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedCategory, selectedStatus, selectedCustomizable]);

  React.useEffect(() => {
    if (!canDelete) {
      setDeleteTarget(null);
      setDeletingId(null);
    }
  }, [canDelete]);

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
      case "out-of-stock":
        return (
          <span className="px-2 py-1 text-xs font-medium rounded-full bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400">
            Out of Stock
          </span>
        );
      case "deleted":
        return (
          <span className="px-2 py-1 text-xs font-medium rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
            Deleted
          </span>
        );
      case "permanently_deleted":
        return (
          <span className="px-2 py-1 text-xs font-medium rounded-full bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400">
            Permanently Deleted
          </span>
        );
      default:
        return null;
    }
  };

  const getStockStatus = (stock: number) => {
    if (stock === 0) {
      return (
        <span className="flex items-center gap-1 text-red-600">
          <AlertCircle className="w-3 h-3" />0
        </span>
      );
    }
    if (stock < 20) {
      return (
        <span className="flex items-center gap-1 text-yellow-600">
          <AlertCircle className="w-3 h-3" />
          {stock}
        </span>
      );
    }
    return <span className="text-foreground">{stock}</span>;
  };

  const formatAttributeLabel = (name: string) =>
    name
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\b\w/g, (char) => char.toUpperCase());

  const getVariantAttributeSummary = (product: Product) => {
    const names = (product.variantAttributes || [])
      .map((attr) => attr.name)
      .filter(Boolean);

    if (names.length > 0) {
      return names.map(formatAttributeLabel).join(", ");
    }

    const keys = new Set<string>();
    (product.variants || []).forEach((variant) => {
      Object.keys(variant.attributes || {}).forEach((key) => {
        if (key) keys.add(key);
      });
    });

    return Array.from(keys).map(formatAttributeLabel).join(", ");
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }

    try {
      setDeletingId(deleteTarget.id);
      await onDelete(deleteTarget.id);
      addToast(`Deleted "${deleteTarget.name}" successfully.`, "success");
      setDeleteTarget(null);
    } catch (error) {
      console.error("Failed to delete product:", error);
      addToast("Failed to delete product. Please try again.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      {/* Filters */}
      <AdminSearchFilterBar
        searchQuery={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search products…"
        filters={[
          {
            key: "category",
            label: "Category",
            options: [
              { value: "all", label: "All Categories" },
              ...categories.map((c) => ({ value: c, label: c })),
            ],
            value: selectedCategory,
            onChange: setSelectedCategory,
            resetValue: "all",
          },
          {
            key: "status",
            label: "Status",
            options: [
              { value: "all", label: "All Status" },
              ...statuses.map((s) => ({
                value: s,
                label: s.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "),
              })),
            ],
            value: selectedStatus,
            onChange: setSelectedStatus,
            resetValue: "all",
          },
          {
            key: "customizable",
            label: "Customizable",
            options: [
              { value: "all", label: "All" },
              { value: "yes", label: "Customizable" },
              { value: "no", label: "Standard" },
            ],
            value: selectedCustomizable,
            onChange: setSelectedCustomizable,
            resetValue: "all",
          },
        ] satisfies FilterRow[]}
      />

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-muted/30 border-b border-border">
            <tr>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Product
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Category
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Price
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Stock
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Status
              </th>
              <th className="text-center p-4 font-medium text-sm text-muted-foreground">
                Customizable
              </th>
              <th className="text-left p-4 font-medium text-sm text-muted-foreground">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {paginatedProducts.map((product) => (
              <tr
                key={product.id}
                className="hover:bg-muted/30 transition-colors"
              >
                <td className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-lg overflow-hidden bg-muted flex items-center justify-center">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">No image</span>
                      )}
                    </div>
                    <div>
                      <p className="font-medium text-foreground">
                        {product.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        SKU: {product.sku}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="p-4">
                  <span className="text-sm text-foreground">
                    {product.category}
                  </span>
                </td>
                <td className="p-4">
                  <div className="text-sm">
                    {product.discountPrice ? (
                      <div>
                        <span className="font-medium text-foreground">
                          ₱{product.discountPrice}
                        </span>
                        <span className="text-xs text-muted-foreground line-through ml-1">
                          ₱{product.price}
                        </span>
                      </div>
                    ) : (
                      <span className="font-medium text-foreground">
                        ₱{product.price}
                      </span>
                    )}
                  </div>
                </td>
                <td className="p-4">
                  <div className="space-y-1">
                    <div>{getStockStatus(product.stock)}</div>
                    {getVariantAttributeSummary(product) ? (
                      <p className="text-[11px] text-muted-foreground">
                        {getVariantAttributeSummary(product)}
                      </p>
                    ) : null}
                  </div>
                </td>
                <td className="p-4">{getStatusBadge(product.status)}</td>
                <td className="p-4">
                  <div className="flex items-center justify-center">
                    <button
                      onClick={async () => {
                        try {
                          await onTogglePersonalized(
                            product.id,
                            !product.isPersonalized,
                          );
                        } catch (error) {
                          console.error(
                            "Failed to toggle personalized status:",
                            error,
                          );
                          alert(
                            "Failed to update personalized status. Please try again.",
                          );
                        }
                      }}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        product.isPersonalized
                          ? "bg-primary"
                          : "bg-gray-200 dark:bg-gray-700"
                      }`}
                      title={
                        product.isPersonalized
                          ? "Personalized (1 per order)"
                          : "Not personalized"
                      }
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          product.isPersonalized
                            ? "translate-x-6"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                </td>
                <td className="p-4">
                  <div className="flex items-center gap-2">
                    <AdminActionButton variant="view" onClick={() => onView(product)} title="View product" />
                    {canEdit ? <AdminActionButton variant="edit" onClick={() => onEdit(product)} title="Edit product" /> : null}
                    {canDelete ? (
                      <AdminActionButton
                        variant="delete"
                        onClick={() => setDeleteTarget(product)}
                        disabled={deletingId === product.id}
                        loading={deletingId === product.id}
                        title="Delete product"
                      />
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filteredProducts.length === 0 && (
        <div className="p-12 text-center">
          <Package className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-foreground font-medium mb-1">No products found</p>
          <p className="text-sm text-muted-foreground">
            {searchTerm ||
            selectedCategory !== "all" ||
            selectedStatus !== "all" ||
            selectedCustomizable !== "all"
              ? "Try adjusting your filters"
              : "Add your first product to get started"}
          </p>
        </div>
      )}

      {/* Pagination */}
      <AdminPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={filteredProducts.length}
        onPageChange={setCurrentPage}
        itemsPerPage={itemsPerPage}
        noun="products"
      />

      {canDelete && deleteTarget ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => {
              if (!deletingId) {
                setDeleteTarget(null);
              }
            }}
            aria-label="Close delete confirmation"
          />

          <div className="relative z-10 w-full max-w-md rounded-2xl border border-border/60 bg-card shadow-2xl">
            <div className="flex items-start justify-between gap-4 p-5 border-b border-border/60">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400">
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div>
                  <h4 className="text-lg font-semibold text-foreground">
                    Delete Product
                  </h4>
                  <p className="text-sm text-muted-foreground">
                    This action cannot be undone.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!deletingId) {
                    setDeleteTarget(null);
                  }
                }}
                className="p-1.5 rounded-md text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors"
                aria-label="Close"
                disabled={Boolean(deletingId)}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5">
              <p className="text-sm text-foreground/90 leading-relaxed">
                Are you sure you want to delete
                <span className="font-semibold"> {deleteTarget.name}</span>?
              </p>
            </div>

            <div className="flex justify-end gap-3 p-5 pt-0">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted/70 transition-colors disabled:opacity-60"
                disabled={Boolean(deletingId)}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                disabled={deletingId === deleteTarget.id}
              >
                {deletingId === deleteTarget.id ? "Deleting..." : "Delete Product"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

